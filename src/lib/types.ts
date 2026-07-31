/**
 * Forma del risultato restituito da /api/analyze.
 * Deve corrispondere esattamente allo schema richiesto al modello in route.ts.
 */
export interface MealAnalysis {
  dishName: string;
  estimatedGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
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
