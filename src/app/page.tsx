"use client";

import { useState } from "react";
import Image from "next/image";
import PhotoPicker from "@/components/PhotoPicker";
import Spinner from "@/components/Spinner";
import ResultCard from "@/components/ResultCard";
import type { AnalyzeResponse, MealAnalysis } from "@/lib/types";

type Status = "idle" | "loading" | "success" | "error";

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Lettura file fallita"));
    reader.readAsDataURL(file);
  });
}

export default function Home() {
  const [status, setStatus] = useState<Status>("idle");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<MealAnalysis | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSelect(file: File) {
    setStatus("loading");
    setErrorMessage(null);
    setResult(null);

    try {
      const dataUrl = await fileToDataUrl(file);
      setPreviewUrl(dataUrl);

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl }),
      });

      const json = (await res.json()) as AnalyzeResponse;

      if (!res.ok || !json.ok) {
        const message =
          !json.ok && json.error
            ? json.error
            : "Errore durante l'analisi della foto. Riprova.";
        setErrorMessage(message);
        setStatus("error");
        return;
      }

      setResult(json.data);
      setStatus("success");
    } catch {
      setErrorMessage(
        "Impossibile contattare il server. Controlla la connessione e riprova.",
      );
      setStatus("error");
    }
  }

  function handleReset() {
    setStatus("idle");
    setPreviewUrl(null);
    setResult(null);
    setErrorMessage(null);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8 sm:py-12">
      <header className="fade-up-in mb-8 text-center">
        <h1 className="bg-gradient-to-br from-brand via-brand to-brand-dark bg-clip-text text-3xl font-bold tracking-tight text-transparent">
          MacroScanner
        </h1>
        <p className="mt-2 text-sm text-foreground/55">
          Scatta una foto del tuo pasto e scopri calorie e macronutrienti in
          pochi secondi.
        </p>
      </header>

      {previewUrl ? (
        <div className="fade-up-in mb-5 overflow-hidden rounded-2xl ring-1 ring-brand/15">
          <div className="relative aspect-[4/3] w-full bg-brand/5">
            <Image
              src={previewUrl}
              alt="Anteprima del pasto"
              fill
              unoptimized
              className="object-cover"
            />
          </div>
        </div>
      ) : null}

      {status === "loading" && <Spinner label="Analisi del pasto in corso…" />}

      {status === "error" && errorMessage ? (
        <div className="fade-up-in mb-5 rounded-xl border border-rust/25 bg-rust/10 px-4 py-3 text-sm text-rust">
          {errorMessage}
        </div>
      ) : null}

      {status === "success" && result ? (
        <div className="mb-5">
          <ResultCard data={result} photoDataUrl={previewUrl} />
        </div>
      ) : null}

      <div className="mt-auto flex flex-col gap-3 pt-4">
        {status === "success" || status === "error" ? (
          <button
            type="button"
            onClick={handleReset}
            className="w-full rounded-2xl border border-brand/25 bg-surface px-6 py-3 text-sm font-semibold text-brand transition-all duration-300 hover:bg-brand/5 active:scale-[0.98]"
          >
            Analizza un altro pasto
          </button>
        ) : (
          <PhotoPicker onSelect={handleSelect} disabled={status === "loading"} />
        )}

        <p className="flex justify-center gap-1.5 px-2 text-left text-[11px] leading-snug text-foreground/40">
          <span aria-hidden="true" className="shrink-0">
            ⓘ
          </span>
          <span>
            Le stime nutrizionali sono generate da un&apos;intelligenza
            artificiale e hanno scopo puramente indicativo: non sostituiscono
            un piano nutrizionale personalizzato redatto da un professionista.
          </span>
        </p>
      </div>
    </main>
  );
}
