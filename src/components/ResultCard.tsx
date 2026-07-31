import type { MealAnalysis } from "@/lib/types";
import MacroBar from "./MacroBar";

export default function ResultCard({ data }: { data: MealAnalysis }) {
  const maxGrams = Math.max(data.protein, data.carbs, data.fat, 1);

  return (
    <div className="w-full rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
      <div className="mb-4 text-center">
        <p className="text-sm font-medium uppercase tracking-wide text-slate-400">
          {data.dishName}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Porzione stimata: {Math.round(data.estimatedGrams)} g
        </p>
      </div>

      <div className="mb-6 text-center">
        <span className="text-6xl font-bold tracking-tight text-slate-900">
          {Math.round(data.calories)}
        </span>
        <span className="ml-2 text-lg font-medium text-slate-500">kcal</span>
      </div>

      <div className="flex flex-col gap-4">
        <MacroBar
          label="Proteine"
          grams={data.protein}
          maxGrams={maxGrams}
          colorClassName="bg-emerald-500"
        />
        <MacroBar
          label="Carboidrati"
          grams={data.carbs}
          maxGrams={maxGrams}
          colorClassName="bg-amber-500"
        />
        <MacroBar
          label="Grassi"
          grams={data.fat}
          maxGrams={maxGrams}
          colorClassName="bg-rose-500"
        />
      </div>

      <p className="mt-6 text-center text-xs text-slate-400">
        Stima generata da AI: i valori sono indicativi e possono variare rispetto
        al pasto reale.
      </p>
    </div>
  );
}
