import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  getRoutine,
  getRoutineEnd,
  getWorkoutTemplates,
} from "@/lib/workout-queries";
import { lisbonDateKey } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { RoutineEditor } from "@/components/routine-editor";

export const metadata = { title: "Rotina semanal" };

export default async function RoutinePage() {
  const user = await requireUser();
  const [routine, end, templates] = await Promise.all([
    getRoutine(user.id),
    getRoutineEnd(user.id),
    getWorkoutTemplates(user.id),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Rotina semanal"
        subtitle="O que treinas em cada dia"
        action={
          <>
            <Link href="/workouts/templates" className="btn-ghost">
              Modelos
            </Link>
            <Link href="/workouts" className="btn-ghost">
              Voltar
            </Link>
          </>
        }
      />

      <RoutineEditor
        initialRoutine={routine}
        planned={(end?.lastDate ?? "") >= lisbonDateKey()}
        templates={templates.map(({ id, name }) => ({ id, name }))}
      />
    </div>
  );
}
