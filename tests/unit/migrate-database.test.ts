import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient, type Client, type InStatement } from "@libsql/client";
import { readMigrationFiles } from "drizzle-orm/migrator";
import test from "node:test";
import { migrateDatabase } from "../../scripts/migrate-database";

const REPOSITORY_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const MIGRATIONS_FOLDER = join(REPOSITORY_ROOT, "drizzle");
const MIGRATION_COUNT = readMigrationFiles({
  migrationsFolder: MIGRATIONS_FOLDER,
}).length;
const PRE_PR10_SCHEMA_FIXTURE = join(
  REPOSITORY_ROOT,
  "tests/fixtures/pre-pr10-production-schema.sql",
);

async function withTemporaryDatabase(
  run: (database: { url: string; path: string }) => Promise<void>,
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "gym-migrations-"));
  const path = join(directory, "test.db");

  try {
    await run({ url: pathToFileURL(path).href, path });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function migrationStatements(index: number): string[] {
  const migrations = readMigrationFiles({
    migrationsFolder: MIGRATIONS_FOLDER,
  });
  const migration = migrations[index];
  assert.ok(migration, `A migração ${index} devia existir.`);
  return migration.sql.map((statement) => statement.trim()).filter(Boolean);
}

async function insertLegacyData(
  client: Client,
  includePlannedWorkoutGroup: boolean,
): Promise<void> {
  const statements: InStatement[] = [
    {
      sql: `
          INSERT INTO users (id, email, name, password_hash, created_at)
          VALUES (?, ?, ?, ?, ?)
        `,
      args: [1, "legacy@example.test", "Legacy", "hash", 1_700_000_000],
    },
    {
      sql: `
          INSERT INTO workout_templates (id, user_id, name, created_at)
          VALUES (?, ?, ?, ?)
        `,
      args: [10, 1, "Treino legado", 1_700_000_001],
    },
    {
      sql: `
          INSERT INTO workouts (id, user_id, date, notes, created_at)
          VALUES (?, ?, ?, ?, ?)
        `,
      args: [100, 1, 1_700_100_000, "Sessão inequívoca", 1_700_100_100],
    },
    {
      sql: `
          INSERT INTO workouts (id, user_id, date, notes, created_at)
          VALUES (?, ?, ?, ?, ?)
        `,
      args: [101, 1, 1_700_200_000, "Sessão ambígua A", 1_700_200_100],
    },
    {
      sql: `
          INSERT INTO workouts (id, user_id, date, notes, created_at)
          VALUES (?, ?, ?, ?, ?)
        `,
      args: [102, 1, 1_700_200_000, "Sessão ambígua B", 1_700_200_200],
    },
    {
      sql: `
          INSERT INTO planned_workouts
            (id, user_id, date, template_id, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      args: [200, 1, 1_700_100_000, 10, "Plano inequívoco", 1_700_100_010],
    },
    {
      sql: `
          INSERT INTO planned_workouts
            (id, user_id, date, template_id, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      args: [201, 1, 1_700_200_000, 10, "Plano ambíguo A", 1_700_200_010],
    },
    {
      sql: `
          INSERT INTO planned_workouts
            (id, user_id, date, template_id, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      args: [202, 1, 1_700_200_000, 10, "Plano ambíguo B", 1_700_200_020],
    },
    {
      sql: `
          INSERT INTO planned_workouts
            (id, user_id, date, template_id, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      args: [999, 1, 1_700_900_000, 10, "Plano já apagado", 1_700_900_010],
    },
    {
      sql: "DELETE FROM planned_workouts WHERE id = ?",
      args: [999],
    },
  ];
  if (includePlannedWorkoutGroup) {
    statements.push({
      sql: `
          INSERT INTO planned_workout_groups
            (id, planned_workout_id, name, position)
          VALUES (?, ?, ?, ?)
        `,
      args: [300, 200, "Peito", 0],
    });
  }
  await client.batch(statements, "write");
}

async function createLegacyDatabase(client: Client): Promise<void> {
  await client.migrate(migrationStatements(0));
  await insertLegacyData(client, true);
}

async function createDeployedPreBaselineDatabase(
  client: Client,
): Promise<void> {
  const sql = await readFile(PRE_PR10_SCHEMA_FIXTURE, "utf8");
  await client.migrate(
    sql
      .split("--> statement-breakpoint")
      .map((statement) => statement.trim())
      .filter(Boolean),
  );
  await insertLegacyData(client, false);
}

async function createCurrentDatabaseWithoutLedger(
  client: Client,
): Promise<void> {
  const migrations = readMigrationFiles({
    migrationsFolder: MIGRATIONS_FOLDER,
  });
  for (const migration of migrations) {
    await client.migrate(
      migration.sql.map((statement) => statement.trim()).filter(Boolean),
    );
  }
}

async function readLedger(client: Client) {
  return client.execute(
    "SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at, rowid",
  );
}

test("onboarding migration preserves existing accounts and permits explicit new-account opt-in", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const client = createClient({ url });
    try {
      for (let index = 0; index <= 8; index++) await client.migrate(migrationStatements(index));
      await client.execute("INSERT INTO users (id, email, name, password_hash) VALUES (1, 'existing@example.test', 'Existing', 'hash')");
      await migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER });
      const existing = (await client.execute("SELECT name, onboarding_completed FROM users WHERE id = 1")).rows[0];
      assert.equal(existing.name, "Existing");
      assert.equal(Number(existing.onboarding_completed), 1);
      await client.execute("INSERT INTO users (id, email, name, password_hash, onboarding_completed) VALUES (2, 'new@example.test', 'New', 'hash', 0)");
      assert.equal(Number((await client.execute("SELECT onboarding_completed FROM users WHERE id = 2")).rows[0].onboarding_completed), 0);
    } finally {
      client.close();
    }
  });
});

