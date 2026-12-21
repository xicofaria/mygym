import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getRoutine } from "@/lib/workout-queries";
import { PageHeader } from "@/components/ui";
import { RoutineEditor } from "@/components/routine-editor";
import { monthKeyOf } from "@/lib/month-calendar";
import { fmtMonth, lisbonMonthKey } from "@/lib/format";
import { dateFromKey } from "@/lib/workout-calendar";

export const metadata = { title: "Rotina semanal" };

/** This month plus the next two — the horizon worth planning ahead. */
function upcomingMonths(today: Date) {
  const currentMonth = dateFromKey(`${lisbonMonthKey(today)}-01`);
  return [0, 1, 2].map((offset) => {
    const date = new Date(
      Date.UTC(
        currentMonth.getUTCFullYear(),
        currentMonth.getUTCMonth() + offset,
        1,
      ),
    );
    return {
      key: monthKeyOf(date),
      label: fmtMonth(date),
    };
  });
}

export default async function RoutinePage() {
  const user = await requireUser();
  const routine = await getRoutine(user.id);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Rotina semanal"
        subtitle="O que treinas em cada dia da semana"
        action={
          <Link href="/workouts" className="btn-ghost">
            Voltar
          </Link>
        }
      />

      <RoutineEditor
        initialRoutine={routine}
        months={upcomingMonths(new Date())}
      />
    </div>
  );
}
