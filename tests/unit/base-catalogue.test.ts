import assert from "node:assert/strict";
import test from "node:test";
import { createClient, type Client } from "@libsql/client";
import { asc, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { exercises } from "../../src/db/schema";
import {
  selectableExercises,
  visibleExercises,
} from "../../src/lib/exercise-access";
import { matchesExercise } from "../../src/lib/exercise-catalog";
import { MUSCLE_GROUP_SUGGESTIONS } from "../../src/lib/muscle-groups";
import { SUGGESTION_DUPLICATE_SCORE } from "../../src/lib/recognition-contract";
import { bestCatalogMatch } from "../../src/lib/text-match";

const migrations = readMigrationFiles({ migrationsFolder: "drizzle" });
/** The catalogue change ships in 0010 and 0011; this is the state before them. */
const PREVIOUS_RELEASE = 10;

async function apply(client: Client, from: number, to?: number) {
  for (const migration of migrations.slice(from, to))
    await client.migrate(migration.sql.filter((part) => part.trim()));
}

async function withDatabase(run: (client: Client) => Promise<void>) {
  const client = createClient({ url: "file::memory:" });
  try {
    await run(client);
    assert.equal(
      (await client.execute("PRAGMA foreign_key_check")).rows.length,
      0,
    );
  } finally {
    client.close();
  }
}

const baseCatalogue = (client: Client) =>
  drizzle(client)
    .select()
    .from(exercises)
    .where(isNull(exercises.userId))
    .orderBy(asc(exercises.id));

const plain = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

test("base catalogue uses the shared muscle vocabulary and names each movement once", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    const catalogue = await baseCatalogue(client);
    const vocabulary: readonly string[] = MUSCLE_GROUP_SUGGESTIONS;
    const owner = new Map<string, string>();
    for (const entry of catalogue) {
      assert.ok(vocabulary.includes(entry.muscleGroup!), entry.name);
      if (entry.secondaryMuscleGroup != null)
        assert.ok(vocabulary.includes(entry.secondaryMuscleGroup), entry.name);
      for (const name of [entry.name, ...entry.aliases.split(", ")]) {
        assert.equal(owner.get(plain(name)), undefined, `${name} repetido`);
        owner.set(plain(name), entry.name);
      }
    }
  });
});

test("the catalogue is found by English name, by Portuguese name and without accents", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    const catalogue = await baseCatalogue(client);
    for (const [search, expected] of [
      ["bench press", "Supino com barra"],
      ["pull-up", "Elevações na barra"],
      ["treadmill", "Passadeira"],
      ["hack squat", "Agachamento hack"],
      ["leg extension", "Extensão de pernas"],
      ["eliptica", "Elíptica"],
      ["gemeos sentado", "Elevação de gémeos sentado"],
      ["puxada a frente", "Puxada à frente"],
    ]) {
      const found = catalogue
        .filter((entry) => matchesExercise(entry, search))
        .map((entry) => entry.name);
      assert.ok(found.includes(expected), `${search}: ${found.join(", ")}`);
    }
  });
});

