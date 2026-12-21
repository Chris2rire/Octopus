import Link from "next/link";
import { Warehouse } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listStores } from "@/lib/data/stock";
import { sitesFor } from "@/lib/data/technicians";
import { Breadcrumb, EmptyState, PageHeader } from "@/components/ui/display";
import { Badge } from "@/components/ui/badge";
import { fmtMoney } from "@/lib/format";
import { StoreDialogButton } from "./stores-panel";

export const metadata = { title: "Magasins — Octopus" };

export default async function StoresPage() {
  const user = await requirePermission("stock", "read");
  const canEdit = can(user, "stock", "update");
  const [stores, sites] = await Promise.all([listStores(user, { all: true }), sitesFor(user)]);
  const multiSite = sites.length > 1;

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Articles", href: "/articles" }, { label: "Magasins" }]} />
      <PageHeader
        title="Magasins"
        description="Les lieux où sont rangées les pièces : magasin central, armoire d'atelier, réserve d'un site…"
        actions={canEdit && <StoreDialogButton sites={sites} />}
      />
      {stores.length === 0 ? (
        <EmptyState icon={<Warehouse />} title="Aucun magasin">
          Créez au moins un magasin pour pouvoir enregistrer du stock.
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border bg-bg">
          <table className="w-full min-w-[640px] border-collapse text-base">
            <caption className="sr-only">Liste des magasins</caption>
            <thead className="bg-surface text-left text-sm text-muted">
              <tr className="border-b border-border">
                <th scope="col" className="px-3 py-2 font-medium">Code</th>
                <th scope="col" className="px-3 py-2 font-medium">Nom</th>
                {multiSite && <th scope="col" className="px-3 py-2 font-medium">Site</th>}
                <th scope="col" className="px-3 py-2 text-right font-medium">Articles en stock</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Valeur</th>
                <th scope="col" className="px-3 py-2 font-medium">Alertes</th>
                {canEdit && <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {stores.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-2.5 font-mono text-sm">{s.code}</td>
                  <td className="px-3 py-2.5">
                    <Link href={`/articles?magasin=${s.id}`} className="font-medium text-accent hover:underline">{s.name}</Link>
                    {!s.active && <Badge tone="neutral" className="ml-2">Désactivé</Badge>}
                  </td>
                  {multiSite && <td className="px-3 py-2.5">{s.siteName}</td>}
                  <td className="px-3 py-2.5 text-right tabular">{s.partCount}</td>
                  <td className="px-3 py-2.5 text-right tabular">{fmtMoney(Math.round(s.valueCents))}</td>
                  <td className="px-3 py-2.5">
                    {s.alertCount > 0 ? (
                      <Link href={`/articles?magasin=${s.id}&alerte=seuil`} className="hover:underline">
                        <Badge tone="warning" dot>{s.alertCount} sous le seuil</Badge>
                      </Link>
                    ) : (
                      <span className="text-sm text-muted">—</span>
                    )}
                  </td>
                  {canEdit && (
                    <td className="px-3 py-2.5 text-right">
                      <StoreDialogButton sites={sites} store={{ id: s.id, siteId: s.siteId, code: s.code, name: s.name, active: s.active }} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
