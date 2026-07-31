"use client";

import { useRef, useState } from "react";

interface PhotoPickerProps {
  onSelect: (file: File) => void;
  disabled?: boolean;
}

export default function PhotoPicker({ onSelect, disabled }: PhotoPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  // Conta gli enter/leave annidati sui figli del dropzone, altrimenti il
  // drag-leave di un figlio interno farebbe sparire l'evidenziazione mentre
  // il file è ancora trascinato sopra il contenitore.
  const dragDepth = useRef(0);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Permette di riselezionare la stessa foto una seconda volta.
    e.target.value = "";
    if (file) onSelect(file);
  }

  function handleDragEnter(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (disabled) return;
    dragDepth.current += 1;
    if (e.dataTransfer.types.includes("Files")) {
      setIsDraggingOver(true);
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    // Necessario per permettere il drop: i browser lo bloccano di default.
    e.preventDefault();
    if (e.dataTransfer.types.includes("Files")) {
      e.dataTransfer.dropEffect = "copy";
    }
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDraggingOver(false);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragDepth.current = 0;
    setIsDraggingOver(false);
    if (disabled) return;

    const file = Array.from(e.dataTransfer.files).find((f) =>
      f.type.startsWith("image/"),
    );
    if (file) onSelect(file);
  }

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`w-full rounded-2xl border-2 border-dashed p-2 transition-colors duration-200 ${
        isDraggingOver ? "border-brand bg-brand/5" : "border-transparent"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleChange}
        disabled={disabled}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-br from-brand to-brand-dark px-6 py-5 text-lg font-semibold text-white shadow-lg shadow-brand/30 transition-all duration-300 hover:shadow-xl hover:shadow-brand/40 active:scale-[0.97] disabled:cursor-not-allowed disabled:from-neutral-300 disabled:to-neutral-400 disabled:shadow-none"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
        />
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-6 w-6 shrink-0"
          aria-hidden="true"
        >
          <path d="M9 3a1 1 0 0 0-.8.4L7.05 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.05l-1.15-1.6A1 1 0 0 0 15 3H9Zm3 5.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
        </svg>
        <span className="relative">Scatta o carica una foto</span>
      </button>
      <p className="mt-2 text-center text-xs text-foreground/40">
        oppure trascina qui l&apos;immagine del pasto
      </p>
    </div>
  );
}
