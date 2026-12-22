import Link from "next/link";
import { GridTable } from "@/components/ui/grid-table";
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
      <Breadcrumb items={[{ label: "Pièces", href: "/pieces" }, { label: "Magasins" }]} />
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
        <GridTable
          caption="Liste des magasins"
          storageKey="magasins"
          defaultSort={{ key: "code", dir: "asc" }}
          minWidth="640px"
          columns={[
            { key: "code", label: "Code", className: "whitespace-nowrap font-mono text-sm" },
            { key: "name", label: "Nom" },
            ...(multiSite ? [{ key: "site", label: "Site" }] : []),
            { key: "parts", label: "Pièces en stock", align: "right" as const, type: "number" as const },
            { key: "value", label: "Valeur", align: "right" as const, type: "number" as const },
            { key: "alerts", label: "Alertes", type: "number" as const },
            ...(canEdit ? [{ key: "actions", label: "Actions", sortable: false, filterable: false }] : []),
          ]}
          rows={stores.map((s) => ({
            key: s.id,
            cells: {
              code: s.code,
              name: (
                <>
                  <Link href={`/pieces?magasin=${s.id}`} className="font-medium text-accent hover:underline">{s.name}</Link>
                  {!s.active && <Badge tone="neutral" className="ml-2">Désactivé</Badge>}
                </>
              ),
              site: s.siteName,
              parts: String(s.partCount),
              value: fmtMoney(Math.round(s.valueCents)),
              alerts: s.alertCount > 0 ? (
                <Link href={`/pieces?magasin=${s.id}&alerte=seuil`} className="hover:underline">
                  <Badge tone="warning" dot>{s.alertCount} sous le seuil</Badge>
                </Link>
              ) : undefined,
              actions: <StoreDialogButton sites={sites} store={{ id: s.id, siteId: s.siteId, code: s.code, name: s.name, active: s.active }} />,
            },
            sort: { code: s.code, name: s.name, site: s.siteName, parts: s.partCount, value: s.valueCents / 100, alerts: s.alertCount || null },
            text: { name: `${s.name}${s.active ? "" : " désactivé"}` },
          }))}
        />
      )}
    </div>
  );
}
