import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftRight, Pencil } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { getPart, openWorkOrdersFor, partsForPicker, storesFor } from "@/lib/data/stock";
import { requestFormRefs } from "@/lib/data/requests";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, Card } from "@/components/ui/display";
import { MovementButton, type MovementKindInput } from "@/components/movement-dialog";
import { fmtMoney, fmtQty } from "@/lib/format";
import { EquipmentLinks, MovementsTable, StockTable } from "./part-panels";

export const metadata = { title: "Pièce — Octopus" };

export default async function PartPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("stock", "read");
  const { id } = await params;
  const p = await getPart(user, id);
  if (!p) notFound();
  const canUpdate = can(user, "stock", "update");
  const canMove = (can(user, "stock", "create") || canUpdate) && p.isStocked && p.active;
  const kinds: MovementKindInput[] = canUpdate ? ["out", "return", "in", "adjustment"] : ["out", "return"];
  const [pickerParts, stores, wos, equipment] = await Promise.all([
    canMove ? partsForPicker(user) : Promise.resolve([]),
    canMove ? storesFor(user) : Promise.resolve([]),
    canMove ? openWorkOrdersFor(user) : Promise.resolve([]),
    canUpdate ? requestFormRefs(user) : Promise.resolve([]),
  ]);
  const total = p.stock.reduce((t, s) => t + s.quantity, 0);
  const alerts = p.stock.filter((s) => s.minQuantity > 0 && s.quantity <= s.minQuantity);
  const out = alerts.some((s) => s.quantity === 0);

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Pièces", href: "/pieces" }, { label: p.reference }]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">
            <span className="font-mono">{p.reference}</span>
            {p.family && (
              <>
                {" · "}
                <Link href={`/pieces?famille=${encodeURIComponent(p.family)}`} className="hover:underline">{p.family}</Link>
              </>
            )}
          </p>
          <h1 className="break-words text-xl font-[650]">{p.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {!p.active && <Badge tone="neutral">Désactivé</Badge>}
            {!p.isStocked && <Badge tone="neutral">Non géré en stock</Badge>}
            {p.isCritical && <Badge tone="danger">Pièce critique</Badge>}
            {p.isStocked && alerts.length > 0 && (
              <Badge tone={out ? "danger" : "warning"} dot>
                {out ? "Rupture" : "Sous le seuil"}{p.stock.length > 1 ? ` : ${alerts.map((a) => a.siteName).join(", ")}` : ""}
              </Badge>
            )}
            {p.barcode && <span className="text-sm text-muted">Code-barres {p.barcode}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canMove && (
            <MovementButton label="Mouvement" icon={<ArrowLeftRight />} kinds={kinds} parts={pickerParts} defaultPartId={p.id} stores={stores} workOrders={wos} />
          )}
          {canUpdate && (
            <Button asChild variant="secondary">
              <Link href={`/pieces/${p.id}/modifier`}><Pencil /> Modifier</Link>
            </Button>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: p.stock.length > 1 ? "Stock total" : "Stock", value: p.isStocked ? `${fmtQty(total)} ${p.unit}` : "—" },
          { label: "Valeur du stock", value: p.isStocked ? fmtMoney(Math.round(total * p.avgCostCents)) : "—" },
          { label: "Coût moyen pondéré", value: p.avgCostCents ? fmtMoney(Math.round(p.avgCostCents)) : "—" },
          { label: "Consommé sur 12 mois", value: `${fmtQty(p.consumption12m)} ${p.unit}` },
        ].map((k) => (
          <div key={k.label} className="rounded-lg border border-border bg-bg p-4">
            <dt className="text-sm text-muted">{k.label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular">{k.value}</dd>
          </div>
        ))}
      </dl>

      {p.isStocked && (
        <StockTable
          partId={p.id}
          unit={p.unit}
          lines={p.stock}
          canUpdate={canUpdate}
        />
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <EquipmentLinks partId={p.id} unit={p.unit} links={p.equipment} equipment={equipment} canUpdate={canUpdate} />
        <Card title="Fournisseurs">
          {p.suppliers.length === 0 ? (
            <p className="text-base text-muted">Aucun fournisseur. Ils se renseigneront avec le module Achats.</p>
          ) : (
            <ul className="divide-y divide-border">
              {p.suppliers.map((s) => (
                <li key={s.name} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                  <span>
                    <span className="font-medium">{s.name}</span>
                    {s.preferred && <Badge tone="accent" className="ml-2">Habituel</Badge>}
                    {s.ref && <span className="block text-sm text-muted">Réf. fournisseur {s.ref}</span>}
                  </span>
                  <span className="text-sm text-muted tabular">
                    {s.priceCents != null && fmtMoney(s.priceCents)}
                    {s.leadTimeDays != null && ` · délai ${s.leadTimeDays} j`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <MovementsTable movements={p.movements} partId={p.id} />
    </div>
  );
}
