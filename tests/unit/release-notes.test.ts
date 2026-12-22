import assert from "node:assert/strict";
import test from "node:test";
import { releaseNotes } from "../../scripts/release-notes";

const changelog = `# Versões

## Por publicar

- Ainda não saiu.

## 1.1.0 — 2027-01-10

### Novo

- Exportar dados.

## 1.0.0 — 2026-12-22

- Primeira versão.
`;

test("dá só as notas da versão pedida, com os seus subtítulos", () => {
  assert.equal(releaseNotes(changelog, "1.1.0"), "### Novo\n\n- Exportar dados.");
  assert.equal(releaseNotes(changelog, "1.0.0"), "- Primeira versão.");
});

test("uma versão sem notas, ou só parecida, não passa", () => {
  assert.equal(releaseNotes(changelog, "1.1"), null);
  assert.equal(releaseNotes(changelog, "2.0.0"), null);
  assert.equal(releaseNotes("## 1.0.0\n\n## 0.9.0\n- a", "1.0.0"), null);
});
