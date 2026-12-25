"use client";
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";

/**
 * Modal sheet on the native dialog, which already traps focus, makes the page
 * behind inert and gives focus back on closing. Every way out goes through
 * `onRequestClose`, which returns false to stay open over unsaved input.
 */
export function BottomSheet({
  open,
  title,
  titleRef,
  onRequestClose,
  tall = false,
  children,
}: {
  open: boolean;
  title: string;
  titleRef: RefObject<HTMLHeadingElement | null>;
  onRequestClose: () => boolean;
  /** For lists with a search: with fewer results the field must not move. */
  tall?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    // An inert page still scrolls behind the dialog.
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      dialog.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={tall ? "bottom-sheet bottom-sheet-tall" : "bottom-sheet"}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onRequestClose();
      }}
      onClose={() => {
        // Chrome closes on a second Escape or Android back even when `cancel`
        // was prevented; unsaved input still gets its question.
        if (open && !ref.current?.open && !onRequestClose())
          ref.current?.showModal();
      }}
      onClick={(event) => {
        // Only the backdrop: the content fills the dialog box.
        if (event.target === event.currentTarget) onRequestClose();
      }}
    >
      {open && (
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">
            <h2
              id={titleId}
              ref={titleRef}
              tabIndex={-1}
              className="min-w-0 text-lg font-semibold break-words outline-none"
            >
              {title}
            </h2>
            <button
              type="button"
              aria-label="Fechar"
              className="btn-ghost h-11 w-11 shrink-0 bg-transparent px-0 dark:bg-transparent"
              onClick={onRequestClose}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
            {children}
          </div>
        </div>
      )}
    </dialog>
  );
}
