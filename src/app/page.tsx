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
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          MacroScanner
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Scatta una foto del tuo pasto e scopri calorie e macronutrienti in
          pochi secondi.
        </p>
      </header>

      {previewUrl ? (
        <div className="mb-5 overflow-hidden rounded-2xl ring-1 ring-slate-200">
          <div className="relative aspect-[4/3] w-full bg-slate-100">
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
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      ) : null}

      {status === "success" && result ? (
        <div className="mb-5">
          <ResultCard data={result} />
        </div>
      ) : null}

      <div className="mt-auto flex flex-col gap-3 pt-4">
        {status === "success" || status === "error" ? (
          <button
            type="button"
            onClick={handleReset}
            className="w-full rounded-2xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition active:scale-[0.98]"
          >
            Analizza un altro pasto
          </button>
        ) : (
          <PhotoPicker onSelect={handleSelect} disabled={status === "loading"} />
        )}
      </div>
    </main>
  );
}
