import { plural } from "@/lib/format";

/** A total that leaves something out has to say so. */
export function UnreadableEntries({ count }: { count: number }) {
  if (!count) return null;
  return (
    <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
      {plural(count, "registo danificado", "registos danificados")} fora dos
      totais.
    </p>
  );
}
