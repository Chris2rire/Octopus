"use client";

import * as React from "react";
import { GridTable } from "@/components/ui/grid-table";
import Link from "next/link";
import { Settings2, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmtDateTime, fmtMoney, fmtQty, movementKindLabel } from "@/lib/format";
import type { Movement, PartStockLine } from "@/lib/data/stock";
import { EquipmentPicker, type PickerEquipment } from "@/components/equipment-picker";
import { Button, IconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, Card } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/field";
import { Dialog } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { linkEquipmentAction, stockSettingsAction, unlinkEquipmentAction } from "../actions";

/* ---------- Stock (un par site) ---------- */

function stateOf(l: PartStockLine) {
  const below = l.minQuantity > 0 && l.quantity <= l.minQuantity;
  const empty = !below && l.quantity <= 0;
  return { below, empty, label: below ? (l.quantity <= 0 ? "Rupture" : "Sous le seuil") : empty ? "Stock vide" : "En stock" };
}

function StateBadge({ l }: { l: PartStockLine }) {
  const st = stateOf(l);
  if (st.below) return <Badge tone={l.quantity <= 0 ? "danger" : "warning"} dot>{st.label}</Badge>;
  if (st.empty) return <Badge tone="neutral" dot>Stock vide</Badge>;
  return <Badge tone="success" dot>En stock</Badge>;
}

