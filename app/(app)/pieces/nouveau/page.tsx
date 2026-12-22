import { requirePermission } from "@/lib/auth";
import { partFamilies } from "@/lib/data/stock";
import { sitesFor } from "@/lib/data/technicians";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { PartForm } from "../part-form";

export const metadata = { title: "Nouvelle pièce — Octopus" };

export default async function NewPartPage() {
  const user = await requirePermission("stock", "update");
  const [sites, families] = await Promise.all([sitesFor(user), partFamilies()]);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Pièces", href: "/pieces" }, { label: "Nouvelle pièce" }]} />
      <PageHeader title="Nouvelle pièce" />
      <PartForm
        id={null}
        sites={sites}
        families={families}
        initial={{ reference: "", name: "", family: "", unit: "u", barcode: "", isCritical: false, isStocked: true, active: true }}
      />
    </div>
  );
}
