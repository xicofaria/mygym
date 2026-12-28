# Arquitetura

Contexto técnico de referência. As regras gerais estão em [AGENTS.md](../AGENTS.md)
e os contratos detalhados em [DOMAIN_RULES.md](DOMAIN_RULES.md).

**Auth (`src/lib/auth.ts`).** A signed JWT (`jose`, HS256) in an httpOnly cookie;
passwords hashed with `bcryptjs`. `requireUser()` is the security boundary: it is
called by the protected layout and independently by private actions and routes.
Public login, registration and recovery validate input without requiring a session. `login`/`logout` are server actions
(`src/app/login/actions.ts`, `src/app/(app)/actions.ts`).

**Routing.** `src/app/(app)/` is the protected area — its `layout.tsx` calls
`requireUser()` and renders the app shell (header, account link, `BottomNav`).
Signing out lives in `/conta`. Each page exports its own `metadata.title`; the root
layout's template adds the app name.
`/` and `/login` are public. `src/app/page.tsx` redirects based on session.

**Reads vs. writes.** Reads live in per-area `src/lib/*-queries.ts` modules
(`workout-`, `exercise-`, `body-`, `dashboard-`, `report-`, `calorie-queries.ts`;
`import "server-only"`;
aggregation like est-1RM and per-session grouping is done
in plain JS). Writes are **server actions colocated in each feature's
`actions.ts`** — they `requireUser()`, validate with Zod, mutate via Drizzle,
`revalidatePath(...)`, then `redirect(...)`. Client components call actions
directly with **typed objects** for structured data (e.g. `createWorkout({ date,
entries })`) through `useAction`; the login, registration, recovery, reset and
`/conta` forms post `FormData` through `useFormAction`, both in `src/lib/use-action.ts`.
When a call throws, `src/lib/action-failure.ts` chooses the wording: "no connection"
only if the request got no answer (`TypeError` from `fetch`, or `navigator.onLine`
false), otherwise that the operation could not be completed. A `digest` on the error
proves the server answered. Components never write their own connection message.
Multi-step writes must use a database transaction. Update and delete actions
must re-read ownership from the signed-in user instead of trusting client data.

**Contas privadas.** Cada página privada obtém a conta autenticada com `requireUser()`.
O seletor de parceiro e `getPageContext` foram removidos; `?user=` é ignorado.
Passar apenas o ID da sessão às leituras privadas e às verificações de propriedade.

**Database (`src/db/`).** A single libSQL client (`index.ts`); schema in
`schema.ts`. Local dev uses `file:./dev.db`; production uses a Turso
`libsql://…` URL + `DATABASE_AUTH_TOKEN` (same driver, no code change).
Timestamps are stored as unix seconds and surfaced as JS `Date`s; foreign keys
cascade on delete (libSQL enforces FKs). `next.config.ts` lists
`@libsql/client` in `serverExternalPackages` so its native binding isn't bundled.

**Entrada de IA.** `src/components/ai-photo-prompt.tsx` (`'use client'`) é o
único cartão que inicia um fluxo de IA por fotografia. Rende o ícone, a pergunta,
a explicação de quem confirma o resultado e os dois inputs de ficheiro (câmara
traseira e galeria), e entrega o `File` já escolhido via `onFile`; a preparação
da imagem, a chamada e os estados ficam em quem o usa —
`machine-photo-picker.tsx` e, nas calorias, `food-product-form.tsx` com
`calories/use-photo-analysis.ts` e `calories/product-photo-section.tsx`. Um terceiro fluxo de IA
deve reutilizar este cartão (e `photoRecipient()`, a frase sobre quem recebe a
imagem conforme `AIProvider`) em vez de repetir a marcação, para que a IA se leia
sempre como o mesmo atalho opcional. A página lê `getAIStatus()` (`ai-queries.ts`) e
envolve o formulário em `AIStatusProvider` (`components/ai-status.tsx`), que diz aos
cartões se há IA e quantas análises restam; os pedidos passam por `requestAnalysis()`
(`ai-request.ts`), que trata do tempo limite e atualiza essa contagem. O indicador de espera partilhado é
`ai-thinking.tsx`. Na identificação de máquinas, a revisão e criação do exercício
sugerido pela IA é `suggested-exercise-form.tsx`, que chama `createExercise` via `useAction`.

