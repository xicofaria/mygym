import assert from "node:assert/strict";
import test from "node:test";
import { comparisonsFor, THINGS } from "../../src/lib/lifted-comparison";

const texts = (kg: number) => comparisonsFor(kg, 0).map(({ text }) => text);

test("articles, plurals and halves agree with the thing", () => {
  assert.ok(texts(6000).includes("um elefante africano"));
  assert.ok(texts(12_000).includes("2 elefantes africanos"));
  assert.ok(texts(1190).includes("uma girafa"));
  assert.ok(texts(1450).includes("3 pianos de cauda"));
  assert.ok(texts(240).includes("meio piano de cauda"));
  assert.ok(texts(44_000).includes("meia locomotiva da CP"));
  assert.ok(texts(220_000).includes("2 baleias-azuis"));
  for (const { one, many, half, emoji } of THINGS) {
    assert.match(one, /^(um|uma) \S/);
    assert.doesNotMatch(many, /^(um|uma|\d)/);
    if (half) assert.match(half, one.startsWith("uma ") ? /^meia / : /^meio /);
    assert.ok(emoji);
  }
});

test("a total below the count is said to be almost it", () => {
  assert.ok(texts(5700).includes("quase um elefante africano"));
  assert.ok(texts(5999).includes("quase um elefante africano"));
  assert.ok(!texts(6000).includes("quase um elefante africano"));
  assert.ok(texts(1400).includes("quase 3 pianos de cauda"));
  assert.ok(!texts(5000).some((text) => text.includes("elefante africano")));
});

test("no comparison exaggerates, and every usual total has a choice", () => {
  for (let kg = 1; kg < 200_000; kg *= 1.01) {
    const found = comparisonsFor(kg, 0);
    assert.ok(found.length >= (kg >= 130 && kg <= 100_000 ? 2 : 1), `${kg} kg`);
    for (const { text, count } of found) {
      const thing = THINGS.find(({ one, many, half }) =>
        [one, many, half].some((name) => name && text.endsWith(name)),
      )!;
      if (text.startsWith("quase ")) assert.ok(kg >= count * thing.kg * 0.93);
      else assert.ok(kg >= count * thing.kg, `${kg} kg: ${text}`);
    }
  }
});

test("the workout decides which comes first, always the same", () => {
  const first = (seed: number) => comparisonsFor(8450, seed)[0].text;
  assert.equal(first(7), first(7));
  assert.notEqual(first(7), first(8));
  assert.deepEqual(
    comparisonsFor(8450, 7).map(({ text }) => text).sort(),
    texts(8450).sort(),
  );
});

test("beyond the table it is more than the heaviest, below a kilo nothing", () => {
  assert.deepEqual(texts(2_000_000), ["mais de 18 baleias-azuis"]);
  assert.deepEqual(texts(0.5), []);
});
