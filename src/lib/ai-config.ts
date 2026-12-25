export type AIProvider = "openai" | "openrouter";
export function getAIConfig(
  env: Record<string, string | undefined> = process.env,
) {
  const provider = env.AI_PROVIDER?.trim() || "openai";
  if (provider !== "openai" && provider !== "openrouter")
    throw new Error("AI_PROVIDER inválido.");
  const apiKey =
    (provider === "openrouter"
      ? env.OPENROUTER_API_KEY
      : env.OPENAI_API_KEY
    )?.trim() || "";
  const model =
    (provider === "openrouter"
      ? env.OPENROUTER_VISION_MODEL
      : env.OPENAI_VISION_MODEL
    )?.trim() ||
    (provider === "openrouter"
      ? "deepseek/deepseek-v4.1-flash-1214"
      : "gpt-4.1-mini");
  const dailyLimit = Number(env.AI_DAILY_LIMIT ?? 20);
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 1000)
    throw new Error("AI_DAILY_LIMIT inválido.");
  return {
    provider: provider as AIProvider,
    apiKey,
    model,
    dailyLimit,
    maxPrice: parseMaxPrice(env),
  };
}

/**
 * Null when no analysis can be made: no key, or settings that would fail. The
 * screens only learn that it is unavailable, never what is missing.
 */
export function availableAIConfig(
  env: Record<string, string | undefined> = process.env,
) {
  try {
    const config = getAIConfig(env);
    return config.apiKey ? config : null;
  } catch {
    return null;
  }
}

export type MaxPrice = { prompt: number; completion: number };

/** USD per million tokens. The default model's cheapest endpoint costs
 * $0.02/$0.10; this cap keeps ~5-7 fallback endpoints and blocks the
 * $0.9/$3.65 ones. OpenRouter refuses the request instead of routing to a
 * pricier provider, so a half-set cap would silently leave one side open. */
const DEFAULT_MAX_PRICE: MaxPrice = { prompt: 0.07, completion: 0.3 };

function parseMaxPrice(env: Record<string, string | undefined>): MaxPrice {
  const prompt = env.OPENROUTER_MAX_PRICE_PROMPT?.trim();
  const completion = env.OPENROUTER_MAX_PRICE_COMPLETION?.trim();
  if (!prompt && !completion) return DEFAULT_MAX_PRICE;
  const cap = { prompt: Number(prompt), completion: Number(completion) };
  if (!prompt || !completion || ![cap.prompt, cap.completion].every((v) => Number.isFinite(v) && v > 0))
    throw new Error("OPENROUTER_MAX_PRICE inválido.");
  return cap;
}
