"use client";

import type { AIProvider } from "@/lib/ai-config";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useTransition,
  type ReactNode,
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
import { suggestedSets, type LastPerformance } from "@/lib/last-performance";
import { isSubmissionId, newSubmissionId } from "@/lib/submission-id";
import { showToast } from "@/lib/toast";
import { useAIStatus } from "@/components/ai-status";
import { MachinePhotoPicker } from "@/components/machine-photo-picker";
import { NewExerciseSheet } from "@/components/new-exercise-sheet";
import { SuggestedExerciseForm } from "@/components/suggested-exercise-form";
import { RestTimer, type RestTimerHandle } from "@/components/rest-timer";
import { TemplateExerciseSheet } from "@/components/template-exercise-sheet";
import {
  labelOwnDuplicates,
  type SearchableExercise,
} from "@/lib/exercise-catalog";
import {
  isWorkoutDraft,
  removeLegacyWorkoutDrafts,
  workoutDraftKey,
} from "@/lib/workout-draft";
import { endRest, isTrainingDay } from "@/lib/rest-timer";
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
import { blockInUse } from "./workout/block-in-use";
import { SetGroup } from "./workout/set-group";
import { pendingText } from "./workout/pending-text";
import {
  confirmRow,
  groupRows,
  isComplete,
  isPending,
  isStarted,
  isWarmup,
  labelRows,
  losesSets,
  measureOf,
  readRow,
  readRows,
  type RowError,
  type WorkoutRow,
} from "./workout/set-rows";
import {
  findUnlikelyWeight,
  type TrustedWeights,
  type UnlikelyWeight,
} from "./workout/unlikely-weight";
import { QuestionSheet } from "./workout/question-sheet";
import {
  countLeft,
  findUnsaidLoad,
  finishQuestion,
  loadQuestion,
  weightQuestion,
} from "./workout/questions";
import { isFutureDate, WorkoutDate } from "./workout/workout-date";
import { useLastPerformance } from "./workout/use-last-performance";

type Ex = SearchableExercise;

/** What to go on with once an unlikely weight is said to be right. */
type Resume =
  | { type: "confirm"; indices: number[] }
  | { type: "addSet"; after: number }
  | { type: "save" };

/** Asked one at a time; the answer goes on with what was being done. */
type Question =
  | { type: "finish" }
  | { type: "load"; indices: number[] }
  | (UnlikelyWeight & { type: "weight"; resume: Resume });

/** Of a block with one line, in pixels. */
const FOLDED_HEIGHT = 48;

