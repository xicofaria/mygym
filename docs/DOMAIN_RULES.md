# Contratos das funcionalidades

Regras de implementação por área, extraídas do AGENTS.md para consulta seletiva.
Ler as secções relevantes antes de alterar a funcionalidade; as regras gerais
estão em [AGENTS.md](../AGENTS.md).

## Exercise ownership

- Migration 0008 adds nullable `exercises.user_id`: null is the read-only common
  catalogue; new manual/AI exercises derive their owner from the signed session.
- Legacy exercises have no recorded creator and remain common/read-only; preserve
  their IDs, metadata, decimal sets and plan/template links. Seed missing defaults
  once in the migration without overwriting existing metadata.
- The base catalogue is defined only by migrations (0011, 0016 and 0017: 91 movements), never by
  the seed script or runtime metadata. Names are the ones used in Portuguese gyms;
  English names and variants are aliases, and no name or alias repeats across
  entries. Kettlebells and bands are equipment "Outro", with the word in the name: a value of
  their own in `EQUIPMENT` would change the forms and the AI contract for nothing. Bands have no
  kg, so they are `reps`. `muscle_group` and the optional `secondary_muscle_group` use
  `MUSCLE_GROUP_SUGGESTIONS`. Rename base entries in place: IDs carry the history.
  A legacy common entry already named like a movement stands in for it: fill only
  what it is missing, never add a second one.
- `exercises.description` is one or two short sentences in pt-PT for every base
  entry, including the nine that people added by hand before 0008 (0016 matches them by name): how it is done, then what it trains. Private exercises have none. The
  exercise page shows it all; the lists show the first sentence, only in "Bons para começar".
- "Bons para começar" is suggested while the account has fewer than 12 saved workouts
  (`isStarting`), about a month of training, on the exercises page and in the sheet to choose
  one. It comes after the favourites and the recent ones, and leaves out what those list.
- Assisted machines (pull-ups, dips) stay out of the base catalogue: their kg are help, so records and 1RM would read backwards.
- A base exercise can gain a name an account already uses privately. Never merge
  or rename the private one: `selectableExercises` leaves the base entry out of
  that account's pickers, catalogue and AI list unless it already has sets,
  templates or favourites there. It remains valid under `visibleExercises`.
- Only the owner can edit a private exercise. Allow identical names across owners;
  reject duplicates within the caller's visible catalogue.
- Apply `selectableExercises` to lists offered for choice (catalogue, pickers, AI)
  and `visibleExercises` to detail reads and all caller-supplied exercise IDs in favorites, workouts and templates. Never trust
  UI hiding or a caller-supplied owner. Account deletion cascades private exercises.

## Routine and templates

- A weekday has a template or muscle groups, never both; the template must belong
  to the session user.
- Planning the routine only creates plans on days without any plan, from today on
  (from tomorrow when a workout was already logged today).
- It also brings the plans it created itself (`routine_date` set) in line with the
  current routine, however far ahead: changed days are updated, days that became
  rest are removed. It never touches past days, completed plans, plans with notes,
  or days where the person added another plan.
- A plan deleted by hand is planned again the next time; the screen says so.
- Editing a template changes what the routine and its open plans start from.
- Deleting a template keeps every workout. In the same transaction, its routine
  weekdays and the plans that had no groups get its muscle groups (most exercises
  first), or its name when no exercise has a group.

## Body metric input

- Use `bodyMetricInputSchema` in the client and Server Action: comma/dot decimals,
  unchanged precision, optional blanks absent, nonempty invalid fields rejected.
- Preserve positive/max limits; body fat alone permits explicit zero. Keep text
  inputs with `inputMode="decimal"` and the user-scoped draft until persistence succeeds.
- Height is 100–250 cm. `normalizeHeightCm` (`src/lib/body-height.ts`) converts
  1–2.5, which can only be metres, and rejects everything else. Stored heights go
  through it too before BMI: an implausible one is ignored, never displayed.
- Weight change compares two 7-day averages, each with weigh-ins on at least two
  different days. Readings on one day are averaged into one; days without a reading
  are never filled in. When a week is short, say how often to weigh in, not a number.
- Only waist and body fat changes are coloured. Weight, chest, arm, thigh and hips are
  neutral: they also shrink when someone loses weight on purpose.
- `updateBodyMetric` validates like creation, writes only a row of the session user and
  replaces it whole: a blank field is erased.
- Two questions, asked by the client only (`src/lib/body-measurements.ts`): a doubtful
  weight and a day that already has a measurement. A weight is doubtful when it is more
  than 10 % away from the last one in the 90 days before it or, with none there, below
  35 kg or above 250 kg. It is asked wherever a weight is saved, the Início card
  included; an edit that leaves the weight alone is not asked. "Alterar" writes what was typed over the latest one of that day and keeps
  the rest; "Guardar outra" adds a second one, which stays valid.

## Workout input

- Weights are decimal kg (`real` in SQLite). Accept both `2.8` and `2,8` using
  `parseWeight` in `src/lib/decimal.ts`; do not round or restrict to 0.5 steps.
  Show them with `fmtKg` (up to 3 decimals); only aggregates such as volume drop decimals.
- Keep decimal input as text with `inputMode="decimal"` so comma entry works
  consistently. In a `load` exercise empty weight is invalid and an entered 0 is valid.