test("nutrition portions migration preserves pre-0004 products and snapshots", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const client = createClient({ url });
    try {
      for (let index = 0; index <= 3; index++)
        await client.migrate(migrationStatements(index));
      await client.execute(
        "INSERT INTO users (id, email, name, password_hash) VALUES (1, 'nutrition@example.test', 'Test', 'hash')",
      );
      await client.execute(
        "INSERT INTO food_products (id, user_id, name, nutrients) VALUES (1, 1, 'Legacy food', '{\"kcal\":600}')",
      );
      await client.execute(
        "INSERT INTO food_entries (id, user_id, product_id, date, meal, quantity, snapshot) VALUES (1, 1, 1, '2026-09-05', 'Lanches', 24.5, '{\"legacy\":true}')",
      );
      await migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER });
      const product = (
        await client.execute(
          "SELECT name, nutrients, details FROM food_products WHERE id = 1",
        )
      ).rows[0];
      assert.equal(product.name, "Legacy food");
      assert.equal(product.nutrients, '{"kcal":600}');
      assert.equal(product.details, "{}");
      const entry = (
        await client.execute(
          "SELECT quantity, snapshot FROM food_entries WHERE id = 1",
        )
      ).rows[0];
      assert.equal(entry.quantity, 24.5);
      assert.equal(entry.snapshot, '{"legacy":true}');
    } finally {
      client.close();
    }
  });
});

