/**
 * Astrazione del provider di visione AI usato per analizzare la foto di un
 * pasto. Tutto il resto dell'app (la route /api/analyze) dipende solo da
 * `VisionProvider` / `getVisionProvider()` — mai direttamente dall'SDK di un
 * provider specifico. Per cambiare provider in futuro (es. tornare a Claude
 * o passare a OpenAI) basta scrivere una nuova classe che implementa
 * `VisionProvider` e aggiornarla in `getVisionProvider()`: una sola riga da
 * toccare, nessuna modifica alla route API o al frontend.
 */
import { GoogleGenAI, Type, ApiError } from "@google/genai";
import type { MealAnalysis } from "./types";

export interface MealPhotoInput {
  /** Dati dell'immagine in base64, senza il prefisso "data:...;base64,". */
  base64Data: string;
  /** Media type dell'immagine, es. "image/jpeg". */
  mimeType: string;
}

export type VisionErrorKind =
  | "rate_limited"
  | "invalid_response"
  | "provider_error";

export class VisionProviderError extends Error {
  constructor(
    message: string,
    public readonly kind: VisionErrorKind,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "VisionProviderError";
  }
}

export interface VisionProvider {
  analyzeMeal(input: MealPhotoInput): Promise<MealAnalysis>;
}

// --- Implementazione Gemini -------------------------------------------------

const GEMINI_MODEL = "gemini-2.5-flash";

// Margine ampio per un output che è solo un piccolo oggetto JSON: non deve
// mai essere il collo di bottiglia.
const MAX_OUTPUT_TOKENS = 2048;

// Backoff esponenziale sui 429/503 (free tier, o modello sovraccarico):
// 1s, 2s, 4s tra i tentativi.
const RETRYABLE_STATUS_CODES = new Set([429, 503]);
const RETRY_DELAYS_MS = [1000, 2000, 4000];

const RANGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    min: { type: Type.NUMBER },
    max: { type: Type.NUMBER },
  },
  required: ["min", "max"],
};

const MEAL_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    dishName: {
      type: Type.STRING,
      description: "Nome del piatto in italiano, breve e descrittivo.",
    },
    estimatedGrams: {
      ...RANGE_SCHEMA,
      description: "Intervallo (min, max) della porzione stimata in grammi.",
    },
    calories: {
      ...RANGE_SCHEMA,
      description:
        "Intervallo (min, max) di calorie totali stimate (kcal) per l'intera porzione.",
    },
    protein: {
      ...RANGE_SCHEMA,
      description:
        "Intervallo (min, max) di proteine totali stimate in grammi.",
    },
    carbs: {
      ...RANGE_SCHEMA,
      description:
        "Intervallo (min, max) di carboidrati totali stimati in grammi.",
    },
    fat: {
      ...RANGE_SCHEMA,
      description: "Intervallo (min, max) di grassi totali stimati in grammi.",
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
};

const SYSTEM_INSTRUCTION =
  "Sei un nutrizionista esperto che stima il contenuto calorico e " +
  "nutrizionale di un pasto a partire da una singola foto. Osserva " +
  "attentamente gli ingredienti, il metodo di cottura e le dimensioni della " +
  "porzione rispetto a riferimenti visivi comuni nel piatto (posate, mano, " +
  "piatto standard ~26cm). Non fornire mai un singolo numero secco: per " +
  "OGNI valore richiesto restituisci un intervallo realistico min/max che " +
  "rifletta l'incertezza della stima (più stretto se sei sicuro, più ampio " +
  "se l'immagine lascia dubbi su porzione o ingredienti). Non rifiutarti " +
  "mai di stimare, anche in assenza di informazioni certe. Rispondi SOLO " +
  "con l'oggetto JSON richiesto, senza alcun testo aggiuntivo.";

const USER_PROMPT =
  "Analizza il pasto in questa foto. Stima, come intervallo min/max per " +
  "ciascun valore: nome del piatto, porzione in grammi, calorie totali, " +
  "proteine, carboidrati e grassi (in grammi).";

function isRange(value: unknown): value is { min: number; max: number } {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.min === "number" && typeof v.max === "number";
}