- A row holds only what was done (typed, or confirmed with ✓). Suggestions live
  apart in `row.suggestion`, shown in grey as placeholders, and are never sent.
  A row with nothing typed is not a set: it neither blocks saving nor is
  recorded, and the bar above the save button says how many there are. A typed
  row is saved with or without ✓, and the form says so. A half-filled or invalid row is an error on its field, never dropped.
- Suggestions come from the last session of the exercise strictly before the
  workout date, never from the workout being edited, one row per set with
  warm-ups kept as warm-ups. "Última vez" lists its working sets only and skips
  sessions with nothing but warm-ups. When the best set of that session (weight ×
  repetitions as in Epley) is over 10% below the best of the 6 weeks before it, the
  last normal session is suggested instead and both lines are shown ("mais leve", or
  "poucas repetições" when its heaviest set was no lighter; "Antes disso"). A third light session in a row is the new normal, and so is the first one after a break of 28 days or more. Effort (`rir`) is never suggested or copied
  to the next set.
- From 28 days without an exercise that had load (`awayDays`), its weight is empty in every set,
  warm-ups and repeated workouts included; the repetitions stay in grey, and the block says how long
  ago it was and to start with about half the weight. Correcting a finished workout says nothing.
- Every suggestion has a `source`. `last` follows the date and the exercise;
  `repeat` (the workout being repeated) and `adjusted` (a suggestion changed
  with ±) follow the exercise only; `own` holds values typed, already saved or
  copied from them, and nothing replaces or removes it. Un-ticking ✓ turns the
  values grey, not saved: typed ones become `own`, an unchanged suggestion keeps
  its source. When editing, an un-ticked saved set is deleted, and the bar says so.
- A weight typed or stepped in a working set becomes the suggestion of the next working
  sets of the block that were planned with the same weight and have none of their own
  (`workout/carry-weight.ts`), extra load included. It is worked out on every change:
  correcting the set corrects them, clearing it brings their suggestion back. Warm-ups,
  earlier sets, ticked or typed weights and sets planned with another weight never change.
  When that weight is heavier than the planned one, those sets also suggest no more repetitions
  than the set above, unless their repetitions were changed with ±.
- A `load` weight above 1.5× the best one ever logged in that exercise is asked about
  ("375 kg?", "Corrigir" / "Está certo") on ✓, "Marcar todas", "+ Adicionar série" and
  save. Extra load of `reps` work is asked about ("50 kg de peso extra?") only when it is
  also more than 10 kg above the best. Without a load to compare with, the limit is fixed and high (`FIRST_LIMIT_KG`): 60 kg per
  dumbbell, 150 kg for the upper body, 300 kg for the rest, 80 kg of extra load. The answer goes in the draft
  (`trustedWeights`) and is not asked again up to that weight; it is only a client
  question, the server keeps its limits.
- "Terminar treino" asks one thing at a time (`workout/questions.ts`), in this order: with any
  set to do that is not a warm-up, "Já acabaste o treino?" (new workouts only); repetitions typed
  over an extra load in grey, "fizeste com +5 kg?", once per exercise; an unlikely
  weight. Fields with errors come first, and closing a question saves nothing.
- A date after today (Europe/Lisbon) shows why under the field and is not sent.
  It is not refused while typing: a day is typed before its month.
- An open plan is completed whatever the date of the workout. `?plan=<id>&today=1`
  starts today for a plan of another day; a plan or date still to come always starts
  today. The draft keeps the scope of the plan's own day, so it is found either way.
- "Marcar todas como feitas" does what ✓ does in each set, half-typed ones included. A
  set with a value missing stays unticked with its error, and the button stays.
- Changing the date drops `last` suggestions at once, so ✓ can never confirm a
  later session, and asks again. `suggestionsDate` in the draft says which date
  they belong to: a failed request is repeated later, even after a reload. Once
  a block has been started, a new date never adds or removes its rows.
- That request is a GET Route Handler (`/api/workouts/last-performance`), never
  a Server Action: the client runs actions one at a time and saving would wait.
- Existing workouts open with their sets done. "+ Adicionar série" adds a suggestion
  with the values of the set above, always as a working set. On screen working sets
  are numbered 1..n per exercise and warm-ups show "Aquec." without a number.
- The interface never says "RIR": it asks "Quantas repetições ainda conseguias
  fazer?" in the options of a working set and shows "Ainda conseguias mais 2
  repetições" below the row. The options open clear of the bar with the save button: the
  page scrolls by what the bar would cover, and stays still when they already fit.
  Marking a set as warm-up clears it.
- Nothing in the form submits it: Enter moves to the next field and only the
  save button saves.
  Keep server limits (by measure, see "Exercise measures"; max 500 sets).
- Local drafts are namespaced by authenticated user and form scope. Clear
  only after confirmed persistence; images must never enter local drafts.
- Choosing exercises alone does not create a draft; doing, typing or changing
  the date does.
- Disable all set/date/exercise editing during submission. Sets exist
  only for a chosen exercise: "Escolher exercício", "+ Adicionar outro exercício" and
  "Trocar" open the same sheet as the templates (`template-exercise-sheet.tsx`). Its height is
  fixed, so the search field stays put, and it always opens with an empty search. A search without
  results offers to create that exercise, which is then chosen. "Trocar" lists the same
  muscle group first, favourites and recent ones leading.
  Older drafts lose their blank sets without an exercise, never typed ones.
