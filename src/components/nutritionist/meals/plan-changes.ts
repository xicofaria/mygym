import { fmtUnit } from "@/lib/format";
import { foodNameFor, foodStep } from "@/lib/meal-plan";
import type {
  EatenMeals,
  FoodPreferences,
  MealPlan,
} from "@/lib/meal-plan-types";
import { meals } from "@/lib/nutrition";
import { inSentence, isSalty, joinList } from "./meal-text";

const verb = (one: string, more: string, names: readonly string[]) =>
  names.length ? [`${names.length === 1 ? one : more} ${joinList(names)}`] : [];

/**
 * What a proposal changes, one line each. `others` stands for the meals where
 * only a step or so moved to keep the goal, which nobody asked about.
 */
export function planChanges(
  before: MealPlan,
  after: MealPlan,
  preferences: FoodPreferences,
  eaten: EatenMeals,
): { lines: string[]; others: boolean } {
  const lines: string[] = [];
  const small: string[] = [];
  for (const meal of meals) {
    // What was planned for it is on no screen any more.
    if (eaten[meal]) continue;
    const [old, now] = [before, after].map(({ items }) =>
      items.filter((item) => item.meal === meal),
    );
    const slugs = [...new Set([...old, ...now].map(({ slug }) => slug))];
    const labels = slugs.map((slug) => inSentence(foodNameFor(slug, preferences)));
    const name = ({ slug }: { slug: string }) => labels[slugs.indexOf(slug)];
    const left = old.filter((item) => !now.some(({ slug }) => slug === item.slug));
    const arrived = now.filter((item) => !old.some(({ slug }) => slug === item.slug));
    const moved = now.flatMap((item) => {
      const from = old.find(({ slug }) => slug === item.slug)?.grams ?? item.grams;
      return from === item.grams ? [] : [{ ...item, from }];
    });
    const amounts = moved.map(
      (item) =>
        `${meal}: ${name(item)}, ${fmtUnit(item.from, "g")} → ${fmtUnit(item.grams, "g")}`,
    );
    const foods = [
      ...verb("sai", "saem", left.map(name)),
      ...verb(
        "entra",
        "entram",
        arrived.map((item) => `${name(item)} (${fmtUnit(item.grams, "g")})`),
      ),
    ];
    if (foods.length)
      lines.push(
        `${meal}: ${foods.join(", ")}`,
        ...arrived.flatMap((item) =>
          isSalty(item.slug) ? [`${meal}: ${name(item)} tem muito sal`] : [],
        ),
        ...amounts,
      );
    else if (
      moved.some(
        ({ slug, grams, from }) => Math.abs(grams - from) > foodStep(slug).step,
      )
    )
      lines.push(...amounts);
    else small.push(...amounts);
  }
  // A single step can be all that was asked for.
  return lines.length
    ? { lines, others: small.length > 0 }
    : { lines: small, others: false };
}
