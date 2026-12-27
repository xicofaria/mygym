import type { LatestMeasures } from "@/lib/nutrition-profile-input";

/**
 * The one optional reading of body composition the form asks for. Everything
 * that depends on which one it is lives here, so that changing it is one edit.
 */
export const MEASURE = {
  key: "bodyFatPct",
  name: "gordura corporal",
  label: "Gordura corporal (%)",
  explain:
    "É a parte do teu peso que é gordura. Muitas balanças de ginásio mostram-na.",
} as const satisfies { key: keyof LatestMeasures } & Record<string, string>;
