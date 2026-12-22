"use client";

import Link, { useLinkStatus } from "next/link";

function Label() {
  const { pending } = useLinkStatus();
  return pending ? "A carregar…" : "Mostrar mais treinos";
}

/** Replaces the entry: going back leaves the list instead of shrinking it. */
export function MoreLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      replace
      scroll={false}
      prefetch={false}
      className="btn-ghost min-h-12 w-full"
    >
      <Label />
    </Link>
  );
}