**Nutricionista IA.** `/calories/nutricionista` junta um cálculo sem IA e perguntas à IA.
`nutrition-plan.ts` calcula o plano no browser e no servidor; `nutrition-profile-input.ts`
valida o formulário; `nutritionist-queries.ts` lê o perfil e os dados do pedido;
`nutritionist-advice.ts` monta o pedido e valida a resposta, com o transporte de
`vision-request.ts`; `nutritionist-referral.ts` guarda os textos fixos de segurança. O que o
browser precisa de conhecer está em `nutritionist-contract.ts`.

As refeições vivem em `/calories/nutricionista/refeicoes`. `meal-food-traits.ts` diz os
alergénios, o papel e as porções de cada alimento base; `meal-plan.ts` filtra, acerta
quantidades e propõe trocas, no browser e no servidor; `meal-plan-ai.ts` pede à IA só a
escolha dos alimentos; `meal-plan-input.ts` valida o que entra; `meal-actions.ts` guarda.
`forbidden-words.ts` retira das respostas livres as sugestões com alimentos proibidos.
`plan-meal-log.ts` passa uma refeição guardada para o diário, com as escritas partilhadas de
`food-diary-writes.ts`. `eaten-meals.ts` lê o que já se comeu hoje e `meal-plan-store.ts` guarda
o plano normal e a versão só de hoje. `nutritionist-plan-change.ts` transforma a resposta a uma
pergunta numa proposta de mudança, que só é guardada quando a pessoa aceita.
O cartão do Início (`nutritionist/home-card.tsx`) lê os mesmos dados e calcula no servidor a
próxima refeição para cada hora (`meals/next-meals.ts`), para o browser não carregar a lista de
alimentos.

**Numbers, dates and plurals.** Everything shown to people goes through
`src/lib/format.ts`: `fmtKg`/`fmtVolume`/`fmtKcal`/`fmtUnit`/`fmtNumber`, `fmtSet`
("62,5 kg × 8"), `fmtDate` and friends, and `plural`. Prefilled decimal fields use
`decimalInput`, which `parseWeight` reads back exactly. The helpers do not use
`Intl` for output: pt-PT leaves "1500" ungrouped and separators vary by ICU
version, which would break hydration. Thousands and units are joined by U+00A0,
so exact string comparisons in unit tests must use it and E2E regexes need `\s`
(Playwright normalizes it in string matchers).

**Charts.** `src/components/progress-chart.tsx` is the only Recharts surface
(`'use client'`); server pages pass plain `{ date, … }[]` arrays into it. Its
`unit` prop is just the chart's display suffix (e.g. `"kg"`, `"cm"`; `fmtUnit` adds the space) — not
related to the (removed) per-exercise unit field. For a trend line with no axes
or interaction, prefer `src/components/sparkline.tsx`: plain SVG, renders on the
server, ships no JS.

**Body progress.** `src/lib/body-progress.ts` is a pure, unit-tested module that
turns body-metric rows into per-measure progress over a range (`?range=`, one of
`30d|3m|1y|all`, default `3m`, strictly validated). **The baseline for a range is the
last reading *before* the window** (falling back to the first inside it), so a
range shows real change over it even when you measure rarely. **Each measure
carries a `goal`**: `down` for waist and body fat, `neutral` for all the others;
`deltaTone()` maps a change plus its goal to good/bad/neutral colouring.
A `MeasureRow` opens its chart under itself, with no navigation, so the page does not
scroll. `src/lib/body-measurements.ts` holds the saved measurements as the client uses
them: the page sends them all to `BodyMetricForm` (questions before saving) and to
`BodyHistory`, which lists seven at first, whatever the range, and opens
`BodyMetricEditor` in a sheet. Both forms share `BodyMetricFields`; its date is a
`DateField`, pt-PT text under a transparent native field.