- An exercise already in the workout is marked "Já está neste treino", and choosing it
  (list or photo, new or "Trocar") goes to its block and changes nothing. Cardio is the
  exception: two entries on one machine are two efforts.
- One exercise is in use: the last one touched, or the first with something to do
  (`workout/block-in-use.ts`). Only it has ± buttons, and a finished one folds to one
  line once another is in use, never under the finger. What folds above keeps the
  touched block in place, by hand: Safari has no scroll anchoring. Near the top of the page,
  where there is nothing to scroll back, it stays open until there is.
- Nothing above the sets may appear or go away because one was started: the next tap would
  land on another row. The choice of a template stays there, `inert`, until the page is
  opened again, and so does "Rascunho recuperado.".
- Saving or discarding replaces the form in the browser history, so "Voltar" never opens it
  blank, and ends the rest (`endRest`).
- Leaving the workout or body form keeps the local draft (the body form has no button
  for it and says nothing); discarding
  modified input requires confirmation. Do not claim preservation when storage fails.
- Recovery (Início and Treinos) lists only the session user's local keys,
  preserving their date/template/plan/repeat context. Its links carry `resume=1`,
  which is the choice to continue; opening a draft of another date any other way asks.
  starting today uses a separate local session scope and never deletes the old draft.
- A draft outlives its plan and its template: once either is deleted, resuming opens
  it with its content and without a plan. Saving with a plan that no longer exists
  (deleted while the form was open) saves the workout unlinked.
- No workout can be saved on a day still to come (Lisbon), new or edited. One already
  stored there can be edited once its date is corrected.
- A workout completes the plan it was opened from whatever its date, and keeps it when
  its date is edited. Only deleting the workout makes the plan pending again.
- `workouts.title` is written once, on creation, by the server: the name of the
  `templateId` sent, if it belongs to the session user, or else of the plan's template.
  Client text is never accepted. A template that is gone leaves the workout unnamed
  instead of refusing it; renaming or deleting one later changes no workout.
- A plan already completed by another workout: the draft is saved unlinked when both
  carry a `submission_id`, because two different ids prove it is not a retry. When
  either has none (saved or sent by an older version) and both are on the same day, a
  duplicate is likely, so it is refused, and the message says that changing the date keeps the workout.
- `sets.kind` is `working` (default) or `warmup`; `sets.rir` is null or an integer
  0–5. Saving a workout deletes and reinserts its sets, so every read that feeds
  the form and every submitted entry must carry both, or editing would erase them.
- Each row carries the `measure` of its exercise, which decides its fields
  (`workout/set-fields.ts`): `reps` asks for repetitions first and an optional extra
  load, `time` for seconds, `cardio` for minutes and an optional distance. An empty
  optional field in a done set means none, whatever was suggested in grey. One typed but
  never ticked is asked about on save; "+ Adicionar série" ticks it like ✓ does.
- Cardio has no sets: one entry is one block, even twice in a row on one machine, with
  no number, warm-up, effort, "+ Adicionar série" or automatic rest. A block takes one
  entry of the last session. Warm-up and effort are not offered for `time` either.
- A stored set in a form its exercise no longer has goes to `row.old`, beside the
  empty fields and in words, and never into a field or a suggestion. When editing it is
  sent back exactly as it was until the new form is typed; in a draft of a new workout
  it is an error on the duration field. Drafts are fitted to today's measures on load
  (`fitDraftRow`), so minutes are never read as seconds.
- Changing the exercise of a block with typed or ticked sets always asks: "Juntar X"
  keeps them and opens X in a block below, dropping only pending suggestions; "Era X"
  moves them to X, or discards them when X is logged in another form, and says so.
  A photo never moves a set. With no history to suggest, the new exercise opens with as
  many blank sets as there were working sets still to do.
- Editing a template keeps its ID and replaces its ordered list in one transaction,
  after checking owner and `visibleExercises`. Logged workouts hold their own sets
  and never change; plans keep their row and start from the list as it is on the day.
- Group only consecutive sets of the same exercise; never reorder supersets.
  A group selector updates that block only.
- Rest timer uses a user-scoped absolute deadline in localStorage and never
  saves or mutates workout sets. Use elapsed wall time, not interval counts.
  Confirming a working set starts it (never a warm-up) unless the person turned that off, and only when
  the workout date is today, or yesterday until 6:00 for a session that crossed
  midnight; on any other date the timer is not shown. Correcting a saved workout never shows,
  starts or ends a rest: another workout may be under way. The last length chosen is kept
  per exercise, on this device and account; an exercise without one gets the last
  chosen for any. Vibration only where the browser supports it.
- A private exercise with the name of a common one is shown as "Nome (meu)" in
  pick lists (`labelOwnDuplicates`); stored names never change.
- Catalogue search includes aliases, equipment and translated muscle groups.
  It ignores accents, hyphens, plurals and connectives ("de", "da"). Everyday muscle
  words ("costas", "quadríceps", "posterior da coxa") live in `MUSCLE_SYNONYMS`, by group
  or movement: as aliases they would repeat across entries and feed AI matching.
  So do the verbs ("andar", "remar", "nadar") and the class names ("zumba", "yoga"). Deadlifts
  belong to "Pernas" and are still found by "lombar" and "costas".
  English works the same way: muscle and equipment words ("chest", "calves", "dumbbells"),
  plurals and joined names ("push ups", "pullup"). A complete English word only
  matches whole words, so "back" does not list kickbacks.

