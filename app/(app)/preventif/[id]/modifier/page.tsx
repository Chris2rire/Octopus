import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { getPlan } from "@/lib/data/preventive";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { loadPlanFormData } from "../../form-data";
import { PlanForm } from "../../plan-form";

export const metadata = { title: "Modifier le plan — Octopus" };

const dec = (n: number | null) => (n === null ? "" : String(Math.round(n * 1000) / 1000).replace(".", ","));

export default async function EditPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("preventive", "update");
  const { id } = await params;
  const [p, data] = await Promise.all([getPlan(user, id), loadPlanFormData(user)]);
  if (!p) notFound();
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Plans préventifs", href: "/preventif" }, { label: p.name, href: `/preventif/${p.id}` }, { label: "Modifier" }]} />
      <PageHeader title={`Modifier « ${p.name} »`} />
      <PlanForm
        id={p.id}
        {...data}
        initial={{
          name: p.name, equipmentId: p.equipmentId, woType: p.woType, triggerKind: p.triggerKind,
          intervalValue: p.intervalValue ? String(p.intervalValue) : "1", intervalUnit: p.intervalUnit ?? "month",
          firstDue: p.nextDueDay ?? p.anchorOn ?? "", rescheduleFrom: p.rescheduleFrom, leadDays: String(p.leadDays),
          meterId: p.meterId ?? "", counterStep: dec(p.counterStep), counterStart: "",
          minThreshold: dec(p.minThreshold), maxThreshold: dec(p.maxThreshold), taskListId: p.taskListId ?? "",
          estimatedHours: p.estimatedMinutes ? dec(p.estimatedMinutes / 60) : "", technicianId: p.defaultTechnicianId ?? "",
          priority: String(p.priority), instructions: p.instructions ?? "", status: p.status,
          parts: p.parts.map((x) => ({ partId: x.partId, quantity: dec(x.quantity) })),
        }}
      />
    </div>
  );
}
