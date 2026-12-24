"use client";

import { useRef } from "react";
import { BottomSheet } from "@/components/bottom-sheet";

export type QuestionText = {
  title: string;
  text?: string;
  /** The first one stands out. */
  options: [string, string];
};

/** One question with two answers. Closing it is giving none. */
export function QuestionSheet({
  question,
  onAnswer,
  onClose,
}: {
  question: QuestionText | null;
  onAnswer: (option: 0 | 1) => void;
  onClose: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <BottomSheet
      open={question != null}
      title={question?.title ?? ""}
      titleRef={titleRef}
      onRequestClose={() => {
        onClose();
        return true;
      }}
    >
      {question && (
        <div className="flex flex-col gap-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {question.text && <p className="text-sm">{question.text}</p>}
          <button type="button" className="btn-primary min-h-12" onClick={() => onAnswer(0)}>
            {question.options[0]}
          </button>
          <button type="button" className="btn-ghost min-h-12" onClick={() => onAnswer(1)}>
            {question.options[1]}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
