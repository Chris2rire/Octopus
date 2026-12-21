"use client";

import * as React from "react";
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

/* ---------- Stock par magasin ---------- */

export function StockTable({ partId, unit, lines, canUpdate }: { partId: string; unit: string; lines: PartStockLine[]; canUpdate: boolean }) {
  const [editing, setEditing] = React.useState<PartStockLine | null>(null);
  const multiSite = new Set(lines.map((l) => l.siteName)).size > 1;
  return (
    <Card title="Stock par magasin">
      {lines.length === 0 ? (
        <p className="text-base text-muted">Aucun magasin actif. Créez-en un dans Pièces › Magasins.</p>
      ) : (
        <div className="relative -mx-1 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-base">
            <caption className="sr-only">Stock de la pièce dans chaque magasin</caption>
            <thead className="text-left text-sm text-muted">
              <tr className="border-b border-border">
                <th scope="col" className="px-2 py-2 font-medium">Magasin</th>
                <th scope="col" className="px-2 py-2 font-medium">Emplacement</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Stock</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Seuil mini</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">À recommander</th>
                <th scope="col" className="px-2 py-2 font-medium">État</th>
                {canUpdate && <th scope="col" className="px-2 py-2"><span className="sr-only">Réglages</span></th>}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const below = l.minQuantity > 0 && l.quantity <= l.minQuantity;
                return (
                  <tr key={l.storeId} className="border-b border-border last:border-b-0">
                    <td className="px-2 py-2.5">
                      <span className="font-mono text-sm">{l.storeCode}</span> {l.storeName}
                      {multiSite && <span className="block text-xs text-muted">{l.siteName}</span>}
                    </td>
                    <td className="px-2 py-2.5">{l.bin ?? <span className="text-muted">—</span>}</td>
                    <td className={cn("px-2 py-2.5 text-right font-medium tabular", below && "text-danger")}>{fmtQty(l.quantity)} {unit}</td>
                    <td className="px-2 py-2.5 text-right tabular">{l.minQuantity ? fmtQty(l.minQuantity) : <span className="text-muted">—</span>}</td>
                    <td className="px-2 py-2.5 text-right tabular">{l.reorderQuantity ? fmtQty(l.reorderQuantity) : <span className="text-muted">—</span>}</td>
                    <td className="px-2 py-2.5">
                      {below ? (
                        <Badge tone={l.quantity === 0 ? "danger" : "warning"} dot>{l.quantity === 0 ? "Rupture" : "Sous le seuil"}</Badge>
                      ) : !l.tracked ? (
                        <span className="text-sm text-muted">Pas suivi ici</span>
                      ) : (
                        <Badge tone="success" dot>OK</Badge>
                      )}
                    </td>
                    {canUpdate && (
                      <td className="px-2 py-2.5 text-right">
                        <IconButton label={`Régler le stock de ${l.storeCode}`} icon={<Settings2 />} size="sm" onClick={() => setEditing(l)} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <SettingsDialog partId={partId} unit={unit} line={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function SettingsDialog({ partId, unit, line, onClose }: { partId: string; unit: string; line: PartStockLine; onClose: () => void }) {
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
      toast({ kind: "success", title: `Réglages du magasin ${line.storeCode} enregistrés` });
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
      title={`Réglages — ${line.storeCode} ${line.storeName}`}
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

export function MovementList({ movements, showPart }: { movements: Movement[]; showPart?: boolean }) {
  if (movements.length === 0) return <p className="text-base text-muted">Aucun mouvement.</p>;
  return (
    <div className="relative -mx-1 overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-base">
        <caption className="sr-only">Mouvements de stock</caption>
        <thead className="text-left text-sm text-muted">
          <tr className="border-b border-border">
            <th scope="col" className="px-2 py-2 font-medium">Date</th>
            <th scope="col" className="px-2 py-2 font-medium">Type</th>
            {showPart && <th scope="col" className="px-2 py-2 font-medium">Pièce</th>}
            <th scope="col" className="px-2 py-2 font-medium">Magasin</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">Quantité</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">Coût unitaire</th>
            <th scope="col" className="px-2 py-2 font-medium">Bon / commentaire</th>
            <th scope="col" className="px-2 py-2 font-medium">Par</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((m) => (
            <tr key={m.id} className="border-b border-border last:border-b-0">
              <td className="whitespace-nowrap px-2 py-2 text-sm tabular">{fmtDateTime(m.movedAt)}</td>
              <td className="px-2 py-2"><Badge tone={kindTone[m.kind]}>{m.kind === "out" && m.workOrderId ? "Consommation" : m.kind === "return" && m.workOrderId ? "Remise en stock" : movementKindLabel[m.kind]}</Badge></td>
              {showPart && (
                <td className="px-2 py-2">
                  <Link href={`/pieces/${m.partId}`} className="hover:underline">
                    <span className="font-mono text-sm">{m.partReference}</span> <span className="text-sm">{m.partName}</span>
                  </Link>
                </td>
              )}
              <td className="px-2 py-2 font-mono text-sm">{m.storeCode}</td>
              <td className={cn("px-2 py-2 text-right font-medium tabular", m.quantity < 0 ? "text-danger" : "text-success")}>
                {m.quantity > 0 ? "+" : "−"}{fmtQty(Math.abs(m.quantity))} {m.unit}
              </td>
              <td className="px-2 py-2 text-right text-sm tabular">{fmtMoney(Math.round(m.unitCostCents))}</td>
              <td className="max-w-64 px-2 py-2 text-sm">
                {m.workOrderId && <Link href={`/bons/${m.workOrderId}`} className="font-mono text-accent hover:underline">{m.workOrderNumber}</Link>}
                {m.workOrderId && m.comment && " · "}
                {m.comment && <span className="text-muted">{m.comment}</span>}
              </td>
              <td className="px-2 py-2 text-sm text-muted">{m.user ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
