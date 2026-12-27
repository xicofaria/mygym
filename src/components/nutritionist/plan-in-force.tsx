import Link from "next/link";
import { fmtKcal, fmtKg, fmtShortDate } from "@/lib/format";
import type { DailyGoal } from "@/lib/nutrition";
import { energyMacros } from "@/lib/nutrition-plan";
import type {
  LatestMeasures,
  NutritionProfile,
} from "@/lib/nutrition-profile-input";
import { FactRow } from "./fact-row";
import { MacroGrid } from "./macro-grid";
import type { PlanNotice } from "./plan-notice";
import { ALREADY_UNDERWEIGHT, OBJECTIVE_TEXT, weightGoalText } from "./plan-text";
import { ScreenHeading } from "./screen-heading";

const registerWeight = (
  <Link href="/body" className="inline-block py-3 underline">
    Registar peso
  </Link>
);

export function PlanInForce({
  profile,
  measures,
  goal,
  notice,
  onRedo,
}: {
  profile: NutritionProfile;
  measures: LatestMeasures;
  /** The one in Calorias, also when it was changed there by hand. */
  goal: DailyGoal | null;
  notice: PlanNotice | null;
  onRedo: () => void;
}) {
  const weight = measures.weightKg;
  const target = fmtKg(profile.targetWeightKg);
  const macros =
    goal && goal.proteinG !== null
      ? { proteinG: goal.proteinG, ...energyMacros(goal.kcal, goal.proteinG) }
      : null;
  const notices: Record<PlanNotice, React.ReactNode> = {
    no_weight: <>Falta o teu peso. {registerWeight}</>,
    underweight: ALREADY_UNDERWEIGHT,
    reached: `Chegaste aos ${target}. Escolhe a próxima meta.`,
    old_weight: weight && (
      <>
        O teu último peso é de {fmtShortDate(weight.dateKey)}. {registerWeight}
      </>
    ),
  };
  return (
    <section className="card" aria-labelledby="current-goal">
      <ScreenHeading id="current-goal">A tua meta</ScreenHeading>
      {goal && (
        <>
          <p className="mt-1">
            <span className="stat-value">{fmtKcal(goal.kcal)}</span>{" "}
            <span className="text-sm text-zinc-500">por dia</span>
          </p>
          {/* A goal typed by hand can leave no room for carbohydrates. */}
          {macros && macros.carbsG >= 0 && (
            <div className="mt-3">
              <MacroGrid {...macros} />
            </div>
          )}
        </>
      )}
      <dl className="mt-3">
        <FactRow
          label={OBJECTIVE_TEXT[profile.objective].row}
          value={weightGoalText(
            profile.objective,
            weight?.value ?? null,
            profile.targetWeightKg,
          )}
        />
      </dl>
      {notice && (
        <p className="mb-2 rounded-xl bg-amber-500/15 p-3 text-sm font-medium">
          {notices[notice]}
        </p>
      )}
      <button type="button" className="btn-ghost w-full" onClick={onRedo}>
        Mudar a meta
      </button>
    </section>
  );
}
