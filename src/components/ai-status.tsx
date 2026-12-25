"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { AIStatus } from "@/lib/ai-queries";
import { plural } from "@/lib/format";

/**
 * With more than this left the number changes nothing the person does, and it
 * would be one more line on every card. Five still covers a meal or a workout.
 */
const FEW_LEFT = 5;

const AIStatusContext = createContext<{
  available: boolean;
  remaining: number;
  /** Null when the outcome is unknown and one was most likely spent. */
  onSpent: (remaining: number | null) => void;
}>({ available: false, remaining: 0, onSpent: () => {} });

export const useAIStatus = () => useContext(AIStatusContext);

/** Shares the count of the page with every AI card in it, and keeps it current. */
export function AIStatusProvider({
  status,
  children,
}: {
  status: AIStatus;
  children: ReactNode;
}) {
  // Tied to the status it came after: a refresh of the page brings a newer one.
  const [spent, setSpent] = useState({ status, remaining: status.remaining });
  const current = spent.status === status ? spent.remaining : status.remaining;
  return (
    <AIStatusContext
      value={{
        available: status.available,
        remaining: current,
        onSpent: (remaining) =>
          setSpent({ status, remaining: remaining ?? Math.max(0, current - 1) }),
      }}
    >
      {children}
    </AIStatusContext>
  );
}

/** Says how many analyses are left, only once they are few. */
export function AIRemaining() {
  const { available, remaining } = useAIStatus();
  if (!available || remaining > FEW_LEFT) return null;
  return (
    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
      {remaining === 0
        ? "Já usaste as análises por IA de hoje, para máquinas e alimentos. Amanhã há mais."
        : `${remaining === 1 ? "Resta" : "Restam"} ${plural(remaining, "análise", "análises")} por IA hoje, para máquinas e alimentos.`}
    </p>
  );
}
