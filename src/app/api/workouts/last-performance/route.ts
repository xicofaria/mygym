import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getLastPerformanceByExercise } from "@/lib/exercise-queries";
import { dateFromKey, isDateKey } from "@/lib/workout-calendar";

export const runtime = "nodejs";

const querySchema = z.object({
  before: z.string().refine(isDateKey),
  exclude: z.coerce.number().int().positive().optional(),
});

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

/**
 * "Last time" for another workout date. A Route Handler and not a Server
 * Action because the client runs actions one at a time: on a slow network,
 * saving the workout would wait for this.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Inicia sessão." }, 401);
  const parsed = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return json({ error: "Data inválida." }, 400);
  const { before, exclude } = parsed.data;
  return json({
    performance: await getLastPerformanceByExercise(user.id, {
      before: dateFromKey(before),
      excludeWorkoutId: exclude,
    }),
  });
}
