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

const BANDS = [
  "Remada com elástico",
  "Aberturas com elástico",
  "Passos laterais com elástico",
];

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

test("English gym words find what the Portuguese ones do", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    const catalogue = await baseCatalogue(client);
    const names = (search: string) =>
      catalogue.filter((entry) => matchesExercise(entry, search)).map((entry) => entry.name);

    for (const [search, group] of [
      ["shoulders", "Ombros"],
      ["glutes", "Glúteos"],
      ["calves", "Gémeos"],
      ["lower back", "Lombar"],
    ])
      assert.deepEqual(
        names(search),
        catalogue.filter((entry) => entry.muscleGroup === group).map((entry) => entry.name),
        search,
      );
    for (const [search, expected] of [
      ["push ups", "Flexões de braços"],
      ["pushup", "Flexões de braços"],
      ["pullups", "Elevações na barra"],
      ["bench presses", "Supino com barra"],
      ["chest flyes", "Aberturas com halteres"],
      ["hamstrings", "Curl femoral deitado"],
      ["bodyweight", "Crunch"],
      ["back squat", "Agachamento com barra"],
      ["side raise", "Elevação lateral com halteres"],
    ])
      assert.ok(names(search).includes(expected), `${search}: ${names(search).join(", ")}`);
    // Words that also live inside others.
    assert.ok(!names("back").includes("Kickback de glúteos na polia"));
    assert.ok(!names("lats").includes("Prancha lateral"));
    assert.deepEqual(names("run"), ["Passadeira", "Corrida"]);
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
      [["peitoral", "peitorais"], ["Peito"]],
      [["deltóide", "deltoides"], ["Ombros"]],
      [["abdominal", "abdominais"], ["Abdominais"]],
      [["nádegas", "gluteo"], ["Glúteos"]],
      [["panturrilha", "gémeo", "barriga da perna"], ["Gémeos"]],
      [["barriga"], ["Abdominais"]],
    ]) {
      const expected = catalogue
        .filter((entry) => groups.includes(entry.muscleGroup!))
        .map((entry) => entry.name);
      for (const search of searches)
        assert.deepEqual(names(search), expected, search);
    }

    // The deadlifts are trained with the legs and still tire the back.
    const isDeadlift = (name: string) => /^(Peso morto|Good morning)/.test(name);
    for (const [search, groups] of [
      ["costas", ["Dorsal", "Lombar"]],
      ["lombar", ["Lombar"]],
    ] as const)
      assert.deepEqual(
        names(search).filter((name) => !isDeadlift(name)),
        catalogue
          .filter((entry) => (groups as readonly string[]).includes(entry.muscleGroup!))
          .map((entry) => entry.name),
        search,
      );
    for (const search of ["costas", "lombar", "pernas"])
      assert.ok(names(search).includes("Peso morto"), search);

    for (const [search, expected] of [
      ["andar", ["Passadeira", "Caminhada"]],
      ["caminhar", ["Passadeira", "Caminhada"]],
      ["caminhada", ["Passadeira", "Caminhada"]],
      ["correr", ["Passadeira", "Corrida"]],
      ["zumba", ["Aula de grupo"]],
      ["yoga", ["Aula de grupo"]],
      ["pilates", ["Aula de grupo"]],
      ["aula", ["Aula de grupo"]],
      ["press arnold", ["Press Arnold"]],
      ["arnold", ["Press Arnold"]],
      ["good morning", ["Good morning"]],
      ["good mornings", ["Good morning"]],
      ["burpees", ["Burpees"]],
      ["burpee", ["Burpees"]],
      ["kettlebell", ["Agachamento goblet", "Balanço com kettlebell", "Peso morto com kettlebell"]],
      ["kettlebells", ["Agachamento goblet", "Balanço com kettlebell", "Peso morto com kettlebell"]],
      ["swing", ["Balanço com kettlebell"]],
      ["natação", ["Natação"]],
      ["natacao", ["Natação"]],
      ["nadar", ["Natação"]],
      ["piscina", ["Natação"]],
      ["swimming", ["Natação"]],
      ["swim", ["Natação"]],
      ["elástico", BANDS],
      ["elasticos", BANDS],
      ["banda elástica", BANDS],
      ["resistance band", BANDS],
      ["remada elastico", ["Remada com elástico"]],
      ["ponte", ["Hip thrust", "Hip thrust na máquina"]],
    ] as const)
      assert.deepEqual(names(search), expected, search);
    assert.ok(names("remar").includes("Remo ergómetro"));
    assert.ok(names("remar").includes("Remada baixa na polia"));
    assert.ok(names("puxar").includes("Puxada à frente"));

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
      "Peso morto romeno com halteres",
      "Peso morto sumo",
      "Good morning",
      "Peso morto com kettlebell",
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
      "Aula de grupo",
      "Bicicleta estática",
      "Caminhada",
      "Corrida",
      "Elíptica",
      "Escadas",
      "Natação",
      "Passadeira",
      "Remo ergómetro",
    ]);
    assert.deepEqual(names.time, ["Prancha", "Prancha lateral"]);
    assert.deepEqual(names.reps, [
      "Aberturas com elástico",
      "Burpees",
      "Crunch",
      "Elevação de pernas suspenso",
      "Elevações na barra",
      "Extensão lombar",
      "Flexões de braços",
      "Fundos nas paralelas",
      "Passos laterais com elástico",
      "Remada com elástico",
      "Remada invertida",
      "Roda abdominal",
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
      ["Kettlebell swing", "Glúteos", "Balanço com kettlebell"],
      ["Remada com halteres", "Dorsal", "Remada unilateral com halter"],
      ["Aberturas com halteres", "Peito", "Aberturas com halteres"],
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
      "Fundos assistidos na máquina",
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

/** The state in production before 0016. */
const BEFORE_1_1 = 16;

test("every base exercise says how it is done in one or two short sentences", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0);
    const catalogue = await baseCatalogue(client);
    assert.equal(catalogue.length, 91);
    for (const { name, description } of catalogue) {
      assert.match(description, /^[A-ZÀ-Ú].*\.$/, name);
      assert.ok(description.length <= 130, name);
    }
    const groups = (name: string) => {
      const entry = catalogue.find((e) => e.name === name)!;
      return [entry.muscleGroup, entry.secondaryMuscleGroup];
    };
    assert.deepEqual(groups("Peso morto"), ["Pernas", "Lombar"]);
    assert.deepEqual(groups("Encolhimento de ombros"), ["Dorsal", "Ombros"]);
  });
});

