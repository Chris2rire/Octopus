import { requirePermission } from "@/lib/auth";
import { partFamilies, storesFor } from "@/lib/data/stock";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { PartForm } from "../part-form";

export const metadata = { title: "Nouvelle pièce — Octopus" };

export default async function NewPartPage() {
  const user = await requirePermission("stock", "update");
  const [stores, families] = await Promise.all([storesFor(user), partFamilies()]);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Pièces", href: "/pieces" }, { label: "Nouvelle pièce" }]} />
      <PageHeader title="Nouvelle pièce" />
      <PartForm
        id={null}
        stores={stores}
        families={families}
        initial={{ reference: "", name: "", family: "", unit: "u", barcode: "", isCritical: false, isStocked: true, active: true }}
      />
    </div>
  );
}
