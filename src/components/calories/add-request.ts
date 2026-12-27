import { meals, type Meal } from "@/lib/nutrition";

/** Where the person goes back to once the food is in the diary, or given up. */
export const MEALS_HREF = "/calories/nutricionista/refeicoes";
/** The only accepted value: an address in the parameter could lead anywhere. */
const BACK_TO_MEALS = "refeicoes";

/** Opens the sheet of Calorias on a meal and comes back to the day of meals. */
export const addFoodHref = (meal: Meal) =>
  `/calories?${new URLSearchParams({ add: "1", meal, back: BACK_TO_MEALS })}`;

export function readAddRequest(params: URLSearchParams): {
  meal: Meal | null;
  returns: boolean;
} {
  return {
    meal: meals.find((meal) => meal === params.get("meal")) ?? null,
    returns: params.get("back") === BACK_TO_MEALS,
  };
}