test("migra uma base vazia e valida o schema e o ledger atuais", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const result = await migrateDatabase({
      url,
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    assert.deepEqual(result, {
      initialState: "empty",
      migrationsApplied: MIGRATION_COUNT,
      ledgerImported: false,
    });

    const client = createClient({ url });
    try {
      const columns = await client.execute(
        "PRAGMA table_info(planned_workouts)",
      );
      assert.deepEqual(
        columns.rows.map((row) => row.name),
        [
          "id",
          "user_id",
          "date",
          "template_id",
          "workout_id",
          "routine_date",
          "notes",
          "created_at",
        ],
      );

      const foreignKeys = await client.execute(
        "PRAGMA foreign_key_list(planned_workouts)",
      );
      assert.deepEqual(
        foreignKeys.rows
          .map((row) => ({
            from: row.from,
            table: row.table,
            onDelete: row.on_delete,
          }))
          .sort((left, right) =>
            String(left.from).localeCompare(String(right.from)),
          ),
        [
          {
            from: "template_id",
            table: "workout_templates",
            onDelete: "SET NULL",
          },
          { from: "user_id", table: "users", onDelete: "CASCADE" },
          { from: "workout_id", table: "workouts", onDelete: "SET NULL" },
        ],
      );

      const indexes = await client.execute(
        "PRAGMA index_list(planned_workouts)",
      );
      assert.deepEqual(
        indexes.rows
          .filter((row) => row.unique === 1)
          .map((row) => row.name)
          .sort(),
        [
          "planned_workouts_user_routine_date_unique",
          "planned_workouts_workout_id_unique",
        ],
      );

      const expectedMigrations = readMigrationFiles({
        migrationsFolder: MIGRATIONS_FOLDER,
      });
      const ledger = await readLedger(client);
      assert.deepEqual(
        ledger.rows.map((row) => ({
          hash: row.hash,
          createdAt: Number(row.created_at),
        })),
        expectedMigrations.map((migration) => ({
          hash: migration.hash,
          createdAt: migration.folderMillis,
        })),
      );
      assert.equal(
        (await client.execute("PRAGMA foreign_key_check")).rows.length,
        0,
      );
    } finally {
      client.close();
    }
  });
});

test("migra o legado sem perder dados ou filhos e só faz backfill inequívoco", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const setup = createClient({ url });
    try {
      await createLegacyDatabase(setup);
    } finally {
      setup.close();
    }

    const result = await migrateDatabase({
      url,
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    assert.equal(result.initialState, "legacy-without-ledger");
    assert.equal(result.migrationsApplied, MIGRATION_COUNT);

    const client = createClient({ url });
    try {
      const plans = await client.execute(`
        SELECT id, user_id, date, template_id, workout_id, routine_date, notes, created_at
        FROM planned_workouts
        ORDER BY id
      `);
      assert.deepEqual(
        plans.rows.map((row) => ({
          id: Number(row.id),
          userId: Number(row.user_id),
          date: Number(row.date),
          templateId: Number(row.template_id),
          workoutId: row.workout_id === null ? null : Number(row.workout_id),
          routineDate:
            row.routine_date === null ? null : Number(row.routine_date),
          notes: row.notes,
          createdAt: Number(row.created_at),
        })),
        [
          {
            id: 200,
            userId: 1,
            date: 1_700_100_000,
            templateId: 10,
            workoutId: 100,
            routineDate: null,
            notes: "Plano inequívoco",
            createdAt: 1_700_100_010,
          },
          {
            id: 201,
            userId: 1,
            date: 1_700_200_000,
            templateId: 10,
            workoutId: null,
            routineDate: null,
            notes: "Plano ambíguo A",
            createdAt: 1_700_200_010,
          },
          {
            id: 202,
            userId: 1,
            date: 1_700_200_000,
            templateId: 10,
            workoutId: null,
            routineDate: null,
            notes: "Plano ambíguo B",
            createdAt: 1_700_200_020,
          },
        ],
      );

      const groups = await client.execute(
        "SELECT id, planned_workout_id, name, position FROM planned_workout_groups",
      );
      assert.deepEqual(groups.rows, [
        {
          id: 300,
          planned_workout_id: 200,
          name: "Peito",
          position: 0,
        },
      ]);

      await assert.rejects(
        client.execute({
          sql: `
            INSERT INTO planned_workouts
              (user_id, date, workout_id, notes)
            VALUES (?, ?, ?, ?)
          `,
          args: [1, 1_700_300_000, 100, "Ligação duplicada"],
        }),
      );

      await client.execute("DELETE FROM workout_templates WHERE id = 10");
      const retainedPlans = await client.execute(
        "SELECT count(*) AS count FROM planned_workouts WHERE template_id IS NULL",
      );
      assert.equal(Number(retainedPlans.rows[0]?.count), 3);

      const sequence = await client.execute(
        "SELECT seq FROM sqlite_sequence WHERE name = 'planned_workouts'",
      );
      assert.equal(Number(sequence.rows[0]?.seq), 999);
      const nextPlan = await client.execute({
        sql: "INSERT INTO planned_workouts (user_id, date, notes) VALUES (?, ?, ?)",
        args: [1, 1_701_000_000, "Plano após migração"],
      });
      assert.equal(Number(nextPlan.lastInsertRowid), 1000);
      assert.equal(
        (await client.execute("PRAGMA foreign_key_check")).rows.length,
        0,
      );
    } finally {
      client.close();
    }
  });
});

