"use client";
import type { AIProvider } from "@/lib/ai-config";
import {
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  archiveFoodProduct,
  deleteFoodEntry,
  logFrequentFood,
  saveCalorieGoal,
  saveFoodEntry,
  setFoodDayComplete,
  undoFoodEntry,
} from "@/app/(app)/calories/actions";
import type { FrequentFood } from "@/lib/frequent-foods";
import {
  firstEmptyMeal,
  goalForDate,
  mealForHour,
  nutritionTotal,
  type FoodEntry,
  type FoodProduct,
  type Meal,
  type Period,
} from "@/lib/nutrition";
import {
  fmtDate,
  fmtKcal,
  fmtNumber,
  lisbonDateKey,
  lisbonHour,
} from "@/lib/format";
import { NUTRITIONIST_NAME } from "@/lib/nutritionist-contract";
import type { ReferenceWeight } from "@/lib/protein-goal";
import { holdToast, releaseToast, showToast } from "@/lib/toast";
import { useAction } from "@/lib/use-action";
import { FoodProductForm } from "./food-product-form";
import { PageHeader } from "./ui";
import { MEALS_HREF, readAddRequest } from "./calories/add-request";
import { AddFoodSheet, type SheetStep } from "./calories/add-food-sheet";
import { DayNav, PeriodNav } from "./calories/day-nav";
import { DaySummary } from "./calories/day-summary";
import {
  deriveEntry,
  draftPortion,
  useEntryDraft,
  type CalorieData,
} from "./calories/entry-draft";
import { GoalForm } from "./calories/goal-form";
import { MealList } from "./calories/meal-list";
import { OverviewTab } from "./calories/overview-tab";
import { ProductCatalogue } from "./calories/product-catalogue";
import { useLisbonToday } from "./calories/use-lisbon-today";
import { useSheetHistory } from "./calories/use-sheet-history";
import { useSubmissionIds } from "./calories/use-submission-ids";
import { useUnsavedGuard } from "./calories/use-unsaved-guard";

