import {
  FOOD_RESTRICTIONS,
  type FoodPreferences,
  type FoodRestriction,
  type TrainingTime,
} from "@/lib/meal-plan-types";

export type AnswersDraft = {
  /** Null until answered: having no allergies has to be said. */
  hasAllergies: boolean | null;
  /** Kept behind «Nenhuma», in case it was a slip. */
  ticked: FoodRestriction[];
  avoid: string[];
  /** Typed in the search and not chosen yet. */
  search: string;
  /** Empty while it is not answered, which stops nothing. */
  training: TrainingTime | "";
};

export function answersFrom(preferences: FoodPreferences | null): AnswersDraft {
  return {
    hasAllergies: preferences && preferences.restrictions.length > 0,
    ticked: preferences?.restrictions ?? [],
    avoid: preferences?.avoid ?? [],
    search: "",
    training: preferences?.training ?? "",
  };
}

export type RefusedAnswers = {
  ok: false;
  field: "restrictions" | "search";
  error: string;
};
export type Answers =
  | { ok: true; preferences: FoodPreferences }
  | RefusedAnswers;

export function readAnswers({
  hasAllergies,
  ticked,
  avoid,
  search,
  training,
}: AnswersDraft): Answers {
  const refuse = (field: RefusedAnswers["field"], error: string): Answers => ({
    ok: false,
    field,
    error,
  });
  if (hasAllergies === null) return refuse("restrictions", "Escolhe uma opção.");
  // First: what was typed may be the food that is missing below.
  if (search.trim())
    return refuse("search", "Escolhe o alimento na lista ou apaga o texto.");
  if (hasAllergies && ticked.length === 0 && avoid.length === 0)
    return refuse("restrictions", "Escolhe pelo menos uma, ou «Nenhuma».");
  return {
    ok: true,
    preferences: {
      restrictions: hasAllergies
        ? FOOD_RESTRICTIONS.filter((key) => ticked.includes(key))
        : [],
      avoid,
      ...(training && { training }),
    },
  };
}

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value) => b.includes(value));

/** Whether leaving would lose something. */
export function answersChanged(
  draft: AnswersDraft,
  saved: FoodPreferences | null,
): boolean {
  const before = answersFrom(saved);
  return (
    draft.hasAllergies !== before.hasAllergies ||
    draft.search.trim() !== "" ||
    draft.training !== before.training ||
    !sameSet(draft.avoid, before.avoid) ||
    (draft.hasAllergies === true && !sameSet(draft.ticked, before.ticked))
  );
}