test("everyday muscle words find their exercises and nothing else", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    const catalogue = await baseCatalogue(client);
    const find = (search: string) =>
      catalogue.filter((entry) => matchesExercise(entry, search));
    const names = (search: string) => find(search).map((entry) => entry.name);

    for (const [searches, groups] of [
      [["costas", "Costa"], ["Dorsal", "Lombar"]],
      [["peitoral", "peitorais"], ["Peito"]],
      [["deltóide", "deltoides"], ["Ombros"]],
      [["abdominal", "abdominais"], ["Abdominais"]],
      [["nádegas", "gluteo"], ["Glúteos"]],
      [["panturrilha", "gémeo"], ["Gémeos"]],
    ]) {
      const expected = catalogue
        .filter((entry) => groups.includes(entry.muscleGroup!))
        .map((entry) => entry.name);
      for (const search of searches)
        assert.deepEqual(names(search), expected, search);
    }

    const quads = names("quadríceps");
    for (const expected of ["Agachamento com barra", "Prensa de pernas", "Extensão de pernas", "Afundos"])
      assert.ok(quads.includes(expected), expected);
    assert.ok(!quads.some((name) => /Curl|Adutores|Prensa de peito/.test(name)));
    assert.deepEqual(names("quadriceps"), quads);

    const hamstrings = [
      "Peso morto romeno",
      "Peso morto",
      "Curl femoral deitado",
      "Curl femoral sentado",
    ];
    for (const search of ["isquiotibiais", "isquiotibial", "posterior da coxa"])
      assert.deepEqual(names(search), hamstrings, search);

    const thighs = names("coxa");
    for (const { name } of catalogue.filter((e) => e.muscleGroup === "Pernas"))
      assert.ok(thighs.includes(name), name);
    assert.ok(!thighs.includes("Elevação de pernas suspenso"));

    const arms = names("braços");
    for (const { name } of catalogue.filter((e) =>
      ["Bíceps", "Tríceps", "Antebraço"].includes(e.muscleGroup!),
    ))
      assert.ok(arms.includes(name), name);

    for (const [search, expected] of [
      ["abdutora", "Abdutores na máquina"],
      ["cadeira abdutora", "Abdutores na máquina"],
      ["adutora", "Adutores na máquina"],
      ["maquina adutora", "Adutores na máquina"],
      ["barra fixa", "Elevações na barra"],
    ])
      assert.deepEqual(names(search), [expected], search);
    // A word half typed keeps the results of the whole one.
    assert.ok(names("elevaçõ").includes("Elevações na barra"));
    assert.deepEqual(names("elevações assistidas"), []);
  });
});

test("only cardio, holds and bodyweight work leave the default measure", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    const names = (await baseCatalogue(client)).reduce<Record<string, string[]>>(
      (byMeasure, { name, measure }) => ({
        ...byMeasure,
        [measure]: [...(byMeasure[measure] ?? []), name].sort(),
      }),
      {},
    );
    assert.deepEqual(names.cardio, [
      "Bicicleta estática",
      "Elíptica",
      "Escadas",
      "Passadeira",
      "Remo ergómetro",
    ]);
    assert.deepEqual(names.time, ["Prancha"]);
    assert.deepEqual(names.reps, [
      "Crunch",
      "Elevação de pernas suspenso",
      "Elevações na barra",
      "Extensão lombar",
      "Flexões de braços",
      "Fundos nas paralelas",
    ]);
  });
});

test("an AI proposal for a catalogued machine maps to it, in either language", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    const catalogue = await baseCatalogue(client);
    for (const [name, muscleGroup, expected] of [
      ["Hack Squat", "Pernas", "Agachamento hack"],
      ["Passadeira", "Cardio", "Passadeira"],
      ["Pec Deck", "Peito", "Peck deck"],
      ["Máquina de adutores", "Pernas", "Adutores na máquina"],
      ["Máquina de abdutores", "Glúteos", "Abdutores na máquina"],
      ["Curl femoral deitado", "Pernas", "Curl femoral deitado"],
      ["Curl femoral sentado", "Pernas", "Curl femoral sentado"],
      ["Leg Extension", "Pernas", "Extensão de pernas"],
    ]) {
      const match = bestCatalogMatch({ name, muscleGroup }, catalogue);
      assert.equal(match?.exercise.name, expected);
      assert.ok(match.score >= SUGGESTION_DUPLICATE_SCORE, name);
    }
    const unknown = bestCatalogMatch(
      { name: "Corda naval", muscleGroup: "Corpo inteiro" },
      catalogue,
    );
    assert.ok(unknown && unknown.score < SUGGESTION_DUPLICATE_SCORE);
    // Kilos of help are not load: an assisted machine must never be taken for
    // the unassisted movement.
    for (const name of [
      "Elevações assistidas",
      "Elevações assistidas na máquina",
      "Dominadas assistidas",
      "Assisted pull up",
      "Fundos assistidos",
    ]) {
      const match = bestCatalogMatch({ name, muscleGroup: "Dorsal" }, catalogue);
      assert.ok(match && match.score < SUGGESTION_DUPLICATE_SCORE, name);
    }
  });
});