## Exercise measures

`exercises.measure` says what the workout form asks for (`src/lib/exercise-measure.ts`):

| Measure | A set is | Limits |
| --- | --- | --- |
| `load` (default) | repetitions and load | 1–1000; 0–2000 kg |
| `reps` | repetitions, optional extra load | 1–1000; 0–500 kg; 0 means bodyweight |
| `time` | duration, optional extra load | 1–3600 s |
| `cardio` | duration, optional distance | 1 s–10 h; 10 m–500 km |

- `sets.duration_s` and `sets.distance_m` are nullable integers. `reps` and `weight`
  stay NOT NULL, because relaxing them means rebuilding the table: a timed set stores
  `reps = 0`, and `reps` is 0 exactly when there is a duration. Never test the exercise
  to know what a stored set is; test the set (`isTimed`).
- The server rejects a set that does not fit the current measure of its exercise. The
  exception is `updateWorkout`: an exercise that already has sets of the other form in
  that workout keeps accepting them, or old workouts could not be edited.
- Logged sets are never converted. Repetitions of a `cardio` or `time` exercise may be
  minutes or seconds and nobody can tell: they read "20 (registo antigo)", are never
  added up, compared or suggested as a duration (`isOldRecord`).
- The owner can change the measure of a private exercise at any time, with history.
  Known limit: a duration logged as cardio without distance is comparable if the
  exercise later becomes `time`, and vice versa.
- Migration 0014 classified the base catalogue (5 `cardio`, 1 `time`, 6 `reps`) and made
  private exercises whose group is "Cardio" (any case, trimmed) `cardio`. Every other
  private exercise stayed `load`. Migration 0016 added 3 `cardio`, 1 `time` and
  1 `reps`; 0017 added 1 `cardio` and 4 `reps`. New ones start from `suggestMeasure`; the person has
  the last word, also for AI suggestions, whose contract with the model has no measure.
- Every screen writes sets with `src/lib/set-text.ts`: ", " between sets, " · " inside one.
- The muscle group of a private exercise is chosen from a list. Free text saved before
  is kept as an extra option until another is chosen.

## Saving once

An answer can be lost after the server saved, so "Sem ligação" never proves that
nothing was written. New workouts and food entries carry a `submission_id` made by
the client, one per intention to save, unique per account.

- Repeating an id finds only the caller's own row and answers as the first time.
  The lookup runs first and inside the write transaction: later checks would refuse
  the plan the same workout completed, and simultaneous requests are serialised.
- The id is optional: old tabs and drafts keep saving, without this protection.
- Workout: the id lives in the local draft, so reloading or a second tab with that
  draft reuses it. Same content: success, nothing written. Different content: nothing
  is written and the person chooses between replacing the saved workout and keeping
  it, with the draft kept. Never replace unasked: the other version may be a tab left
  behind with fewer sets, or the saved workout may have been edited since.
- Food: there is no persistent draft, so the id is kept in memory per food until the
  server answers or fresh data shows whether it was saved. Repeating the same food
  corrects that entry to the quantity and meal now on screen, without asking.
  Another food is another entry and never replaces the first.
- Once confirmed, the next save is a new intention: identical workouts and repeated
  foods are legitimate. Deleting or undoing frees the id, so saving a kept draft
  after deleting its workout writes it again.
- Edits need no id: they already overwrite the same row.
- Not covered: body measurements and new catalogue products.

## Training metrics and weekly report

- `src/lib/set-metrics.ts` is the only definition of what a set is worth.
  `countsForProgress` excludes warm-ups from volume, records, 1RM, exercise charts,
  the dashboard and the report; they stay visible, marked, in the history. A session
  with only warm-ups still counts as a workout.
- 1RM (Epley) exists only for 1–12 repetitions with load > 0; otherwise it is null,
  never zero. It appears only on the exercise page, as "Máximo estimado para 1 repetição". An exercise whose every working set has 0 kg shows repetitions instead of kg.
- `src/lib/records.ts` is the only definition of a record, for the workouts list, the
  exercise page, the dashboard, the weekly report and its email. `findRecord` needs at
  least 3 earlier workouts of the exercise with comparable sets and returns at most one:
  - `load`: more weight than any earlier set, even for a single repetition;
  - `reps`: more repetitions with the heaviest load already used, never with a lighter
    one. Bodyweight work also has it without extra load;
  - `time`: the longest hold, by 5 s or more.
  An estimated maximum, a warm-up and cardio are never records. Compare by exercise ID,
  never by name.
- The dashboard, report and email compare the whole week with what came before its
  Monday; the workouts list and the exercise page compare each workout with every earlier
  one. The same exercise can so be marked in two workouts and appear once in the week.
- New loads rank first, then relative gain. The dashboard names the best record; page and
  email lead with `TOP_RECORDS`. Never show a count of records as a figure. A workout row
  is marked only for a new load, and only that of the exercise being filtered.
- Only sets written as their exercise is measured today are compared (`fitsMeasure`).
  Volume comes only from `load`. `reps` has load and repetition records but no 1RM:
  the body is part of the load and its weight is not in the set. In `time` the longest
  set is the record. `cardio` has no records, sets or volume: it counts as a workout and
  has its own totals line (sessions, duration, distance). No screen shows "0 kg".