export function StockTable({ partId, unit, lines, canUpdate }: { partId: string; unit: string; lines: PartStockLine[]; canUpdate: boolean }) {
  const [editing, setEditing] = React.useState<PartStockLine | null>(null);
  const one = lines.length === 1 ? lines[0] : null;
  return (
    <Card
      title="Stock et rangement"
      actions={one && canUpdate ? <Button size="sm" variant="secondary" onClick={() => setEditing(one)}><Settings2 /> Régler</Button> : undefined}
    >
      {lines.length === 0 ? (
        <p className="text-base text-muted">Aucun site accessible.</p>
      ) : one ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
          {[
            { label: "En stock", value: <span className={cn("font-semibold", stateOf(one).below && "text-danger")}>{fmtQty(one.quantity)} {unit}</span> },
            { label: "Seuil minimum", value: one.minQuantity ? `${fmtQty(one.minQuantity)} ${unit}` : "—" },
            { label: "À recommander", value: one.reorderQuantity ? `${fmtQty(one.reorderQuantity)} ${unit}` : "—" },
            { label: "Emplacement", value: one.bin ?? "—" },
            { label: "État", value: <StateBadge l={one} /> },
          ].map((x) => (
            <div key={x.label}>
              <dt className="text-sm text-muted">{x.label}</dt>
              <dd className="mt-0.5">{x.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="-m-4">
          <GridTable
            caption="Stock de la pièce sur chaque site"
            bare
            minWidth="560px"
            columns={[
              { key: "site", label: "Site", choice: true },
              { key: "bin", label: "Emplacement" },
              { key: "qty", label: "Stock", align: "right", type: "number" },
              { key: "min", label: "Seuil mini", align: "right", type: "number" },
              { key: "reorder", label: "À recommander", align: "right", type: "number" },
              { key: "state", label: "État", choice: true },
              ...(canUpdate ? [{ key: "actions", label: "Réglages", sortable: false, filterable: false }] : []),
            ]}
            rows={lines.map((l) => ({
              key: l.storeId,
              cells: {
                site: l.siteName,
                bin: l.bin ?? undefined,
                qty: <span className={cn("font-medium", stateOf(l).below && "text-danger")}>{fmtQty(l.quantity)} {unit}</span>,
                min: l.minQuantity ? fmtQty(l.minQuantity) : undefined,
                reorder: l.reorderQuantity ? fmtQty(l.reorderQuantity) : undefined,
                state: <StateBadge l={l} />,
                actions: <IconButton label={`Régler le stock de ${l.siteName}`} icon={<Settings2 />} size="sm" onClick={() => setEditing(l)} />,
              },
              sort: { site: l.siteName, bin: l.bin, qty: l.quantity, min: l.minQuantity || null, reorder: l.reorderQuantity || null, state: stateOf(l).label },
            }))}
          />
        </div>
      )}
      {editing && <SettingsDialog partId={partId} unit={unit} line={editing} multiSite={lines.length > 1} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function SettingsDialog({ partId, unit, line, multiSite, onClose }: { partId: string; unit: string; line: PartStockLine; multiSite: boolean; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const dec = (n: number) => (n ? String(n).replace(".", ",") : "");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(e.currentTarget).entries()].map(([k, v]) => [k, String(v)]));
    setBusy(true);
    const r = await stockSettingsAction(partId, { ...f, storeId: line.storeId });
    setBusy(false);
    if (r.ok) {
      toast({ kind: "success", title: "Réglages du stock enregistrés" });
      onClose();
    } else {
      setErrors(r.errors ?? {});
      setError(r.error ?? null);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      busy={busy}
      size="sm"
      title={multiSite ? `Réglages du stock — ${line.siteName}` : "Réglages du stock"}
      description="Ces réglages ne changent pas la quantité en stock : utilisez un mouvement pour cela."
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Annuler</Button>
          <Button type="submit" form="stock-settings" aria-busy={busy || undefined} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</Button>
        </>
      }
    >
      <form id="stock-settings" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="danger" title="Enregistrement impossible">{error}</Alert>}
        <Field label="Emplacement de rangement" error={errors.bin} help="Allée, étagère, tiroir…">
          <Input name="bin" defaultValue={line.bin ?? ""} maxLength={40} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Seuil minimum" error={errors.minQuantity} help="0 : pas d'alerte.">
            <Input name="minQuantity" inputMode="decimal" defaultValue={dec(line.minQuantity)} suffix={unit} />
          </Field>
          <Field label="À recommander" error={errors.reorderQuantity}>
            <Input name="reorderQuantity" inputMode="decimal" defaultValue={dec(line.reorderQuantity)} suffix={unit} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------- Nomenclature ---------- */

export function EquipmentLinks({
  partId, unit, links, equipment, canUpdate,
}: {
  partId: string; unit: string; links: { id: string; code: string; name: string; quantity: number }[]; equipment: PickerEquipment[]; canUpdate: boolean;
}) {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formKey, setFormKey] = React.useState(0);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await linkEquipmentAction(partId, String(f.get("equipmentId") ?? ""), String(f.get("quantity") ?? ""));
    setBusy(false);
    if (r.ok) {
      toast({ kind: "success", title: "Équipement associé" });
      setErrors({});
      setFormKey((k) => k + 1);
    } else setErrors(r.errors ?? { equipmentId: r.error ?? "Erreur." });
  };
  return (
    <Card title="Équipements qui utilisent cette pièce">
      {links.length === 0 ? (
        <p className="text-base text-muted">Aucun équipement associé.</p>
      ) : (
        <ul className="divide-y divide-border">
          {links.map((l) => (
            <li key={l.id} className="flex items-center gap-2 py-2">
              <Link href={`/equipements/${l.id}`} className="min-w-0 flex-1 truncate hover:underline">
                <span className="font-mono text-sm">{l.code}</span> {l.name}
              </Link>
              <span className="text-sm text-muted tabular">{fmtQty(l.quantity)} {unit}</span>
              {canUpdate && (
                <IconButton
                  label={`Retirer ${l.code}`}
                  icon={<Trash2 />}
                  size="sm"
                  onClick={async () => {
                    await unlinkEquipmentAction(partId, l.id);
                    toast({ kind: "success", title: `${l.code} retiré` });
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {canUpdate && (
        <form key={formKey} onSubmit={submit} noValidate className="mt-3 grid grid-cols-1 items-end gap-2 border-t border-border pt-3 sm:grid-cols-[1fr_7rem_auto]">
          <Field label="Associer un équipement" error={errors.equipmentId}>
            <EquipmentPicker name="equipmentId" items={equipment} />
          </Field>
          <Field label="Quantité" error={errors.quantity}>
            <Input name="quantity" inputMode="decimal" defaultValue="1" suffix={unit} />
          </Field>
          <Button type="submit" variant="secondary" aria-busy={busy || undefined} disabled={busy}>Associer</Button>
        </form>
      )}
    </Card>
  );
}

/* ---------- Mouvements ---------- */

export function MovementsTable({ movements, partId, showPart = false }: { movements: Movement[]; partId?: string; showPart?: boolean }) {
  return (
    <Card
      title="Derniers mouvements"
      actions={partId ? <Link href={`/mouvements?piece=${partId}`} className="text-sm font-medium text-accent hover:underline">Tout voir</Link> : undefined}
    >
      <MovementList movements={movements} showPart={showPart} />
    </Card>
  );
}

const kindTone: Record<string, "success" | "accent" | "warning" | "neutral" | "info"> = {
  in: "success", out: "accent", return: "info", transfer_in: "neutral", transfer_out: "neutral", adjustment: "warning",
};

export function MovementList({ movements, showPart, storageKey }: { movements: Movement[]; showPart?: boolean; storageKey?: string }) {
  if (movements.length === 0) return <p className="text-base text-muted">Aucun mouvement.</p>;
  const multiSite = new Set(movements.map((m) => m.siteName)).size > 1;
  const kindText = (m: Movement) => (m.kind === "out" && m.workOrderId ? "Consommation" : m.kind === "return" && m.workOrderId ? "Remise en stock" : movementKindLabel[m.kind]);
  return (
    <div className="-m-4">
      <GridTable
        caption="Mouvements de stock"
        bare
        minWidth="720px"
        storageKey={storageKey}
        columns={[
          { key: "at", label: "Date", type: "date", className: "whitespace-nowrap text-sm tabular" },
          { key: "kind", label: "Type", choice: true },
          ...(showPart ? [{ key: "part", label: "Pièce", className: "" }] : []),
          ...(multiSite ? [{ key: "site", label: "Site", choice: true }] : []),
          { key: "qty", label: "Quantité", align: "right" as const, type: "number" as const },
          { key: "cost", label: "Coût unitaire", align: "right" as const, type: "number" as const, className: "whitespace-nowrap text-sm" },
          { key: "ref", label: "Bon / commentaire", className: "max-w-64 text-sm" },
          { key: "user", label: "Par", choice: true, className: "text-sm text-muted" },
        ]}
        rows={movements.map((m) => ({
          key: m.id,
          cells: {
            at: fmtDateTime(m.movedAt),
            kind: <Badge tone={kindTone[m.kind]}>{kindText(m)}</Badge>,
            part: (
              <Link href={`/pieces/${m.partId}`} className="hover:underline">
                <span className="font-mono text-sm">{m.partReference}</span> <span className="text-sm">{m.partName}</span>
              </Link>
            ),
            site: m.siteName,
            qty: <span className={cn("font-medium", m.quantity < 0 ? "text-danger" : "text-success")}>{m.quantity > 0 ? "+" : "−"}{fmtQty(Math.abs(m.quantity))} {m.unit}</span>,
            cost: fmtMoney(Math.round(m.unitCostCents)),
            ref: m.workOrderId || m.comment ? (
              <>
                {m.workOrderId && <Link href={`/bons/${m.workOrderId}`} className="font-mono text-accent hover:underline">{m.workOrderNumber}</Link>}
                {m.workOrderId && m.comment && " · "}
                {m.comment && <span className="text-muted">{m.comment}</span>}
              </>
            ) : undefined,
            user: m.user ?? undefined,
          },
          sort: {
            at: new Date(m.movedAt).toISOString(), kind: kindText(m), part: m.partReference, site: m.siteName, qty: m.quantity,
            cost: m.unitCostCents / 100, ref: [m.workOrderNumber, m.comment].filter(Boolean).join(" "), user: m.user,
          },
          text: { at: fmtDateTime(m.movedAt), part: `${m.partReference} ${m.partName}` },
        }))}
      />
    </div>
  );
}
