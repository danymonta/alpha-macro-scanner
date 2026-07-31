import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import type { AnalyzeResponse, MealAnalysis } from "@/lib/types";

export const runtime = "nodejs";
// L'analisi di un'immagine può richiedere qualche secondo: evitiamo timeout prematuri.
export const maxDuration = 60;

const MODEL = "claude-opus-5";

const ALLOWED_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;
type AllowedMediaType = (typeof ALLOWED_MEDIA_TYPES)[number];

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // ~15MB, margine sotto il limite dell'API

// Schema JSON che vincola la risposta del modello: garantisce che il testo
// restituito sia sempre JSON valido con esattamente questi campi.
const MEAL_ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    dishName: {
      type: "string",
      description: "Nome del piatto in italiano, breve e descrittivo.",
    },
    estimatedGrams: {
      type: "number",
      description: "Porzione stimata in grammi.",
    },
    calories: {
      type: "number",
      description: "Calorie totali stimate (kcal) per l'intera porzione.",
    },
    protein: {
      type: "number",
      description: "Proteine totali stimate in grammi per l'intera porzione.",
    },
    carbs: {
      type: "number",
      description: "Carboidrati totali stimati in grammi per l'intera porzione.",
    },
    fat: {
      type: "number",
      description: "Grassi totali stimati in grammi per l'intera porzione.",
    },
  },
  required: [
    "dishName",
    "estimatedGrams",
    "calories",
    "protein",
    "carbs",
    "fat",
  ],
  additionalProperties: false,
} as const;

const SYSTEM_PROMPT =
  "Sei un nutrizionista esperto che stima con precisione il contenuto calorico e " +
  "nutrizionale di un pasto a partire da una singola foto. Osserva attentamente gli " +
  "ingredienti, il metodo di cottura e le dimensioni della porzione rispetto a " +
  "riferimenti visivi comuni nel piatto (posate, mano, piatto standard ~26cm). " +
  "Fornisci la stima più accurata possibile, anche in assenza di informazioni certe: " +
  "non rifiutarti mai di stimare. Rispondi SOLO con l'oggetto JSON richiesto, senza " +
  "alcun testo aggiuntivo prima o dopo.";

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

function isMealAnalysis(value: unknown): value is MealAnalysis {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.dishName === "string" &&
    typeof v.estimatedGrams === "number" &&
    typeof v.calories === "number" &&
    typeof v.protein === "number" &&
    typeof v.carbs === "number" &&
    typeof v.fat === "number"
  );
}

function errorResponse(error: string, status: number) {
  return NextResponse.json<AnalyzeResponse>({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY non impostata.");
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

  const client = new Anthropic({ apiKey });

  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      thinking: { type: "disabled" },
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: MEAL_ANALYSIS_SCHEMA,
        },
      },
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: parsed.mediaType,
                data: parsed.base64,
              },
            },
            {
              type: "text",
              text:
                "Analizza il pasto in questa foto. Stima: nome del piatto, porzione " +
                "in grammi, calorie totali, proteine, carboidrati e grassi (in grammi).",
            },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return errorResponse(
        "Il modello non è riuscito ad analizzare questa immagine. Prova con un'altra foto.",
        422,
      );
    }

    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return errorResponse("Nessuna risposta testuale ricevuta dal modello.", 502);
    }

    let data: unknown;
    try {
      data = JSON.parse(textBlock.text);
    } catch {
      console.error("Risposta non-JSON dal modello:", textBlock.text);
      return errorResponse("Risposta del modello non interpretabile.", 502);
    }

    if (!isMealAnalysis(data)) {
      console.error("JSON con forma inattesa:", data);
      return errorResponse("Risposta del modello incompleta.", 502);
    }

    return NextResponse.json<AnalyzeResponse>({ ok: true, data });
  } catch (err) {
    console.error("Errore chiamata Anthropic API:", err);
    const message =
      err instanceof Anthropic.APIError
        ? `Errore API (${err.status}): ${err.message}`
        : "Errore imprevisto durante l'analisi dell'immagine.";
    const status =
      err instanceof Anthropic.RateLimitError
        ? 429
        : err instanceof Anthropic.APIError
          ? err.status ?? 502
          : 500;
    return errorResponse(message, status);
  }
}
