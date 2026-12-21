import { z } from "zod";
import { MAX_GROUP_NAME_LENGTH, MAX_GROUPS_PER_DAY } from "./muscle-groups";

/**
 * Wire limits only; `normalizeGroupNames()` produces the stored form.
 * Kept out of `muscle-groups.ts`: client components import that module, and
 * zod would ship to the browser with it.
 */
export const groupNamesSchema = z
  .array(z.string().max(MAX_GROUP_NAME_LENGTH))
  .max(MAX_GROUPS_PER_DAY);