test("1.1 extends a populated catalogue without touching what people have", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0, BEFORE_1_1);
    await client.executeMultiple(`
      INSERT INTO users(id,email,name,password_hash) VALUES (1,'one@example.test','One','hash');
      INSERT INTO exercises(id,user_id,name,muscle_group,aliases,equipment,measure) VALUES
        (200,NULL,'Step up','','','','load'),
        (201,NULL,'prancha lateral','Abdominais','A minha','','load'),
        (202,NULL,'Leg extension','legs','Extensão de pernas, Leg extension','Máquina','load'),
        (203,NULL,'Máquina antiga','back','','','load'),
        (204,1,'Corrida','Cardio','Minha','','cardio'),
        (205,1,'Peso morto','Lombar','','','load'),
        (206,NULL,'Arm Curl','Bicep','','Máquina','load'),
        (207,NULL,'Hip Abductor','','','','load'),
        (208,1,'Pulldown','Dorsal','','','load');
      INSERT INTO workouts(id,user_id,date) VALUES (1,1,1788825600);
      INSERT INTO sets(workout_id,exercise_id,set_number,reps,weight)
        SELECT 1, id, 1, 12, 2.8 FROM exercises WHERE id >= 200 OR name = 'Peso morto';
      INSERT INTO exercise_favorites(user_id,exercise_id) SELECT 1, id FROM exercises WHERE id >= 200 OR name = 'Peso morto';
    `);
    const read = async (sql: string) =>
      (await client.execute(sql)).rows.map((row) => ({ ...row }));
    const before = await read("SELECT * FROM exercises ORDER BY id");
    const counted = "SELECT exercise_id, reps, weight FROM sets ORDER BY id";
    const favorites = "SELECT * FROM exercise_favorites ORDER BY exercise_id";
    const kept = [await read(counted), await read(favorites)];

    await apply(client, BEFORE_1_1);

    assert.deepEqual([await read(counted), await read(favorites)], kept);
    const after = await drizzle(client).select().from(exercises);
    const byId = new Map(after.map((entry) => [entry.id, entry]));
    for (const { id, name, user_id } of before) {
      assert.equal(byId.get(Number(id))?.name, name);
      assert.equal(byId.get(Number(id))?.userId, user_id);
    }

    // Legacy entries stand in for the new ones; logged sets keep their measure.
    const step = byId.get(200)!;
    assert.equal(step.muscleGroup, "Pernas");
    assert.match(step.aliases, /^Subida ao banco, /);
    assert.match(step.description, /^Sobes para um banco/);
    assert.equal(byId.get(201)!.measure, "load");
    assert.equal(byId.get(201)!.aliases, "A minha");
    assert.match(byId.get(202)!.description, /esticas os joelhos/);
    assert.equal(byId.get(203)!.description, "");
    // Added by hand to the common catalogue: explained, and typed values stay.
    const curl = byId.get(206)!;
    assert.equal(curl.muscleGroup, "Bicep");
    assert.match(curl.description, /dobras os cotovelos/);
    assert.ok(matchesExercise(curl, "curl de bíceps na máquina"));
    assert.ok(matchesExercise(curl, "arms"));
    assert.equal(byId.get(207)!.muscleGroup, "Glúteos");
    assert.ok(byId.get(207)!.description);
    const common = after.filter((entry) => entry.userId == null);
    for (const name of ["Subida ao banco", "Prancha lateral"])
      assert.ok(!common.some((entry) => entry.name === name), name);

    // Private exercises keep every value.
    for (const id of [204, 205, 208]) {
      const { description, ...rest } = (await read(`SELECT * FROM exercises WHERE id = ${id}`))[0] as Record<string, unknown>;
      assert.equal(description, "");
      assert.deepEqual(rest, before.find((row) => row.id === id));
    }

    // The data half of the migration finds nothing left to do.
    const snapshot = await read("SELECT * FROM exercises ORDER BY id");
    await client.migrate(
      migrations[BEFORE_1_1].sql.filter((part) => part.trim() && !part.includes("ALTER TABLE")),
    );
    assert.deepEqual(await read("SELECT * FROM exercises ORDER BY id"), snapshot);
  });
});

