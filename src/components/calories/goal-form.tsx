"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { parseWeight } from "@/lib/decimal";
import {
  HIGH_GOAL_KCAL,
  KJ_PER_KCAL,
  LOW_GOAL_KCAL,
  goalInputSchema,
  goalRange,
  type DailyGoal,
  type GoalInput,
} from "@/lib/nutrition";
import {
  decimalInput,
  fmtDate,
  fmtKcal,
  fmtKg,
  fmtNumber,
  fmtUnit,
} from "@/lib/format";
import {
  PROTEIN_REFERENCE_PER_KG,
  proteinGrams,
  type ReferenceWeight,
} from "@/lib/protein-goal";
import { NUTRITIONIST_NAME } from "@/lib/nutritionist-contract";

/** The feature's name in the middle of a sentence. */
const NUTRITIONIST_INLINE =
  NUTRITIONIST_NAME[0].toLowerCase() + NUTRITIONIST_NAME.slice(1);

type ProteinMode = NonNullable<GoalInput["protein"]>["mode"];

const fieldErrors = {
  kcal: "Indica uma meta entre 800 e 10 000 kcal.",
  tolerance: "Indica uma margem entre 0 e 30 %.",
  grams: "Indica uma meta de proteína entre 10 e 500 g.",
  perKg: "Indica um valor entre 0,5 e 4 g por kg.",
};