- The report opens with one line: workouts, cardio time and the change in average weight,
  leaving out what does not exist. Instead of volume, which adds a leg press to a lateral
  raise, it shows working sets by main muscle group beside the whole week before; cardio
  also names the week before. Volume stays on the exercise page.
- The chart of `reps` exercises splits into "Sem peso extra" and "Com peso extra" once any
  session has extra load (`repsByLoad`); the tooltip gives the kg.
- Calorie and protein averages use only completed days with intake and always state how
  many. A day with any food of unknown protein leaves the protein average, except foods
  with 0 kcal (water, coffee), whose missing protein counts as 0. A day with an unreadable
  food snapshot is logged but never complete; it must not break the report. The goal shown
  is the one in force on the last day of the week, even with no completed day; each
  day is judged against the goal of that day.
- Kcal are whole per entry (`entryKcal`), as in the diary and Evolução; averages are
  rounded once, to whole kcal and grams. "0 kcal" is judged before that rounding.
- Logged days are shown as "n de 7", or "n de 2 dias até hoje" while the week is running,
  without judging. The waist compares the last measurement of the week with the last one
  before it, whose date is named. Weight compares weekly averages
  through `weeklyWeightChange`, never two isolated weigh-ins, and has no good/bad colour.
  Dashboard and Corpo compare the last 7 days with the 7 before. So does the report of the
  running week, or the same day would show two different changes; a finished week compares
  Monday to Sunday with the week before. Each text names its window.
- The email links to `/relatorios?semana=<Monday>`, so it opens the same week later on.

## Finished workout and sharing

`/workouts/<id>/treinei` tells a saved workout as something to be proud of. It is worked
out from the stored sets on every visit, so it also exists for old workouts, and only for
their owner (anyone else gets "not found").

- The total is `setsVolume`: repetitions × load as recorded, without warm-ups. It is never
  more than what was lifted. Dumbbells are recorded "por halter" and lunges "por perna", and
  the total counts one of each, because the set does not say how many were used. The
  extra load of `reps` and `time` work is left out, as in every volume of the app.
  Decimals are dropped, not rounded.
- `src/lib/lifted-comparison.ts` holds the things to compare with, their typical weights
  and where each came from. A total is told as a count up to 20% below it, or as "quase"
  within 7% above it; beyond the table, as "mais de". Never as more than was lifted.
  Halves exist only for objects. The workout ID picks the first comparison, so a
  reload repeats it and the next workout tells another.
- With load and cardio in the same workout, the cardio time leads the counts line
  ("45 min de cardio · 2 exercícios · 1 série").
- Without load it tells minutes of cardio, else repetitions, else time held, else "mais um
  treino". Old records (`isOldRecord`) are never read as any of these. Never "0 kg".
- No comment on the body. The page speaks to the person ("levantaste"); the picture
  speaks for them ("levantei").
- The picture holds only the total, the comparison, counts, the date and the app
  name: no name, email, body weight, notes, exercise names or link. The picture is drawn on
  the phone and nothing is sent to the server.
- The page, never the picture, also says "Treino guardado": it is the confirmation after
  saving, and stays true when opened from the history.
- The web cannot post to Instagram: "Partilhar no Instagram ou noutra app" opens the
  phone's own share sheet, and no text may promise more. The picture is ready before the tap, because iOS refuses to share
  after waiting. Closing the sheet is not an error. Where files cannot be shared, or sharing
  fails, "Partilhar no Instagram" saves the picture and opens Instagram, saying what to do
  there; "Guardar imagem" only saves it. There is no text to share.

## Machine photo recognition

- Entry UI: `src/components/machine-photo-picker.tsx`, used by `WorkoutForm`.
  Camera/file selection → local JPEG preparation → preview → explicit send →
  suggestions → user confirmation. Keep the manual catalogue usable.
- `POST /api/exercises/recognize` authenticates, checks same Origin, limits
  requests and actual streamed bytes, and fetches the catalogue server-side.
- `src/lib/machine-recognition.ts` supplies the schema, instructions and message
  parts; the OpenAI Responses and OpenRouter Chat Completions transport is shared
  in `src/lib/vision-request.ts`. Both must only be called from the server.
  Shared client schemas belong in `recognition-contract.ts`. Never import either
  module into client components.
- `AI_PROVIDER` selects openai (default) or openrouter. Both API keys are
  server-only; never add `NEXT_PUBLIC_`, log keys/images or return provider
  error bodies. OpenRouter defaults to deepseek/deepseek-v4.1-flash-1214; its
  configured model must support images and strict JSON Schema, except the explicit
  `z-ai/glm-5.3-flash` adapter which uses JSON mode plus server schema validation.
- Use `store: false` for OpenAI; OpenRouter requests `require_parameters: true`,
  `data_collection: "deny"`, `sort: "price"` and `max_price` (USD per million
  tokens, default 0.07 prompt / 0.30 completion in code; overridden only by both
  `OPENROUTER_MAX_PRICE_PROMPT` + `OPENROUTER_MAX_PRICE_COMPLETION`, positive,
  a half-set or invalid pair fails closed). When no endpoint
  fits, the call fails with the generic unavailable message, never a pricier
  fallback. Keep provider-specific privacy copy accurate.
  The app persists neither images nor recognition results.
  Browser canvas re-encoding removes original EXIF and reduces upload size.
  This does not promise zero retention by the API provider.