test("migra o schema real de produção anterior ao PR #10", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const setup = createClient({ url });
    try {
      await createDeployedPreBaselineDatabase(setup);
      const tables = await setup.execute(`
        SELECT name FROM sqlite_schema
        WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
        ORDER BY name
      `);
      assert.deepEqual(
        tables.rows.map((row) => row.name),
        [
          "body_metrics",
          "exercises",
          "planned_workouts",
          "sets",
          "users",
          "workout_template_exercises",
          "workout_templates",
          "workouts",
        ],
      );
    } finally {
      setup.close();
    }

    const result = await migrateDatabase({
      url,
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    assert.deepEqual(result, {
      initialState: "pre-baseline-without-ledger",
      migrationsApplied: MIGRATION_COUNT,
      ledgerImported: false,
    });

    const client = createClient({ url });
    try {
      const plans = await client.execute(`
        SELECT id, workout_id, notes
        FROM planned_workouts
        ORDER BY id
      `);
      assert.deepEqual(
        plans.rows.map((row) => ({
          id: Number(row.id),
          workoutId: row.workout_id === null ? null : Number(row.workout_id),
          notes: row.notes,
        })),
        [
          { id: 200, workoutId: 100, notes: "Plano inequívoco" },
          { id: 201, workoutId: null, notes: "Plano ambíguo A" },
          { id: 202, workoutId: null, notes: "Plano ambíguo B" },
        ],
      );
      assert.equal(
        Number(
          (
            await client.execute(
              "SELECT count(*) AS count FROM planned_workout_groups",
            )
          ).rows[0]?.count,
        ),
        0,
      );
      assert.equal(
        Number(
          (await client.execute("SELECT count(*) AS count FROM routine_groups"))
            .rows[0]?.count,
        ),
        0,
      );
      const sequence = await client.execute(
        "SELECT seq FROM sqlite_sequence WHERE name = 'planned_workouts'",
      );
      assert.equal(Number(sequence.rows[0]?.seq), 999);
      assert.equal((await readLedger(client)).rows.length, MIGRATION_COUNT);
      assert.equal(
        (await client.execute("PRAGMA foreign_key_check")).rows.length,
        0,
      );
    } finally {
      client.close();
    }
  });
});

test("recusa uma variante parcial do schema anterior à baseline", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const setup = createClient({ url });
    try {
      await createDeployedPreBaselineDatabase(setup);
      await setup.execute(
        "ALTER TABLE planned_workouts ADD COLUMN unexpected text",
      );
    } finally {
      setup.close();
    }

    await assert.rejects(
      migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
      /Schema desconhecido ou parcial/,
    );

    const check = createClient({ url });
    try {
      const ledger = await check.execute(`
        SELECT count(*) AS count FROM sqlite_schema
        WHERE type = 'table' AND name = '__drizzle_migrations'
      `);
      assert.equal(Number(ledger.rows[0]?.count), 0);
    } finally {
      check.close();
    }
  });
});

