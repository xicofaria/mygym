import Link from "next/link";
import { Chevron } from "@/components/body-chevron";

/** One row on Início; the whole card takes the tap. */
export function HomeLink({
  href,
  title,
  value,
  text,
}: {
  href: string;
  title: string;
  value?: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className="card flex items-center gap-3 hover:bg-black/5 dark:hover:bg-white/5"
    >
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-semibold">{title}</span>{" "}
          {value && (
            <span className="text-sm font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
              {value}
            </span>
          )}
        </span>{" "}
        <span className="block text-sm break-words text-zinc-600 dark:text-zinc-400">
          {text}
        </span>
      </span>
      <Chevron className="-rotate-90" />
    </Link>
  );
}
