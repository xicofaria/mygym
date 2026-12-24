"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

function Icon({ path }: { path: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {path}
    </svg>
  );
}

const items = [
  {
    href: "/dashboard",
    label: "Início",
    icon: <Icon path={<path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" />} />,
  },
  {
    href: "/workouts",
    label: "Treinos",
    icon: (
      <Icon
        path={
          <>
            <path d="M6.5 7.5v9M4 9v6M17.5 7.5v9M20 9v6" />
            <path d="M6.5 12h11" />
          </>
        }
      />
    ),
  },
  {
    href: "/exercises",
    label: "Exercícios",
    icon: (
      <Icon
        path={
          <>
            <path d="M4 19V5M4 19h16" />
            <path d="M8 19v-6M12 19V9M16 19v-4" />
          </>
        }
      />
    ),
  },
  {
    href: "/body",
    label: "Corpo",
    icon: (
      <Icon
        path={
          <>
            <circle cx="12" cy="6" r="2.4" />
            <path d="M12 8.5v7M12 15.5 8.5 21M12 15.5 15.5 21M7.5 11h9" />
          </>
        }
      />
    ),
  },
  {
    href: "/calories",
    label: "Calorias",
    icon: (
      <Icon
        path={
          <>
            <path d="M7 3v6m-3-6v6m6-6v6M4 9h6M7 9v12M17 3v18M17 3c4 3 4 8 0 8" />
          </>
        }
      />
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegação principal" className="@container fixed inset-x-0 bottom-0 z-20 border-t border-black/5 bg-background/90 backdrop-blur dark:border-white/10">
      <div className="mx-auto flex max-w-xl lg:max-w-4xl items-stretch justify-around pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        {items.map((it) => {
          const active =
            pathname === it.href || pathname.startsWith(it.href + "/");
          return (
            <Link
              key={it.href}
              href={it.href}
              // "page" only on the exact page; inside a section it is an ancestor.
              aria-current={pathname === it.href ? "page" : active ? "true" : undefined}
              className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {it.icon}
              {/* Only icons once the five names no longer fit, as with enlarged
                  text: the query is in rem, so it grows with the font. */}
              <span className="@max-[19rem]:sr-only">{it.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
