import Link from "next/link";
import { TemplateForm } from "@/components/template-form";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getWorkoutForRepeat } from "@/lib/workout-queries";
import { getTemplateFormOptions } from "../form-options";

export const metadata = { title: "Novo modelo" };

/** `?workout=<id>` starts from the exercises of one of the user's workouts. */
export default async function NewTemplatePage({
  searchParams,
}: {
  searchParams: Promise<{ workout?: string | string[] }>;
}) {
  const user = await requireUser();
  const { workout } = await searchParams;
  const workoutId = Number(workout);
  const [options, source] = await Promise.all([
    getTemplateFormOptions(),
    Number.isSafeInteger(workoutId) && workoutId > 0
      ? getWorkoutForRepeat(user.id, workoutId)
      : null,
  ]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Novo modelo"
        action={
          <Link href="/workouts/templates" className="btn-ghost">
            Voltar
          </Link>
        }
      />
      <TemplateForm
        initialExerciseIds={source?.entries.map((entry) => entry.exerciseId)}
        {...options}
      />
    </div>
  );
}
