export default function Spinner({ label }: { label?: string }) {
  return (
    <div className="fade-up-in flex flex-col items-center justify-center gap-4 py-10">
      <div className="relative h-14 w-14">
        <div className="absolute inset-0 rounded-full bg-brand/10 soft-pulse" />
        <div
          className="absolute inset-1 animate-spin rounded-full border-4 border-brand/15 border-t-brand"
          role="status"
          aria-label="Caricamento in corso"
        />
        <div className="absolute inset-4 rounded-full bg-accent/60 soft-pulse" />
      </div>
      {label ? (
        <p className="text-sm font-medium text-foreground/60">{label}</p>
      ) : null}
    </div>
  );
}
