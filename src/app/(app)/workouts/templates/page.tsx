import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { plural } from "@/lib/format";
import { getWorkoutTemplates } from "@/lib/workout-queries";
import { EmptyState, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { deleteTemplate } from "./actions";

export const metadata = { title: "Modelos de treino" };

export default async function TemplatesPage() {
  const user = await requireUser();
  const templates = await getWorkoutTemplates(user.id);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Modelos de treino"
        subtitle="Listas de exercícios para começares mais depressa"
        action={
          <>
            <Link href="/workouts/new" className="btn-ghost">
              Voltar
            </Link>
            {templates.length > 0 && (
              <Link href="/workouts/templates/new" className="btn-primary">
                + Novo modelo
              </Link>
            )}
          </>
        }
      />

      {templates.length === 0 ? (
        <EmptyState
          title="Ainda não tens modelos"
          hint="Junta os exercícios do teu treino de pernas, de costas ou outro, e começa por aí sempre que quiseres."
          href="/workouts/templates/new"
          cta="+ Novo modelo"
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {templates.map((t) => (
            <li key={t.id} className="card">
              <h2 className="font-semibold break-words">{t.name}</h2>
              <p className="mt-0.5 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">
                {plural(t.exercises.length, "exercício", "exercícios")}
                {" · "}
                {t.exercises.map((e) => e.name).join(", ")}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Link
                  href={`/workouts/new?template=${t.id}`}
                  className="btn-ghost"
                  aria-label={`Usar ${t.name}`}
                >
                  Usar
                </Link>
                <Link
                  href={`/workouts/templates/${t.id}/edit`}
                  className="btn-ghost"
                  aria-label={`Editar ${t.name}`}
                >
                  Editar
                </Link>
                <span className="ml-auto">
                  <DeleteButton
                    action={deleteTemplate}
                    id={t.id}
                    confirmText={`Eliminar o modelo «${t.name}»? Os treinos registados ficam. Na rotina e nos dias por fazer ficam só os grupos musculares.`}
                    doneText="Modelo eliminado."
                  />
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
