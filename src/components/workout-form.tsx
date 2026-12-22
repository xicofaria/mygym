"use client";

import type { AIProvider } from "@/lib/ai-config";
import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useTransition,
} from "react";
import { flushSync } from "react-dom";
import { useRouter, unstable_rethrow } from "next/navigation";
import { createWorkout, updateWorkout } from "@/app/(app)/workouts/actions";
import { fmtDate, toDateInputValue } from "@/lib/format";
import {
  DRAFT_RESTORED,
  draftFailureMessage,
} from "@/lib/draft-messages";
import {
  readLocalDraft,
  removeLocalDraft,
  writeLocalDraft,
} from "@/lib/local-draft";
import type { Measure } from "@/lib/exercise-measure";
import type { LastPerformance } from "@/lib/last-performance";
import { isSubmissionId, newSubmissionId } from "@/lib/submission-id";
import { showToast } from "@/lib/toast";
import { MachinePhotoPicker } from "@/components/machine-photo-picker";
import { SuggestedExerciseForm } from "@/components/suggested-exercise-form";
import { RestTimer, type RestTimerHandle } from "@/components/rest-timer";
import {
  labelOwnDuplicates,
  type SearchableExercise,
} from "@/lib/exercise-catalog";
import {
  isWorkoutDraft,
  removeLegacyWorkoutDrafts,
  workoutDraftKey,
} from "@/lib/workout-draft";
import { isTrainingDay } from "@/lib/rest-timer";
import { isPlausibleDate } from "@/lib/workout-calendar";
import {
  initialWorkoutFormState,
  workoutFormReducer,
  type WorkoutStart,
} from "./workout/form-state";
import {
  ChangeExerciseSheet,
  type ExerciseChange,
} from "./workout/change-exercise-sheet";
import { ExerciseChoice } from "./workout/exercise-choice";
import { SetGroup } from "./workout/set-group";
import { pendingText } from "./workout/pending-text";
import {
  confirmRow,
  groupRows,
  isComplete,
  isStarted,
  labelRows,
  losesSets,
  measureOf,
  readRow,
  readRows,
  type RowError,
} from "./workout/set-rows";
import { WorkoutDate } from "./workout/workout-date";
import { useLastPerformance } from "./workout/use-last-performance";

type Ex = SearchableExercise;

