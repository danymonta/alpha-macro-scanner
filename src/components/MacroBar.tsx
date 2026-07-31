"use client";

import { useEffect, useState } from "react";

interface MacroBarProps {
  label: string;
  min: number;
  max: number;
  /** Valore massimo usato per scalare tutte le barre sulla stessa base. */
  scaleMax: number;
  colorClassName: string;
}

export default function MacroBar({
  label,
  min,
  max,
  scaleMax,
  colorClassName,
}: MacroBarProps) {
  // Il segmento parte da larghezza 0 e "cresce" al mount: trigger via effect
  // così la transizione CSS ha qualcosa da animare.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const safeScaleMax = scaleMax > 0 ? scaleMax : 1;
  const leftPercent = grown
    ? Math.min(100, Math.max(0, (min / safeScaleMax) * 100))
    : 0;
  const widthPercent = grown
    ? Math.min(100 - leftPercent, Math.max(2, ((max - min) / safeScaleMax) * 100))
    : 0;

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-sm">
        <span className="font-medium text-foreground/80">{label}</span>
        <span className="text-foreground/50">
          {Math.round(min)}–{Math.round(max)} g
        </span>
      </div>
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-brand/10">
        <div
          className={`absolute inset-y-0 rounded-full ${colorClassName} transition-[left,width] duration-700 ease-out`}
          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
        />
      </div>
    </div>
  );
}
