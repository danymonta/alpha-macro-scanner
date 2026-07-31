/**
 * Intervallo min/max: usato per ogni valore stimato, perché una stima da
 * foto ha un margine di incertezza reale che un numero secco nasconde.
 */
export interface Range {
  min: number;
  max: number;
}

/**
 * Forma del risultato restituito da /api/analyze.
 * Deve corrispondere allo schema richiesto al modello in lib/vision.ts.
 */
export interface MealAnalysis {
  dishName: string;
  estimatedGrams: Range;
  calories: Range;
  protein: Range;
  carbs: Range;
  fat: Range;
}

export interface AnalyzeSuccessResponse {
  ok: true;
  data: MealAnalysis;
}

export interface AnalyzeErrorResponse {
  ok: false;
  error: string;
}

export type AnalyzeResponse = AnalyzeSuccessResponse | AnalyzeErrorResponse;
