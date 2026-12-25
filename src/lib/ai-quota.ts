import { and, eq, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { aiUsage } from "../db/schema";
import { AI_REMAINING_HEADER } from "./recognition-contract";

/**
 * Reserve before calling a provider; failures also consume a slot to bound cost.
 * Returns how many are left after this one, or null when there was none.
 */
export async function reserveAIQuota<TSchema extends Record<string, unknown>>(
  database: LibSQLDatabase<TSchema>,
  userId: number,
  day: string,
  limit: number,
): Promise<number | null> {
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    !Number.isInteger(userId) ||
    userId < 1 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day)
  ) {
    throw new Error("Quota inválida.");
  }
  const rows = await database
    .insert(aiUsage)
    .values({ userId, day, attempts: 1 })
    .onConflictDoUpdate({
      target: [aiUsage.userId, aiUsage.day],
      set: { attempts: sql`${aiUsage.attempts} + 1` },
      setWhere: sql`${aiUsage.attempts} < ${limit}`,
    })
    .returning({ attempts: aiUsage.attempts });
  return rows.length === 1 ? limit - rows[0].attempts : null;
}

/** Analyses the account can still make on that day. */
export async function remainingAIQuota<TSchema extends Record<string, unknown>>(
  database: LibSQLDatabase<TSchema>,
  userId: number,
  day: string,
  limit: number,
): Promise<number> {
  const row = await database
    .select({ attempts: aiUsage.attempts })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, day)))
    .get();
  // The limit may have been lowered below what was already spent.
  return Math.max(0, limit - (row?.attempts ?? 0));
}

/** `null` while nothing was spent: the count on screen is still right. */
export function remainingHeader(
  remaining: number | null,
): Record<string, string> {
  return remaining === null ? {} : { [AI_REMAINING_HEADER]: String(remaining) };
}
