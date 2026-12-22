import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { BottomNav } from "@/components/bottom-nav";
import { DraftOwner } from "@/components/draft-owner";
import { Toaster } from "@/components/toaster";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const me = await requireUser();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col lg:has-data-wide:max-w-4xl">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-black/5 bg-background/80 px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 backdrop-blur dark:border-white/10">
        <span className="text-lg font-bold tracking-tight">Gym Tracker</span>
          <Link
            href="/conta"
            aria-label="A tua conta"
            className="btn-ghost h-11 w-11 rounded-lg px-0"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20a7 7 0 0 1 14 0" />
            </svg>
          </Link>
      </header>

      <main className="flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-4">{children}</main>

      <BottomNav />
      <Toaster />
      <DraftOwner userId={me.id} />
    </div>
  );
}