export function WorkoutForm({
  userId,
  exercises,
  start: initialSets,
  initialDate,
  initialNotes,
  draftScope = "",
  lastPerformance: initialPerformance,
  lastPerformanceDate,
  workoutId,
  plannedWorkoutId,
  resuming = false,
  favoriteIds = [],
  aiProvider = "openai",
}: {
  userId: number;
  exercises: Ex[];
  start: WorkoutStart;
  initialDate?: string;
  initialNotes?: string;
  /** Distinguishes drafts of forms opened with different prefills, so a draft
   * left on the blank form never overwrites an explicit date or template. */
  draftScope?: string;
  /** What came before `lastPerformanceDate`; asked again if the date changes. */
  lastPerformance: LastPerformance;
  lastPerformanceDate: string;
  workoutId?: number;
  /** Exact plan this new session completes. Never accepted when editing. */
  plannedWorkoutId?: number;
  /** Came from a "Continuar treino" link: the choice is already made. */
  resuming?: boolean;
  favoriteIds?: number[];
  aiProvider?: AIProvider;
}) {
  const router = useRouter();
  const [extraExercises, setExtraExercises] = useState<Ex[]>([]);
  const allExercises = useMemo(() => {
    const known = new Set(exercises.map((ex) => ex.id));
    return labelOwnDuplicates([
      ...exercises,
      ...extraExercises.filter((ex) => !known.has(ex.id)),
    ]);
  }, [exercises, extraExercises]);
  const [state, dispatch] = useReducer(
    workoutFormReducer,
    {
      start: initialSets,
      date: initialDate ?? toDateInputValue(),
      notes: initialNotes,
      performance: initialPerformance,
      measures: new Map(exercises.map((ex) => [ex.id, ex.measure])),
    },
    initialWorkoutFormState,
  );
  const {
    date,
    notes,
    rows,
    suggestionsDate,
    dirty,
    draftReady,
    restoredDraft,
    draftSaved,
    needsResumeChoice,
    rowError,
    error,
    choosing,
  } = state;
  const exerciseNames = useMemo(
    () => new Map(allExercises.map((ex) => [ex.id, ex.name])),
    [allExercises],
  );
  const lastPerformance = useLastPerformance(
    { date: lastPerformanceDate, performance: initialPerformance },
    date,
    workoutId,
  );
  useEffect(() => {
    if (lastPerformance)
      dispatch({ type: "performance", date, performance: lastPerformance });
    // A draft restored on the same date may still be missing its suggestions.
  }, [date, lastPerformance, suggestionsDate]);
  const [pending, start] = useTransition();
  /** Open below the sets, for whoever does not find the exercise. */
  const [helper, setHelper] = useState<"photo" | "create" | null>(null);
  const [change, setChange] = useState<ExerciseChange | null>(null);
  const submittingRef = useRef(false);
  /** Kept in the draft: a reload, or another tab with it, saves the same workout. */
  const submissionIdRef = useRef("");
  const formRef = useRef<HTMLFormElement>(null);
  const restRef = useRef<RestTimerHandle>(null);
  const addExerciseRef = useRef<HTMLButtonElement>(null);
  const draftKey = workoutDraftKey(userId, workoutId, draftScope);
  const setError = (message: string | null) =>
    dispatch({ type: "error", message });
  const setDraftSaved = (saved: boolean) =>
    dispatch({ type: "draftSaved", saved });

  useEffect(() => {
    removeLegacyWorkoutDrafts(localStorage, workoutId, draftScope);
    const draft = readLocalDraft(localStorage, draftKey, isWorkoutDraft);
    submissionIdRef.current = isSubmissionId(draft?.submissionId)
      ? draft.submissionId
      : newSubmissionId();
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      dispatch({
        type: "loaded",
        draft,
        needsResumeChoice:
          draft != null &&
          workoutId == null &&
          !resuming &&
          draft.date !== toDateInputValue(),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [draftKey, draftScope, resuming, workoutId]);

  useEffect(() => {
    if (!draftReady || !dirty || needsResumeChoice || submittingRef.current) return;
    const saved = writeLocalDraft(localStorage, draftKey, { date, notes, rows, suggestionsDate, submissionId: submissionIdRef.current });
    queueMicrotask(() => dispatch({ type: "draftSaved", saved }));
  }, [date, dirty, draftKey, draftReady, needsResumeChoice, notes, rows, suggestionsDate]);

  // A new object on every attempt, so saving again goes back to the field.
  useEffect(() => {
    if (!rowError) return;
    const field = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
  }, [rowError]);

  function save() {
    if (submittingRef.current || needsResumeChoice) return;
    setError(null);
    if (!isPlausibleDate(date)) {
      setError(
        date
          ? "Confirma o ano na data do treino."
          : "Indica a data do treino.",
      );
      return;
    }
    const read = readRows(rows, exerciseNames);
    if ("error" in read) {
      dispatch({ type: "invalid", error: read.error });
      return;
    }
    const { entries } = read;
    if (entries.length === 0) {
      setError(
        "Ainda não há séries feitas. Toca em ✓ no que fizeste ou escreve os valores.",
      );
      return;
    }

    const submissionId = submissionIdRef.current;
    const draft = { date, notes, rows, suggestionsDate, submissionId };
    submittingRef.current = true;
    setDraftSaved(writeLocalDraft(localStorage, draftKey, draft));

    start(async () => {
      try {
        const input = {
          date,
          notes: notes || undefined,
          entries,
        };
        let res =
          workoutId == null
            ? await createWorkout({
                ...input,
                submissionId,
                plannedWorkoutId:
                  plannedWorkoutId != null && date === initialDate
                    ? plannedWorkoutId
                    : undefined,
              })
            : await updateWorkout(workoutId, input);
        if ("differsFrom" in res && res.differsFrom != null) {
          if (
            !window.confirm(
              "Este treino já estava guardado, mas com dados diferentes. Substituir o treino guardado pelo que está neste ecrã?",
            )
          ) {
            submittingRef.current = false;
            showToast("O treino guardado não mudou. Este rascunho mantém-se.");
            return;
          }
          res = await updateWorkout(res.differsFrom, input);
        }
        if (res.error) {
          submittingRef.current = false;
          setDraftSaved(writeLocalDraft(localStorage, draftKey, draft));
          setError(res.error);
          return;
        }
        // Clear only after the server confirms the write.
        removeLocalDraft(localStorage, draftKey);
        dispatch({ type: "saved" });
        submittingRef.current = false;
        showToast(workoutId == null ? "Treino guardado." : "Alterações guardadas.");
        router.push("/workouts");
      } catch (cause) {
        // Not `useAction`: the message depends on whether the draft survived.
        unstable_rethrow(cause);
        submittingRef.current = false;
        const saved = writeLocalDraft(localStorage, draftKey, draft);
        setDraftSaved(saved);
        setError(draftFailureMessage(cause, saved));
      }
    });
  }

  if (allExercises.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Adiciona primeiro um exercício ao catálogo e depois regista aqui as tuas
        séries.
      </p>
    );
  }

  const measureById = (exerciseId: number) =>
    allExercises.find((ex) => ex.id === exerciseId)?.measure ?? "load";

  /** One just created is not in the list yet: its measure comes with it. */
  function addExercise(
    exerciseId: number,
    measure: Measure = measureById(exerciseId),
  ) {
    const at = rows.length;
    // The choice, or the photo card below the sets, gives way to the new ones.
    flushSync(() => {
      setHelper(null);
      dispatch({
        type: "useExercise",
        exerciseId,
        measure,
        session: lastPerformance?.[exerciseId]?.sets,
      });
    });
    focusBlock(at);
  }
  function focusBlock(row: number) {
    const field = document.getElementById(`done-${row}`);
    field?.scrollIntoView({ block: "center" });
    // The block, not the field: a phone would open its keyboard over the sets.
    field?.closest("section")?.focus({ preventScroll: true });
  }
  function changeExercise(indices: number[], exerciseId: number) {
    const group = indices.map((index) => rows[index]);
    const from = group[0].exerciseId;
    if (from === exerciseId) return;
    if (!group.some(isStarted))
      return applyChange("setGroupExercise", { indices, exerciseId });
    setChange({
      indices,
      exerciseId,
      from: exerciseNames.get(from) ?? "outro exercício",
      to: exerciseNames.get(exerciseId) ?? "",
      loses: losesSets(group, measureById(exerciseId)),
    });
  }
  function applyChange(
    type: "setGroupExercise" | "splitGroup",
    { indices, exerciseId }: Pick<ExerciseChange, "indices" | "exerciseId">,
  ) {
    // Closed first: the sheet gives focus back to the list of exercises.
    flushSync(() => {
      setChange(null);
      dispatch({
        type,
        indices,
        exerciseId,
        measure: measureById(exerciseId),
        session: lastPerformance?.[exerciseId]?.sets,
      });
    });
    if (type === "splitGroup")
      focusBlock(
        indices[0] + indices.filter((index) => isStarted(rows[index])).length,
      );
  }
  function addCreated(exercise: {
    id: number;
    name: string;
    measure: Measure;
  }) {
    setExtraExercises((current) =>
      current.some((ex) => ex.id === exercise.id)
        ? current
        : [...current, { ...exercise, userId }],
    );
    addExercise(exercise.id, exercise.measure);
    showToast(`«${exercise.name}» criado e adicionado ao treino.`);
  }
  function togglePhoto() {
    if (helper === "photo") return setHelper(null);
    flushSync(() => setHelper("photo"));
    const camera = formRef.current?.querySelector<HTMLButtonElement>(
      '[aria-label="Identificação por fotografia"] button',
    );
    camera?.scrollIntoView({ block: "center" });
    camera?.focus({ preventScroll: true });
  }
  function chooseExercise() {
    // Render first, always: the photo card collapses and would move the target.
    flushSync(() => dispatch({ type: "choosing", open: true }));
    focusSearch();
  }
  function focusSearch() {
    const search = formRef.current?.querySelector<HTMLInputElement>(
      '[data-exercise-search="0"]',
    );
    search?.scrollIntoView({ block: "center" });
    search?.focus({ preventScroll: true });
  }
  function cancelChoice() {
    flushSync(() => dispatch({ type: "choosing", open: false }));
    addExerciseRef.current?.focus();
  }
  const recentIds = Object.entries(lastPerformance ?? initialPerformance)
    .sort((a, b) => b[1].date.localeCompare(a[1].date))
    .map(([id]) => Number(id));

  const groups = groupRows(rows);
  const labels = labelRows(rows, exerciseNames);
  const unsaved = pendingText(rows);

  function confirmSets(indices: number[]) {
    const ready: number[] = [];
    let missing: RowError | null = null;
    for (const index of indices) {
      const read = readRow(
        confirmRow(rows[index]),
        labels[index],
        exerciseNames.get(rows[index].exerciseId),
      );
      if (!("error" in read)) ready.push(index);
      else missing ??= { ...read.error, index };
    }
    if (ready.length > 0) dispatch({ type: "confirm", indices: ready });
    if (missing) dispatch({ type: "invalid", error: missing });
    // Nobody rests between sets of a treadmill.
    if (ready.some((index) => measureOf(rows[index]) !== "cardio"))
      startRest();
  }

  // Typing up a session from another day is not training: nobody is resting.
  function startRest() {
    if (isTrainingDay(date, Date.now())) restRef.current?.setDone();
  }

  function discard() {
    const question =
      workoutId == null
        ? "Descartar este treino? O que escreveste é apagado deste dispositivo."
        : "Descartar as alterações deste treino? O treino guardado não muda.";
    if (!window.confirm(question)) return;
    removeLocalDraft(localStorage, draftKey);
    dispatch({ type: "discarded" });
    router.push("/workouts");
  }

  function addSet(after: number) {
    if (!rows[after].done && isComplete(rows[after])) startRest();
    dispatch({ type: "addSet", after });
  }

  return (
    // Nothing here submits the form: Enter ("Ir" on a phone keyboard) in the
    // middle of a session used to save the workout and leave the page.
    <form
      ref={formRef}
      onSubmit={(event) => event.preventDefault()}
      aria-busy={pending}
      // Focused controls stop clear of the app header and of the fixed bars.
      className="flex flex-col gap-4 [&_:is(a,button,input,select)]:scroll-mt-20 [&_:is(a,button,input,select)]:scroll-mb-48"
    >
      {needsResumeChoice && <section aria-label="Retomar rascunho" className="card flex flex-col gap-3">
        <h2 className="font-semibold">Tens um treino de {fmtDate(date)} por guardar</h2>
        <p className="text-sm">Continuar mantém a data original. Começar hoje conserva este rascunho para o retomares em Treinos.</p>
        <button type="button" className="btn-primary" onClick={() => dispatch({ type: "resume" })}>Continuar este treino</button>
        <button type="button" className="btn-ghost" onClick={() => router.push(`/workouts/new?session=${crypto.randomUUID()}`)}>Começar um treino hoje</button>
      </section>}
      <fieldset disabled={pending || needsResumeChoice || !draftReady} className="contents">
      {restoredDraft && (
        <p
          role="status"
          className="text-sm font-medium text-amber-700 dark:text-amber-300"
        >
          {DRAFT_RESTORED}
        </p>
      )}
      <WorkoutDate
        value={date}
        onChange={(value) => dispatch({ type: "date", value })}
      />

      <h2 className="sr-only">Exercícios e séries</h2>
      <div className="flex flex-col gap-4">
        {groups.map((group, position) => (
          <SetGroup
            // Not the first row's ID: removing that set would remount the block.
            key={position}
            position={position + 1}
            exerciseId={group.exerciseId}
            exerciseName={exerciseNames.get(group.exerciseId)}
            indices={group.indices}
            rows={rows}
            labels={labels}
            error={rowError}
            exercises={allExercises}
            favoriteIds={favoriteIds}
            recentIds={recentIds}
            lastPerformance={lastPerformance}
            onConfirm={confirmSets}
            onAddSet={addSet}
            onChangeExercise={changeExercise}
            onEmpty={focusSearch}
            dispatch={dispatch}
          />
        ))}
        {choosing && (
          <ExerciseChoice
            position={groups.length + 1}
            exercises={allExercises}
            favoriteIds={favoriteIds}
            recentIds={recentIds}
            onChoose={(exerciseId) => addExercise(exerciseId)}
            onCancel={rows.length > 0 ? cancelChoice : undefined}
          />
        )}
      </div>

      {rows.length > 0 && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Só fica guardado o que escreves ou marcas com ✓. Os valores a cinzento
          são sugestões.
        </p>
      )}

      {!choosing && (
        <button
          ref={addExerciseRef}
          type="button"
          className="btn-ghost min-h-12"
          onClick={chooseExercise}
        >
          + Adicionar outro exercício
        </button>
      )}

      <section aria-labelledby="missing-exercise">
        <p
          id="missing-exercise"
          className="text-sm text-zinc-600 dark:text-zinc-400"
        >
          Não encontras o exercício?
        </p>
        <div className="flex flex-wrap gap-x-6">
          <button
            type="button"
            aria-expanded={helper === "photo"}
            className="min-h-11 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
            onClick={togglePhoto}
          >
            Fotografar máquina
          </button>
          {/* The photo card has its own, filled in with what the photo shows. */}
          {helper !== "photo" && (
            <button
              type="button"
              aria-expanded={helper === "create"}
              className="min-h-11 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
              onClick={() => setHelper(helper === "create" ? null : "create")}
            >
              Criar exercício
            </button>
          )}
        </div>
        {helper === "create" && (
          <SuggestedExerciseForm
            suggestion={{ name: "", muscleGroup: "", aliases: "", equipment: "" }}
            disabled={pending}
            onCreated={addCreated}
            onCancel={() => setHelper(null)}
          />
        )}
        {helper === "photo" && (
          <MachinePhotoPicker
            provider={aiProvider}
            exercises={allExercises}
            disabled={pending}
            onSelect={(exerciseId) => addExercise(exerciseId)}
            onChooseFromList={chooseExercise}
            onCreated={addCreated}
          />
        )}
      </section>

      <div>
        <label className="label" htmlFor="workout-notes">
          Notas (opcional)
        </label>
        <input
          id="workout-notes"
          className="input"
          value={notes}
          onChange={(e) => dispatch({ type: "notes", value: e.target.value })}
          placeholder="Como correu?"
          enterKeyHint="done"
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {dirty && (
          <div className="mt-1 flex items-center justify-between gap-4">
            <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
              {pending || error
                ? ""
                : draftSaved
                  ? "Rascunho guardado neste dispositivo"
                  : "Não foi possível guardar o rascunho neste dispositivo. Mantém o formulário aberto até guardar o treino."}
            </p>
            <button
              type="button"
              className="min-h-11 shrink-0 text-sm font-semibold text-red-700 dark:text-red-400"
              onClick={discard}
            >
              {workoutId == null ? "Descartar treino" : "Descartar alterações"}
            </button>
          </div>
        )}
      </div>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-10 -mx-4 border-t border-black/10 bg-background px-4 pt-3 pb-4 dark:border-white/10">
        {error && (
          <p
            role="alert"
            className="mb-2 text-sm font-medium text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}
        {unsaved && !error && (
          <p className="mb-2 text-xs text-zinc-600 dark:text-zinc-400">
            {unsaved}
          </p>
        )}
        <div className="flex gap-2">
        <RestTimer ref={restRef} userId={userId} />
        <button
          type="button"
          className="btn-primary min-h-12 flex-1 px-2"
          disabled={pending}
          onClick={save}
        >
          {pending
            ? "A guardar…"
            : workoutId == null
              ? "Guardar treino"
              : "Guardar alterações"}
        </button>
        </div>
      </div>
      </fieldset>
      <ChangeExerciseSheet
        change={change}
        onAdd={() => change && applyChange("splitGroup", change)}
        onCorrect={() => change && applyChange("setGroupExercise", change)}
        onCancel={() => setChange(null)}
      />
    </form>
  );
}
