"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpFromLine, Undo2 } from "lucide-react";
import { fmtMoney, fmtQty } from "@/lib/format";
import type { Movement } from "@/lib/data/stock";
import type { PickerPart } from "@/components/part-picker";
import { MovementDialog, type DialogStore, type DialogWorkOrder, type MovementKindInput } from "@/components/movement-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";

type Line = { partId: string; reference: string; name: string; unit: string; out: number; returned: number; costCents: number };

export function WorkOrderPartsPanel({
  movements,
  canMove,
  locked,
  parts,
  stores,
  workOrder,
  suggested,
}: {
  movements: Movement[];
  canMove: boolean;
  locked: boolean;
  parts: PickerPart[];
  stores: DialogStore[];
  workOrder: DialogWorkOrder;
  suggested: { id: string; reference: string; name: string; unit: string; quantity: number; stock: number }[];
}) {
  const [dialog, setDialog] = React.useState<{ kind: MovementKindInput; partId?: string; n: number } | null>(null);
  const open = (kind: MovementKindInput, partId?: string) => setDialog((d) => ({ kind, partId, n: (d?.n ?? 0) + 1 }));

  const lines = Object.values(
    movements.reduce<Record<string, Line>>((acc, m) => {
      const l = (acc[m.partId] ??= { partId: m.partId, reference: m.partReference, name: m.partName, unit: m.unit, out: 0, returned: 0, costCents: 0 });
      if (m.kind === "out") l.out += -m.quantity;
      if (m.kind === "return") l.returned += m.quantity;
      l.costCents += -m.quantity * m.unitCostCents;
      return acc;
    }, {}),
  );
  const total = lines.reduce((t, l) => t + l.costCents, 0);
  // Stock d'où chaque pièce est sortie : c'est là que le retour est proposé (utile avec plusieurs sites).
  const storeIdByCode = Object.fromEntries(stores.map((s) => [s.code, s.id]));
  const returnStores = Object.fromEntries(
    movements.filter((m) => m.kind === "out").map((m) => [m.partId, storeIdByCode[m.storeCode]]).filter(([, id]) => id),
  );
  const editable = canMove && !locked;
  const notYetTaken = suggested.filter((s) => !lines.some((l) => l.partId === s.id && l.out - l.returned > 0));

  return (
    <Card
      title="Pièces"
      actions={
        editable && (
          <div className="flex gap-2">
            {lines.some((l) => l.out - l.returned > 0) && (
              <Button variant="secondary" size="sm" onClick={() => open("return")}><Undo2 /> Remettre en stock</Button>
            )}
            <Button size="sm" onClick={() => open("out")}><ArrowUpFromLine /> Consommer une pièce</Button>
          </div>
        )
      }
    >
      {lines.length === 0 ? (
        <p className="text-base text-muted">{locked ? "Aucune pièce consommée." : "Aucune pièce consommée sur ce bon de travail. Chaque pièce consommée est retirée du stock."}</p>
      ) : (
        <div className="relative -mx-1 overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-base">
            <caption className="sr-only">Pièces consommées</caption>
            <thead className="text-left text-sm text-muted">
              <tr className="border-b border-border">
                <th scope="col" className="px-2 py-2 font-medium">Pièce</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Consommé</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Coût</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.partId} className="border-b border-border">
                  <td className="px-2 py-2">
                    <Link href={`/pieces/${l.partId}`} className="hover:underline">
                      <span className="font-mono text-sm">{l.reference}</span> {l.name}
                    </Link>
                    {l.returned > 0 && (
                      <span className="block text-xs text-muted">
                        Sorti du stock : {fmtQty(l.out)} · remis en stock : {fmtQty(l.returned)}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right font-medium tabular">{fmtQty(l.out - l.returned)} {l.unit}</td>
                  <td className="px-2 py-2 text-right tabular">{fmtMoney(Math.round(l.costCents))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="px-2 py-2 text-right text-sm font-medium text-muted">Total pièces</th>
                <td className="px-2 py-2 text-right font-semibold tabular">{fmtMoney(Math.round(total))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {editable && notYetTaken.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <h4 className="text-sm font-semibold">Pièces prévues pour cette intervention</h4>
          <ul className="mt-1 divide-y divide-border">
            {notYetTaken.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="font-mono text-sm">{s.reference}</span> {s.name}
                  <span className={s.stock > 0 ? "block text-xs text-muted" : "block text-xs font-medium text-danger"}>
                    {fmtQty(s.quantity)} {s.unit} prévu(s) · {s.stock > 0 ? `${fmtQty(s.stock)} ${s.unit} en stock` : "en rupture"}
                  </span>
                </span>
                {s.stock > 0 && (
                  <Button variant="ghost" size="sm" onClick={() => open("out", s.id)} aria-label={`Consommer ${s.reference}`}>
                    Consommer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {dialog && (
        <MovementDialog
          key={dialog.n}
          open
          onOpenChange={(o) => !o && setDialog(null)}
          kinds={["out", "return"]}
          defaultKind={dialog.kind}
          parts={dialog.kind === "return" ? parts.filter((p) => lines.some((l) => l.partId === p.id && l.out - l.returned > 0)) : parts}
          defaultPartId={dialog.partId}
          stores={stores}
          fixedWorkOrder={workOrder}
          returnStores={returnStores}
        />
      )}
    </Card>
  );
}
