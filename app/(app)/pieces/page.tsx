import Link from "next/link";
import { GridTable } from "@/components/ui/grid-table";
import { ArrowLeftRight, FileUp, Package, Plus, Search, Warehouse } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listParts, listStores, partFamilies, partsForPicker, storesFor, openWorkOrdersFor, type PartRow } from "@/lib/data/stock";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { MovementButton, type MovementKindInput } from "@/components/movement-dialog";
import { fmtMoney, fmtQty } from "@/lib/format";

export const metadata = { title: "Pièces — Octopus" };

const levelText = (p: PartRow) =>
  !p.active ? "Désactivé" : p.level === "none" ? "Non stocké" : p.level === "out" ? "Rupture" : p.level === "low" ? "Sous le seuil" : "En stock";

function Level({ p }: { p: PartRow }) {
  if (!p.active) return <Badge tone="neutral">Désactivé</Badge>;
  if (p.level === "none") return <span className="text-sm text-muted">Non stocké</span>;
  if (p.level === "out") return <Badge tone="danger" dot>Rupture</Badge>;
  if (p.level === "low") return <Badge tone="warning" dot>Sous le seuil</Badge>;
  return <Badge tone="success" dot>En stock</Badge>;
}

export default async function PartsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; magasin?: string; famille?: string; alerte?: string; critique?: string; inactifs?: string }>;
}) {
  const user = await requirePermission("stock", "read");
  const sp = await searchParams;
  const alert = sp.alerte === "rupture" || sp.alerte === "seuil" ? sp.alerte : undefined;
  const canUpdate = can(user, "stock", "update");
  const canMove = can(user, "stock", "create") || canUpdate;
  const [rows, stores, families] = await Promise.all([
    listParts(user, { q: sp.q, store: sp.magasin, family: sp.famille, alert, critical: sp.critique === "1", inactive: sp.inactifs === "1" }),
    listStores(user),
    partFamilies(),
  ]);
  const [pickerParts, dialogStores, wos] = canMove
    ? await Promise.all([partsForPicker(user), storesFor(user), openWorkOrdersFor(user)])
    : [[], [], []];
  const kinds: MovementKindInput[] = canUpdate ? ["out", "return", "in", "transfer", "adjustment"] : ["out", "return"];
  const keep = { q: sp.q, magasin: sp.magasin, famille: sp.famille, alerte: sp.alerte, critique: sp.critique, inactifs: sp.inactifs };
  const filtered = !!(sp.q || sp.magasin || sp.famille || alert || sp.critique || sp.inactifs);
  const store = stores.find((s) => s.id === sp.magasin);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Pièces"
        description="Pièces détachées et consommables : stock par magasin, seuils et alertes."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href="/parametres/magasins"><Warehouse /> Magasins</Link>
            </Button>
            {canMove && stores.length > 0 && (
              <MovementButton
                label="Mouvement"
                icon={<ArrowLeftRight />}
                variant="secondary"
                kinds={kinds}
                parts={pickerParts}
                stores={dialogStores}
                workOrders={wos}
              />
            )}
            {canUpdate && (
              <Button asChild variant="secondary">
                <Link href="/import?type=pieces"><FileUp /> Importer</Link>
              </Button>
            )}
            {canUpdate && (
              <Button asChild>
                <Link href="/pieces/nouveau"><Plus /> Nouvelle pièce</Link>
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <form className="flex w-full flex-wrap gap-2 sm:w-auto" role="search">
          <div className="relative w-full sm:w-80">
            <label className="sr-only" htmlFor="part-q">Rechercher une pièce</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              id="part-q"
              name="q"
              defaultValue={sp.q}
              placeholder="Référence, désignation, code-barres"
              className="h-9 w-full rounded-md border border-border-input bg-bg pl-9 pr-3 text-base max-lg:h-11"
            />
          </div>
          {families.length > 0 && (
            <>
              <label className="sr-only" htmlFor="part-family">Famille</label>
              <AutoSubmitSelect id="part-family" name="famille" value={sp.famille} options={families} placeholder="Toutes les familles" />
            </>
          )}
          {Object.entries(keep).filter(([k, v]) => k !== "q" && k !== "famille" && v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        </form>
        <FilterLink param="alerte" value="seuil" label="Sous le seuil" current={sp.alerte} extra={{ ...keep, alerte: undefined }} />
        <FilterLink param="alerte" value="rupture" label="En rupture" current={sp.alerte} extra={{ ...keep, alerte: undefined }} />
        <FilterLink param="critique" value="1" label="Critiques" current={sp.critique} extra={{ ...keep, critique: undefined }} />
        <FilterLink param="inactifs" value="1" label="Désactivés" current={sp.inactifs} extra={{ ...keep, inactifs: undefined }} />
        {stores.length > 1 &&
          stores.map((s) => (
            <FilterLink key={s.id} param="magasin" value={s.id} label={s.code} current={sp.magasin} extra={{ ...keep, magasin: undefined }} />
          ))}
      </div>

      {stores.length === 0 ? (
        <EmptyState icon={<Warehouse />} title="Aucun magasin">
          Commencez par créer un magasin (bouton Magasins), puis ajoutez vos pièces.
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Package />}
          title={filtered ? "Aucune pièce ne correspond" : "Aucune pièce"}
          action={filtered ? <Button asChild variant="secondary"><Link href="/pieces">Effacer les filtres</Link></Button> : undefined}
        >
          {filtered ? "Modifiez la recherche ou retirez un filtre." : "Ajoutez vos pièces détachées pour suivre leur stock et les sortir sur les bons de travail."}
        </EmptyState>
      ) : (
        <>
          <p className="text-sm text-muted" aria-live="polite">
            {rows.length} pièce{rows.length > 1 ? "s" : ""} référencée{rows.length > 1 ? "s" : ""}{store ? ` dans ${store.name}` : ""}
            {rows.length >= 1000 && " (affichage limité aux 1 000 premières : affinez la recherche)"}
          </p>
          <div className="max-md:hidden">
            <GridTable
              caption="Liste des pièces"
              storageKey="pieces"
              defaultSort={{ key: "reference", dir: "asc" }}
              columns={[
                { key: "reference", label: "Référence", className: "whitespace-nowrap font-mono text-sm" },
                { key: "name", label: "Désignation", className: "min-w-48" },
                { key: "family", label: "Famille" },
                { key: "stock", label: "Stock", align: "right", type: "number" },
                { key: "stores", label: "Par magasin", className: "text-sm text-muted" },
                { key: "cost", label: "Coût moyen", align: "right", type: "number" },
                { key: "level", label: "État" },
              ]}
              rows={rows.map((p) => ({
                key: p.id,
                cells: {
                  reference: <Link href={`/pieces/${p.id}`} className="text-accent hover:underline">{p.reference}</Link>,
                  name: <>{p.name}{p.isCritical && <Badge tone="danger" className="ml-2">Critique</Badge>}</>,
                  family: p.family ? <span className="text-sm">{p.family}</span> : undefined,
                  stock: <span className="font-medium">{p.isStocked ? `${fmtQty(p.totalQty)} ${p.unit}` : "—"}</span>,
                  stores: p.stores.map((s) => `${s.code} ${fmtQty(s.qty)}`).join(" · ") || undefined,
                  cost: p.avgCostCents ? fmtMoney(Math.round(p.avgCostCents)) : undefined,
                  level: <Level p={p} />,
                },
                sort: {
                  reference: p.reference, name: p.name, family: p.family, stock: p.isStocked ? p.totalQty : null,
                  stores: p.stores.map((s) => s.code).join(" "), cost: p.avgCostCents ? p.avgCostCents / 100 : null,
                  level: levelText(p),
                },
                text: { name: `${p.name}${p.isCritical ? " critique" : ""}`, stores: p.stores.map((s) => `${s.code} ${fmtQty(s.qty)}`).join(" ") },
              }))}
            />
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((p) => (
              <li key={p.id} className="rounded-lg border border-border bg-bg p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/pieces/${p.id}`} className="min-w-0 font-medium text-accent hover:underline">
                    <span className="block font-mono text-sm">{p.reference}</span>
                    <span className="block text-text">{p.name}</span>
                  </Link>
                  <span className="shrink-0 font-medium tabular">{p.isStocked ? `${fmtQty(p.totalQty)} ${p.unit}` : "—"}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Level p={p} />
                  {p.family && <span className="text-sm text-muted">{p.family}</span>}
                  {p.isCritical && <Badge tone="danger">Critique</Badge>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