/** Older ones are found by name or in the whole list. */
const RECENT_EXERCISES = 8;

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
  templateId,
  repeatOf,
  name,
  todayHref = "/workouts/new",
  templates,
  resuming = false,
  favoriteIds = [],
  starting,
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
  /** The template it started from, which names the workout. */
  templateId?: number;
  /** The workout it repeats, which names it when there is no template. */
  repeatOf?: number;
  /** Of its plan, template or repeated workout, for the draft. */
  name?: string;
  /** Where to start another one today, keeping an open plan. */
  todayHref?: string;
  /** Choice of a template. Gone once there is work it would hide. */
  templates?: ReactNode;
  /** Came from a "Continuar treino" link: the choice is already made. */
  resuming?: boolean;
  favoriteIds?: number[];
  /** Few workouts so far: the choice of exercises suggests where to start. */
  starting: boolean;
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
    trustedWeights,
    used,
    dirty,
    draftReady,
    restoredDraft,
    resumedSets,
    draftSaved,
    needsResumeChoice,
    rowError,
    error,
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
  const { available: photoAvailable } = useAIStatus();
  /** Open below the sets, for whoever does not find the exercise. */
  const [helper, setHelper] = useState<"photo" | "create" | null>(null);
  const [change, setChange] = useState<ExerciseChange | null>(null);
  /** The rows to get another exercise, or `new` for one more. */
  const [choosing, setChoosing] = useState<number[] | "new" | null>(null);
  /** Name of an exercise the list does not have, being created over it. */
  const [creating, setCreating] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  /** Left undone when the person said it was over: a retry does not ask again. */
  const finishedWith = useRef(0);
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
    const saved = writeLocalDraft(localStorage, draftKey, { date, notes, rows, suggestionsDate, trustedWeights, name, submissionId: submissionIdRef.current });
    queueMicrotask(() => dispatch({ type: "draftSaved", saved }));
  }, [date, dirty, draftKey, draftReady, name, needsResumeChoice, notes, rows, suggestionsDate, trustedWeights]);

  // A new object on every attempt, so saving again goes back to the field.
  useEffect(() => {
    if (!rowError) return;
    const field = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [data-invalid]',
    );
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
  }, [rowError]);

  // Blocks fold above the set just touched. Safari does not make up for that,
  // and the next tap would land on something else.
  const touched = useRef<{ block: Element; top: number } | null>(null);
  /** Positions of finished blocks with no room to fold yet. */
  const [keptOpen, setKeptOpen] = useState<number[]>([]);
  function keepInPlace(event: {
    target: EventTarget;
    currentTarget: HTMLElement;
  }) {
    const block = (event.target as Element).closest("section");
    if (!block) return;
    // Near the top the page cannot scroll back what a block above gives up.
    const blocks = [...event.currentTarget.children];
    let room = window.scrollY;
    const kept = blocks.slice(0, blocks.indexOf(block)).flatMap((above, position) => {
      const given = Math.max(0, above.clientHeight - FOLDED_HEIGHT);
      if (given > room) return [position];
      room -= given;
      return [];
    });
    if (kept.join() !== keptOpen.join()) setKeptOpen(kept);
    touched.current = { block, top: block.getBoundingClientRect().top };
    requestAnimationFrame(() => {
      touched.current = null;
    });
  }
  useLayoutEffect(() => {
    if (!touched.current?.block.isConnected) return;
    const { block, top } = touched.current;
    const moved = block.getBoundingClientRect().top - top;
    if (moved !== 0) window.scrollBy(0, moved);
  });

  /** Asks about a weight that looks like a typo. True when the answer is due. */
  function asksAbout(
    sets: { index: number; row: WorkoutRow }[],
    resume: Resume,
    trusted: TrustedWeights,
  ): boolean {
    const found = findUnlikelyWeight(
      sets,
      lastPerformance ?? initialPerformance,
      trusted,
      new Map(allExercises.map((exercise) => [exercise.id, exercise])),
    );
    if (found) setQuestion({ type: "weight", ...found, resume });
    return found != null;
  }
  /** Closes it without going on, at the field it was about. */
  function correct() {
    const index =
      question?.type === "weight"
        ? question.index
        : question?.type === "load"
          ? question.indices[0]
          : null;
    // Closed first: the sheet gives focus back to the button that opened it.
    flushSync(() => {
      setQuestion(null);
      if (index != null) dispatch({ type: "use", ids: [rows[index].id] });
    });
    if (index == null) return;
    const field = document.getElementById(`weight-${index}`);
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
  }
  function answer(option: 0 | 1) {
    if (!question) return;
    if (question.type === "finish") {
      if (option === 0) return correct();
      finishedWith.current = countLeft(rows);
      flushSync(() => setQuestion(null));
      return save();
    }
    if (question.type === "load") {
      const { indices } = question;
      // Done either way: with what was in grey, or with the field left empty.
      const next = rows.map((row, index) =>
        !indices.includes(index)
          ? row
          : option === 0
            ? confirmRow(row)
            : { ...row, done: true },
      );
      flushSync(() => {
        setQuestion(null);
        if (option === 0) dispatch({ type: "confirm", indices });
        else
          for (const index of indices)
            dispatch({ type: "updateRow", index, patch: { done: true } });
      });
      return save(trustedWeights, next);
    }
    if (option === 0) return correct();
    const { exerciseId, weight, resume } = question;
    const trusted = { ...trustedWeights, [exerciseId]: weight };
    flushSync(() => {
      setQuestion(null);
      dispatch({ type: "trustWeight", exerciseId, weight });
    });
    if (resume.type === "confirm") confirmSets(resume.indices, trusted);
    else if (resume.type === "addSet") addSet(resume.after, trusted);
    else save(trusted);
  }

  /** `rows` when an answer has just changed them. */
  function save(
    trusted = trustedWeights,
    rows: WorkoutRow[] = state.rows,
  ) {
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
    if (isFutureDate(date)) {
      const field = document.getElementById("workout-date");
      field?.scrollIntoView({ block: "center" });
      field?.focus({ preventScroll: true });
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
        "Ainda não há séries feitas. Toca no quadrado das que fizeste ou escreve os valores.",
      );
      return;
    }
    if (workoutId == null) {
      const left = countLeft(rows);
      if (left > 0 && left !== finishedWith.current)
        return setQuestion({ type: "finish" });
    }
    const indices = findUnsaidLoad(rows);
    if (indices.length > 0) return setQuestion({ type: "load", indices });
    const typed = rows
      .map((row, index) => ({ index, row }))
      .filter(({ row }) => !isPending(row));
    if (asksAbout(typed, { type: "save" }, trusted)) return;

    const submissionId = submissionIdRef.current;
    const draft = {
      date,
      notes,
      rows,
      suggestionsDate,
      trustedWeights: trusted,
      name,
      submissionId,
    };
    submittingRef.current = true;
    setDraftSaved(writeLocalDraft(localStorage, draftKey, draft));

    start(async () => {
      try {
        const input = {
          date,
          notes: notes || undefined,
          entries,
        };
        // Whatever the day: a plan done late is done.
        const creation = {
          ...input,
          submissionId,
          plannedWorkoutId,
          templateId,
          repeatOf,
        };
        let savedId: number | null = null;
        let res =
          workoutId == null
            ? await createWorkout(creation)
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
          savedId = res.differsFrom;
          res = await updateWorkout(savedId, input);
        }
        if ("workoutId" in res && res.workoutId != null) savedId = res.workoutId;
        if (res.error) {
          submittingRef.current = false;
          setDraftSaved(writeLocalDraft(localStorage, draftKey, draft));
          setError(res.error);
          return;
        }
        // Clear only after the server confirms the write.
        removeLocalDraft(localStorage, draftKey);
        if (workoutId == null) endRest(localStorage, userId);
        dispatch({ type: "saved" });
        submittingRef.current = false;
        // The page a new workout opens says it, and a toast would cover it.
        if (workoutId != null) showToast("Alterações guardadas.");
        // Replaced: going back to the form would show the same workout undone.
        router.replace(savedId == null ? "/workouts" : `/workouts/${savedId}/treinei`);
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

  /** Without cardio: two runs on a treadmill are two entries on purpose. */
  const present = [
    ...new Set(
      rows
        .filter((row) => measureOf(row) !== "cardio")
        .map((row) => row.exerciseId),
    ),
  ];

  /** One just created is not in the list yet: its measure comes with it. */
  function addExercise(
    exerciseId: number,
    measure: Measure = measureById(exerciseId),
  ) {
    const existing = present.includes(exerciseId)
      ? rows.findIndex((row) => row.exerciseId === exerciseId)
      : -1;
    if (existing >= 0) return goToBlock(existing);
    const at = rows.length;
    // The choice, or the photo card below the sets, gives way to the new ones.
    flushSync(() => {
      setHelper(null);
      setChoosing(null);
      dispatch({
        type: "useExercise",
        exerciseId,
        measure,
        session: suggestedSets(lastPerformance, exerciseId),
      });
    });
    focusBlock(at);
  }
  function goToBlock(row: number) {
    flushSync(() => {
      setHelper(null);
      setChoosing(null);
      dispatch({ type: "use", ids: [rows[row].id] });
    });
    focusBlock(row);
  }
  function focusBlock(row: number) {
    const field = document.getElementById(`done-${row}`);
    field?.scrollIntoView({ block: "center" });
    // The block, not the field: a phone would open its keyboard over the sets.
    field?.closest("section")?.focus({ preventScroll: true });
  }
  /** `created`: just now, so it is not in the list yet. */
  function chooseExercise(
    exerciseId: number,
    created?: Pick<Ex, "name" | "measure">,
  ) {
    const { name = exerciseNames.get(exerciseId) ?? "", measure } =
      created ?? { measure: measureById(exerciseId) };
    if (!Array.isArray(choosing) || present.includes(exerciseId))
      return addExercise(exerciseId, measure);
    flushSync(() => setChoosing(null));
    changeExercise(choosing, { exerciseId, to: name, measure });
  }
  function changeExercise(
    indices: number[],
    { exerciseId, to, measure }: Pick<ExerciseChange, "exerciseId" | "to" | "measure">,
  ) {
    const group = indices.map((index) => rows[index]);
    const from = group[0].exerciseId;
    if (from === exerciseId) return;
    if (!group.some(isStarted))
      return applyChange("setGroupExercise", { indices, exerciseId, measure });
    setChange({
      indices,
      exerciseId,
      from: exerciseNames.get(from) ?? "outro exercício",
      to,
      measure,
      loses: losesSets(group, measure),
    });
  }
  function applyChange(
    type: "setGroupExercise" | "splitGroup",
    {
      indices,
      exerciseId,
      measure,
    }: Pick<ExerciseChange, "indices" | "exerciseId" | "measure">,
  ) {
    // Closed first: the sheet gives focus back to "Trocar".
    flushSync(() => {
      setChange(null);
      dispatch({
        type,
        indices,
        exerciseId,
        measure,
        session: suggestedSets(lastPerformance, exerciseId),
      });
    });
    if (type === "splitGroup")
      focusBlock(
        indices[0] + indices.filter((index) => isStarted(rows[index])).length,
      );
  }
  type Created = Pick<Ex, "id" | "name" | "measure">;
  function rememberCreated(exercise: Created) {
    setExtraExercises((current) =>
      current.some((ex) => ex.id === exercise.id)
        ? current
        : [...current, { ...exercise, userId }],
    );
  }
  function chooseCreated(exercise: Created) {
    // The sheet closes first and gives the focus back.
    flushSync(() => {
      setCreating(null);
      rememberCreated(exercise);
    });
    chooseExercise(exercise.id, exercise);
    showToast(`«${exercise.name}» criado.`);
  }
  function addCreated(exercise: Created) {
    rememberCreated(exercise);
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
  const recentIds = Object.entries(lastPerformance ?? initialPerformance)
    .sort((a, b) => b[1].date.localeCompare(a[1].date))
    .map(([id]) => Number(id))
    .filter((id) => !favoriteIds.includes(id))
    .slice(0, RECENT_EXERCISES);

  const groups = groupRows(rows);
  const current = blockInUse(groups, rows, used);
  // Not only the finished ones: typing is work too.
  const started = rows.some(isStarted);
  const labels = labelRows(rows, exerciseNames);
  const unsaved = pendingText(rows);
  const questionText =
    question?.type === "finish"
      ? finishQuestion(rows)
      : question?.type === "load"
        ? loadQuestion(
            question.indices,
            rows,
            labels,
            exerciseNames.get(rows[question.indices[0]].exerciseId) ?? "",
          )
        : question && weightQuestion(question, exerciseNames.get(question.exerciseId));

  function confirmSets(indices: number[], trusted = trustedWeights) {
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
    const sets = ready.map((index) => ({ index, row: confirmRow(rows[index]) }));
    if (asksAbout(sets, { type: "confirm", indices }, trusted)) return;
    if (ready.length > 0) dispatch({ type: "confirm", indices: ready });
    if (missing) dispatch({ type: "invalid", error: missing });
    startRest(ready);
  }

  /** Nobody rests after a warm-up, nor between entries of a treadmill. */
  function startRest(indices: number[]) {
    const set = indices
      .map((index) => rows[index])
      .findLast((row) => !isWarmup(row) && measureOf(row) !== "cardio");
    if (set) restRef.current?.setDone(set.exerciseId);
  }

  function discard() {
    const question =
      workoutId == null
        ? "Descartar este treino? O que escreveste é apagado deste dispositivo."
        : "Descartar as alterações deste treino? O treino guardado não muda.";
    if (!window.confirm(question)) return;
    removeLocalDraft(localStorage, draftKey);
    if (workoutId == null) endRest(localStorage, userId);
    dispatch({ type: "discarded" });
    router.replace("/workouts");
  }

  function addSet(after: number, trusted = trustedWeights) {
    const row = rows[after];
    if (!row.done && isComplete(row)) {
      const resume: Resume = { type: "addSet", after };
      if (asksAbout([{ index: after, row }], resume, trusted)) return;
      startRest([after]);
    }
    dispatch({ type: "addSet", after });
  }

  return (
    <>
    {/* Nothing here submits the form: Enter ("Ir" on a phone keyboard) in the
        middle of a session used to save the workout and leave the page. */}
    <form
      ref={formRef}
      onSubmit={(event) => event.preventDefault()}
      aria-busy={pending}
      // Focused controls stop clear of the app header and of the fixed bars.
      className="flex flex-col gap-4 [overflow-anchor:none] [&_:is(a,button,input,select)]:scroll-mt-20 [&_:is(a,button,input,select)]:scroll-mb-48"
    >
      {needsResumeChoice && <section aria-label="Retomar rascunho" className="card flex flex-col gap-3">
        <h2 className="font-semibold">Tens um treino de {fmtDate(date)} por guardar</h2>
        <p className="text-sm">Continuar mantém a data original. Começar hoje conserva este rascunho para o retomares em Treinos.</p>
        <button type="button" className="btn-primary" onClick={() => dispatch({ type: "resume" })}>Continuar este treino</button>
        <button type="button" className="btn-ghost" onClick={() => router.push(`${todayHref}${todayHref.includes("?") ? "&" : "?"}session=${crypto.randomUUID()}`)}>Começar um treino hoje</button>
      </section>}
      {/* Left in place, out of reach, once sets are started: taking it away
          moved them under the finger, and the next tap landed on another one. */}
      {templates && !resumedSets && !(resuming && !draftReady) && (
        <div inert={started} className={started ? "opacity-50" : undefined}>
          {templates}
        </div>
      )}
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
      {rows.length > 0 && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {workoutId != null ? (
            "Se tirares o ✓ a uma série, ela é removida quando guardares."
          ) : (
            <>
              {rows.some((row) => row.suggestion) &&
                "Os valores a cinzento são sugestões. "}
              Toca no quadrado quando fizeres a série. Só fica guardado o que
              marcas com ✓ ou escreves.
            </>
          )}
        </p>
      )}
      <div
        className="flex flex-col gap-4 empty:hidden"
        onClickCapture={keepInPlace}
        onInputCapture={keepInPlace}
      >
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
            lastPerformance={lastPerformance}
            inUse={position === current}
            keepOpen={keptOpen.includes(position)}
            onUse={() => {
              if (group.indices.some((index) => used.includes(rows[index].id)))
                return;
              const ids = group.indices.map((index) => rows[index].id);
              dispatch({ type: "use", ids });
            }}
            onConfirm={confirmSets}
            onAddSet={addSet}
            onChangeExercise={() => setChoosing(group.indices)}
            onEmpty={() => addExerciseRef.current?.focus()}
            dispatch={dispatch}
          />
        ))}
      </div>

      <button
        ref={addExerciseRef}
        type="button"
        className={`${rows.length > 0 ? "btn-ghost" : "btn-primary"} min-h-12`}
        onClick={() => setChoosing("new")}
      >
        {rows.length > 0 ? "+ Adicionar outro exercício" : "Escolher exercício"}
      </button>

      <section aria-labelledby="missing-exercise">
        <p
          id="missing-exercise"
          className="text-sm text-zinc-600 dark:text-zinc-400"
        >
          Não encontras o exercício?
        </p>
        <div className="flex flex-wrap gap-x-6">
          {photoAvailable && (
            <button
              type="button"
              aria-expanded={helper === "photo"}
              className="min-h-11 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
              onClick={togglePhoto}
            >
              Fotografar máquina
            </button>
          )}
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
            onChooseFromList={() => {
              setHelper(null);
              setChoosing("new");
            }}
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
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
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

      <div
        data-save-bar
        className="sticky bottom-[calc(env(safe-area-inset-bottom)+4rem)] z-10 -mx-4 border-t border-black/10 bg-background px-4 pt-3 pb-4 dark:border-white/10"
      >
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
        <div className="flex flex-wrap gap-2">
        {/* Correcting a workout, or typing up one of another day, nobody is
            resting. */}
        {workoutId == null && isTrainingDay(date) && (
          <RestTimer
            ref={restRef}
            userId={userId}
            exerciseId={groups[current]?.exerciseId}
          />
        )}
        <button
          type="button"
          className="btn-primary min-h-12 flex-1 px-2"
          disabled={pending}
          onClick={() => save()}
        >
          {pending
            ? "A guardar…"
            : workoutId == null
              ? "Terminar treino"
              : "Guardar alterações"}
        </button>
        </div>
      </div>
      </fieldset>
      <TemplateExerciseSheet
        single
        present={present}
        insteadOf={
          Array.isArray(choosing)
            ? allExercises.find(({ id }) => id === rows[choosing[0]]?.exerciseId)
            : undefined
        }
        open={choosing != null && creating == null}
        exercises={allExercises}
        chosen={[]}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        starting={starting}
        onToggle={(exerciseId) => chooseExercise(exerciseId)}
        onCreate={setCreating}
        onClose={() => setChoosing(null)}
      />
      <QuestionSheet
        question={questionText}
        onAnswer={answer}
        onClose={correct}
      />
      <ChangeExerciseSheet
        change={change}
        onAdd={() => change && applyChange("splitGroup", change)}
        onCorrect={() => change && applyChange("setGroupExercise", change)}
        onCancel={() => setChange(null)}
      />
    </form>
    {/* Outside: it has a form of its own. */}
    <NewExerciseSheet
      name={creating}
      onClose={() => setCreating(null)}
      onCreated={(id, saved) => {
        if (id != null && saved) chooseCreated({ id, ...saved });
        else setCreating(null);
      }}
    />
    </>
  );
}