function isMealAnalysis(value: unknown): value is MealAnalysis {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.dishName === "string" &&
    isRange(v.estimatedGrams) &&
    isRange(v.calories) &&
    isRange(v.protein) &&
    isRange(v.carbs) &&
    isRange(v.fat)
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Esegue `fn`, riprovando con backoff esponenziale solo quando l'errore è un
 * 429 (rate limit) o 503 (modello temporaneamente sovraccarico) del
 * provider — ogni altro errore viene rilanciato subito. Dopo aver esaurito
 * i tentativi, lancia un VisionProviderError("rate_limited").
 */
async function withRateLimitRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const isRetryable =
        err instanceof ApiError && RETRYABLE_STATUS_CODES.has(err.status);
      if (!isRetryable) throw err;

      if (attempt >= RETRY_DELAYS_MS.length) {
        throw new VisionProviderError(
          "Limite di richieste del provider superato dopo diversi tentativi.",
          "rate_limited",
          err,
        );
      }
      console.warn(
        `Gemini ha risposto ${(err as ApiError).status}, retry tra ${RETRY_DELAYS_MS[attempt]}ms (tentativo ${attempt + 1}/${RETRY_DELAYS_MS.length})`,
      );
      await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
}

class GeminiVisionProvider implements VisionProvider {
  private readonly client: GoogleGenAI;

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async analyzeMeal({ base64Data, mimeType }: MealPhotoInput): Promise<MealAnalysis> {
    let responseText: string | undefined;

    try {
      const response = await withRateLimitRetry(() =>
        this.client.models.generateContent({
          model: GEMINI_MODEL,
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType, data: base64Data } },
                { text: USER_PROMPT },
              ],
            },
          ],
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: MEAL_ANALYSIS_SCHEMA,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            // gemini-2.5-flash ha il "thinking" attivo con budget dinamico
            // di default: per un task di sola estrazione JSON può consumare
            // tutto l'output prima di scrivere la risposta finale,
            // lasciando `response.text` vuoto. Lo disabilitiamo: qui non
            // serve ragionamento profondo, solo affidabilità dell'output.
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      );
      responseText = response.text;

      if (!responseText) {
        const candidate = response.candidates?.[0];
        console.error(
          "Gemini ha risposto senza testo utile.",
          "finishReason:",
          candidate?.finishReason,
          "blockReason:",
          response.promptFeedback?.blockReason,
        );
      }
    } catch (err) {
      if (err instanceof VisionProviderError) throw err;
      if (err instanceof ApiError) {
        console.error(
          `Errore Gemini (status ${err.status}): ${err.message}`,
        );
      }
      throw new VisionProviderError(
        "Errore durante la chiamata al provider di visione AI.",
        "provider_error",
        err,
      );
    }

    if (!responseText) {
      throw new VisionProviderError(
        "Il provider non ha restituito alcun testo.",
        "invalid_response",
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(responseText);
    } catch (err) {
      console.error(
        "JSON non valido da Gemini, primi 500 caratteri:",
        responseText.slice(0, 500),
      );
      throw new VisionProviderError(
        "La risposta del provider non è un JSON valido.",
        "invalid_response",
        err,
      );
    }

    if (!isMealAnalysis(parsed)) {
      console.error(
        "JSON da Gemini con forma inattesa:",
        JSON.stringify(parsed).slice(0, 500),
      );
      throw new VisionProviderError(
        "La risposta del provider non ha la forma attesa.",
        "invalid_response",
      );
    }

    return parsed;
  }
}

// --- Factory -----------------------------------------------------------

/**
 * Punto unico di scelta del provider. Per aggiungerne uno nuovo:
 * 1. Scrivi una classe che implementa `VisionProvider`.
 * 2. Restituiscila qui (eventualmente in base a una variabile d'ambiente
 *    come VISION_PROVIDER).
 * Nessun altro file dell'app deve cambiare.
 */
export function getVisionProvider(): VisionProvider {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new VisionProviderError(
      "GEMINI_API_KEY non impostata.",
      "provider_error",
    );
  }
  return new GeminiVisionProvider(apiKey);
}
