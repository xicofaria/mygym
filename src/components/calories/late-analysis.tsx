/** The answer came while the person was typing: their values stay until they say so. */
export function LateAnalysis({
  onUse,
  onDismiss,
}: {
  onUse: () => void;
  onDismiss: () => void;
}) {
  return (
    <section
      aria-label="Valores da IA por aplicar"
      className="flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-sm dark:border-indigo-900 dark:bg-indigo-950/30"
    >
      <p role="status">
        A análise terminou enquanto escrevias. Mantivemos o que escreveste.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary min-h-11" onClick={onUse}>
          Usar valores da IA
        </button>
        <button type="button" className="btn-ghost min-h-11" onClick={onDismiss}>
          Manter os meus
        </button>
      </div>
    </section>
  );
}