**Weight trend.** The same module never presents the difference between two
weigh-ins as weight change. `buildWeightTrend` feeds Corpo (selected range) and
draws the 7-day average as the line, one faded dot per weighed day; the dashboard only
shows the weekly comparison. `weeklyWeightChange(weighIns, fromKey)` compares the seven
days from `fromKey` with the seven before; pages pass "today minus six", a weekly
report passes its Monday. Texts and card live in `weight-trend.tsx`; the counting
rules are in [DOMAIN_RULES](DOMAIN_RULES.md#body-metric-input). In `ProgressChart`,
`timeScale` spaces points by date and is opt-in: exercise charts stay per session.

**Repeating a workout.** `/workouts/new?repeat=last` or `?repeat=<id>` (the "Repetir"
link on every open `WorkoutRow`) suggests its sets, still to be confirmed, through `getWorkoutForRepeat`, scoped
to the session user; an unknown or foreign ID opens the blank form. Warm-ups are kept
and RIR is dropped. The draft scope carries the ID (`repeat:<id>`), so drafts of two
repeated workouts never overwrite each other.

**Workout templates.** `workoutTemplates` + `workoutTemplateExercises` (schema)
are per-user, ordered lists of exercises with no reps/weight (e.g. "Treino de
Pernas" → Agachamento com barra, Prensa de pernas). `getWorkoutTemplates`/`getWorkoutTemplate` in
`workout-queries.ts` read them; `src/app/(app)/workouts/templates/` has the list,
the `new` and `[id]/edit` pages (one `TemplateForm`; `new?workout=<id>` starts from
one of the user's workouts) and the actions (`createTemplate`, `updateTemplate`,
`deleteTemplate`). `/workouts/new` accepts
`?template=<id>`, fetches it server-side, and passes it as `start` to
`WorkoutForm`, which lays out the last session of each exercise as suggestions — the form is keyed on the template id
(`key={activeTemplate?.id ?? "blank"}`) so switching templates remounts it and
actually resets state (a plain prop change would not, since `useState`'s
initial value only applies on first mount).

**Calendar & planned workouts.** All calendar date math uses the UTC-midnight
convention (workout dates are stored as `new Date("YYYY-MM-DD")`, i.e. UTC
midnight, so ISO `YYYY-MM-DD` keys and exact-equality date filters line up).
`src/lib/workout-calendar.ts` (52-week dashboard heatmap, tapped by week, + `readDateKey`
query-param validation) and `src/lib/month-calendar.ts` (month grid for
`/workouts` + `readMonthKey`) are pure, unit-tested modules. `plannedWorkouts`
(schema) schedules a workout on a date, optionally tied to one of the user's
templates; completion uses an **explicit `workoutId` link**, written atomically
when its planned session is logged. Other sessions on the date do not complete
it. The workout may be on another day than the plan: the link is what counts, and the
planned day then says when it was done. Deleting that workout clears the link via the
foreign key. `/workouts` accepts
`?month=YYYY-MM` and `?date=YYYY-MM-DD`
(both strictly validated). A selected future day only plans (`PlanWorkoutForm`) or does
a plan today (`doTodayHref`: `/workouts/new?plan=…&today=1`); `planHref` registers a
plan on its own day.

**Workout history.** `/workouts` lists `WorkoutRow`s, two lines each with the sets and
actions inside a `<details>`, ten at first. The whole view lives in the URL
(`src/lib/workouts-href.ts`: `month`, `date`, `exercise`, `show`), so going back
restores it. "Mostrar mais treinos" raises `show` and the server renders the longer list:
rows added on the client would survive a deletion and vanish on going back. A past
`month` is an upper bound, which reaches old workouts without listing the newer ones.
Month totals are counted in SQL. Row texts and records are pure functions in
`src/lib/workout-summary.ts`. Below 1024 px the calendar folds to one week; above, it has
a column of its own. `headerAction` decides the
button at the top of Treinos, so that a day with a pending plan has no way around it;
`registerHref` sends the one on Início to today's pending plan, or to the day when there
are several. `workouts.title` is the template's name when the workout was saved, shown
with the muscles below as in the plans (`PlanName`); without one, the muscles are the title.

**Finished workout.** `/workouts/[id]/treinei` reads only what it shows
(`getWorkoutForShare` in `src/lib/share-queries.ts`, no notes), turns it into plain texts on
the server (`share-summary.ts`, `lifted-comparison.ts`: pure, unit-tested) and hands them to
`components/workout-share/`. The card is HTML and SVG; `share-image.ts` draws the same
barbell (`barbell.ts`) on a 1080 × 1920 canvas, clear of Instagram's own controls, and
shares it as a file with the Web Share API. The page's "Treino guardado" is the save
confirmation of a new workout. The CSP and `Permissions-Policy` needed no change. Rules in
[DOMAIN_RULES](DOMAIN_RULES.md#finished-workout-and-sharing).

**Muscle groups & the weekly routine.** A plan says *what* it trains
(`plannedWorkoutGroups`) independently of *which exercises* it starts from (the
optional template). Groups are plain labels, not an entity — `MUSCLE_GROUP_SUGGESTIONS`
in `src/lib/muscle-groups.ts` is only a shortcut, and any text the user types is
equally valid, so never validate against the suggestion list. Stored names are not
always what is shown: "Dorsal" reads "Costas". Write a group on screen only through
`formatMuscleGroup()`/`formatGroupNames()`, and never send their result to the server.
`normalizeGroupNames()` (trim, collapse spaces, drop case-insensitive
duplicates, cap at 8) is the single funnel every write goes through.
The recurring weekly split has, per ISO weekday (1 = Monday … 7 = Sunday), either a
template (`routineTemplates`, at most one) or loose groups (`routineGroups`, one row
each); a weekday with neither is a rest day. `saveRoutineDay` replaces both sides,
so they never coexist. `planRoutine` materializes it for the next 4, 8 or 12 weeks
via the pure `planRoutineApplication()` in `src/lib/routine.ts`; the rules for what
it may touch are in [DOMAIN_RULES](DOMAIN_RULES.md#routine-and-templates). Plans
from a template store only `templateId`, so the calendar shows its name and
"Registar" starts from its exercises. `RoutineEnding` on `/workouts` offers to plan
more when the last routine plan is within 7 days. Editing `/workouts/routine` saves
per weekday on every tap (last write wins); there is no save button.

**Workout write modules.** Each resource has its own `"use server"` file:
sessions (`createWorkout`, `updateWorkout`, `deleteWorkout`) in
`workouts/actions.ts`, planned workouts in `workouts/plan-actions.ts`, the
weekly routine in `workouts/routine/actions.ts` and templates in
`workouts/templates/actions.ts`. A rollback whose message is the answer to the
person (a plan already completed, a template removed meanwhile) throws
`TransactionRollback` from `src/lib/transaction.ts` with that message.
`groupNamesSchema` in `muscle-group-input.ts` holds the wire limits for groups.

## Contas e relatórios

**Configuração inicial.** `users.onboarding_completed` (migração 0009) começa a
`true` para contas existentes; o registo público cria novas contas com `false`.
O dashboard apresenta `GettingStarted` a essas contas até existirem peso e meta de
calorias (guardados aqui, em Corpo ou em Calorias) ou até a pessoa tocar em «Saltar».
`completeOnboarding` serve só o «Saltar»: obtém a conta da sessão e altera apenas
essa preferência. O passo do peso pede um único campo, validado pelo schema das
medidas e sem rascunho local; saltar não exige dados corporais. «Definir meta» abre
`/calories?setup=goal`, que apenas apresenta/foca o formulário: não escreve uma
meta nem aceita um dono fornecido no URL. A verificação de email continua intacta.

**Página Exercícios.** `src/lib/exercise-list.ts` (puro, com testes) decide o que se
lista: ao abrir, até 5 favoritos e 5 treinados há pouco; até aos 12 treinos guardados,
também sugestões para começar; o resto só a pedido. Um filtro junta os grupos que as pessoas veem como um
(Costas inclui Lombar) e soma-se à pesquisa; «Outros» só existe se algo ficasse fora.
A vista vive no URL (`q`, `filtro`, `todos`) e segue para `/exercises/<id>`, para que
«Voltar» devolva a mesma lista. Cada linha mostra a melhor série da última sessão
(`bestText`). Criar abre `ExerciseForm` numa folha; editar está na página do exercício.

**Moldura.** Acima de 1024 px todas as páginas autenticadas e a barra inferior têm a
mesma largura, 896 px, para nada saltar ao mudar de separador; os formulários ficam a
576 px dentro dela (`globals.css`). Quando os cinco nomes da barra não cabem, como com
texto ampliado, ficam só os ícones e os nomes mantêm-se acessíveis.

**Feedback e preservação.** Os nomes em `WorkoutSets`
ligam aos gráficos existentes: a linha do nome é tocável (mínimo 44 px), sem
sublinhado, com chevron decorativo e foco visível por teclado. As séries ficam
fora da ligação, com os aquecimentos numa linha própria; Peso corporal no dashboard mostra a variação da média semanal, em tom neutro.
`WorkoutForm` mantém o rascunho durante a submissão e bloqueia os controlos com
um fieldset; só limpa após sucesso. Campos, séries e estado do rascunho vivem num único
`useReducer` puro (`src/components/workout/form-state.ts`, com testes unitários);
as regras de uma série (sugestão, ✓, ajuste) estão em `workout/set-rows.ts` e os campos,
unidades e limites de cada tipo de registo em `workout/set-fields.ts`.
Cada bloco de exercício é `workout/set-group.tsx` e cada série `workout/set-row.tsx`;
só o exercício em uso (`workout/block-in-use.ts`) tem ajustes, e os completos recolhem-se.
Os exercícios escolhem-se em `template-exercise-sheet.tsx`, a mesma folha dos modelos.
`workout/unlikely-weight.ts` decide que pesos se confirmam por parecerem um engano;
`workout/questions.ts` tem as perguntas antes de gravar, feitas uma de cada vez em
`workout/question-sheet.tsx`. Com letra grande, uma container query em `rem` passa os
campos de cada série para uma segunda linha.
`latestPerformance` (`src/lib/last-performance.ts`) escolhe a última sessão e,
se foi mais leve, a última normal, que `suggestedSets` sugere, sem o peso depois de quatro
semanas de paragem; ao mudar
a data, `useLastPerformance` volta a pedi-la a `GET /api/workouts/last-performance`,
com espera curta entre mudanças, cancelamento e nova tentativa quando a rede ou a pessoa
volta. As linhas têm `id` estável: o estado local de um bloco nunca usa o índice. O temporizador (`rest-timer.tsx`, regras
em `src/lib/rest-timer.ts`) vive na barra fixa e tem os seus próprios ticks. A chave do rascunho e a limpeza
dos rascunhos anteriores às contas estão em `workout-draft.ts`. `DeleteButton` aguarda a ação, trata falhas locais e, com `doneText`, confirma num toast.

**Gravar uma só vez.** Se a resposta se perder depois de o servidor gravar, repetir não
duplica: treinos e consumos levam um `submissionId` (`src/lib/submission-id.ts`), único
por conta na base. O do treino vive no rascunho local; o da comida em memória
(`calories/use-submission-ids.ts`). `createWorkout` devolve `differsFrom` quando o treino já
gravado é diferente, e o formulário pergunta antes de o substituir com `updateWorkout`.
`/workouts/new?plan=…&resume=1` abre mesmo com o plano concluído, porque pode ter sido
esse rascunho a concluí-lo. Se o plano tiver sido apagado, abre como treino sem plano: a
chave do rascunho usa os ids pedidos no URL, existam ou não. Regras em [Saving once](DOMAIN_RULES.md#saving-once).

**Escolher a vista.** Períodos e semanas usam `SegmentedPicker` (`src/components/ui.tsx`),
com ligações (`aria-current`) ou botões (`aria-pressed`).

**Folhas.** `BottomSheet` (`src/components/bottom-sheet.tsx`) é um `<dialog>` nativo:
prende o foco, trata Escape e bloqueia o scroll do fundo. `useSheetHistory` dá-lhe uma
entrada no histórico para o gesto de voltar a fechar; esperar por `leave()` antes de
`router.refresh()`. Parâmetros que abrem uma folha (`/calories?add=1`) retiram-se com
`router.replace`: com `history.replaceState` o refresh seguinte recarrega a página.

**Confirmação de gravação.** `showToast("Alterações guardadas.")` (`src/lib/toast.ts`)
mostra 5 s de `role="status"` no `Toaster` do layout protegido: chamar só depois de o
servidor confirmar; sobrevive à navegação e não reaparece ao recarregar ou recuar.
Com uma ação opcional (`{ label, run, done }`, ex.: «Anular») fica 10 s; tem de ser um
atalho para algo que também se faz noutro sítio, porque desaparece sozinha.

No calendário mensal, o ponto marca hoje e o fundo contrastante o dia selecionado;
o contorno mantém a indicação de treinado ou planeado.

`ResumeWorkout` lista no Início e em Treinos os rascunhos locais da conta autenticada;
o rascunho guarda o nome do treino, quando se sabe, e com um aberto o «+ Registar»
perde o destaque (`data-register`, em `globals.css`).
`workout-draft.ts` valida a estrutura e deriva apenas rotas internas conhecidas.
O contexto original mantém-se na retoma. «Começar um treino hoje» usa `?session=`
(identificador local, não sessão de autenticação) para não substituir o rascunho
anterior. As autorizações de planos, exercícios e treinos continuam no servidor.
Voltar e descartar têm ações distintas no treino; nas medidas só há «Descartar».

Os formulários públicos, `/conta`, medidas e modelos usam `components/form-field.tsx`:
`useFieldErrors` mostra a mensagem em pt-PT no campo, foca o primeiro inválido e abre o
`<details>` onde ele esteja. As regras (`lib/field-rules.ts`, `bodyMetricRules`) servem só
para a mensagem; as actions continuam a validar tudo.

O registo público está em `/registo`; nome, email, palavra-passe, eliminação RGPD
e preferência de relatório semanal estão em `/conta`. A verificação de email e
recuperação de palavra-passe ativam-se com `RESEND_API_KEY`, `EMAIL_FROM` e `APP_URL`.
Com email ativo, a alteração de endereço só é aplicada após confirmação em
`/verificar`; sem esse serviço, é imediata após validar a palavra-passe.
O email semanal é opt-in: `weekly_report_enabled` começa a `false` (migração 0007).
O relatório no ecrã continua disponível sem subscrição de email.

**Ícones e áreas seguras.** `public/icon.svg` é a origem. `public/icon-192.png` e
`icon-512.png` são rasterizações diretas (`rsvg-convert -w N -h N`);
`icon-maskable-512.png` e `src/app/apple-icon.png` (180 px, opaco) usam o mesmo desenho
sem cantos arredondados (`rx`), que o sistema recorta. Ícones novos têm de ficar fora do
matcher de `src/proxy.ts`. Com `viewportFit: "cover"`, tudo o que é fixo no topo ou no
fundo soma `env(safe-area-inset-*)`.

**Relatório semanal.** `getWeeklyReport` (`report-queries.ts`) lê os dados de uma conta
e `calculateWeeklyReport` (`weekly-report.ts`, puro) calcula-os. A página, o cartão
«A tua semana» (`week-card.tsx`, no Início) e o email usam os mesmos cálculos e a
mesma redação (`weekly-report-text.ts` e `set-text.ts`): alterar um texto ou uma métrica muda os três.
`?semana=` aceita `atual`, `anterior` ou uma data da semana (usada pelo email).
A tendência de peso vem de `weeklyWeightChange` (`body-progress.ts`). Regras em
[DOMAIN_RULES](DOMAIN_RULES.md#training-metrics-and-weekly-report).

## Convenções técnicas

- Alias `@/*` corresponde a `src/*`.
- `src/proxy.ts` gera o nonce CSP por pedido; autenticação fica nas entradas privadas.
  A renderização dinâmica e os limites da cache estão em [DEVSECOPS.md](DEVSECOPS.md).
- Tailwind 4: `@apply` referencia utilities reais, não classes de componentes próprias.
- Scripts fora de Next carregam `.env.local` antes dos imports que leem o ambiente;
  nesses casos, o módulo da base de dados é importado dinamicamente.
- Ao alterar o schema, gerar e rever a migração e testá-la numa base descartável.
- `suppressHydrationWarning` no layout raiz acomoda atributos injetados por extensões.
- Calorias têm consultas especializadas em `src/lib/calorie-queries.ts`;
  ver [CALORIES.md](CALORIES.md) e os contratos para snapshots e conversões.
  `productInputSchema` separa entrada por referência dos nutrientes canónicos
  por 100 g/ml. A referência opcional vive no JSON `details`, sem migração SQL.
  O editor distingue a quantidade em edição da referência aplicada: com nutrientes
  vazios aplica entradas válidas diretamente; caso contrário aguarda decisão.
  Propostas novas de IA/importação sincronizam o editor sem remount por tecla.
  Os campos do produto, a referência, a origem e a confirmação vivem num único
  `useReducer` puro (`src/components/calories/product-form-state.ts`, com testes).
  A repetição recebe apenas o ID de um consumo e opções revistas; a action lê
  o snapshot da conta autenticada e cria a cópia em transação, reabrindo o dia.

## Catálogo e medidas decimais

A migração 0008 acrescenta `exercises.user_id` e índices de nome por âmbito.
Exercícios base e legados (`user_id = null`) são comuns e só de leitura; adições
manuais/IA são privadas. `exercise-access.ts` concentra o filtro de visibilidade
usado nas leituras, no catálogo enviado à IA e nas validações de IDs recebidos.
As migrações são a única fonte dos exercícios base: a 0011 passou-os para os nomes
usados em Portugal, com o inglês nos sinónimos, e acrescentou o grupo muscular
secundário. `selectableExercises` esconde das listas um exercício base com o nome
de um privado da conta, exceto se a conta já o usa.

`body-metric-input.ts` partilha a validação entre formulário e ação: ponto/vírgula,
limites originais, vazio opcional e rejeição de qualquer campo inválido. Os
rascunhos mantêm-se durante o pedido e só são limpos após confirmação de gravação.
