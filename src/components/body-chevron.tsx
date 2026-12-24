/** Points down; the caller turns it. */
export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-5 w-5 shrink-0 text-zinc-500 dark:text-zinc-400 ${className}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
