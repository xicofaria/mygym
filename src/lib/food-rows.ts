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

export function storedEntry(
  row: Omit<typeof foodEntries.$inferSelect, "userId">,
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
