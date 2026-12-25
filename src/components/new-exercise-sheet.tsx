"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { ExerciseForm } from "./add-exercise";
import { BottomSheet } from "./bottom-sheet";

export function NewExerciseSheet({
  name,
  onClose,
  onCreated,
}: {
  /** What the name starts with; null keeps the sheet closed. */
  name: string | null;
  onClose: () => void;
  onCreated: ComponentProps<typeof ExerciseForm>["onDone"];
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dirty = useRef(false);
  const open = name != null;

  useEffect(() => {
    if (!open) return;
    dirty.current = false;
    titleRef.current?.focus();
  }, [open]);

  function requestClose() {
    if (dirty.current && !window.confirm("Sair e descartar o que escreveste?"))
      return false;
    onClose();
    return true;
  }

  return (
    <BottomSheet
      open={open}
      title="Novo exercício"
      titleRef={titleRef}
      onRequestClose={requestClose}
    >
      <ExerciseForm
        initialName={name ?? ""}
        onDone={onCreated}
        onCancel={requestClose}
        onDirtyChange={(value) => {
          dirty.current = value;
        }}
      />
    </BottomSheet>
  );
}
