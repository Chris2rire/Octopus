"use client";

import * as React from "react";
import { saveMeterAction } from "@/app/(app)/preventif/actions";
import { EquipmentPicker, type PickerEquipment } from "./equipment-picker";
import { Button } from "./ui/button";
import { Alert } from "./ui/display";
import { Field, Input, NativeSelect } from "./ui/field";
import { Dialog } from "./ui/overlays";
import { useToast } from "./ui/toast";

export type MeterValues = { id?: string; equipmentId: string; name: string; unit: string; kind: "counter" | "measure"; minThreshold: string; maxThreshold: string };

/** Création ou modification d'un compteur (cumulé) ou d'une mesure (instantanée). */
export function MeterDialog({
  open,
  onOpenChange,
  equipment,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  equipment: PickerEquipment[];
  initial?: Partial<MeterValues>;
  onSaved?: (id: string) => void;
}) {
  const toast = useToast();
  const [kind, setKind] = React.useState<"counter" | "measure">(initial?.kind ?? "counter");
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(e.currentTarget).entries()].map(([k, v]) => [k, String(v)]));
    setBusy(true);
    const r = await saveMeterAction(initial?.id ?? null, { ...f, kind });
    setBusy(false);
    if (r.ok && r.id) {
      toast({ kind: "success", title: initial?.id ? "Compteur modifié" : "Compteur créé" });
      onSaved?.(r.id);
      onOpenChange(false);
    } else {
      setErrors(r.errors ?? {});
      setError(r.error ?? null);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      busy={busy}
      size="sm"
      title={initial?.id ? "Modifier le compteur" : "Nouveau compteur ou mesure"}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button type="submit" form="meter-form" loading={busy}>Enregistrer</Button>
        </>
      }
    >
      <form id="meter-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="danger" title="Enregistrement impossible">{error}</Alert>}
        <Field label="Équipement" required error={errors.equipmentId}>
          <EquipmentPicker name="equipmentId" items={equipment} defaultValue={initial?.equipmentId} />
        </Field>
        <div role="radiogroup" aria-label="Type" className="grid grid-cols-2 gap-2">
          {([
            ["counter", "Compteur", "Valeur qui augmente : heures, cycles, km."],
            ["measure", "Mesure", "Valeur relevée : température, pression, vibrations."],
          ] as const).map(([k, l, h]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={`rounded-md border p-2.5 text-left ${kind === k ? "border-accent bg-accent-soft" : "border-border-strong hover:bg-surface"}`}
            >
              <span className="block font-medium">{l}</span>
              <span className="block text-xs text-muted">{h}</span>
            </button>
          ))}
        </div>
        {errors.kind && <p role="alert" className="text-sm text-danger">{errors.kind}</p>}
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Nom" required error={errors.name}>
            <Input name="name" defaultValue={initial?.name} maxLength={80} placeholder={kind === "counter" ? "Heures de fonctionnement" : "Température du palier"} />
          </Field>
          <Field label="Unité" required error={errors.unit}>
            <Input name="unit" defaultValue={initial?.unit} maxLength={12} placeholder={kind === "counter" ? "h" : "°C"} list="meter-units" />
          </Field>
          <datalist id="meter-units">{["h", "cycles", "km", "°C", "bar", "mm/s", "A", "%"].map((u) => <option key={u} value={u} />)}</datalist>
        </div>
        {kind === "measure" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Seuil mini" error={errors.minThreshold}>
              <Input name="minThreshold" inputMode="decimal" defaultValue={initial?.minThreshold} />
            </Field>
            <Field label="Seuil maxi" error={errors.maxThreshold}>
              <Input name="maxThreshold" inputMode="decimal" defaultValue={initial?.maxThreshold} />
            </Field>
          </div>
        )}
      </form>
    </Dialog>
  );
}

/** Variante simple pour le choix d'un compteur dans une liste. */
export function meterOptionLabel(m: { name: string; unit: string; lastValue: number | null }) {
  return `${m.name} (${m.unit})${m.lastValue !== null ? ` — dernier relevé ${m.lastValue.toLocaleString("fr-FR")} ${m.unit}` : ""}`;
}
