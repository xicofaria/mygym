import { z } from "zod";
import {
  KJ_PER_KCAL,
  emptyProductDetails,
  foodStores,
  productSchema,
  type FoodProduct,
} from "./nutrition";
import { round } from "./format";
import { tokenSimilarity } from "./text-match";

const fields =
  "code,product_name,product_name_pt,brands,nutriments,image_front_small_url,product_quantity,product_quantity_unit,serving_quantity_unit,nutrition_data_per";
export type FoodCandidate = Omit<FoodProduct, "id" | "hasPhoto">;

export function parseOpenFoodProduct(
  value: unknown,
): FoodCandidate | null {
  const parsed = z
    .object({
      code: z.string().regex(/^\d{8,14}$/),
      // Absent fields come as null as often as they are left out.
      product_name: z.string().nullish(),
      product_name_pt: z.string().nullish(),
      brands: z.string().nullish(),
      nutriments: z.record(z.string(), z.unknown()),
      image_front_small_url: z.string().nullish(),
      product_quantity_unit: z.string().nullish(),
      product_quantity: z.number().nullish(),
      serving_quantity_unit: z.string().nullish(),
      nutrition_data_per: z.string().nullish(),
    })
    .safeParse(value);
  if (!parsed.success) return null;
  const p = parsed.data;
  // Contributors' unit conversions leave tails like 535.71428571429.
  const number = (key: string, digits = 2) =>
    typeof p.nutriments[key] === "number" && Number.isFinite(p.nutriments[key])
      ? round(p.nutriments[key] as number, digits)
      : null;
  const kj = number("energy-kj_100g");
  const energy = number("energy-kcal_100g") ?? (kj === null ? null : kj / KJ_PER_KCAL);
  if (energy === null) return null;
  // Exactly 0 kcal means that missing macros are zero, so 0.4 must not become 0.
  const kcal = round(energy, energy < 0.5 ? 2 : 0);
  // "100g" is what Open Food Facts stores by default, drinks included, so only
  // the other fields can tell that a product is measured by volume.
  const unit =
    p.nutrition_data_per === "100ml" ||
    (p.product_quantity_unit ?? p.serving_quantity_unit) === "ml"
      ? "ml"
      : "g";
  const result = productSchema.safeParse({
    name: (p.product_name_pt || p.product_name || "").slice(0, 120),
    brand: (p.brands ?? "").slice(0, 80),
    unit,
    nutrients: {
      kcal,
      protein: number("proteins_100g"),
      carbs: number("carbohydrates_100g"),
      fat: number("fat_100g"),
      saturated: number("saturated-fat_100g"),
      sugars: number("sugars_100g"),
      fiber: number("fiber_100g"),
      salt: number("salt_100g"),
    },
    source: "openfoodfacts",
    details: {
      ...emptyProductDetails,
      packageQuantity:
        p.product_quantity_unit === unit &&
        p.product_quantity &&
        p.product_quantity > 0 &&
        p.product_quantity <= 10000
          ? p.product_quantity
          : null,
    },
    sourceUrl: `https://world.openfoodfacts.org/product/${p.code}`,
    imageUrl: p.image_front_small_url?.startsWith(
      "https://images.openfoodfacts.org/",
    )
      ? p.image_front_small_url
      : "",
  });
  return result.success ? result.data : null;
}
/**
 * One row per barcode. The same package appears both as UPC-12 and as EAN-13
 * with a leading zero; different barcodes stay, since pack sizes differ.
 */
function uniqueByBarcode(products: FoodCandidate[]): FoodCandidate[] {
  const seen = new Set<string>();
  return products.filter(({ sourceUrl }) => {
    const code = sourceUrl.split("/").at(-1)!.replace(/^0+/, "");
    if (!code || seen.has(code)) return false;
    seen.add(code);
    return true;
  });
}

function parseProducts(list: unknown[]): FoodCandidate[] {
  return uniqueByBarcode(
    list.map(parseOpenFoodProduct).filter((product) => product !== null),
  );
}

