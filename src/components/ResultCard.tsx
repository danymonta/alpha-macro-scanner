"use client";

import { useRef, useState } from "react";
import { toBlob } from "html-to-image";
import type { MealAnalysis } from "@/lib/types";
import MacroBar from "./MacroBar";

function midpoint(range: { min: number; max: number }): number {
  return (range.min + range.max) / 2;
}

async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], filename, { type: blob.type || "image/jpeg" });
}

interface ResultCardProps {
  data: MealAnalysis;
  /** Data URL della foto originale del pasto, se disponibile, da includere nella condivisione. */
  photoDataUrl?: string | null;
}

export default function ResultCard({ data, photoDataUrl }: ResultCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);

  const scaleMax = Math.max(
    data.protein.max,
    data.carbs.max,
    data.fat.max,
    1,
  );

  async function handleShare() {
    if (!cardRef.current || sharing) return;
    setSharing(true);
    setShareError(false);

    try {
      const surface = getComputedStyle(document.body)
        .getPropertyValue("--surface")
        .trim();
      const resultBlob = await toBlob(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: surface || "#ffffff",
      });
      if (!resultBlob) throw new Error("Generazione immagine fallita");

      const resultFile = new File(
        [resultBlob],
        "macroscanner-risultato.png",
        { type: "image/png" },
      );
      const files = [resultFile];
      if (photoDataUrl) {
        files.unshift(await dataUrlToFile(photoDataUrl, "pasto.jpg"));
      }

      const shareData: ShareData = {
        title: "MacroScanner",
        text: `${data.dishName} — circa ${Math.round(midpoint(data.calories))} kcal (stima AI)`,
        files,
      };

      const canShareFiles =
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare(shareData);

      if (canShareFiles) {
        await navigator.share(shareData);
      } else if (typeof navigator.share === "function") {
        // Alcuni browser supportano la condivisione solo di testo, non di file.
        await navigator.share({ title: shareData.title, text: shareData.text });
      } else {
        // Nessun supporto per la Web Share API (tipicamente desktop):
        // scarica l'immagine così l'utente può condividerla manualmente.
        const url = URL.createObjectURL(resultBlob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "macroscanner-risultato.png";
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      // L'utente che chiude il pannello di condivisione non è un errore.
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      console.error("Condivisione del risultato fallita:", err);
      setShareError(true);
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className="pop-in w-full">
      <div
        ref={cardRef}
        className="relative overflow-hidden rounded-2xl bg-surface p-6 shadow-xl shadow-brand/10 ring-1 ring-brand/10"
      >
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

      <button
        type="button"
        onClick={handleShare}
        disabled={sharing}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-brand/20 bg-surface px-4 py-3 text-sm font-semibold text-brand transition-all duration-300 hover:bg-brand/5 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
      >
        {sharing ? (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-brand/25 border-t-brand"
          />
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="h-4 w-4 shrink-0"
            aria-hidden="true"
          >
            <path d="M18 16.08a3 3 0 0 0-2.11.86l-6.6-3.85a3.07 3.07 0 0 0 0-1.98l6.6-3.85a3 3 0 1 0-.89-2.14l-6.6 3.85a3 3 0 1 0 0 4.26l6.6 3.85a3 3 0 1 0 2.99-2.99Z" />
          </svg>
        )}
        {sharing ? "Preparazione…" : "Condividi risultato"}
      </button>
      {shareError ? (
        <p className="mt-2 text-center text-xs text-rust">
          Condivisione non riuscita. Riprova.
        </p>
      ) : null}
    </div>
  );
}
