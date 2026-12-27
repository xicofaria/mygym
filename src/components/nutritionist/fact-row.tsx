export function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-t border-black/5 py-2 text-sm dark:border-white/10">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