test("recusa o schema anterior à baseline quando o ledger não está vazio", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const firstMigration = readMigrationFiles({
      migrationsFolder: MIGRATIONS_FOLDER,
    })[0];
    assert.ok(firstMigration);

    const setup = createClient({ url });
    try {
      await createDeployedPreBaselineDatabase(setup);
      await setup.batch(
        [
          `
            CREATE TABLE __drizzle_migrations (
              id SERIAL PRIMARY KEY,
              hash text NOT NULL,
              created_at numeric
            )
          `,
          {
            sql: `
              INSERT INTO __drizzle_migrations (hash, created_at)
              VALUES (?, ?)
            `,
            args: [firstMigration.hash, firstMigration.folderMillis],
          },
        ],
        "write",
      );
    } finally {
      setup.close();
    }

    await assert.rejects(
      migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
      /schema não corresponde à posição registada no ledger/i,
    );

    const check = createClient({ url });
    try {
      const objects = await check.execute(`
        SELECT name FROM sqlite_schema
        WHERE type = 'table'
          AND name IN ('planned_workout_groups', 'routine_groups')
        ORDER BY name
      `);
      assert.deepEqual(objects.rows, []);
      assert.equal((await readLedger(check)).rows.length, 1);
      assert.equal(
        Number(
          (
            await check.execute(
              "SELECT count(*) AS count FROM planned_workouts",
            )
          ).rows[0]?.count,
        ),
        3,
      );
    } finally {
      check.close();
    }
  });
});

test("uma segunda execução é idempotente", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    await migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER });
    const second = await migrateDatabase({
      url,
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    assert.deepEqual(second, {
      initialState: "tracked",
      migrationsApplied: 0,
      ledgerImported: false,
    });

    const client = createClient({ url });
    try {
      const ledger = await readLedger(client);
      assert.equal(ledger.rows.length, MIGRATION_COUNT);
      assert.equal(
        new Set(ledger.rows.map((row) => Number(row.created_at))).size,
        MIGRATION_COUNT,
      );
    } finally {
      client.close();
    }
  });
});

test("importa atomicamente o ledger de um schema atual conhecido", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const setup = createClient({ url });
    try {
      await createCurrentDatabaseWithoutLedger(setup);
      assert.equal(
        (
          await setup.execute(
            "SELECT count(*) AS count FROM sqlite_schema WHERE name = '__drizzle_migrations'",
          )
        ).rows[0]?.count,
        0,
      );
    } finally {
      setup.close();
    }

    const result = await migrateDatabase({
      url,
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    assert.deepEqual(result, {
      initialState: "current-without-ledger",
      migrationsApplied: 0,
      ledgerImported: true,
    });

    const client = createClient({ url });
    try {
      assert.equal((await readLedger(client)).rows.length, MIGRATION_COUNT);
    } finally {
      client.close();
    }
  });
});

test("recusa um schema parcial sem fazer qualquer escrita e o CLI sai com erro", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const setup = createClient({ url });
    try {
      await setup.execute("CREATE TABLE users (id integer PRIMARY KEY)");
    } finally {
      setup.close();
    }

    await assert.rejects(
      migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
      /Schema desconhecido ou parcial/,
    );

    const check = createClient({ url });
    try {
      const objects = await check.execute(`
        SELECT name FROM sqlite_schema
        WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
        ORDER BY name
      `);
      assert.deepEqual(
        objects.rows.map((row) => row.name),
        ["users"],
      );
    } finally {
      check.close();
    }

    const childEnvironment = { ...process.env };
    // A subprocess spawned by `node --test` must not inherit the private test
    // runner channel, otherwise Node treats the CLI as another test worker.
    delete childEnvironment.NODE_TEST_CONTEXT;
    const child = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/migrate-database.ts"],
      {
        cwd: REPOSITORY_ROOT,
        encoding: "utf8",
        env: {
          ...childEnvironment,
          NODE_ENV: "test",
          DATABASE_URL: url,
          DATABASE_AUTH_TOKEN: "",
          VERCEL: "",
          VERCEL_ENV: "",
        },
        timeout: 20_000,
      },
    );
    assert.equal(child.status, 1, child.stderr);
  });
});

