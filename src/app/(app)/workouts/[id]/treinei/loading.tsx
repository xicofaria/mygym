export default function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-live="polite">
      <span className="sr-only">A somar o teu treino…</span>
      <div className="skeleton h-112 rounded-3xl" />
      <div className="skeleton h-12 rounded-xl" />
    </div>
  );
}
