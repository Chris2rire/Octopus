import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { getPart } from "@/lib/data/stock";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { PartForm } from "../../part-form";

export const metadata = { title: "Modifier l'article — Octopus" };

export default async function EditPartPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("stock", "update");
  const { id } = await params;
  const p = await getPart(user, id);
  if (!p) notFound();
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Articles", href: "/articles" }, { label: p.reference, href: `/articles/${p.id}` }, { label: "Modifier" }]} />
      <PageHeader title={`Modifier ${p.reference}`} />
      <PartForm
        id={p.id}
        stores={[]}
        initial={{ reference: p.reference, name: p.name, unit: p.unit, barcode: p.barcode ?? "", isCritical: p.isCritical, isStocked: p.isStocked, active: p.active }}
      />
    </div>
  );
}