test("upgrading a populated database renames in place and keeps what people typed", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0, PREVIOUS_RELEASE);
    await client.executeMultiple(`
      INSERT INTO users(id,email,name,password_hash) VALUES (1,'one@example.test','One','hash'),(2,'two@example.test','Two','hash');
      UPDATE exercises SET aliases = 'Banco do fundo', equipment = 'Outro', muscle_group = 'chest' WHERE name = 'Bench Press';
      INSERT INTO exercises(id,user_id,name,muscle_group,aliases,equipment) VALUES
        (100,NULL,'Leg extension','legs','',''),
        (101,NULL,'Prancha','core','A minha prancha',''),
        (102,NULL,'Máquina antiga','back','',''),
        (103,1,'passadeira','Cardio','Minha',''),
        (104,1,'Hack Squat','Pernas','',''),
        (105,2,'Corrida',' cardio ','',''),
        (106,2,'Prancha lateral','Abdominais','','Peso corporal');
      INSERT INTO workouts(id,user_id,date) VALUES (1,1,1788825600);
      INSERT INTO sets(workout_id,exercise_id,set_number,reps,weight)
        SELECT 1, id, 1, 12, 2.8 FROM exercises WHERE name IN ('Bench Press','Plank','Leg extension','passadeira');
      INSERT INTO workout_templates(id,user_id,name) VALUES (1,1,'Antigo');
      INSERT INTO workout_template_exercises(template_id,exercise_id,position)
        SELECT 1, id, 0 FROM exercises WHERE name = 'Squat';
      INSERT INTO exercise_favorites(user_id,exercise_id) SELECT 1, id FROM exercises WHERE name = 'Lat Pulldown';
      INSERT INTO calorie_goals(user_id,effective_from,kcal) VALUES (1,'2026-12-01',2200);
    `);
    const before = new Map(
      (await client.execute("SELECT id, name FROM exercises")).rows.map(
        (row) => [Number(row.id), String(row.name)],
      ),
    );
    const links = `
      SELECT 'set' AS kind, exercise_id, reps || '×' || weight AS detail FROM sets
      UNION ALL SELECT 'template', exercise_id, position FROM workout_template_exercises
      UNION ALL SELECT 'favorite', exercise_id, user_id FROM exercise_favorites
      ORDER BY 1, 2`;
    const linksBefore = (await client.execute(links)).rows;

    await apply(client, PREVIOUS_RELEASE);

    assert.deepEqual((await client.execute(links)).rows, linksBefore);
    const after = await drizzle(client).select().from(exercises);
    const byId = new Map(after.map((entry) => [entry.id, entry]));
    for (const id of before.keys()) assert.ok(byId.has(id));
    const idOf = (name: string) =>
      [...before].find(([, previous]) => previous === name)![0];

    const bench = byId.get(idOf("Bench Press"))!;
    assert.equal(bench.name, "Supino com barra");
    assert.equal(bench.muscleGroup, "Peito");
    assert.equal(bench.equipment, "Outro");
    assert.match(bench.aliases, /Bench press.*, Banco do fundo$/);
    assert.equal(byId.get(idOf("Bicep Curl"))!.muscleGroup, "Bíceps");

    // The new name was taken by a common entry: both keep their history.
    assert.equal(byId.get(idOf("Plank"))!.name, "Plank");
    assert.equal(byId.get(101)!.aliases, "A minha prancha");

    // A common entry that already is the movement stands in for the new one.
    const extension = byId.get(100)!;
    assert.equal(extension.name, "Leg extension");
    assert.equal(extension.muscleGroup, "legs");
    assert.equal(extension.equipment, "Máquina");
    assert.ok(matchesExercise(extension, "extensao de pernas"));
    assert.ok(!after.some((entry) => entry.name === "Extensão de pernas"));

    assert.deepEqual(
      { ...byId.get(102)!, createdAt: null },
      {
        id: 102,
        userId: null,
        name: "Máquina antiga",
        muscleGroup: "back",
        secondaryMuscleGroup: null,
        aliases: "",
        equipment: "",
        description: "",
        measure: "load",
        createdAt: null,
      },
    );
    assert.equal(byId.get(103)!.aliases, "Minha");
    assert.equal(byId.get(103)!.userId, 1);
    // Private cardio of any account asks for a duration; nothing else private
    // is guessed.
    assert.equal(byId.get(103)!.measure, "cardio");
    assert.equal(byId.get(105)!.measure, "cardio");
    assert.equal(byId.get(104)!.measure, "load");
    assert.equal(byId.get(106)!.measure, "load");
    assert.equal(byId.get(idOf("Plank"))!.measure, "time");
    assert.equal(byId.get(101)!.measure, "time");

    const set = (await client.execute("SELECT kind, rir, duration_s, distance_m FROM sets")).rows[0];
    assert.equal(set.kind, "working");
    assert.equal(set.rir, null);
    assert.equal(set.duration_s, null);
    assert.equal(set.distance_m, null);
    const goal = (await client.execute("SELECT * FROM calorie_goals")).rows[0];
    assert.equal(goal.kcal, 2200);
    assert.equal(goal.protein_g, null);
  });
});

