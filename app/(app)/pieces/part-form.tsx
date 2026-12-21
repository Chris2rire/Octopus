"use client";

import * as React from "react";
import Link from "next/link";
import { useFormAction } from "@/lib/use-form-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, Card } from "@/components/ui/display";
import { Field, Input, NativeSelect } from "@/components/ui/field";
import { savePartAction, type FormState } from "./actions";

export type PartFormValues = {
  reference: string; name: string; family: string; unit: string; barcode: string; isCritical: boolean; isStocked: boolean; active: boolean;
};

const units = ["u", "m", "L", "kg", "lot", "boîte", "rouleau", "paire"];

export function PartForm({
  id,
  initial,
  stores,
  families,
}: {
  id: string | null;
  initial: PartFormValues;
  stores: { id: string; code: string; name: string; siteName: string }[];
  families: string[];
}) {
  const [state, onSubmit, pending] = useFormAction<FormState>((s, f) => savePartAction(id, s, f), {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const str = (k: string, d = "") => (k in v ? v[k] : d);
  const bool = (k: keyof PartFormValues) => (Object.keys(v).length ? v[k] === "on" : (initial[k] as boolean));
  const [stocked, setStocked] = React.useState(initial.isStocked);
  const [unit, setUnit] = React.useState(initial.unit || "u");
  const multiSite = new Set(stores.map((s) => s.siteName)).size > 1;

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-3xl flex-col gap-5">
      {state.error && <Alert tone="danger" title="Enregistrement impossible">{state.error}</Alert>}
      <Card title="Pièce">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Référence" required error={e.reference} help="Votre référence interne, ou celle du fabricant.">
            <Input name="reference" defaultValue={str("reference", initial.reference)} maxLength={60} autoComplete="off" className="font-mono" />
          </Field>
          <Field label="Code-barres" error={e.barcode} help="Facultatif. Une douchette en mode clavier le remplit d'un coup.">
            <Input name="barcode" defaultValue={str("barcode", initial.barcode)} maxLength={60} autoComplete="off" />
          </Field>
          <Field label="Désignation" required error={e.name} className="sm:col-span-2">
            <Input name="name" defaultValue={str("name", initial.name)} maxLength={160} />
          </Field>
          <Field label="Famille" error={e.family} help="Machine, ligne ou type de pièce. Ex. : PALETTISEUR, Roulements.">
            <Input name="family" list="part-families" defaultValue={str("family", initial.family)} maxLength={60} autoComplete="off" />
          </Field>
          <datalist id="part-families">
            {families.map((f) => <option key={f} value={f} />)}
          </datalist>
          <Field label="Unité" required error={e.unit} help="Unité de stock et de consommation.">
            <NativeSelect
              name="unit"
              value={str("unit", unit)}
              onChange={(ev) => setUnit(ev.target.value)}
              options={[...new Set([...units, unit])].map((u) => ({ value: u, label: u === "u" ? "u (unité)" : u }))}
            />
          </Field>
          <div className="flex flex-col justify-center gap-3 sm:pt-5">
            <Checkbox name="isCritical" defaultChecked={bool("isCritical")} label="Pièce critique (son absence arrête une machine)" />
            <div>
              <Checkbox
                name="isStocked"
                defaultChecked={bool("isStocked")}
                onCheckedChange={(c) => setStocked(c === true)}
                label="Gérée en stock"
              />
              {e.isStocked && <p role="alert" className="mt-1 text-sm text-danger">{e.isStocked}</p>}
            </div>
            {id && <Checkbox name="active" defaultChecked={bool("active")} label="Pièce active" />}
          </div>
        </div>
      </Card>

      {!id && stocked && (
        <Card title="Stock de départ">
          <p className="-mt-1 mb-4 text-sm text-muted">Facultatif : vous pourrez aussi le faire plus tard depuis la fiche de la pièce.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Magasin" error={e.storeId}>
              <NativeSelect
                name="storeId"
                defaultValue={str("storeId", stores.length === 1 ? stores[0].id : "")}
                placeholder="Choisir…"
                options={stores.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}${multiSite ? ` (${s.siteName})` : ""}` }))}
              />
            </Field>
            <Field label="Emplacement de rangement" error={e.bin} help="Allée, étagère, tiroir…">
              <Input name="bin" defaultValue={str("bin")} maxLength={40} />
            </Field>
            <Field label="Quantité en stock" error={e.quantity}>
              <Input name="quantity" inputMode="decimal" defaultValue={str("quantity")} suffix={unit} />
            </Field>
            <Field label="Prix unitaire HT" error={e.unitCost} help="Sert à valoriser le stock (coût moyen).">
              <Input name="unitCost" inputMode="decimal" defaultValue={str("unitCost")} suffix="€" />
            </Field>
            <Field label="Seuil minimum" error={e.minQuantity} help="Alerte quand le stock descend à ce niveau.">
              <Input name="minQuantity" inputMode="decimal" defaultValue={str("minQuantity")} suffix={unit} />
            </Field>
            <Field label="Quantité à recommander" error={e.reorderQuantity}>
              <Input name="reorderQuantity" inputMode="decimal" defaultValue={str("reorderQuantity")} suffix={unit} />
            </Field>
          </div>
        </Card>
      )}

      <div className="flex justify-end gap-2">
        <Button asChild variant="secondary">
          <Link href={id ? `/pieces/${id}` : "/pieces"}>Annuler</Link>
        </Button>
        <Button type="submit" aria-busy={pending || undefined} disabled={pending}>
          {pending ? "Enregistrement…" : id ? "Enregistrer" : "Créer la pièce"}
        </Button>
      </div>
    </form>
  );
}
