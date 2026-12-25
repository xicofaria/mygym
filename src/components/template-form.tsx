"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  createTemplate,
  updateTemplate,
} from "@/app/(app)/workouts/templates/actions";
import {
  labelOwnDuplicates,
  type SearchableExercise,
} from "@/lib/exercise-catalog";
import { showToast } from "@/lib/toast";
import { useAction } from "@/lib/use-action";
import { useUnsavedGuard } from "./calories/use-unsaved-guard";
import { FormError, FormField, useFieldErrors } from "./form-field";
import { NewExerciseSheet } from "./new-exercise-sheet";
import { TemplateExerciseSheet } from "./template-exercise-sheet";

type MoveAction = "up" | "down" | "remove";
type RowAction = MoveAction | "replace";

const ROW_ACTIONS: { action: MoveAction; verb: string; path: string }[] = [
  { action: "up", verb: "Subir", path: "m6 15 6-6 6 6" },
  { action: "down", verb: "Descer", path: "m6 9 6 6 6-6" },
  { action: "remove", verb: "Remover", path: "M6 6l12 12M18 6 6 18" },
];

export function TemplateForm({
  template,
  initialExerciseIds = [],
  exercises: catalog,
  favoriteIds,
  recentIds,
  starting,
}: {
  /** Absent when creating. */
  template?: { id: number; name: string };
  initialExerciseIds?: number[];
  exercises: SearchableExercise[];
  favoriteIds: number[];
  recentIds: number[];
  starting: boolean;
}) {
  const router = useRouter();
  /** Created here, until the refreshed catalogue brings them. */
  const [created, setCreated] = useState<SearchableExercise[]>([]);
  const exercises = labelOwnDuplicates([
    ...catalog,
    ...created.filter(({ id }) => !catalog.some((ex) => ex.id === id)),
  ]);
  const initialIds = [...new Set(initialExerciseIds)];
  const [name, setName] = useState(template?.name ?? "");
  const [chosen, setChosen] = useState<number[]>(initialIds);
  const [picking, setPicking] = useState(false);
  /** The exercise about to give its place to another. */
  const [replacing, setReplacing] = useState<number | null>(null);
  /** Name of an exercise the list does not have, being created over it. */
  const [creating, setCreating] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const { pending, error, run } = useAction("O que escreveste continua aqui.");
  const fields = useFieldErrors({
    name: (value) => (value.trim() ? null : "Dá um nome ao modelo."),
    exercises: () =>
      chosen.length > 0 ? null : "Escolhe pelo menos um exercício.",
  });

  const dirty =
    name !== (template?.name ?? "") || chosen.join() !== initialIds.join();
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useUnsavedGuard(dirtyRef, "Sair sem guardar as alterações deste modelo?");

  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  // The button just used can move, become disabled or disappear, which would
  // drop keyboard focus to the top of the page.
  const focusNext = useRef<{
    id: number | undefined;
    action: RowAction;
  } | null>(null);
  useEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    focusNext.current = null;
    const row = listRef.current?.querySelector(`[data-exercise="${next.id}"]`);
    const button =
      row?.querySelector<HTMLButtonElement>(
        `[data-action="${next.action}"]:not(:disabled)`,
      ) ?? row?.querySelector<HTMLButtonElement>(
        'button:not(:disabled, [data-action="replace"])',
      );
    (button ?? addRef.current)?.focus();
  }, [chosen]);

  const nameOf = (id: number) =>
    exercises.find((ex) => ex.id === id)?.name ?? "Exercício";

  function act(index: number, action: MoveAction) {
    const id = chosen[index];
    const next = chosen.filter((other) => other !== id);
    if (action === "remove") {
      focusNext.current = { id: next[index] ?? next[index - 1], action };
      setAnnouncement(`${nameOf(id)} removido.`);
    } else {
      const position = index + (action === "up" ? -1 : 1);
      next.splice(position, 0, id);
      focusNext.current = { id, action };
      setAnnouncement(
        `${nameOf(id)}: posição ${position + 1} de ${chosen.length}.`,
      );
    }
    setChosen(next);
  }

  function toggle(id: number) {
    fields.clearError("exercises");
    setChosen((ids) =>
      ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
    );
  }

  /** `name` of one just created, which is not in the list yet. */
  function replace(id: number, name = nameOf(id)) {
    if (replacing == null) return;
    setChosen(chosen.map((other) => (other === replacing ? id : other)));
    setAnnouncement(`${nameOf(replacing)} trocado por ${name}.`);
    focusNext.current = { id, action: "replace" };
    setReplacing(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const input = { name, exerciseIds: chosen };
    run(
      () =>
        template ? updateTemplate(template.id, input) : createTemplate(input),
      () => {
        showToast("Modelo guardado.");
        router.replace("/workouts/templates");
      },
    );
  }

  return (
    <>
      <form {...fields.formProps(submit)} className="flex flex-col gap-4">
        <FormField
          name="name"
          id="template-name"
          label="Nome do modelo"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="ex.: Superior A"
          autoComplete="off"
          error={fields.errors.name}
        />

        <section
          aria-labelledby="template-exercises"
          className="flex flex-col gap-2"
        >
          <div>
            <h2 id="template-exercises" className="text-sm font-semibold">
              {chosen.length > 0
                ? `Exercícios (${chosen.length})`
                : "Exercícios"}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Pela ordem em que treinas. Começar pelos mais pesados costuma
              resultar melhor.{chosen.length > 0 && " Toca num nome para o trocar."}
            </p>
          </div>
          {chosen.length > 0 && (
            <ol
              ref={listRef}
              className="divide-y divide-black/5 rounded-2xl border border-black/10 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-zinc-900"
            >
              {chosen.map((id, index) => (
                <li
                  key={id}
                  data-exercise={id}
                  className="flex items-center gap-2 py-1 pr-1 pl-3"
                >
                  <span className="w-5 shrink-0 text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
                    {index + 1}
                  </span>
                  <button
                    type="button"
                    data-action="replace"
                    aria-label={`Trocar ${nameOf(id)}`}
                    onClick={() => setReplacing(id)}
                    className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-lg text-left text-sm font-medium break-words text-indigo-600 hover:bg-black/5 dark:text-indigo-400 dark:hover:bg-white/10"
                  >
                    {nameOf(id)}
                  </button>
                  <span className="flex shrink-0">
                    {ROW_ACTIONS.map(({ action, verb, path }) => (
                      <button
                        key={action}
                        type="button"
                        data-action={action}
                        aria-label={`${verb} ${nameOf(id)}`}
                        disabled={
                          (action === "up" && index === 0) ||
                          (action === "down" && index === chosen.length - 1)
                        }
                        onClick={() => act(index, action)}
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-black/5 disabled:cursor-default disabled:opacity-25 dark:text-zinc-300 dark:hover:bg-white/10"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d={path} />
                        </svg>
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <button
            ref={addRef}
            type="button"
            name="exercises"
            aria-describedby={
              fields.errors.exercises ? "template-exercises-error" : undefined
            }
            onClick={() => setPicking(true)}
            className="btn-ghost w-full"
          >
            {chosen.length > 0
              ? "+ Adicionar outro exercício"
              : "+ Adicionar exercício"}
          </button>
          {fields.errors.exercises && (
            <p
              id="template-exercises-error"
              role="alert"
              className="text-sm font-medium text-red-700 dark:text-red-400"
            >
              {fields.errors.exercises}
            </p>
          )}
          <p role="status" className="sr-only">
            {announcement}
          </p>
        </section>

        {template && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Os treinos já registados não mudam. Os dias planeados com este
            modelo passam a usar a lista nova.
          </p>
        )}
        <FormError message={error} />
        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? "A guardar…" : "Guardar modelo"}
        </button>
      </form>

      {/* Outside the form: Enter in its search must not save the template. */}
      <TemplateExerciseSheet
        open={picking && creating == null}
        exercises={exercises}
        chosen={chosen}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        starting={starting}
        onToggle={toggle}
        onCreate={setCreating}
        onClose={() => setPicking(false)}
      />
      {/* Its own sheet: here one tap answers, and what is already in the
          template cannot be chosen twice. The key clears the search after a swap;
          dismissing keeps the dialog, which gives focus back to the name. */}
      <TemplateExerciseSheet
        key={chosen.join()}
        open={replacing != null && creating == null}
        exercises={exercises.filter((ex) => !chosen.includes(ex.id))}
        insteadOf={exercises.find((ex) => ex.id === replacing)}
        chosen={[]}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        starting={starting}
        onToggle={(id) => replace(id)}
        onCreate={setCreating}
        onClose={() => setReplacing(null)}
      />
      <NewExerciseSheet
        name={creating}
        onClose={() => setCreating(null)}
        onCreated={(id, saved) => {
          setCreating(null);
          if (id == null || !saved) return;
          setCreated((current) => [...current, { id, ...saved }]);
          if (replacing != null) replace(id, saved.name);
          else toggle(id);
          showToast(`«${saved.name}» criado.`);
        }}
      />
    </>
  );
}
