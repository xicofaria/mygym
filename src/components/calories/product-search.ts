import { normalizeTextMatch } from "@/lib/text-match";

/** Accents are optional: "pao" finds "Pão". */
export function matchesProduct(
  product: { name: string; brand: string },
  query: string,
): boolean {
  return normalizeTextMatch(`${product.name} ${product.brand}`).includes(
    normalizeTextMatch(query),
  );
}
