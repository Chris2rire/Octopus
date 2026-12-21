import { requirePermission } from "@/lib/auth";
import { storesFor } from "@/lib/data/stock";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { PartForm } from "../part-form";

export const metadata = { title: "Nouvelle pièce — Octopus" };

export default async function NewPartPage() {
  const user = await requirePermission("stock", "update");
  const stores = await storesFor(user);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Pièces", href: "/pieces" }, { label: "Nouvelle pièce" }]} />
      <PageHeader title="Nouvelle pièce" />
      <PartForm
        id={null}
        stores={stores}
        initial={{ reference: "", name: "", unit: "u", barcode: "", isCritical: false, isStocked: true, active: true }}
      />
    </div>
  );
}
