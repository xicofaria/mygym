import Link from "next/link";
import { notFound } from "next/navigation";
import { TemplateForm } from "@/components/template-form";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getWorkoutTemplate } from "@/lib/workout-queries";
import { getTemplateFormOptions } from "../../form-options";

export const metadata = { title: "Editar modelo" };

export default async function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const templateId = Number((await params).id);
  if (!Number.isSafeInteger(templateId) || templateId <= 0) notFound();

  const [template, options] = await Promise.all([
    getWorkoutTemplate(templateId, user.id),
    getTemplateFormOptions(),
  ]);
  if (!template) notFound();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Editar modelo"
        action={
          <Link href="/workouts/templates" className="btn-ghost">
            Voltar
          </Link>
        }
      />
      <TemplateForm
        template={template}
        initialExerciseIds={template.exercises.map((exercise) => exercise.id)}
        {...options}
      />
    </div>
  );
}
