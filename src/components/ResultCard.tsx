import type { MealAnalysis } from "@/lib/types";
import MacroBar from "./MacroBar";

function midpoint(range: { min: number; max: number }): number {
  return (range.min + range.max) / 2;
}

export default function ResultCard({ data }: { data: MealAnalysis }) {
  const scaleMax = Math.max(
    data.protein.max,
    data.carbs.max,
    data.fat.max,
    1,
  );

  return (
    <div className="pop-in relative w-full overflow-hidden rounded-2xl bg-surface p-6 shadow-xl shadow-brand/10 ring-1 ring-brand/10">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand via-accent to-brand"
      />

      <div className="mb-4 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">
          {data.dishName}
        </p>
        <p className="mt-1 text-xs text-foreground/45">
          Porzione stimata: {Math.round(data.estimatedGrams.min)}–
          {Math.round(data.estimatedGrams.max)} g
        </p>
      </div>

      <div className="mb-6 text-center">
        <span className="bg-gradient-to-br from-brand to-brand-dark bg-clip-text text-6xl font-bold tracking-tight text-transparent">
          {Math.round(midpoint(data.calories))}
        </span>
        <span className="ml-2 text-lg font-medium text-foreground/50">
          kcal
        </span>
        <p className="mt-1 text-xs text-foreground/45">
          Intervallo stimato: {Math.round(data.calories.min)}–
          {Math.round(data.calories.max)} kcal
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <MacroBar
          label="Proteine"
          min={data.protein.min}
          max={data.protein.max}
          scaleMax={scaleMax}
          colorClassName="bg-brand"
        />
        <MacroBar
          label="Carboidrati"
          min={data.carbs.min}
          max={data.carbs.max}
          scaleMax={scaleMax}
          colorClassName="bg-accent"
        />
        <MacroBar
          label="Grassi"
          min={data.fat.min}
          max={data.fat.max}
          scaleMax={scaleMax}
          colorClassName="bg-rust"
        />
      </div>
    </div>
  );
}
