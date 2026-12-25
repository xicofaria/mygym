import "server-only";
import { db } from "@/db";
import { availableAIConfig, type AIProvider } from "./ai-config";
import { remainingAIQuota } from "./ai-quota";
import { lisbonDateKey } from "./format";

/** What a page may know about AI before anything is sent. */
export type AIStatus = {
  provider: AIProvider;
  available: boolean;
  /** Of today, for this account, shared by machines and food. */
  remaining: number;
};

export async function getAIStatus(userId: number): Promise<AIStatus> {
  const config = availableAIConfig();
  if (!config) return { provider: "openai", available: false, remaining: 0 };
  return {
    provider: config.provider,
    available: true,
    remaining: await remainingAIQuota(
      db,
      userId,
      lisbonDateKey(),
      config.dailyLimit,
    ),
  };
}