test("recusa hashes ou timestamps adulterados no ledger", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    await migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER });
    const migrations = readMigrationFiles({
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    const first = migrations[0];
    assert.ok(first);

    const client = createClient({ url });
    try {
      await client.execute({
        sql: "UPDATE __drizzle_migrations SET hash = ? WHERE created_at = ?",
        args: ["0".repeat(64), first.folderMillis],
      });
    } finally {
      client.close();
    }
    await assert.rejects(
      migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
      /ledger diverge/,
    );

    const repair = createClient({ url });
    try {
      await repair.execute({
        sql: `
          UPDATE __drizzle_migrations
          SET hash = ?, created_at = ?
          WHERE created_at = ?
        `,
        args: [first.hash, first.folderMillis + 1, first.folderMillis],
      });
    } finally {
      repair.close();
    }
    await assert.rejects(
      migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
      /ledger diverge/,
    );
  });
});

test("upgrades the previous release with and without a ledger, preserving decimal history", async () => {
  for (const tracked of [true, false]) {
    await withTemporaryDatabase(async ({ url }) => {
      const client = createClient({ url });
      try {
        await client.migrate(migrationStatements(0));
        await client.migrate(migrationStatements(1));
        await client.batch(
          [
            "INSERT INTO users (id, email, name, password_hash) VALUES (1, 'test@example.test', 'Test', 'hash')",
            "INSERT INTO exercises (id, name) VALUES (7, 'Leg Press')",
            "INSERT INTO workouts (id, user_id, date) VALUES (1, 1, 1700100000)",
            "INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight) VALUES (1, 7, 1, 10, 2.8)",
          ],
          "write",
        );
        if (tracked) {
          await client.execute(
            "CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)",
          );
          for (const migration of readMigrationFiles({
            migrationsFolder: MIGRATIONS_FOLDER,
          }).slice(0, 2)) {
            await client.execute({
              sql: "INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)",
              args: [migration.hash, migration.folderMillis],
            });
          }
        }
        const result = await migrateDatabase({
          url,
          migrationsFolder: MIGRATIONS_FOLDER,
        });
        assert.equal(result.migrationsApplied, MIGRATION_COUNT - 2);
        assert.equal(result.ledgerImported, !tracked);
        assert.equal(
          (await client.execute("SELECT weight FROM sets")).rows[0].weight,
          2.8,
        );
        assert.equal(
          (await client.execute("SELECT name FROM exercises WHERE id = 7"))
            .rows[0].name,
          "Prensa de pernas",
        );
        assert.equal(
          (await client.execute("SELECT count(*) AS n FROM exercise_favorites"))
            .rows[0].n,
          0,
        );
        assert.equal(
          (await client.execute("PRAGMA foreign_key_check")).rows.length,
          0,
        );
      } finally {
        client.close();
      }
    });
  }
});

test("imports a database without a ledger from just before the index migration", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const client = createClient({ url });
    try {
      for (let index = 0; index < 12; index += 1)
        await client.migrate(migrationStatements(index));
      await client.batch(
        [
          "INSERT INTO users (id, email, name, password_hash) VALUES (1, 'test@example.test', 'Test', 'hash')",
          "INSERT INTO workouts (id, user_id, date) VALUES (1, 1, 1700100000)",
          "INSERT INTO sets (workout_id, exercise_id, set_number, reps, weight) VALUES (1, 1, 1, 10, 2.8)",
        ],
        "write",
      );
      const result = await migrateDatabase({
        url,
        migrationsFolder: MIGRATIONS_FOLDER,
      });
      assert.deepEqual(result, {
        initialState: "known-without-ledger",
        migrationsApplied: MIGRATION_COUNT - 12,
        ledgerImported: true,
      });
      // EXPLAIN never refreshes a connection's cached schema: open a new one.
      const reader = createClient({ url });
      const plan = await reader.execute(
        "EXPLAIN QUERY PLAN SELECT sets.weight FROM sets JOIN workouts ON workouts.id = sets.workout_id WHERE workouts.user_id = 1",
      );
      reader.close();
      assert.doesNotMatch(
        plan.rows.map((row) => String(row.detail)).join("; "),
        /SCAN/,
      );
      assert.equal(
        (await client.execute("SELECT weight FROM sets")).rows[0].weight,
        2.8,
      );
    } finally {
      client.close();
    }
  });
});

