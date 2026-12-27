import { eq } from "drizzle-orm";
import { db } from "@/db";
import { nutritionProfiles } from "@/db/schema";
import { availableAIConfig } from "@/lib/ai-config";
import { remainingHeader, reserveAIQuota } from "@/lib/ai-quota";
import { getCurrentUser } from "@/lib/auth";
import { lisbonDateKey } from "@/lib/format";
import { readJsonBody } from "@/lib/json-body";
import { LoginRateLimiter } from "@/lib/login-rate-limit-core";
import { canCompose } from "@/lib/meal-plan";
import { composeMeals } from "@/lib/meal-plan-ai";
import {
  MEAL_TARGET_ERRORS,
  foodPreferencesSchema,
} from "@/lib/meal-plan-input";
import { NUTRITIONIST_NAME } from "@/lib/nutritionist-contract";
import { getMealTarget } from "@/lib/nutritionist-queries";
import { hasSameOrigin } from "@/lib/request-origin";
import { RecognitionError } from "@/lib/vision-request";

export const runtime = "nodejs";
export const maxDuration = 150;
const limiter = new LoginRateLimiter({ maxAttempts: 10, windowMs: 60000 });
/** Every built-in food avoided at once still fits. */
const MAX_BODY_BYTES = 16_384;

/** Proposes a day of meals; keeping it is a separate decision of the person. */
export async function POST(request: Request) {
  let remaining: number | null = null;
  const json = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        ...remainingHeader(remaining),
      },
    });
  try {
    const user = await getCurrentUser();
    if (!user) return json({ error: "Inicia sessão." }, 401);
    if (!hasSameOrigin(request)) return json({ error: "Pedido inválido." }, 403);
    if (!limiter.consume(String(user.id)).allowed)
      return json({ error: "Aguarda um minuto." }, 429);
    const parsed = foodPreferencesSchema.safeParse(
      await readJsonBody(request, MAX_BODY_BYTES, "Pedido inválido."),
    );
    if (!parsed.success)
      return json(
        {
          error:
            "Diz primeiro se tens alergias ou intolerâncias, mesmo que não tenhas nenhuma.",
        },
        400,
      );
    const config = availableAIConfig();
    if (!config)
      return json(
        { error: `O ${NUTRITIONIST_NAME} não está disponível neste momento.` },
        503,
      );
    // The consent on screen names who receives the data, as with photographs.
    if (request.headers.get("x-ai-provider") !== config.provider)
      return json(
        {
          error:
            "O fornecedor de IA mudou. Recarrega a página para veres quem recebe os teus dados.",
        },
        409,
      );
    const preferences = parsed.data;
    // Kept even if the meals fail: the answer is right whatever the AI does.
    const profile = await db
      .update(nutritionProfiles)
      .set({ foodPreferences: JSON.stringify(preferences) })
      .where(eq(nutritionProfiles.userId, user.id))
      .returning({ objective: nutritionProfiles.objective })
      .get();
    if (!profile)
      return json(
        { error: `Define primeiro a tua meta para usares o ${NUTRITIONIST_NAME}.` },
        404,
      );
    const goal = await getMealTarget(user.id);
    if (!goal.ok) return json({ error: MEAL_TARGET_ERRORS[goal.reason] }, 422);
    // Known beforehand, so it must not cost a request.
    if (!canCompose(preferences, goal.target))
      return json(
        {
          error:
            "Com os alimentos que sobram não é possível fazer um plano para a tua meta. Fala com um nutricionista ou evita menos alimentos.",
        },
        422,
      );
    const left = await reserveAIQuota(
      db,
      user.id,
      lisbonDateKey(),
      config.dailyLimit,
    );
    remaining = left ?? 0;
    if (left === null)
      return json(
        { error: "Limite diário de IA atingido. Volta a tentar amanhã." },
        429,
      );
    return json(
      await composeMeals({
        preferences,
        target: goal.target,
        objective: profile.objective,
        provider: config.provider,
        apiKey: config.apiKey,
        model: config.model,
        maxPrice: config.maxPrice,
        signal: request.signal,
      }),
    );
  } catch (cause) {
    return cause instanceof RecognitionError
      ? json({ error: cause.message }, cause.status)
      : json(
          { error: "Não foi possível fazer o plano alimentar. Tenta novamente." },
          502,
        );
  }
}
