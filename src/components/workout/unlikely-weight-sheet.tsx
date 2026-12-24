"use client";

import { useRef } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { fmtKg } from "@/lib/format";
import type { UnlikelyWeight } from "./unlikely-weight";

/** A typo here would block every record of the exercise from now on. */
export function UnlikelyWeightSheet({
  set,
  exerciseName,
  onCorrect,
  onConfirm,
}: {
  set: UnlikelyWeight | null;
  exerciseName?: string;
  onCorrect: () => void;
  onConfirm: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <BottomSheet
      open={set != null}
      title={set ? `${fmtKg(set.weight)}?` : ""}
      titleRef={titleRef}
      onRequestClose={() => {
        onCorrect();
        return true;
      }}
    >
      {set && (
        <div className="flex flex-col gap-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <p className="text-sm">
            O teu melhor em {exerciseName} é {fmtKg(set.best)}.
          </p>
          <button type="button" className="btn-primary min-h-12" onClick={onCorrect}>
            Corrigir
          </button>
          <button type="button" className="btn-ghost min-h-12" onClick={onConfirm}>
            Está certo
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
