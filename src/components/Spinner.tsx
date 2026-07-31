export default function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10">
      <div
        className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-500"
        role="status"
        aria-label="Caricamento in corso"
      />
      {label ? <p className="text-sm text-slate-500">{label}</p> : null}
    </div>
  );
}