- Without a usable configuration (`availableAIConfig` returns null) the screens offer no
  AI and the routes answer 503. Never tell the client what is missing.
- An explanation is shown whole or cut at a sentence or word, never mid-word.
- Treat photo text and catalogue labels as untrusted data, not instructions.
  Validate model output and IDs against the server catalogue. Accept no match.
  With no match, choosing from the list and trying another photo are the primary
  actions; creating is secondary and opens a form that asks to confirm the name.
  Never create exercises without the user's explicit confirmation of a reviewed
  AI proposal, and never infer loads. Confidence labels are estimates.
- Limits: source photo 20 MB, JPEG upload 1 MiB, longest side 1280 px,
  catalogue 500 exercises, 25-second provider timeout (GLM 5.3 Flash: 120 seconds
  with max effort; browser 130 seconds, route maxDuration 150), 10 attempts/min/user
  per instance. Additionally, reserve an atomic DB quota before provider calls:
  `AI_DAILY_LIMIT` (default 20, 1–1000) per account/Lisbon calendar day.
  Failures also consume attempts. Every answer after a reservation carries the
  account's own remaining attempts in `x-ai-remaining`; the cards show them only at
  five or fewer, saying they are shared. This is not a monetary budget; configure
  provider credit limits. Retain edge protection for request floods.
- See [AI_RECOGNITION.md](AI_RECOGNITION.md) for configuration, privacy and validation.

## Calorie tracker

- `/calories` is a private diary/catalogue/settings surface; do not enable the
  viewed-user switcher or accept a caller-supplied owner ID.
- Nutrition is per 100 g OR per 100 ml; the consumed quantity uses that exact
  unit. Never treat one ml as one gram, kJ as kcal, or missing nutrients as zero.
  Sole exception: with 0 kcal, unstated protein, carbs and fat count as 0 g, here and
  in the weekly report; with energy, they make that nutrient partial for the day.
- Product input can declare a standard, serving, package or custom reference
  quantity. Validate raw values and normalize once on the server via
  `productInputSchema`; apply canonical nutrient limits after conversion.
  Optional `details.nutritionReference` preserves the editing basis/provenance;
  legacy products default to 100. Unchanged editing preserves canonical precision.
  Changing the reference explicitly keeps numbers or converts within one unit.
- An empty nutrition table applies valid reference edits immediately. Once any
  nutrient is filled (including zero), edits require an explicit convert/keep
  decision or cancellation. Pending/invalid reference edits block saving, retain
  the applied reference until resolved, and must not silently relabel nutrients.
  Reference input must retain focus and partial decimal strings while typing.
- A built-in food is always shown under its current name, also in old entries: `food-rows.ts`
  resolves it on read and the stored row does not change.
- Store immutable validated product snapshots on consumption entries. Editing a
  quantity with the same product retains its snapshot; product metadata edits
  must not rewrite history. Archive removes the product photo but keeps history.
