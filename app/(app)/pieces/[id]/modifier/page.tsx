import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { getPart, partFamilies } from "@/lib/data/stock";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { PartForm } from "../../part-form";

export const metadata = { title: "Modifier la pièce — Octopus" };

export default async function EditPartPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("stock", "update");
  const { id } = await params;
  const [p, families] = await Promise.all([getPart(user, id), partFamilies()]);
  if (!p) notFound();
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Pièces", href: "/pieces" }, { label: p.reference, href: `/pieces/${p.id}` }, { label: "Modifier" }]} />
      <PageHeader title={`Modifier ${p.reference}`} />
      <PartForm
        id={p.id}
        stores={[]}
        families={families}
        initial={{ reference: p.reference, name: p.name, family: p.family ?? "", unit: p.unit, barcode: p.barcode ?? "", isCritical: p.isCritical, isStocked: p.isStocked, active: p.active }}
      />
    </div>
  );
}