test("submission ids arrive empty on existing rows and are unique per account", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const client = createClient({ url });
    try {
      for (let index = 0; index < 13; index += 1)
        await client.migrate(migrationStatements(index));
      // Two rows per account: the new unique index must accept them all.
      await client.batch(
        [1, 2].flatMap((user) => [
          `INSERT INTO users (id, email, name, password_hash) VALUES (${user}, 'test${user}@example.test', 'Test', 'hash')`,
          ...[1, 2].flatMap(() => [
            `INSERT INTO workouts (user_id, date) VALUES (${user}, 1700100000)`,
            `INSERT INTO food_entries (user_id, date, meal, quantity, snapshot) VALUES (${user}, '2026-01-01', 'Almoço', 2.8, '{}')`,
          ]),
        ]),
        "write",
      );
      assert.deepEqual(
        await migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
        {
          initialState: "known-without-ledger",
          migrationsApplied: MIGRATION_COUNT - 13,
          ledgerImported: true,
        },
      );
      for (const table of ["workouts", "food_entries"]) {
        assert.equal(
          (
            await client.execute(
              `SELECT count(*) AS n FROM ${table} WHERE submission_id IS NULL`,
            )
          ).rows[0].n,
          4,
        );
        const claim = (row: number) =>
          client.execute(
            `UPDATE ${table} SET submission_id = 'same' WHERE id = ${row}`,
          );
        await claim(1);
        await claim(3);
        await assert.rejects(claim(2), /UNIQUE/);
      }
    } finally {
      client.close();
    }
  });
});

test("routine templates arrive empty beside existing routines and plans", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const client = createClient({ url });
    try {
      for (let index = 0; index < 15; index += 1)
        await client.migrate(migrationStatements(index));
      await client.batch(
        [
          "INSERT INTO users (id, email, name, password_hash) VALUES (1, 'test@example.test', 'Test', 'hash')",
          "INSERT INTO workout_templates (id, user_id, name) VALUES (1, 1, 'Superior A')",
          "INSERT INTO routine_groups (user_id, weekday, name, position) VALUES (1, 1, 'Peito', 0), (1, 1, 'Tríceps', 1)",
          "INSERT INTO planned_workouts (id, user_id, date, template_id, routine_date) VALUES (1, 1, 1700092800, NULL, 1700092800), (2, 1, 1700179200, 1, NULL)",
          "INSERT INTO planned_workout_groups (planned_workout_id, name, position) VALUES (1, 'Peito', 0)",
        ],
        "write",
      );
      const tables = [
        "routine_groups",
        "planned_workouts",
        "planned_workout_groups",
        "workout_templates",
      ];
      const read = async () =>
        JSON.stringify(
          await Promise.all(
            tables.map(async (table) =>
              (await client.execute(`SELECT * FROM ${table} ORDER BY id`)).rows,
            ),
          ),
        );
      const before = await read();
      assert.deepEqual(
        await migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
        {
          initialState: "known-without-ledger",
          migrationsApplied: MIGRATION_COUNT - 15,
          ledgerImported: true,
        },
      );
      assert.equal(await read(), before);
      assert.equal(
        (await client.execute("SELECT * FROM routine_templates")).rows.length,
        0,
      );

      const assign = () =>
        client.execute(
          "INSERT INTO routine_templates (user_id, weekday, template_id) VALUES (1, 2, 1)",
        );
      await assign();
      await assert.rejects(assign(), /UNIQUE/);
      assert.equal(
        (await client.execute("PRAGMA foreign_key_check")).rows.length,
        0,
      );
    } finally {
      client.close();
    }
  });
});

