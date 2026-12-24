import { isFinished, type groupRows, type WorkoutRow } from "./set-rows";

type Block = ReturnType<typeof groupRows>[number];

/**
 * Position of the exercise the person is on: the last one used or else the
 * first with something to do. -1 when all is done and none was used, as when a
 * workout opens to be corrected. Only the others fold when finished: folding
 * under the finger would hide "+ Adicionar série" right after a set.
 */
export function blockInUse(
  blocks: readonly Block[],
  rows: readonly (WorkoutRow & { id: number })[],
  used: readonly number[],
): number {
  if (blocks.length === 1) return 0;
  const last = blocks.findIndex(({ indices }) =>
    indices.some((index) => used.includes(rows[index].id)),
  );
  return last >= 0
    ? last
    : blocks.findIndex(({ indices }) =>
        indices.some((index) => !isFinished(rows[index])),
      );
}
