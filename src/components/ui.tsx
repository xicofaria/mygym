import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-4">
      {/* The title wraps beside a short action; it gives the actions their own
          line only when it would be left with less than 10rem. */}
      <div className="min-w-0 flex-[1_1_10rem]">
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        {subtitle && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>
        )}
      </div>
      {action && (
        // Buttons are 1rem taller than the title: centred on it by rising, so that
        // the title sits at the same height on pages without any.
        <div className="-mt-2 flex max-w-full flex-wrap gap-2 whitespace-nowrap *:min-h-11">
          {action}
        </div>
      )}
    </div>
  );
}

/**
 * One choice among a few views of the same data, the same everywhere: options
 * with `href` are links, those with `onSelect` are buttons.
 */
export function SegmentedPicker({
  label,
  options,
}: {
  label: string;
  options: readonly ({ key: string; label: string; selected: boolean } & (
    | { href: string; onSelect?: undefined }
    | { href?: undefined; onSelect: () => void }
  ))[];
}) {
  const Group = options[0]?.href === undefined ? "div" : "nav";
  return (
    <Group
      role={Group === "div" ? "group" : undefined}
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-xl bg-black/5 p-1 dark:bg-white/10"
    >
      {options.map((option) => {
        const className = `flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400 ${
          option.selected
            ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
            : "text-zinc-600 hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10"
        }`;
        return option.href === undefined ? (
          <button
            key={option.key}
            type="button"
            aria-pressed={option.selected}
            className={className}
            onClick={option.onSelect}
          >
            {option.label}
          </button>
        ) : (
          <Link
            key={option.key}
            href={option.href}
            scroll={false}
            aria-current={option.selected ? "page" : undefined}
            className={className}
          >
            {option.label}
          </Link>
        );
      })}
    </Group>
  );
}

export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub != null && (
        <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          {sub}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  href,
  cta,
}: {
  title: string;
  hint?: string;
  href?: string;
  cta?: string;
}) {
  return (
    <div className="card flex flex-col items-center gap-2 py-10 text-center">
      <p className="font-medium">{title}</p>
      {hint && (
        <p className="max-w-xs text-sm text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      )}
      {href && cta && (
        <Link href={href} className="btn-primary mt-2">
          {cta}
        </Link>
      )}
    </div>
  );
}
