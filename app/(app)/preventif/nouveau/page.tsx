import { requirePermission } from "@/lib/auth";
import { todayParis } from "@/lib/data/preventive";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { loadPlanFormData } from "../form-data";
import { PlanForm } from "../plan-form";

export const metadata = { title: "Nouveau plan préventif — Octopus" };

export default async function NewPlanPage({ searchParams }: { searchParams: Promise<{ equipement?: string }> }) {
  const user = await requirePermission("preventive", "create");
  const sp = await searchParams;
  const data = await loadPlanFormData(user);
  const eq = data.equipment.find((e) => e.id === sp.equipement)?.id ?? "";
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Plans préventifs", href: "/preventif" }, { label: "Nouveau plan" }]} />
      <PageHeader title="Nouveau plan préventif" description="Quatre questions : quoi, quand, comment, avec quelles pièces." />
      <PlanForm
        id={null}
        {...data}
        initial={{
          name: "", equipmentId: eq, woType: "preventive", triggerKind: "calendar", intervalValue: "1", intervalUnit: "month",
          firstDue: todayParis(), rescheduleFrom: "due_date", leadDays: "7", meterId: "", counterStep: "", counterStart: "",
          minThreshold: "", maxThreshold: "", taskListId: "", estimatedHours: "", technicianId: "", priority: "3", instructions: "",
          status: "active", parts: [],
        }}
      />
    </div>
  );
}