- Goals are user-defined, effective from the current Lisbon day. Past days retain
  their goal. A day counts towards milestones only when explicitly completed
  and inside the user-configured range; missing days are not successes. Edits and
  deletions reopen the affected day. Never reward a deficit. Calories are only proposed by the
  plan in [AI nutritionist](#ai-nutritionist).
- New goals accept 800–10000 kcal, enforced on the server. Under 1200 the form asks
  for confirmation first, and over 5000 whether it is in kJ (client only). Lower goals saved earlier stay readable: never
  parse stored goals with `goalInputSchema`.
- Energy is added in whole kcal per entry (`entryKcal`, `nutritionTotal`), so entries,
  meals, days and periods add up and one day reads the same on every page. Round an
  average only once, when showing it. `goalRange` is the band shown and compared.
  Its lower end never goes under 1200 for goals of 1200 or more, nor under 800 for lower
  ones; a stored goal under 800 starts at itself. Never compute the band elsewhere.
  Whether an entry has no energy is decided on the unrounded value.
- Energy far from 4P + 4C + 9F (over 30% and 40 kcal per 100 g/ml, fibre at 0–2 kcal/g)
  shows a possible-kJ notice. It never blocks saving nor changes a value.
- `calorie_goals.protein_g` is the optional protein target in force from that day,
  always in grams: comparisons read only this column. For a g/kg target,
  `protein_per_kg` records the ratio and `protein_g` the grams resolved from the
  weight known when saving; `protein_per_kg` is null for a target typed in grams.
  A weight change never recalculates stored goals. Saving a goal without protein
  fields carries the current target forward.
- New tables: food_products, food_entries, calorie_goals, food_days (migration
  0003). Keep published 0000–0002 immutable.
- Switching calorie tabs retains an open product editor. Warn before discarding
  unsaved edits on cancellation/link navigation; do not claim persistent food drafts.
- Product photos are an explicit exception to transient workout photos: private
  JPEG thumbnails, up to 160 KB decoded, served via authenticated no-store
  `/api/calories/photos/[id]`. Never send all photo blobs in page props, cache
  them in the service worker, or expose them to the partner account.
- Food AI uses the existing server-only provider configuration and shared daily
  quota. Separate strict label reading from explicitly labelled estimates.
  Require review before saving and manual quantity confirmation in the diary.
- Migration 0004 adds private product `details` JSON: package size, single edible
  unit size and estimation flags/keys. Legacy products/snapshots use empty defaults.
  These sizes never replace the per-100 nutrition base. Quantity conversions must
  be positive, finite and <=10000 g/ml. History keeps the original details too.
- Show recognized package weight and its estimate flag as read-only context in
  the product form; explicitly show unknown AI package weight. Never extract
  grams from free-text explanations or confuse a serving with a whole package.
  Selecting/saving a product with known package weight prepares one whole package
  in the diary; users can change it and must explicitly save consumption.
- Product forms ask for mass/volume only to define a non-standard nutritional
  reference. A whole-package reference also supplies the known package quantity.
  Other package/unit conversions are resolved in the diary;
  unit/package modes are never disabled for missing metadata. Show conversion
  details there; explicit AI unit estimation sends only server-owned product
  name/brand/nutrition, not photos or diary, to the configured provider.
- `/api/calories/products/[id]/unit` authenticates, checks origin/ownership, shares
  the daily quota and preserves unknown sizes. Suggestions do not write to DB.
  Saving consumption computes grams server-side from the validated count/factor,
  snapshots that factor and remembers it for future new entries in one transaction.
  Editing history never updates catalogue conversion metadata or nutrition.
- The first food photo needs an explicit tap after reading the notice, which leaves
  out the AI provider at the owner's request (2026-12-22). That
  consent is stored per device, account and provider, and only then are new photos
  analysed at once. From then on keep the recipient visible and the way back available. Never
  auto-analyse over typed or saved values. Consent never skips the review. Read the
  consent when sending, not when the photo is chosen; the request names the provider
  shown and the server refuses any other. An answer never replaces values typed while
  waiting without an explicit tap.
- Reading the diary never throws because of one row: use `readableRows` and say how
  many entries were left out of a total.
- The day shown as today follows the Lisbon clock while the app stays open.
- `label-ai` requires a label reference and no estimated nutrient, whichever mode
  was requested; anything else is `estimate-ai`.
- Food photo input is one OS file picker (camera/gallery choices vary by device).
  Default analysis permits estimates; label-only mode rejects any estimated fields.
  Mark estimates per nutrient and for package/unit sizes. No package weight without
  sufficient cues, no inferred consumed count, no solving unknown macros from kcal.
- Photo AI transcribes nutrients with a structured reference, without normalizing;
  the server converts to the canonical base. Prefer the per-100 column if present.
  With no identifiable basis, estimate mode proposes 100 g (100 ml only with
  volumetric evidence), visibly marked assumed and requiring review. Never attach
  readable per-serving numbers to a guessed 100 g basis; ask for the missing mass.
  Strict label mode rejects assumed bases. Unit estimation retains trusted nutrition.
- One-tap logging repeats an owned entry chosen by id: the server rebuilds it, never
  trusting nutrition or quantities from the client. It uses the current catalogue
  product while active (same unit), or the entry's own snapshot once archived, and
  keeps the count and unit weight. If the count no longer fits the limits with the
  current serving, the entry is repeated from its own snapshot. The original entry and the catalogue never change.
- Built-in foods (`src/lib/base-foods.ts`) are read-only and shared. Logging one sends
  only its slug; the server finds or creates the account's private product, with its own
  values, in the transaction that writes the entry. `details.baseFood` marks that copy:
  only the server writes it and `saveFoodProduct` always removes it. Never add a
  `source` value for it: version 1.0.0 rejects unknown sources, so a rollback would make
  those rows unreadable. The usual portion is stored as a serving. Published slugs are
  never renamed or reused.
- Built-in foods whose energy was calculated show as an estimate. The source credit
  lives in `CREDITOS.txt` and, by the owner's decision, is not shown in the app.
- Frequent foods are private, ranked over the latest 200 entries and independent of
  the day on screen. Undo deletes one entry by id and owner, and completes the day
  again only when that logging reopened it. Double taps are ignored while writing.
- An entry snapshot may carry `portion` (`pieces`, `package` or `serving`, with the
  amount). It only describes how the quantity was entered; `quantity` stays the
  truth, and older snapshots without it remain valid. A label serving uses
  `nutritionReference` from the server; the client sends the amount only. Default
  mode: serving, then package, then g/ml.
- Catalogue-origin saves stay in Products; diary-origin creation returns to
  quantity confirmation, preserving day/meal.
- OFF store filters cover Continente, Lidl, Pingo Doce, Mercadona and Aldi. These
  are collaborative samples, not complete retailer catalogues.
- AI waiting UI shows elapsed time, reduced-motion-safe animation and cancellation,
  never invented percentage progress or hidden reasoning. Food cancellation preserves
  the photo/fields and ignores late responses; already-dispatched calls may be billed.
- GLM may return unknown brand as null: normalize only that optional metadata to
  empty string. Nutrition validation stays strict. Explanations are bounded at 1000.
- Open Food Facts is a collaborative, non-official retailer source. Keep ODbL
  data / CC BY-SA photo attribution and source URLs. Only its fixed API host and
  images.openfoodfacts.org image host are allowed. No retailer scraping, no
  automatic public uploads of private photos. Handle unavailable/incomplete data.
- See [CALORIES.md](CALORIES.md) for research, privacy, assumptions and validation.

## AI nutritionist

- `/calories/nutricionista`. `calculatePlan` (`src/lib/nutrition-plan.ts`) is the only source
  of the numbers; formulas, limits and sources are in [NUTRITION_PLAN.md](NUTRITION_PLAN.md).
  Change both together. The model never calculates, changes or saves a target.
- A plan becomes a goal only when accepted. The server recalculates it and saves nothing if
  its kcal or protein differ from those on screen (`plan_changed`). It takes effect today;
  earlier days keep their goal.
- Início has one card for it (`home-card.tsx`), by the owner's decision (1.3.2) and instead of
  a tab: the invitation without a plan, then the next meal by the clock. It never names foods
  while one of them is blocked, and invites nobody whose data asks for a professional.
- Adults only. There is no health question before the form, by the owner's decision (1.3.1).
  The limits of `calculatePlan` and the referrals in answers stay.
- `nutrition_profiles` (migration 0018) has one row per account. Weight, height and body fat
  stay in `body_metrics`; a value left as the form offered it is not a new measurement.
- Weight is the only target. Body fat is optional and moves protein within limits, never
  energy. Muscle mass is not asked for: devices use the name for different things.
- Questions use the provider, model and daily quota of the photos. Nothing asked or answered
  is stored. The first send needs its own consent, apart from the one for photos, which names
  the recipient and links to the privacy page; it is withdrawn in Conta. Keep that question,
  the privacy page and `buildAdviceContext` in step.
- A question may also ask to change the food plan. The model returns single steps (swap,
  add, remove, more, less), never grams nor whole meals: asked for whole meals, the real model
  forgot foods that were to stay, and the proposal took them away. `proposeChange` checks
  every food against the restrictions, before and after `changeMeals`, and one wrong food
  refuses it all. The schema lists, for each meal still to eat, only the foods that fit it,
  and refused steps are asked for once more within the same quota unit. Asked for more
  protein, the real model twice proposed a food with less: `givesMoreProtein` checks it, and the
  schema then only offers foods rich in protein.
  Other amounts move too, so an answer that says the rest stays the same is replaced. It is a proposal: nothing is saved until accepted. A statement of an allergy never gives a proposal (`allergy-statement.ts`):
  it has to be marked in the list, or it would protect one meal only.
- The app gives no recipes and no cooking instructions, by the owner's decision; answers
  must decline them too.
- Food names and the question reach the model as untrusted, delimited text.
- For `eating_disorder` and `emergency` the server replaces the answer with a fixed text and
  the screen hides every number. Explicit signs in the question are caught before anything is
  sent, without spending quota. Keep `NUTRITIONIST_RULES` as the one place for health rules.
- Meals use only `planFoods`, the built-in foods with reviewed allergens. Those of
  `diary-food-list.ts` can be searched and logged, and never enter a plan, by hand included. Allergies must be answered first, "none" included. Code
  removes every food that has or may have a restriction before the model sees the list, and
  checks again on swap, on save and when a saved day is read. Never relax a restriction to
  make a day possible: refuse. `meal-food-traits.ts` lists "may contain" as contained; when
  sources disagree, keep the allergen.
- The model only picks foods. `balanceMeals` sets the grams and enforces the limits in
  [NUTRITION_PLAN.md](NUTRITION_PLAN.md#refeições). Swaps and amounts never use the model or
  quota. Foods marked `occasional` (sweets, salt cod) are the person's to choose and are not
  sent when composing. Composing a day costs one request and does not send the restrictions; questions do.
- The usual training time is optional and lives in `food_preferences`; absent means never asked
  and behaves like `varies`. It is a preference: it gives way to restrictions, the goal and a
  better plate, and never makes a day impossible. It is sent when composing (`TRAINING_RULES`)
  and in questions, as the meals before and after: without it the real model answered "what do
  I eat before training?" in general terms and ignored the plan.
- Lactose alone keeps the dairy sold without it, named by `foodNameFor` ("… sem lactose") and
  with the ordinary nutrients. A milk allergy always removes all dairy, those included.
- Only energy and protein are goals. Carbohydrates and fat (`energyMacros`) guide how a day is
  composed and are shown beside it, but a person's own change is never flagged for them.
- "Registar no diário" logs one meal of the saved plan, today only. The submission id comes from
  the date and the meal, so a retry, a stale tab or a recomposed day cannot log it twice.
  Changing the plan never touches the diary.
- A meal with anything in today's diary counts as eaten, whatever its origin: the real food
  replaces the planned one in the totals. `adjustToEaten` then moves only the other meals,
  between 70 % and 130 % of the usual plan, and is saved in `today_plan` for that Lisbon day
  only. Never suggest skipping a meal or making up for it the next day. An unknown value is
  left out and announced, never shown as 0.
- "Não gosto" uses `avoidFood`, which changes one food: replacing the whole list from a stale
  tab could erase an allergy.
- In free answers restrictions rest on the prompt. `forbidden-words.ts` drops suggestions that
  name a forbidden food and the screen shows a reminder; neither is proof. Never call a food
  safe, and tell people to check labels whenever they have a restriction or avoid any food.
- The rules were written and reviewed by AI agents. Never state or imply, in the app or in
  the docs, that a registered nutritionist validated them.
