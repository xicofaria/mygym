"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  bodyMetrics,
  calorieGoals,
  mealPlans,
  nutritionProfiles,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { lisbonDateKey } from "@/lib/format";
import { goalInputSchema } from "@/lib/nutrition";
import { calculatePlan } from "@/lib/nutrition-plan";
import type { NutritionPlan, PlanRefusal } from "@/lib/nutrition-plan-types";
import {
  HEALTH_ANSWERS,
  changedMeasures,
  latestMeasures,
  planInputFor,
  profileOf,
  saveNutritionPlanSchema,
} from "@/lib/nutrition-profile-input";
import { getPlanMeasurements } from "@/lib/nutritionist-queries";
import { dateFromKey, dateKey } from "@/lib/workout-calendar";

export type SaveNutritionPlanResult =
  | { error: null }
  | { error: string; reason: "invalid" | "health_exclusion" | PlanRefusal }
  /** Nothing was saved: `plan` is what would be, for the person to accept. */
  | { error: string; reason: "plan_changed"; plan: NutritionPlan };

const healthSchema = z.object({
  form: z.object({ healthExclusion: z.enum(HEALTH_ANSWERS) }),
});

function refresh() {
  for (const path of [
    "/calories",
    "/calories/nutricionista",
    "/body",
    "/dashboard",
  ])
    revalidatePath(path);
}

/** Turns an accepted plan into the goal from today on; past days keep theirs. */
export async function saveNutritionPlan(
  input: unknown,
): Promise<SaveNutritionPlanResult> {
  const user = await requireUser();
  // Before the rest of the form: a "yes" ends here, whatever else is missing.
  if (healthSchema.safeParse(input).data?.form.healthExclusion === "yes")
    return {
      error:
        "Neste caso, o plano deve ser feito com um profissional de saúde. Nada foi guardado.",
      reason: "health_exclusion",
    };
  const parsed = saveNutritionPlanSchema.safeParse(input);
  if (!parsed.success)
    return { error: "Verifica os dados introduzidos.", reason: "invalid" };
  const { form, accepted } = parsed.data;
  const todayKey = lisbonDateKey();
  const result = calculatePlan(planInputFor(form, form, todayKey));
  if (!result.ok)
    return {
      error: "Não é possível fazer um plano com estes dados.",
      reason: result.reason,
    };
  const { plan } = result;
  if (plan.kcal !== accepted.kcal || plan.proteinG !== accepted.proteinG)
    return {
      error: "O plano mudou desde que o viste. Confirma os novos valores.",
      reason: "plan_changed",
      plan,
    };
  const energy = goalInputSchema.shape.kcal.parse(plan.kcal);
  const profile = { ...profileOf(form), updatedAt: new Date() };
  await db.transaction(async (tx) => {
    await tx
      .insert(nutritionProfiles)
      .values({ ...profile, userId: user.id })
      .onConflictDoUpdate({ target: nutritionProfiles.userId, set: profile });

    const rows = await getPlanMeasurements(user.id, tx);
    const measured = changedMeasures(form, latestMeasures(rows, todayKey));
    if (Object.keys(measured).length > 0) {
      const today = rows.find((row) => dateKey(row.date) === todayKey);
      // Only these columns: the day's other measures and notes stay as they are.
      if (today)
        await tx
          .update(bodyMetrics)
          .set(measured)
          .where(
            and(
              eq(bodyMetrics.id, today.id),
              eq(bodyMetrics.userId, user.id),
            ),
          );
      else
        await tx.insert(bodyMetrics).values({
          ...measured,
          userId: user.id,
          date: dateFromKey(todayKey),
        });
    }

    const current = await tx
      .select({ tolerance: calorieGoals.tolerance })
      .from(calorieGoals)
      .where(eq(calorieGoals.userId, user.id))
      .orderBy(desc(calorieGoals.effectiveFrom))
      .limit(1)
      .get();
    const goal = {
      // Without an earlier goal the column's own default applies.
      ...current,
      kcal: energy,
      proteinG: plan.proteinG,
      proteinPerKg: null,
    };
    await tx
      .insert(calorieGoals)
      .values({ ...goal, userId: user.id, effectiveFrom: todayKey })
      .onConflictDoUpdate({
        target: [calorieGoals.userId, calorieGoals.effectiveFrom],
        set: goal,
      });
  });
  refresh();
  return { error: null };
}

/** Forgets the profile, the allergies and the meals; goal and measurements stay. */
export async function deleteNutritionProfile(): Promise<{ error: null }> {
  const user = await requireUser();
  await db.transaction(async (tx) => {
    await tx.delete(mealPlans).where(eq(mealPlans.userId, user.id));
    await tx
      .delete(nutritionProfiles)
      .where(eq(nutritionProfiles.userId, user.id));
  });
  refresh();
  return { error: null };
}
