import { NextRequest, NextResponse } from "next/server";
import { getVisionProvider, VisionProviderError } from "@/lib/vision";
import type { AnalyzeResponse } from "@/lib/types";

export const runtime = "nodejs";
// L'analisi di un'immagine (più eventuali retry sui 429) può richiedere
// qualche secondo: evitiamo timeout prematuri.
export const maxDuration = 60;

const ALLOWED_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;
type AllowedMediaType = (typeof ALLOWED_MEDIA_TYPES)[number];

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // ~15MB, margine sotto il limite dell'API

function parseDataUrl(
  dataUrl: string,
): { mediaType: AllowedMediaType; base64: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const [, mediaType, base64] = match;
  if (!ALLOWED_MEDIA_TYPES.includes(mediaType as AllowedMediaType)) {
    return null;
  }
  return { mediaType: mediaType as AllowedMediaType, base64 };
}

function errorResponse(error: string, status: number) {
  return NextResponse.json<AnalyzeResponse>({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  if (!process.env.GEMINI_API_KEY) {
    console.error("GEMINI_API_KEY non impostata.");
    return errorResponse(
      "Configurazione del server incompleta. Contatta l'amministratore.",
      500,
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Corpo della richiesta non valido: JSON atteso.", 400);
  }

  const image = (body as { image?: unknown } | null)?.image;
  if (typeof image !== "string" || image.length === 0) {
    return errorResponse("Campo 'image' mancante o non valido.", 400);
  }

  const parsed = parseDataUrl(image);
  if (!parsed) {
    return errorResponse(
      "Formato immagine non supportato. Usa JPEG, PNG, WEBP o GIF in base64.",
      400,
    );
  }

  // La lunghezza base64 approssima ~4/3 della dimensione in byte.
  const approxBytes = (parsed.base64.length * 3) / 4;
  if (approxBytes > MAX_IMAGE_BYTES) {
    return errorResponse("Immagine troppo grande (limite ~15MB).", 413);
  }

  try {
    const provider = getVisionProvider();
    const data = await provider.analyzeMeal({
      base64Data: parsed.base64,
      mimeType: parsed.mediaType,
    });

    return NextResponse.json<AnalyzeResponse>({ ok: true, data });
  } catch (err) {
    if (err instanceof VisionProviderError) {
      console.error(`Errore provider di visione (${err.kind}):`, err.cause ?? err);
      switch (err.kind) {
        case "rate_limited":
          return errorResponse(
            "Troppe richieste in questo momento (limite del piano gratuito). Riprova tra qualche secondo.",
            429,
          );
        case "invalid_response":
        case "provider_error":
          return errorResponse(
            "Il servizio di analisi non è riuscito a elaborare questa foto. Riprova.",
            502,
          );
      }
    }

    console.error("Errore imprevisto durante l'analisi dell'immagine:", err);
    return errorResponse("Errore imprevisto durante l'analisi dell'immagine.", 500);
  }
}
