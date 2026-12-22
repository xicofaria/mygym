import type { foodEntries, foodProducts } from "@/db/schema";
import {
  emptyProductDetails,
  entrySnapshotSchema,
  productSchema,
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

/** Validated product from its stored row; anything else in the row is dropped. */
export function storedProduct(row: ProductRow) {
  return productSchema.parse({
    ...row,
    nutrients: JSON.parse(row.nutrients),
    details: { ...emptyProductDetails, ...JSON.parse(row.details) },
  });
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
    snapshot: entrySnapshotSchema.parse(JSON.parse(row.snapshot)),
  };
}