/** The state in production before 0017. */
const BEFORE_1_2 = 17;

test("1.2 adds movements beside private ones with the same name, which keep every value", async () => {
  await withDatabase(async (client) => {
    await apply(client, 0, BEFORE_1_2);
    await client.executeMultiple(`
      INSERT INTO users(id,email,name,password_hash) VALUES (1,'one@example.test','One','hash'),(2,'two@example.test','Two','hash');
      INSERT INTO exercises(id,user_id,name,muscle_group,aliases,equipment,measure) VALUES
        (300,1,'Natação','Cardio','A minha','','cardio'),
        (301,1,'burpees','','','','load'),
        (302,2,'Kettlebell swing',NULL,'','Outro','load'),
        (303,NULL,'Arnold Press','shoulders','','','load'),
        (304,NULL,'natação','Cardio','Mar','','load');
      INSERT INTO workouts(id,user_id,date) VALUES (1,1,1788825600);
      INSERT INTO sets(workout_id,exercise_id,set_number,reps,weight)
        SELECT 1, id, 1, 12, 2.8 FROM exercises WHERE id IN (300, 301, 304);
      INSERT INTO workout_templates(id,user_id,name) VALUES (1,1,'Modelo');
      INSERT INTO workout_template_exercises(template_id,exercise_id,position) VALUES (1,301,0);
      INSERT INTO exercise_favorites(user_id,exercise_id) VALUES (1,300);
    `);
    const read = async (sql: string) =>
      (await client.execute(sql)).rows.map((row) => ({ ...row }));
    // Everything but the two legacy entries that stand in for a new one.
    const untouched = "SELECT * FROM exercises WHERE id NOT IN (303, 304) AND id <= 304 ORDER BY id";
    const linked = [
      "SELECT * FROM sets ORDER BY id",
      "SELECT * FROM workout_template_exercises ORDER BY id",
      "SELECT * FROM exercise_favorites ORDER BY id",
    ];
    const state = async () => [await read(untouched), ...(await Promise.all(linked.map(read)))];
    const before = await state();

    await apply(client, BEFORE_1_2);

    assert.deepEqual(await state(), before);
    const after = await drizzle(client).select().from(exercises);
    const common = after.filter((entry) => entry.userId == null);
    const legacy = after.find((entry) => entry.id === 303)!;
    assert.equal(legacy.name, "Arnold Press");
    assert.equal(legacy.muscleGroup, "shoulders");
    assert.equal(legacy.equipment, "Halteres");
    assert.match(legacy.aliases, /^Press Arnold, /);
    assert.match(legacy.description, /rodas os halteres/);
    // Logged in repetitions: it stays that way, whatever swimming is now.
    const swim = after.find((entry) => entry.id === 304)!;
    assert.equal(swim.measure, "load");
    assert.equal(swim.aliases, "Mar");
    for (const name of ["Press Arnold", "Natação"])
      assert.ok(!common.some((entry) => entry.name === name), name);

    // The private one is offered, and the new one only to who has none.
    const db = drizzle(client);
    const offered = async (userId: number) =>
      (await db.select().from(exercises).where(selectableExercises(userId)))
        .filter((entry) => entry.name.toLowerCase() === "burpees")
        .map((entry) => entry.userId);
    assert.deepEqual(await offered(1), [1]);
    assert.deepEqual(await offered(2), [null]);

    // The data half finds nothing left to do.
    const all = "SELECT * FROM exercises ORDER BY id";
    const snapshot = await read(all);
    await client.migrate(
      migrations[BEFORE_1_2].sql.filter((part) => part.trim() && !part.includes("CREATE INDEX")),
    );
    assert.deepEqual(await read(all), snapshot);
  });
});
