import { requirePermission } from "@/lib/auth";
import { equipmentFamilies } from "@/lib/data/preventive";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { TaskListForm } from "../task-list-form";

export const metadata = { title: "Nouvelle gamme — Octopus" };

export default async function NewTaskListPage() {
  await requirePermission("preventive", "create");
  const families = await equipmentFamilies();
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Gammes", href: "/gammes" }, { label: "Nouvelle gamme" }]} />
      <PageHeader title="Nouvelle gamme opératoire" />
      <TaskListForm id={null} families={families} canEdit initial={{ name: "", description: "", safetyNotes: "", familyId: "", active: true, steps: [] }} />
    </div>
  );
}