export function GoalForm({
  date,
  today,
  dayGoal,
  currentGoal,
  weight,
  openGoal,
  pending,
  goalDetailsRef,
  goalFieldRef,
  onSave,
}: {
  /** Day on screen, which may be earlier than the day the goal starts. */
  date: string;
  today: string;
  dayGoal: DailyGoal | null;
  currentGoal: DailyGoal | null;
  /** What a g/kg target is resolved with; null before the first weigh-in. */
  weight: ReferenceWeight | null;
  openGoal: boolean;
  pending: boolean;
  goalDetailsRef: RefObject<HTMLDetailsElement | null>;
  goalFieldRef: RefObject<HTMLInputElement | null>;
  onSave: (goal: GoalInput) => void;
}) {
  const [kcal, setKcal] = useState(
    currentGoal ? decimalInput(currentGoal.kcal) : "",
  );
  const [tolerance, setTolerance] = useState(
    decimalInput(currentGoal?.tolerance ?? 10),
  );
  const [mode, setMode] = useState<ProteinMode>(
    currentGoal?.proteinPerKg != null
      ? "perKg"
      : currentGoal?.proteinG != null
        ? "grams"
        : "none",
  );
  const [protein, setProtein] = useState(() => {
    const saved = currentGoal?.proteinPerKg ?? currentGoal?.proteinG;
    return saved == null ? "" : decimalInput(saved);
  });
  const [error, setError] = useState<{
    field: "kcal" | "tolerance" | "protein";
    message: string;
  } | null>(null);
  /** Waiting for an answer to the question about a very low or very high goal. */
  const [unusualGoal, setUnusualGoal] = useState<GoalInput | null>(null);
  const reviewRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (unusualGoal) reviewRef.current?.focus();
  }, [unusualGoal]);
  const formRef = useRef<HTMLFormElement>(null);
  const perKg = parseWeight(protein);
  const { shape } = goalInputSchema;
  const typedKcal = shape.kcal.safeParse(parseWeight(kcal)).data;
  const typedTolerance = shape.tolerance.safeParse(parseWeight(tolerance)).data;
  const range =
    typedKcal && typedTolerance
      ? goalRange({ kcal: typedKcal, tolerance: typedTolerance })
      : null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setUnusualGoal(null);
    // "2.200" reads as 2,2: a decimal separator followed by three digits is
    // never what anyone means for a whole day of energy.
    if (/^\d{1,3}([.,\s]\d{3})+$/.test(kcal.trim())) {
      setError({
        field: "kcal",
        message: `Escreve ${kcal.replace(/\D/g, "")}, sem separador de milhares.`,
      });
      goalFieldRef.current?.focus();
      return;
    }
    const parsed = goalInputSchema.safeParse({
      kcal: parseWeight(kcal),
      tolerance: parseWeight(tolerance),
      protein: mode === "none" ? { mode } : { mode, value: parseWeight(protein) },
    });
    if (parsed.success) {
      setError(null);
      if (parsed.data.kcal < LOW_GOAL_KCAL || parsed.data.kcal > HIGH_GOAL_KCAL)
        setUnusualGoal(parsed.data);
      else onSave(parsed.data);
      return;
    }
    const path = parsed.error.issues[0].path[0];
    const field =
      path === "kcal" || path === "tolerance" ? path : ("protein" as const);
    setError({
      field,
      message:
        field === "protein"
          ? fieldErrors[mode === "perKg" ? "perKg" : "grams"]
          : fieldErrors[field],
    });
    formRef.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
  }
  const invalid = (field: string) =>
    error?.field === field
      ? { "aria-invalid": true, "aria-describedby": "goal-error" }
      : {};
  const errorText = (field: string) =>
    error?.field === field && (
      <p
        id="goal-error"
        role="alert"
        className="mt-1 text-sm text-red-700 dark:text-red-400"
      >
        {error.message}
      </p>
    );

  return (
    <details
      id="calorie-goal"
      ref={goalDetailsRef}
      open={openGoal || undefined}
      // Without a goal the summary's button opens this; a second one says the same.
      className={`border-t border-black/10 pt-4 dark:border-white/10 ${currentGoal ? "" : "not-open:hidden"}`}
    >
      <summary className="cursor-pointer py-2.5 font-semibold">
        {currentGoal ? "Alterar meta" : "Meta diária"}
      </summary>
      <form
        ref={formRef}
        noValidate
        className="mt-3 flex flex-col gap-3"
        onSubmit={submit}
        // The answer is about the numbers it was asked for, not later ones.
        onChange={() => setUnusualGoal(null)}
      >
        <p className="text-xs text-zinc-500">
          A alteração aplica-se a partir de hoje ({fmtDate(today)}); dias anteriores
          mantêm as metas históricas.{" "}
          {currentGoal ? `Meta atual: ${fmtKcal(currentGoal.kcal)}.` : ""}
        </p>
        {date !== today && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            Estás a ver {fmtDate(date)}, que{" "}
            {dayGoal
              ? `mantém a meta de ${fmtKcal(dayGoal.kcal)}`
              : "continua sem meta"}
            . Guardar só muda a meta de hoje em diante.
          </p>
        )}
        <div>
          <label className="label">
            Meta (kcal)
            <input
              ref={goalFieldRef}
              name="kcal"
              className="input"
              inputMode="decimal"
              value={kcal}
              onChange={(e) => setKcal(e.target.value)}
              placeholder="Definida por ti"
              {...invalid("kcal")}
            />
          </label>
          {errorText("kcal")}
          <p className="mt-1 text-xs text-zinc-500">
            Não sabes que número pôr? Pede ao{" "}
            <Link href="/calories/nutricionista" className="underline">
              {NUTRITIONIST_INLINE}
            </Link>
            .
          </p>
        </div>
        <div>
          <label className="label">
            Margem da meta (%)
            <input
              name="tolerance"
              className="input"
              inputMode="decimal"
              value={tolerance}
              onChange={(e) => setTolerance(e.target.value)}
              {...invalid("tolerance")}
            />
          </label>
          {errorText("tolerance")}
          {range && typedKcal && typedTolerance && (
            <p className="mt-1 text-xs text-zinc-500">
              Com {fmtNumber(typedTolerance)} %, uma meta de{" "}
              {fmtNumber(typedKcal, 0)} aceita {fmtNumber(range.min, 0)} a{" "}
              {fmtKcal(range.max)}.
            </p>
          )}
        </div>
        <label className="label">
          Meta de proteína (opcional)
          <select
            className="input"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as ProteinMode);
              setProtein("");
              setError(null);
            }}
          >
            <option value="none">Sem meta de proteína</option>
            <option value="grams">Gramas por dia</option>
            <option value="perKg" disabled={!weight}>
              Gramas por kg de peso
            </option>
          </select>
        </label>
        {mode !== "none" && (
          <div>
            <label className="label">
              {mode === "perKg" ? "Proteína (g por kg)" : "Proteína (g por dia)"}
              <input
                name="protein"
                className="input"
                inputMode="decimal"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
                {...invalid("protein")}
              />
            </label>
            {errorText("protein")}
            {mode === "perKg" && weight && (
              <p role="status" className="mt-1 text-sm">
                {Number.isFinite(perKg)
                  ? `São ${fmtUnit(proteinGrams(perKg, weight.kg), "g", 0)} por dia com ${fmtKg(weight.kg)}`
                  : `Calculada com ${fmtKg(weight.kg)}`}
                , a média dos 7 dias até {fmtDate(weight.dateKey)}. Os gramas
                ficam fixos até voltares a guardar a meta.
              </p>
            )}
          </div>
        )}
        <p className="text-xs text-zinc-500">
          Para quem treina força, a referência habitual é de{" "}
          {fmtNumber(PROTEIN_REFERENCE_PER_KG.min)}–
          {fmtUnit(PROTEIN_REFERENCE_PER_KG.max, "g")} de proteína por kg de peso
          por dia. Se tens bastante peso a perder, faz a conta com o peso que
          queres atingir, não com o atual. É informação geral, não aconselhamento
          médico: a meta é tua.
        </p>
        {!weight && (
          <p className="text-xs text-zinc-500">
            Para usares gramas por kg, regista primeiro o teu peso em{" "}
            <Link href="/body" className="underline">
              Corpo
            </Link>
            .
          </p>
        )}
        {unusualGoal ? (
          <div
            role="group"
            aria-labelledby="unusual-goal"
            className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3"
          >
            <p id="unusual-goal" role="alert" className="text-sm">
              {unusualGoal.kcal < LOW_GOAL_KCAL
                ? "Esta meta é muito baixa para a maioria dos adultos. Metas assim só com acompanhamento de um médico ou nutricionista."
                : `Confirmas ${fmtKcal(unusualGoal.kcal)}? Se o valor está em kJ, são cerca de ${fmtKcal(Math.round(unusualGoal.kcal / KJ_PER_KCAL / 10) * 10)}.`}
            </p>
            <button
              ref={reviewRef}
              type="button"
              className="btn-primary"
              onClick={() => {
                setUnusualGoal(null);
                goalFieldRef.current?.focus();
                goalFieldRef.current?.select();
              }}
            >
              Rever meta
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={pending}
              onClick={() => {
                setUnusualGoal(null);
                onSave(unusualGoal);
              }}
            >
              Guardar mesmo assim
            </button>
          </div>
        ) : (
          <button className="btn-primary min-h-11" disabled={pending}>
            Guardar meta
          </button>
        )}
      </form>
    </details>
  );
}