test("the nutrition profile arrives empty beside existing measurements and goals", async () => {
  await withTemporaryDatabase(async ({ url }) => {
    const client = createClient({ url });
    try {
      for (let index = 0; index < 18; index += 1)
        await client.migrate(migrationStatements(index));
      await client.batch(
        [
          "INSERT INTO users (id, email, name, password_hash) VALUES (1, 'one@example.test', 'One', 'hash'), (2, 'two@example.test', 'Two', 'hash')",
          "INSERT INTO body_metrics (id, user_id, date, weight_kg, height_cm, body_fat_pct, notes) VALUES (7, 1, 1700092800, 72.55, 168, 0, 'Em jejum'), (9, 2, 1700179200, NULL, NULL, 21.5, NULL)",
          "INSERT INTO calorie_goals (id, user_id, effective_from, kcal, tolerance, protein_g, protein_per_kg) VALUES (5, 1, '2026-01-01', 2150.5, 7, 130, 1.8)",
        ],
        "write",
      );
      const read = async (table: string) =>
        (await client.execute(`SELECT * FROM ${table} ORDER BY id`)).rows.map(
          (row) => ({ ...row }),
        );
      const metrics = await read("body_metrics");
      const goals = await read("calorie_goals");
      assert.deepEqual(
        await migrateDatabase({ url, migrationsFolder: MIGRATIONS_FOLDER }),
        {
          initialState: "known-without-ledger",
          migrationsApplied: MIGRATION_COUNT - 18,
          ledgerImported: true,
        },
      );
      assert.deepEqual(await read("body_metrics"), metrics);
      assert.deepEqual(await read("calorie_goals"), goals);
      assert.deepEqual(await read("nutrition_profiles"), []);
      assert.deepEqual(await read("meal_plans"), []);

      const addProfile = (user: number) =>
        client.execute(
          `INSERT INTO nutrition_profiles (user_id, sex, birth_date, activity, objective, pace, target_weight_kg) VALUES (${user}, 'female', '1990-02-28', 'light', 'lose_fat', 'gentle', 64)`,
        );
      await addProfile(1);
      await addProfile(2);
      await assert.rejects(addProfile(1), /UNIQUE/);
      // Null, because an account that was never asked did not say "none".
      assert.deepEqual(
        (await read("nutrition_profiles")).map((row) => row.food_preferences),
        [null, null],
      );
      const addMeals = (user: number) =>
        client.execute(
          `INSERT INTO meal_plans (user_id, plan) VALUES (${user}, '{"items":[]}')`,
        );
      await addMeals(1);
      await addMeals(2);
      await assert.rejects(addMeals(1), /UNIQUE/);
      // A day of meals starts without a version adjusted to today.
      assert.deepEqual(
        (await read("meal_plans")).map((row) => [row.today_plan, row.today_key]),
        [[null, null], [null, null]],
      );
      await client.execute("PRAGMA foreign_keys = ON");
      await client.execute("DELETE FROM users WHERE id = 1");
      for (const table of ["nutrition_profiles", "meal_plans"])
        assert.deepEqual((await read(table)).map((row) => row.user_id), [2]);
      assert.equal(
        (await client.execute("PRAGMA foreign_key_check")).rows.length,
        0,
      );
    } finally {
      client.close();
    }
  });
});

test("exige token antes de tentar contactar uma base libSQL remota", async () => {
  await assert.rejects(
    migrateDatabase({
      url: "libsql://example.invalid",
      migrationsFolder: MIGRATIONS_FOLDER,
    }),
    /DATABASE_AUTH_TOKEN é obrigatório/,
  );
});
