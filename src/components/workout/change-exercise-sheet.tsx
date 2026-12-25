"use client";

import { useRef } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import type { Measure } from "@/lib/exercise-measure";

export type ExerciseChange = {
  indices: number[];
  exerciseId: number;
  from: string;
  to: string;
  measure: Measure;
  /** The new exercise is logged in another form: the sets cannot move to it. */
  loses: boolean;
};

/** Sets already done are not moved to another exercise without asking. */
export function ChangeExerciseSheet({
  change,
  onAdd,
  onCorrect,
  onCancel,
}: {
  change: ExerciseChange | null;
  onAdd: () => void;
  onCorrect: () => void;
  onCancel: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <BottomSheet
      open={change != null}
      title="Trocar de exercício?"
      titleRef={titleRef}
      onRequestClose={() => {
        onCancel();
        return true;
      }}
    >
      {change && (
        <div className="flex flex-col gap-4 pb-4">
          <p className="text-sm">Já registaste {change.from} neste treino.</p>
          <div>
            <button type="button" className="btn-primary min-h-12 w-full" onClick={onAdd}>
              Juntar {change.to}
            </button>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              O que fizeste fica em {change.from}. {change.to} abre num bloco a seguir.
            </p>
          </div>
          <div>
            <button type="button" className="btn-ghost min-h-12 w-full" onClick={onCorrect}>
              Era {change.to}
            </button>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {change.loses
                ? `${change.to} regista-se de outra forma: o que escreveste em ${change.from} sai deste treino.`
                : `O que fizeste passa para ${change.to}.`}
            </p>
          </div>
          <button type="button" className="min-h-11 text-sm font-semibold" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
