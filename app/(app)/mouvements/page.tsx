import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listMovements, listStores, openWorkOrdersFor, partsForPicker, storesFor } from "@/lib/data/stock";
import { sql } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { MovementButton, type MovementKindInput } from "@/components/movement-dialog";
import { MovementList } from "../pieces/[id]/part-panels";

export const metadata = { title: "Mouvements de stock — Octopus" };

export default async function MovementsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; magasin?: string; piece?: string; article?: string; q?: string; du?: string; au?: string }>;
}) {
  const user = await requirePermission("stock", "read");
  const sp = await searchParams;
  const canUpdate = can(user, "stock", "update");
  const canMove = can(user, "stock", "create") || canUpdate;
  const kinds: MovementKindInput[] = canUpdate ? ["out", "return", "in", "transfer", "adjustment"] : ["out", "return"];
  const pieceParam = sp.piece ?? sp.article; // « article » : anciens liens
  const piece = pieceParam && /^[0-9a-f-]{36}$/.test(pieceParam) ? pieceParam : undefined;
  const [rows, stores, part] = await Promise.all([
    listMovements(user, { kind: sp.type, store: sp.magasin, part: piece, q: sp.q, from: sp.du, to: sp.au }),
    listStores(user, { all: true }),
    piece ? sql<{ reference: string; name: string }[]>`select reference, name from parts where id = ${piece}` : Promise.resolve([]),
  ]);
  const [pickerParts, dialogStores, wos] = canMove
    ? await Promise.all([partsForPicker(user), storesFor(user), openWorkOrdersFor(user)])
    : [[], [], []];
  const keep = { type: sp.type, magasin: sp.magasin, piece, q: sp.q, du: sp.du, au: sp.au };
  const filtered = Object.values(keep).some(Boolean);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mouvements de stock"
        description="Le journal de toutes les entrées, consommations sur les bons, sorties, retours, transferts et corrections."
        actions={
          canMove && dialogStores.length > 0 && (
            <MovementButton label="Nouveau mouvement" icon={<ArrowLeftRight />} kinds={kinds} parts={pickerParts} stores={dialogStores} workOrders={wos} />
          )
        }
      />

      <form className="flex flex-wrap items-end gap-2" role="search" aria-label="Filtrer les mouvements">
        <div className="flex flex-col gap-1">
          <label htmlFor="mv-q" className="text-sm font-medium">Pièce ou n° de bon</label>
          <input id="mv-q" name="q" defaultValue={sp.q} className="h-9 w-56 rounded-md border border-border-input bg-bg px-3 text-base max-lg:h-11" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="mv-du" className="text-sm font-medium">Du</label>
          <input id="mv-du" type="date" name="du" defaultValue={sp.du} className="h-9 rounded-md border border-border-input bg-bg px-2 text-base max-lg:h-11" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="mv-au" className="text-sm font-medium">Au</label>
          <input id="mv-au" type="date" name="au" defaultValue={sp.au} className="h-9 rounded-md border border-border-input bg-bg px-2 text-base max-lg:h-11" />
        </div>
        {Object.entries(keep).filter(([k, v]) => !["q", "du", "au"].includes(k) && v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <Button type="submit" variant="secondary">Filtrer</Button>
        {filtered && <Button asChild variant="ghost"><Link href="/mouvements">Effacer</Link></Button>}
      </form>
      <div className="flex flex-wrap gap-2">
        {[
          ["sortie", "Sorties et consommations"], ["retour", "Retours"], ["entree", "Entrées"], ["transfert", "Transferts"], ["correction", "Corrections"],
        ].map(([v, l]) => (
          <FilterLink key={v} param="type" value={v} label={l} current={sp.type} extra={{ ...keep, type: undefined }} />
        ))}
        {stores.length > 1 && stores.map((s) => (
          <FilterLink key={s.id} param="magasin" value={s.id} label={s.code} current={sp.magasin} extra={{ ...keep, magasin: undefined }} />
        ))}
        {part[0] && <FilterLink param="piece" value={piece!} label={`Pièce ${part[0].reference}`} current={piece} extra={{ ...keep, piece: undefined }} />}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<ArrowLeftRight />} title={filtered ? "Aucun mouvement ne correspond" : "Aucun mouvement"}>
          {filtered ? "Modifiez ou effacez les filtres." : "Les entrées, sorties et transferts apparaîtront ici."}
        </EmptyState>
      ) : (
        <Card title={`${rows.length}${rows.length >= 300 ? " derniers" : ""} mouvement${rows.length > 1 ? "s" : ""}`}>
          <MovementList movements={rows} showPart storageKey="mouvements" />
        </Card>
      )}
    </div>
  );
}