test("a base exercise named like a private one is offered only to accounts that use it", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    await client.executeMultiple(`
      INSERT INTO users(id,email,name,password_hash) VALUES (1,'one@example.test','One','hash'),(2,'two@example.test','Two','hash');
      INSERT INTO exercises(user_id,name) VALUES (1,'passadeira'),(1,'Prancha'),(1,'Afundos'),(1,'Crunch');
      INSERT INTO workouts(id,user_id,date) VALUES (1,1,1788825600),(2,2,1788825600);
      INSERT INTO sets(workout_id,exercise_id,set_number,reps,weight)
        SELECT 1, id, 1, 12, 0 FROM exercises WHERE name = 'Prancha' AND user_id IS NULL;
      INSERT INTO sets(workout_id,exercise_id,set_number,reps,weight)
        SELECT 2, id, 1, 12, 0 FROM exercises WHERE name = 'Passadeira';
      INSERT INTO workout_templates(id,user_id,name) VALUES (1,1,'Modelo');
      INSERT INTO workout_template_exercises(template_id,exercise_id,position)
        SELECT 1, id, 0 FROM exercises WHERE name = 'Afundos' AND user_id IS NULL;
      INSERT INTO exercise_favorites(user_id,exercise_id)
        SELECT 1, id FROM exercises WHERE name = 'Crunch' AND user_id IS NULL;
    `);
    const db = drizzle(client);
    const offered = async (userId: number, name: string) =>
      (await db.select().from(exercises).where(selectableExercises(userId)))
        .filter((entry) => entry.name.toLowerCase() === name)
        .map((entry) => (entry.userId == null ? "base" : "private"))
        .sort();

    assert.deepEqual(await offered(1, "passadeira"), ["private"]);
    assert.deepEqual(await offered(2, "passadeira"), ["base"]);
    for (const used of ["prancha", "afundos", "crunch"])
      assert.deepEqual(await offered(1, used), ["base", "private"]);
    // Hidden from the pickers, never invalid: stored references keep working.
    const visible = await db
      .select()
      .from(exercises)
      .where(visibleExercises(1));
    assert.ok(visible.some((entry) => entry.name === "Passadeira"));
  });
});
