import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { selectableExercises } from "@/lib/exercise-access";
import { exercises } from "@/db/schema";
import { LoginRateLimiter } from "@/lib/login-rate-limit-core";
import { recognizeMachine } from "@/lib/machine-recognition";
import { readPhoto, RecognitionError } from "@/lib/vision-request";
import { hasSameOrigin } from "@/lib/request-origin";
import { availableAIConfig } from "@/lib/ai-config";
import { remainingHeader, reserveAIQuota } from "@/lib/ai-quota";
import { lisbonDateKey } from "@/lib/format";

export const runtime = "nodejs";
export const maxDuration = 150;
// Best effort per instance, like login. Configure a shared edge limit in production.
const limiter = new LoginRateLimiter({ maxAttempts: 10, windowMs: 60_000 });

export async function POST(request: Request) {
  let remaining: number | null = null;
  const json = (
    body: unknown,
    status = 200,
    extra: Record<string, string> = {},
  ) =>
    Response.json(body, {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...remainingHeader(remaining),
        ...extra,
      },
    });
  try {
    const user = await getCurrentUser();
    if (!user)
      return json({ error: "Inicia sessão para identificar a máquina." }, 401);
    // This paid endpoint accepts browser requests only from the same origin.
    if (!hasSameOrigin(request)) {
      return json({ error: "Pedido inválido. Reabre a aplicação." }, 403);
    }
    const config = availableAIConfig();
    if (!config)
      return json(
        {
          error:
            "A identificação por fotografia não está disponível. Escolhe o exercício na lista.",
        },
        503,
      );
    const { apiKey, provider, model, dailyLimit, maxPrice } = config;
    const attempt = limiter.consume(String(user.id));
    if (!attempt.allowed)
      return json(
        {
          error: "Demasiadas fotografias. Aguarda um minuto e tenta novamente.",
        },
        429,
        { "Retry-After": String(attempt.retryAfterSeconds) },
      );
    const photo = await readPhoto(request);
    const catalog = await db
      .select({
        id: exercises.id,
        name: exercises.name,
        muscleGroup: exercises.muscleGroup,
        aliases: exercises.aliases,
        equipment: exercises.equipment,
      })
      .from(exercises)
      .where(selectableExercises(user.id))
      .orderBy(exercises.name)
      .limit(501)
      .all();
    if (catalog.length > 500)
      return json(
        {
          error:
            "O catálogo é demasiado grande para esta análise. Escolhe na lista.",
        },
        503,
      );
    if (!catalog.length)
      return json({ error: "Adiciona primeiro exercícios ao catálogo." }, 400);
    const left = await reserveAIQuota(
      db,
      user.id,
      lisbonDateKey(),
      dailyLimit,
    );
    remaining = left ?? 0;
    if (left === null) {
      return json(
        {
          error:
            "Atingiste o limite diário de fotografias. Podes continuar a escolher na lista e voltar a analisar amanhã.",
        },
        429,
      );
    }
    return json(
      await recognizeMachine({
        photo,
        catalog,
        apiKey,
        provider,
        model,
        maxPrice,
        signal: request.signal,
      }),
    );
  } catch (error) {
    if (error instanceof RecognitionError)
      return json({ error: error.message }, error.status);
    return json(
      {
        error:
          "Não foi possível analisar a fotografia. Tenta novamente ou escolhe na lista.",
      },
      502,
    );
  }
}
