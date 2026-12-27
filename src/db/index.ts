import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";
import { getDatabaseConfig } from "@/lib/env";

/**
 * Single libSQL/SQLite connection shared across the app.
 *
 * - Local dev: DATABASE_URL="file:./dev.db" (a plain SQLite file, no token).
 * - Production: DATABASE_URL="libsql://<db>.turso.io" plus DATABASE_AUTH_TOKEN.
 *
 * The same @libsql/client driver handles both, so no code changes between envs.
 */
const { url, authToken } = getDatabaseConfig();

// A local file is refused at once while another program uses it, without a wait.
const client = createClient(
  authToken ? { url, authToken } : { url, timeout: 5000 },
);

export const db = drizzle(client, { schema });
export { schema };