export function CaloriesTracker({
  userId,
  data,
  frequent,
  date,
  today: renderedToday,
  period,
  overview,
  overviewDate,
  provider,
  weight,
  openGoal = false,
}: {
  userId: number;
  data: CalorieData;
  frequent: FrequentFood[];
  date: string;
  today: string;
  period: Period;
  /** The week or month around `overviewDate`, apart from the day of the diary. */
  overview: Pick<CalorieData, "entries" | "unreadableDates" | "days">;
  overviewDate: string;
  provider: AIProvider;
  weight: ReferenceWeight | null;
  openGoal?: boolean;
}) {
  const router = useRouter();
  const addRequested = useSearchParams().get("add") === "1";
  const [tab, setTab] = useState("diary");
  const { pending, error, setError, run } = useAction(
    "Os campos foram mantidos; tenta novamente.",
  );
  const [navigating, startNavigation] = useTransition();
  /** While another day loads, the one on screen is no longer the one named above. */
  const busy = pending || navigating;
  // Shown ahead of the data so that quick taps on the arrows add up.
  const [shownDate, showDate] = useOptimistic(date);
  const [shownOverview, showOverview] = useOptimistic({
    date: overviewDate,
    period,
  });
  const [editor, setEditor] = useState<Partial<FoodProduct> | null>(null);
  const [editorOrigin, setEditorOrigin] = useState("products");
  const editorTriggerRef = useRef<HTMLElement | null>(null);
  const catalogueButtonRef = useRef<HTMLButtonElement>(null);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const barcodeFieldRef = useRef<HTMLInputElement>(null);
  /** A product looked up from the sheet goes back to it, not to the catalogue. */
  const lookupForDiaryRef = useRef(false);
  const [draft, dispatch] = useEntryDraft();
  const [sheet, setSheet] = useState<SheetStep | null>(null);
  /** Set when the day of meals sent the person here for one of its meals. */
  const [returnMeal, setReturnMeal] = useState<Meal | null>(null);
  const productDirtyRef = useRef(false);
  const submitOnce = useSubmissionIds(data);
  const goalDetailsRef = useRef<HTMLDetailsElement>(null);
  const goalFieldRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  /** `pending` arrives a render late: a double tap would write twice. */
  const writingRef = useRef(false);
  const awaitingEntryRef = useRef(false);
  const mealMemoryRef = useRef<{ basis: string; meal: Meal } | null>(null);
  const dirtyRef = useRef(false);
  const { editing } = draft;
  const history = useSheetHistory(() =>
    // The entry outlives the sheet only on the way back to the day of meals.
    sheet ? requestCloseSheet(true) : reopenPicker(),
  );

  const today = useLisbonToday(renderedToday, (newDay) => {
    if (date !== renderedToday) return router.refresh();
    // Something half filled stays where it was; the sheet then names its day.
    if (sheet && draft.touched) return;
    const reopen = sheet === "pick";
    if (sheet) setSheet(null);
    void history.leave().then(() => moveToDay(newDay, reopen));
  });

  useEffect(() => {
    if (!pending) writingRef.current = false;
  }, [pending]);
  useEffect(() => {
    dirtyRef.current = sheet !== null && draft.touched;
  }, [sheet, draft.touched]);
  useEffect(() => {
    // The sheet covers the toast: its time only counts while it can be used.
    if (!sheet) return;
    holdToast();
    return releaseToast;
  }, [sheet]);
  useUnsavedGuard(dirtyRef, "Sair e descartar o que escreveste?");
  useEffect(() => {
    if (!openGoal) return;
    // Next scrolls to the top after committing a navigation, which used to undo
    // the scroll that comes with focus. Here rather than in the form, which
    // remounts on every tab change and would pull the page down again.
    const frame = requestAnimationFrame(() => {
      goalFieldRef.current?.focus({ preventScroll: true });
      goalFieldRef.current?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [openGoal]);
  const openRequested = useEffectEvent(() => {
    const url = new URL(window.location.href);
    const { meal: asked, returns } = readAddRequest(url.searchParams);
    for (const name of ["add", "meal", "back"]) url.searchParams.delete(name);
    if (asked) rememberMeal(asked);
    const meal = asked ?? currentMeal();
    if (returns) setReturnMeal(meal);
    setTab("diary");
    dispatch({ type: "start", meal });
    setError("");
    returnFocusRef.current = addButtonRef.current;
    setSheet("pick");
    // Reloading, or going back to this page, must not open the sheet again.
    // Through the router: with `replaceState` its tree keeps `add`, and the
    // next refresh reloads the whole document, taking the undo toast with it.
    awaitingEntryRef.current = true;
    router.replace(url.pathname + url.search, { scroll: false });
  });
  const enterRequested = useEffectEvent(() => {
    awaitingEntryRef.current = false;
    if (sheet) history.enter();
  });
  useEffect(() => {
    if (!addRequested && !awaitingEntryRef.current) return;
    // After the router's own effects, which write the history entry.
    const frame = requestAnimationFrame(
      addRequested ? openRequested : enterRequested,
    );
    return () => cancelAnimationFrame(frame);
  }, [addRequested]);
  useEffect(() => {
    // A disabled control cannot take focus, so wait for the write to settle.
    if (sheet || pending || navigating || !returnFocusRef.current) return;
    returnFocusRef.current.focus();
    returnFocusRef.current = null;
  }, [sheet, pending, navigating]);
  useEffect(() => {
    // The message sits at the top; most actions are further down the page.
    if (error && !sheet) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error, sheet]);

  const entries = data.entries.filter((e) => e.date === date);
  const goal = goalForDate(data.goals, date);
  const currentGoal = goalForDate(data.goals, today);
  const { totals, incomplete } = nutritionTotal(entries);
  const complete = data.days.some((d) => d.date === date && d.completed);
  const derived = deriveEntry(draft, data.products);

  function hrefFor(day: string, view = { date: overviewDate, period }) {
    const params = new URLSearchParams({ date: day, period: view.period });
    // Left out, it keeps following the clock.
    if (view.date !== renderedToday) params.set("overview", view.date);
    return `/calories?${params}`;
  }
  function navigate(nextDate: string) {
    startNavigation(() => {
      showDate(nextDate);
      router.push(hrefFor(nextDate));
    });
  }
  function navigateOverview(next: { date?: string; period?: Period }) {
    const view = { ...shownOverview, ...next };
    startNavigation(() => {
      showOverview(view);
      router.push(hrefFor(date, view), { scroll: false });
    });
  }
  function moveToDay(day: string, openAdd: boolean) {
    startNavigation(() => {
      showDate(day);
      router.replace(`${hrefFor(day)}${openAdd ? "&add=1" : ""}`, {
        scroll: false,
      });
    });
  }
  function save(
    action: () => Promise<{ error?: string | null }>,
    /** Resolves to true when it leaves the page, which a refresh would undo. */
    after?: () => void | Promise<boolean>,
  ) {
    if (writingRef.current) return;
    writingRef.current = true;
    run(action, () => {
      void Promise.resolve(after?.()).then((left) => {
        if (!left) router.refresh();
      });
    });
  }

  /**
   * Today follows the clock; a past day fills up from its first empty meal. A
   * meal the person picked holds while the suggestion it replaced still would.
   */
  function mealBasis() {
    // Read on use: the app stays open across meals and past midnight.
    const live = date === lisbonDateKey();
    const suggestion = live ? mealForHour(lisbonHour()) : firstEmptyMeal(entries);
    return { basis: live ? `${date} ${suggestion}` : date, suggestion };
  }
  function currentMeal(): Meal {
    if (returnMeal) return returnMeal;
    const { basis, suggestion } = mealBasis();
    const memory = mealMemoryRef.current;
    return memory?.basis === basis ? memory.meal : suggestion;
  }
  function rememberMeal(meal: string) {
    mealMemoryRef.current = { basis: mealBasis().basis, meal: meal as Meal };
  }

  function openSheet(step: SheetStep, trigger: HTMLElement | null) {
    setError("");
    returnFocusRef.current = trigger;
    history.enter();
    setSheet(step);
  }
  /** True when it goes back to the day of meals. */
  function closeSheet(): Promise<boolean> {
    setSheet(null);
    return history.leave().then(() => {
      if (returnMeal) returnToMeals();
      return returnMeal !== null;
    });
  }
  function returnToMeals() {
    // Next's own `popstate` listener may run after ours, and drops a navigation
    // that is already pending.
    setTimeout(() => router.replace(MEALS_HREF));
  }
  /** For another screen of the same path, which ends in the sheet again. */
  function setSheetAside() {
    returnFocusRef.current = null;
    setSheet(null);
    if (!returnMeal) void history.leave();
  }
  /** One step back from the product form or the barcode. False stays there. */
  function reopenPicker(): false {
    if (
      productDirtyRef.current &&
      !window.confirm("Descartar as alterações deste produto?")
    )
      return false;
    productDirtyRef.current = false;
    lookupForDiaryRef.current = false;
    setEditor(null);
    setBarcodeOpen(false);
    setTab("diary");
    setError("");
    returnFocusRef.current = addButtonRef.current;
    setSheet("pick");
    return false;
  }
  function startEntry() {
    // Still on the day that was today when the page was rendered.
    const now = lisbonDateKey();
    if (date === renderedToday && now > renderedToday)
      return moveToDay(now, true);
    dispatch({ type: "start", meal: currentMeal() });
    openSheet("pick", addButtonRef.current);
  }
  /** False when the person prefers to keep what they typed. */
  function requestCloseSheet(alreadyBack = false) {
    if (
      draft.touched &&
      !window.confirm(
        editing
          ? "Descartar as alterações a este consumo?"
          : "Descartar o consumo que estavas a preencher?",
      )
    )
      return false;
    setError("");
    if (!alreadyBack) void closeSheet();
    else {
      setSheet(null);
      if (returnMeal) returnToMeals();
    }
    return true;
  }

  function announceLogged(
    name: string,
    meal: string,
    created: { id: number; reopened: boolean },
  ) {
    rememberMeal(meal);
    const text = returnMeal
      ? `${name} no diário.`
      : `Registado em ${meal}${date === lisbonDateKey() ? "" : ` de ${fmtDate(date)}`}: ${name}.`;
    showToast(
      `${text}${created.reopened ? " Dia reaberto." : ""}`,
      {
        label: "Anular",
        done: "Registo anulado.",
        run: async () => {
          const result = await undoFoodEntry({
            id: created.id,
            completeDay: created.reopened,
          });
          if (!result.error) {
            router.refresh();
            // The toast leaves with the button that had the focus.
            addButtonRef.current?.focus({ preventScroll: true });
          }
          return result;
        },
      },
    );
  }
  function logFrequent(food: FrequentFood) {
    let created: { id: number; reopened: boolean } | null = null;
    save(
      async () => {
        const result = await submitOnce(`entry:${food.entryId}`, (submissionId) =>
          logFrequentFood({
            entryId: food.entryId,
            date,
            meal: draft.meal,
            submissionId,
          }),
        );
        if ("id" in result) created = result;
        return result;
      },
      () => {
        if (created) announceLogged(food.snapshot.name, draft.meal, created);
        return closeSheet();
      },
    );
  }
  function submitEntry() {
    const { chosen, details, amount } = derived;
    if (!chosen || !details) return;
    let saved: { id: number; reopened: boolean } | null = null;
    save(
      async () => {
        const entry = {
          ...(draft.baseFood
            ? { baseFood: draft.baseFood }
            : { productId: Number(draft.productId) }),
          quantity: amount,
          portion: draftPortion(draft, details),
          meal: draft.meal,
          // The day on screen can change under an open edit.
          date: editing?.date ?? date,
        };
        const result = editing
          ? await saveFoodEntry({ ...entry, id: editing.id })
          : await submitOnce(
              `product:${draft.baseFood || draft.productId}`,
              (submissionId) => saveFoodEntry({ ...entry, submissionId }),
            );
        if ("id" in result) saved = result;
        return result;
      },
      () => {
        if (saved && !editing) announceLogged(chosen.name, draft.meal, saved);
        else
          showToast(
            `Consumo atualizado.${saved?.reopened ? " Dia reaberto." : ""}`,
          );
        return closeSheet();
      },
    );
  }
  function removeEntry(entry: FoodEntry) {
    let reopened = false;
    save(
      async () => {
        const result = await deleteFoodEntry(entry.id);
        reopened = "reopened" in result && result.reopened;
        return result;
      },
      () => {
        showToast(`Consumo eliminado.${reopened ? " Dia reaberto." : ""}`);
        // The row that opened the sheet leaves with the entry.
        returnFocusRef.current = addButtonRef.current;
        return closeSheet();
      },
    );
  }
  function toggleComplete() {
    save(
      () => setFoodDayComplete(date, !complete),
      () => {
        // Asked after completing, never before: it must not stand in the way.
        if (complete || !goal || totals.kcal >= goal.kcal / 2) return;
        showToast(
          `Dia terminado com ${fmtNumber(totals.kcal, 0)} de ${fmtKcal(goal.kcal)}. Faltam refeições?`,
          {
            label: "Adicionar",
            run: async () => router.push(`${hrefFor(date)}&add=1`),
          },
        );
      },
    );
  }

  function openProduct(
    product: Partial<FoodProduct>,
    origin: string,
    trigger: HTMLElement | null,
    manual = false,
  ) {
    if (!editor) {
      editorTriggerRef.current = trigger;
      setEditorOrigin(origin);
      setEditor(product);
    }
    setTab("products");
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        manual
          ? '[aria-label="Produto alimentar"] input[name="name"]'
          : '[aria-label="Produto alimentar"] h2',
      );
      target?.focus();
      target?.scrollIntoView({ block: "center" });
    });
  }
  function openBarcode() {
    setBarcodeOpen(true);
    requestAnimationFrame(() => {
      barcodeFieldRef.current?.focus();
      barcodeFieldRef.current?.scrollIntoView({ block: "center" });
    });
  }
  function closeProduct() {
    setEditor(null);
    setTab(editorOrigin);
    requestAnimationFrame(() => {
      if (editorTriggerRef.current?.isConnected) editorTriggerRef.current.focus();
      else if (editorOrigin === "products") catalogueButtonRef.current?.focus();
      else addButtonRef.current?.focus();
    });
  }
  function consume(product: Pick<FoodProduct, "id" | "details">) {
    dispatch({
      type: "choose",
      productId: product.id,
      details: product.details,
    });
    setTab("diary");
    openSheet("quantity", addButtonRef.current);
  }
  return (
    <div aria-busy={busy} className="flex flex-col gap-5">
      <PageHeader
        title="Calorias"
        subtitle="O teu diário alimentar."
        action={
          <Link href="/calories/nutricionista" className="btn-ghost">
            {NUTRITIONIST_NAME}
          </Link>
        }
      />
      <div className="flex gap-1 border-b border-black/10 dark:border-white/10">
        {[
          ["diary", "Diário"],
          ["products", "Produtos"],
          ["overview", "Evolução"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            className={`min-h-11 flex-1 border-b-2 text-sm font-medium transition-colors ${tab === value ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-zinc-500"}`}
            onClick={() => {
              setTab(value);
              setError("");
              lookupForDiaryRef.current = false;
              if (returnMeal) {
                // Staying in Calorias is now what the person chose.
                setReturnMeal(null);
                void history.leave();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && !sheet && (
        <p ref={errorRef} role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {tab === "diary" && (
        <div className="@container flex flex-col gap-5">
          <DayNav date={shownDate} today={today} onDate={navigate} />
          <DaySummary
            date={date}
            today={today}
            totals={totals}
            incomplete={incomplete}
            goal={goal}
            laterGoalFrom={goal ? null : (data.goals[0]?.effectiveFrom ?? null)}
            entryCount={entries.length}
            unreadable={data.unreadableDates.filter((d) => d === date).length}
            complete={complete}
            pending={busy}
            goalDetailsRef={goalDetailsRef}
            goalFieldRef={goalFieldRef}
            onToggleComplete={toggleComplete}
          />
          <MealList
            entries={entries}
            pending={busy}
            onEdit={(entry, trigger) => {
              dispatch({ type: "edit", entry });
              openSheet("quantity", trigger);
            }}
          />
          {/* Before the goal form: sticky, it would cover its save button. With
              large text it would cover the date and the totals instead. */}
          <button
            ref={addButtonRef}
            type="button"
            className="btn-primary sticky bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10 min-h-12 w-full shadow-lg @max-[17rem]:static"
            disabled={busy}
            onClick={startEntry}
          >
            + Adicionar comida
          </button>
          <GoalForm
            date={date}
            today={today}
            dayGoal={goal}
            currentGoal={currentGoal}
            weight={weight}
            openGoal={openGoal}
            pending={busy}
            goalDetailsRef={goalDetailsRef}
            goalFieldRef={goalFieldRef}
            onSave={(goal) =>
              save(
                () => saveCalorieGoal(goal),
                () => showToast("Meta guardada."),
              )
            }
          />
        </div>
      )}
      <AddFoodSheet
        step={sheet}
        dayLabel={date === today ? "" : fmtDate(date)}
        products={data.products}
        frequent={frequent}
        draft={draft}
        dispatch={dispatch}
        derived={derived}
        provider={provider}
        pending={busy}
        error={error}
        onRequestClose={() => requestCloseSheet()}
        onStep={setSheet}
        onMeal={(meal) => {
          if (!editing) rememberMeal(meal);
          if (returnMeal) setReturnMeal(meal as Meal);
          dispatch({ type: "meal", value: meal });
        }}
        onLog={logFrequent}
        onSubmit={submitEntry}
        onDelete={() => {
          if (editing && window.confirm("Eliminar este consumo?"))
            removeEntry(editing);
        }}
        onCreate={(name) => {
          setSheetAside();
          openProduct(name ? { name } : {}, "diary", null);
        }}
        onBarcode={() => {
          setSheetAside();
          lookupForDiaryRef.current = true;
          setTab("products");
          openBarcode();
        }}
      />
      {(tab === "products" || editor) && (
        <div
          hidden={tab !== "products"}
          className={tab === "products" ? "flex flex-col gap-5" : "hidden"}
        >
          {editor ? (
            <FoodProductForm
              key={editor.id ?? "new"}
              initial={editor}
              userId={userId}
              provider={provider}
              onSaved={(id, product) => {
                closeProduct();
                if (editorOrigin === "diary") {
                  consume({ id, details: product.details });
                }
                router.refresh();
              }}
              dirtyRef={productDirtyRef}
              onCancel={returnMeal ? reopenPicker : closeProduct}
            />
          ) : (
            <ProductCatalogue
              products={data.products}
              pending={pending}
              catalogueButtonRef={catalogueButtonRef}
              barcodeFieldRef={barcodeFieldRef}
              barcodeOpen={barcodeOpen}
              onBarcode={() =>
                barcodeOpen ? setBarcodeOpen(false) : openBarcode()
              }
              onOpenProduct={(product, trigger, manual) =>
                openProduct(
                  product,
                  lookupForDiaryRef.current ? "diary" : "products",
                  trigger,
                  manual,
                )
              }
              onConsume={(product) => {
                dispatch({ type: "start", meal: currentMeal() });
                consume(product);
              }}
              onArchive={(product) => {
                if (
                  window.confirm(
                    "Arquivar produto e apagar a fotografia guardada? O histórico nutricional mantém-se.",
                  )
                )
                  save(() => archiveFoodProduct(product.id));
              }}
              onError={setError}
            />
          )}
        </div>
      )}
      {tab === "overview" && (
        <OverviewTab
          nav={
            <PeriodNav
              date={shownOverview.date}
              today={today}
              period={shownOverview.period}
              onDate={(value) => navigateOverview({ date: value })}
            />
          }
          data={overview}
          goals={data.goals}
          date={overviewDate}
          today={today}
          period={period}
          onPeriod={(value) => navigateOverview({ period: value })}
          onSelectDay={(day) => {
            setTab("diary");
            navigate(day);
          }}
        />
      )}
    </div>
  );
}
