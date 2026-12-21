import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/lib/auth";
import { equipmentFamilies, getTaskList } from "@/lib/data/preventive";
import { Alert, Breadcrumb, Card, PageHeader } from "@/components/ui/display";
import { TaskListForm } from "../task-list-form";

export const metadata = { title: "Gamme opératoire — Octopus" };

export default async function TaskListPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ enregistre?: string }> }) {
  const user = await requirePermission("preventive", "read");
  const { id } = await params;
  const sp = await searchParams;
  const [t, families] = await Promise.all([getTaskList(id), equipmentFamilies()]);
  if (!t) notFound();
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Gammes", href: "/gammes" }, { label: t.name }]} />
      <PageHeader title={t.name} />
      {sp.enregistre && (
        <Alert tone="success" title="Gamme enregistrée">
          Les prochains bons de travail créés par les plans qui l&apos;utilisent reprendront ces opérations. Les bons déjà créés ne changent pas.
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <TaskListForm
          key={t.steps.map((s) => s.label).join("|")}
          id={t.id}
          families={families}
          canEdit={can(user, "preventive", "update")}
          initial={{
            name: t.name, description: t.description ?? "", safetyNotes: t.safetyNotes ?? "", familyId: t.familyId ?? "", active: t.active,
            steps: t.steps.map((s) => ({ label: s.label, duration: s.durationMinutes ? String(s.durationMinutes) : "" })),
          }}
        />
        <Card title="Plans qui l'utilisent">
          {t.plans.length === 0 ? (
            <p className="text-base text-muted">Aucun.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {t.plans.map((p) => (
                <li key={p.id}>
                  <Link href={`/preventif/${p.id}`} className="text-accent hover:underline">{p.name}</Link>
                  <span className="block font-mono text-xs text-muted">{p.equipmentCode}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
