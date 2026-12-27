import type { foodEntries, foodProducts } from "@/db/schema";
import { findBaseFood } from "./base-foods";
import {
  emptyProductDetails,
  entrySnapshotSchema,
  productSchema,
  type EntrySnapshot,
  type FoodEntry,
} from "./nutrition";

type ProductRow = Pick<
  typeof foodProducts.$inferSelect,
  | "name"
  | "brand"
  | "unit"
  | "nutrients"
  | "details"
  | "source"
  | "sourceUrl"
  | "imageUrl"
>;

const LACTOSE_FREE = " sem lactose";

/**
 * A built-in food reads as it is called today, so that a name corrected in the list is
 * also corrected in what was already logged. One edited by the person has no `baseFood`.
 */
function withCurrentName<T extends Pick<EntrySnapshot, "name" | "details">>(food: T): T {
  const name = findBaseFood(food.details.baseFood ?? "")?.name;
  if (!name) return food;
  // Chosen when it was logged: the list only has the ordinary dairy.
  return food.name.endsWith(LACTOSE_FREE) ? food : { ...food, name };
}

/** Validated product from its stored row; anything else in the row is dropped. */
export function storedProduct(row: ProductRow) {
  return withCurrentName(
    productSchema.parse({
      ...row,
      nutrients: JSON.parse(row.nutrients),
      details: { ...emptyProductDetails, ...JSON.parse(row.details) },
    }),
  );
}

/**
 * One damaged row must not take the diary or the dashboard down with it. The
 * failed rows come back too, because leaving them out of a total has to be said.
 */
export function readableRows<Row extends { id: number }, T>(
  rows: readonly Row[],
  read: (row: Row) => T,
): { values: T[]; unreadable: Row[] } {
  const values: T[] = [];
  const unreadable: Row[] = [];
  for (const row of rows) {
    try {
      values.push(read(row));
    } catch {
      // Only the id: the row holds what the person ate.
      console.error(`Unreadable food row ${row.id}`);
      unreadable.push(row);
    }
  }
  return { values, unreadable };
}

export function storedEntry(
  row: Omit<typeof foodEntries.$inferSelect, "userId" | "submissionId">,
): FoodEntry {
  return {
    id: row.id,
    productId: row.productId,
    date: row.date,
    meal: row.meal,
    quantity: row.quantity,
    snapshot: withCurrentName(entrySnapshotSchema.parse(JSON.parse(row.snapshot))),
  };
}
