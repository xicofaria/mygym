import Link from "next/link";
import { notFound } from "next/navigation";
import { WorkoutShare } from "@/components/workout-share/workout-share";
import { requireUser } from "@/lib/auth";
import { lisbonDateKey } from "@/lib/format";
import { getWorkoutForShare } from "@/lib/share-queries";
import { shareSummary } from "@/lib/share-summary";

export const metadata = { title: "Treino terminado" };

export default async function WorkoutDonePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const workoutId = Number((await params).id);
  if (!Number.isSafeInteger(workoutId) || workoutId <= 0) notFound();
  const workout = await getWorkoutForShare(workoutId, user.id);
  if (!workout) notFound();

  return (
    <div className="flex flex-col gap-3">
      <WorkoutShare summary={shareSummary(workout, lisbonDateKey())} />
      <Link href="/workouts" className="btn-ghost">
        Ver os meus treinos
      </Link>
    </div>
  );
}
