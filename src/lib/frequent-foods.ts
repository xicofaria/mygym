import {
  applyDiaryPortion,
  portionQuantity,
  productSchema,
  scaleNutrition,
  servingQuantity,
  type EntrySnapshot,
  type FoodEntry,
} from "./nutrition";

type Consumed = { snapshot: EntrySnapshot; quantity: number };

/**
 * What logging a past entry again records. A product still in the catalogue
 * brings its current nutrition, so that correcting a label also corrects the
 * shortcut; an archived one keeps the values it was consumed with. The way it
 * was counted, and the unit weight reviewed back then, are kept. When that count
 * no longer fits (60 servings of a serving that now weighs 200 g pass the limit),
 * the entry is repeated exactly as it was.
 */
export function repeatEntry(
  entry: Consumed,
  current: Omit<EntrySnapshot, "portion"> | null,
): Consumed {
  const { snapshot, quantity } = entry;
  // Grams and millilitres are never interchangeable.
  if (!current || current.unit !== snapshot.unit)
    return { snapshot, quantity };
  const product = productSchema.parse(current);
  const { portion, details } = snapshot;
  const asWeight = { snapshot: product, quantity };
  if (!portion) return asWeight;
  if (portion.mode === "serving") {
    if (servingQuantity(product.details) === null) return asWeight;
    return Number.isFinite(
      portionQuantity(portion.amount, "serving", product.details),
    )
      ? applyDiaryPortion(product, quantity, {
          mode: "serving",
          amount: portion.amount,
        })
      : { snapshot, quantity };
  }
  const [unitQuantity, estimated] =
    portion.mode === "pieces"
      ? [details.pieceQuantity, details.pieceEstimated]
      : [details.packageQuantity, details.packageEstimated];
  return unitQuantity === null
    ? asWeight
    : applyDiaryPortion(product, quantity, {
        mode: portion.mode,
        amount: portion.amount,
        unitQuantity,
        estimated,
      });
}

export type FrequentFood = Consumed & { entryId: number; kcal: number };

const HALF_LIFE_DAYS = 14;
const DAY_MS = 86_400_000;

/**
 * Foods to offer for one-tap logging: one per product, count and quantity,
 * those eaten often and lately first. Each use weighs half after two weeks, so
 * an abandoned habit gives way without a cut-off date.
 */
export function frequentFoods(
  /** Newest first: the latest entry of a group is the one repeated. */
  entries: readonly FoodEntry[],
  products: readonly (Omit<EntrySnapshot, "portion"> & { id: number })[],
  todayKey: string,
  limit = 6,
): FrequentFood[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  const groups = new Map<string, { food: FrequentFood; score: number }>();
  for (const entry of entries) {
    if (entry.productId === null) continue;
    const consumed = repeatEntry(entry, byId.get(entry.productId) ?? null);
    const { portion } = consumed.snapshot;
    const key = [
      entry.productId,
      portion?.mode,
      portion?.amount,
      consumed.quantity,
    ].join("|");
    const age = Math.max(
      0,
      (Date.parse(todayKey) - Date.parse(entry.date)) / DAY_MS,
    );
    const use = 0.5 ** (age / HALF_LIFE_DAYS);
    const group = groups.get(key);
    if (group) group.score += use;
    else
      groups.set(key, {
        score: use,
        food: {
          ...consumed,
          entryId: entry.id,
          kcal: scaleNutrition(consumed.snapshot.nutrients, consumed.quantity)
            .kcal,
        },
      });
  }
  // Stable sort: with equal scores the most recent stays first.
  return [...groups.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ food }) => food);
}
