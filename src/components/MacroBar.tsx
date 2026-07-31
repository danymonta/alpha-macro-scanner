interface MacroBarProps {
  label: string;
  grams: number;
  maxGrams: number;
  colorClassName: string;
}

export default function MacroBar({
  label,
  grams,
  maxGrams,
  colorClassName,
}: MacroBarProps) {
  const widthPercent =
    maxGrams > 0 ? Math.min(100, Math.round((grams / maxGrams) * 100)) : 0;

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-500">{Math.round(grams)} g</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${colorClassName} transition-all duration-500`}
          style={{ width: `${widthPercent}%` }}
        />
      </div>
    </div>
  );
}
