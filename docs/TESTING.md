# Regras de validação

- E2E must wait for a valid selected product ID after saving before constructing
  API URLs. An existing select can still hold its empty placeholder while refresh
  completes; inputValue() alone does not wait for the desired value.

- Run `npm run check` for code changes and before committing. Run
  `npm run test:e2e` for authentication, workout or calorie flow changes.
  E2E uses disposable `e2e.db`, a made-up key and `tests/e2e/fake-ai-provider.mjs`, which
  answers instead of the AI providers inside the server; tests must never
  call a billable provider or inherit production database credentials.
- `tests/e2e/phone.spec.ts` also runs in Safari's engine on an emulated iPhone, in CI
  or with `E2E_IPHONE=1`. It goes through a local HTTPS proxy, because WebKit drops
  the app's Secure cookie over plain HTTP. It does not replace a real phone.
- Unit tests cover decimal parsing, recognition payloads and output validation.
  Keep unit test files directly in `tests/unit/`; the npm glob also works with
  Node 20's shell expansion (which does not understand a recursive `**` glob).
  E2E covers persistence/edit/repeat, photo confirmation/fallback, authentication
  and the shared AI quota; the absence of a key is only unit tested. Mocked tests do not establish real photo accuracy.
- Migration 0002 adds catalogue metadata, private favorites and persistent AI
  quotas. Test upgrades from release 0001 with/without a ledger; preserve IDs,
  decimal sets and explicit plan links. Never edit published 0000/0001 hashes.
- Migration 0008 adds `exercises.user_id` and the per-scope name indexes. Test
  the upgrade from 0007 with legacy rows: common exercises stay read-only, IDs,
  decimal sets and template/plan links survive, equal names across accounts are
  allowed and deleting an account removes only its private exercises.
- Migration 0011 renames the base catalogue to pt-PT and extends it. Test the
  upgrade from 0009 on a populated database: IDs, sets, templates and favourites
  survive, typed aliases/equipment are kept, and legacy common entries that already
  are one of the movements do not get a second entry. A migration with only data
  would leave two ledger positions with the same schema, and the import of a
  database without a ledger refuses that ambiguity: ship data with its DDL.
- Migration 0012 only adds indexes on `sets` and `workouts`. Indexes are part of the
  compared schema, so the position stays unambiguous. Test the import without a
  ledger from 0011.
- Migration 0013 adds the nullable `submission_id` to `workouts` and `food_entries`,
  unique per account. Test the upgrade from 0012 with several rows per account. The
  E2E of lost answers (`tests/e2e/lost-response.ts`) let the server commit and only
  then abort: aborting before `route.fetch()` would not prove anything.
- Migration 0016 adds `exercises.description` and `workouts.title`, extends the common
  catalogue and moves "Peso morto" and "Encolhimento de ombros" to another group. Test the
  upgrade from 0015 on a populated database: IDs, names, sets, favourites and private
  exercises stay equal, legacy common entries are not duplicated and running its data
  statements again changes nothing.
- Migration 0017 adds nine common movements and, as the DDL that data has to ship with, the
  index on `workout_template_exercises.exercise_id` that `selectableExercises` reads. Test the
  upgrade from 0016 with private exercises of the same names: they keep every value, and
  legacy common entries stand in for the new ones.
- Migration 0018 only creates `nutrition_profiles` and `meal_plans` (with today's version). Test the upgrade from 0017
  on a populated database: nothing else changes, and deleting an account removes both.
- `tests/fixtures/reviewed-allergens.json` is the independent allergen review. A failure there
  means an allergen was removed from a food: fix the table, not the fixture.
- Next/eslint-config-next 16.5.3, postcss 8.5.35, esbuild >=0.28.2 and sharp
  0.35.6 resolve the audited dependency findings; the sharp override tracks the
  libheif/librsvg advisories reached through Next's optional image optimizer and
  must not fall below the sharp range Next declares. Verify
  drizzle-kit generation after changing its transitive esbuild override; do not
  downgrade via audit fix --force.

Para alterações apenas de documentação, verificar os links locais, os comandos
referidos e `git diff --check`; não criar testes que apenas repetem o texto.
A obrigação de executar `npm run check` antes de um commit mantém-se.
Depois de passarem as verificações necessárias, repetir ou alargar testes apenas
perante novas alterações, falhas ou dúvidas concretas.

O build executa `postbuild`: numa validação local, limpar os marcadores
`VERCEL`/`VERCEL_ENV` para evitar ativar migrações de produção. Usar a configuração
Playwright existente para o E2E isolado. Ver [DEVSECOPS.md](DEVSECOPS.md).

Registar resultados efetivamente obtidos e limitações no PR ou na entrega;
o CI conserva os resultados automáticos. Não é necessário atualizar um diário
de validação por alteração. Experiências reais que expliquem limites do produto
podem ser documentadas no guia da funcionalidade. Os registos anteriores estão
no [arquivo de setembro de 2026](archive/VALIDATION_2026-09.md).

## Compatibilidade das atualizações Dependabot — setembro de 2026

O PR #46 integra as atualizações compatíveis dos grupos #47/#48 e CodeQL
4.38.0 (#49/#50, init/analyze no mesmo SHA). React/React DOM ficam em 19.3.0;
Playwright em 1.63.0. O intervalo Zod proposto (`^4.6.2`) resolve 4.6.5 no lockfile.

TypeScript 7.0.2 e ESLint 10.10.0 foram adiados: o lint falha explicitamente
com TypeScript 7 em `typescript-eslint`; `eslint-plugin-import@2.32.0`, usado
pelo Next, só declara peers até ESLint 9. Manter TypeScript 6.0.3 e ESLint 9.39.5
até existir uma combinação suportada; não usar `--force` ou `--legacy-peer-deps`
para ocultar estas incompatibilidades. ESLint 9 já tem aviso de fim de suporte
no registry, pelo que esta exceção deve ser revista na próxima atualização do tooling.

## Compatibilidade das atualizações — dezembro de 2026

Atualizados Next/eslint-config-next 16.5.3, React/React DOM 19.3.1, Playwright
1.66.1, CodeQL 4.39.7, setup-node 7.2.0, upload-artifact 7.0.2 e
dependency-review-action 5.0.1. TypeScript 7.1.2 e ESLint 10.17.0 continuam
adiados: `eslint-config-next@16.5.3` e `typescript-eslint@8.77.0` declaram
`typescript <6.1.0`; `eslint-plugin-import`, `eslint-plugin-react` e
`eslint-plugin-jsx-a11y` só aceitam ESLint até 9. O Dependabot ignora por isso as versões principais
novas dos dois (`.github/dependabot.yml`): retirar essa exceção quando o Next as aceitar.
O CodeQL 4.39.7 corrige a GHSA-r4rr-x8p7-qv2x; `init` e `analyze` têm de mudar juntos.
