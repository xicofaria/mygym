import { fmtUnit } from "@/lib/format";
import { nutrientLabels } from "@/lib/nutrition";

export function MacroGrid({
  proteinG,
  carbsG,
  fatG,
}: {
  proteinG: number;
  carbsG: number;
  fatG: number;
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(5rem,100%),1fr))] gap-3">
      {(
        [
          ["protein", proteinG],
          ["carbs", carbsG],
          ["fat", fatG],
        ] as const
      ).map(([key, grams]) => (
        <div key={key}>
          <p className="text-xs text-zinc-500">{nutrientLabels[key]}</p>
          <p className="font-semibold">{fmtUnit(grams, "g", 0)}</p>
        </div>
      ))}
    </div>
  );
}
