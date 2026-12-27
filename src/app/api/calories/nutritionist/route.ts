import { db } from "@/db";
import { availableAIConfig } from "@/lib/ai-config";
import { remainingHeader, reserveAIQuota } from "@/lib/ai-quota";
import { getCurrentUser } from "@/lib/auth";
import { lisbonDateKey } from "@/lib/format";
import { LoginRateLimiter } from "@/lib/login-rate-limit-core";
import {
  askNutritionist,
  hasDiary,
  readAdviceRequest,
} from "@/lib/nutritionist-advice";
import { ADVICE_DAYS, NUTRITIONIST_NAME } from "@/lib/nutritionist-contract";
import { getAdviceData } from "@/lib/nutritionist-queries";
import { explicitReferral, fixedAdvice } from "@/lib/nutritionist-referral";
import { hasSameOrigin } from "@/lib/request-origin";
import { RecognitionError } from "@/lib/vision-request";

export const runtime = "nodejs";
export const maxDuration = 150;
const limiter = new LoginRateLimiter({ maxAttempts: 10, windowMs: 60000 });

/** One question, one answer: nothing asked or answered is stored or logged. */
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
    const adviceRequest = await readAdviceRequest(request);
    // Before the rest: this answer must reach the person with the AI off, without
    // quota and without a plan, and what they wrote is never sent.
    const referral =
      adviceRequest.kind === "question"
        ? explicitReferral(adviceRequest.question)
        : null;
    if (referral) return json(fixedAdvice(referral));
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
    const data = await getAdviceData(user.id);
    if (!data)
      return json(
        { error: `Define primeiro a tua meta para usares o ${NUTRITIONIST_NAME}.` },
        404,
      );
    if (adviceRequest.kind === "review" && !hasDiary(data))
      return json(
        {
          error: `Ainda não há refeições nos últimos ${ADVICE_DAYS} dias para rever.`,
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
      await askNutritionist({
        data,
        request: adviceRequest,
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
          { error: "Não foi possível obter uma resposta. Tenta novamente." },
          502,
        );
  }
}