export async function lookupFood({
  barcode,
  store,
  fetcher = fetch,
  timeoutMs = 12000,
}: {
  barcode?: string;
  store?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}) {
  let url: URL;
  if (barcode && /^\d{8,14}$/.test(barcode))
    url = new URL(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json`,
    );
  else if (foodStores.some(([id]) => id === store)) {
    url = new URL("https://world.openfoodfacts.org/api/v2/search");
    url.searchParams.set("stores_tags", store!);
    url.searchParams.set("countries_tags", "portugal");
    url.searchParams.set("page_size", "12");
  } else
    throw new Error("Indica um código de barras válido ou escolhe uma loja.");
  url.searchParams.set("fields", fields);
  const response = await fetcher(url, {
    headers: { "User-Agent": "MyGym/1.0 (https://github.com/xicofaria/mygym)" },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "error",
  });
  if (response.status === 404) return [];
  if (!response.ok)
    throw new Error(
      "O catálogo externo está indisponível. Podes adicionar manualmente.",
    );
  const body = await response.json();
  const list = barcode
    ? body.product
      ? [body.product]
      : []
    : Array.isArray(body.products)
      ? body.products.slice(0, 12)
      : [];
  return parseProducts(list);
}

export async function resolveFoodCandidates({
  identification,
  startedAt,
  budgetMs = 125_000,
  fetcher = fetch,
}: {
  identification: { barcode: string | null; name: string; brand: string };
  startedAt: number;
  budgetMs?: number;
  fetcher?: typeof fetch;
}): Promise<FoodCandidate[]> {
  const remainingMs = () => budgetMs - (Date.now() - startedAt);
  let candidates: FoodCandidate[] = [];
  if (identification.barcode && remainingMs() >= 3_000) {
    try {
      candidates = await lookupFood({
        barcode: identification.barcode,
        timeoutMs: Math.min(12_000, remainingMs()),
        fetcher,
      });
    } catch {
      candidates = [];
    }
  }
  if (!candidates.length && identification.name && remainingMs() >= 6_000) {
    const term = [identification.name, identification.brand]
      .filter(Boolean)
      .join(" ");
    const textBudget = Math.min(remainingMs(), 24_000);
    const attempts = textBudget >= 22_000 ? 2 : 1;
    try {
      candidates = rankFoodCandidates(
        identification,
        await searchFoodByText({
          term,
          attempts,
          timeoutMs:
            attempts === 2 ? 10_000 : Math.max(1_000, textBudget - 1_000),
          delayMs: attempts === 2 ? 2_000 : 0,
          fetcher,
        }),
      );
    } catch {
      candidates = [];
    }
  }
  return candidates;
}

export async function searchFoodByText({
  term,
  fetcher = fetch,
  attempts = 2,
  timeoutMs = 10000,
  delayMs = 2000,
}: {
  term: string;
  fetcher?: typeof fetch;
  attempts?: number;
  timeoutMs?: number;
  delayMs?: number;
}): Promise<FoodCandidate[]> {
  const value = term.trim().slice(0, 120);
  if (!value) return [];
  const url = new URL("https://world.openfoodfacts.org/cgi/search.pl");
  url.searchParams.set("search_terms", value);
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", "20");
  url.searchParams.set("fields", fields);
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetcher(url, {
        headers: { "User-Agent": "MyGym/1.0 (https://github.com/xicofaria/mygym)" },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
      });
      if (response.ok) {
        const body = await response.json();
        const list = Array.isArray(body?.products) ? body.products : [];
        return parseProducts(list);
      }
    } catch {
      // O catálogo externo é contexto opcional: indisponibilidade nunca falha a análise.
    }
    if (attempt < attempts - 1 && delayMs > 0)
      await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return [];
}

export function rankFoodCandidates(
  identification: { name: string; brand: string },
  products: FoodCandidate[],
  limit = 3,
): FoodCandidate[] {
  const identificationBrand = identification.brand || identification.name;
  return uniqueByBarcode(products)
    .map((product) => ({
      product,
      score:
        0.65 * tokenSimilarity(identification.name, product.name) +
        0.35 *
          tokenSimilarity(
            identificationBrand,
            product.brand || identification.name,
          ),
    }))
    .filter(({ score }) => score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ product }) => product);
}
