import { requirePermission } from "@/lib/auth";
import { storesFor } from "@/lib/data/stock";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { PartForm } from "../part-form";

export const metadata = { title: "Nouvel article — Octopus" };

export default async function NewPartPage() {
  const user = await requirePermission("stock", "update");
  const stores = await storesFor(user);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Articles", href: "/articles" }, { label: "Nouvel article" }]} />
      <PageHeader title="Nouvel article" />
      <PartForm
        id={null}
        stores={stores}
        initial={{ reference: "", name: "", unit: "u", barcode: "", isCritical: false, isStocked: true, active: true }}
      />
    </div>
  );
}
