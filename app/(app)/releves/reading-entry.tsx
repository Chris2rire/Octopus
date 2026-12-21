"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import type { MeterRow } from "@/lib/data/preventive";
import type { PickerEquipment } from "@/components/equipment-picker";
import { MeterDialog } from "@/components/meter-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { addReadingAction } from "../preventif/actions";

const num = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });

function useSaveReading() {
  const toast = useToast();
  return async (m: { id: string; name: string; unit: string }, value: string, readAt: string, isReset: boolean) => {
    const r = await addReadingAction({ meterId: m.id, value, readAt, isReset });
    if ("error" in r) return r;
    toast({
      kind: r.warning || r.created.length ? "info" : "success",
      title: `Relevé enregistré : ${value} ${m.unit}`,
      description: [r.warning, r.created.length ? `Bon de travail préventif créé : ${r.created.join(", ")}.` : null].filter(Boolean).join(" ") || undefined,
    });
    return r;
  };
}

/** Tableau de saisie rapide : une valeur par compteur, datée de maintenant. */
export function MeterTable({ meters, canEnter, canManage, equipment }: { meters: MeterRow[]; canEnter: boolean; canManage: boolean; equipment: PickerEquipment[] }) {
  const save = useSaveReading();
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState<string | null>(null);
  const [dialog, setDialog] = React.useState(false);

  const submit = async (m: MeterRow) => {
    setBusy(m.id);
    const r = await save(m, values[m.id] ?? "", "", false);
    setBusy(null);
    if ("error" in r) setErrors((e) => ({ ...e, [m.id]: r.error }));
    else {
      setErrors((e) => ({ ...e, [m.id]: "" }));
      setValues((v) => ({ ...v, [m.id]: "" }));
    }
  };

  return (
    <>
      {canManage && (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => setDialog(true)}><Plus /> Nouveau compteur</Button>
        </div>
      )}
      <div className="relative overflow-x-auto rounded-lg border border-border bg-bg">
        <table className="w-full min-w-[760px] border-collapse text-base">
          <caption className="sr-only">Compteurs et mesures, avec saisie rapide d&apos;un relevé</caption>
          <thead className="bg-surface text-left text-sm text-muted">
            <tr className="border-b border-border">
              <th scope="col" className="px-3 py-2 font-medium">Équipement</th>
              <th scope="col" className="px-3 py-2 font-medium">Compteur ou mesure</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Dernier relevé</th>
              <th scope="col" className="px-3 py-2 font-medium">Seuils</th>
              {canEnter && <th scope="col" className="px-3 py-2 font-medium">Nouveau relevé</th>}
            </tr>
          </thead>
          <tbody>
            {meters.map((m) => (
              <tr key={m.id} className="border-b border-border align-top last:border-b-0">
                <td className="px-3 py-2.5">
                  <Link href={`/equipements/${m.equipmentId}`} className="hover:underline">
                    <span className="font-mono text-sm">{m.equipmentCode}</span>
                    <span className="block text-sm text-muted">{m.equipmentName}</span>
                  </Link>
                </td>
                <td className="px-3 py-2.5">
                  <Link href={`/releves/${m.id}`} className="font-medium text-accent hover:underline">{m.name}</Link>
                  <span className="block text-xs text-muted">{m.kind === "counter" ? "Compteur" : "Mesure"} · {m.unit}{m.planCount ? ` · ${m.planCount} plan(s)` : ""}</span>
                </td>
                <td className="px-3 py-2.5 text-right">
                  {m.lastValue === null ? (
                    <span className="text-muted">Aucun</span>
                  ) : (
                    <>
                      <span className={cn("font-medium tabular", m.outOfRange && "text-danger")}>{num(m.lastValue)} {m.unit}</span>
                      <span className="block text-xs text-muted">{fmtDateTime(m.lastReadAt!)}</span>
                    </>
                  )}
                </td>
                <td className="px-3 py-2.5 text-sm">
                  {m.kind === "measure" && (m.minThreshold !== null || m.maxThreshold !== null) ? (
                    <>
                      {[m.minThreshold !== null ? `mini ${num(m.minThreshold)}` : null, m.maxThreshold !== null ? `maxi ${num(m.maxThreshold)}` : null].filter(Boolean).join(" · ")}
                      {m.outOfRange && <Badge tone="danger" className="ml-2">Hors seuil</Badge>}
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                {canEnter && (
                  <td className="px-3 py-2">
                    <form
                      className="flex items-start gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submit(m);
                      }}
                    >
                      <Field label={`Nouveau relevé : ${m.equipmentCode}, ${m.name}`} labelHidden error={errors[m.id] || undefined} className="w-44">
                        <Input value={values[m.id] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [m.id]: e.target.value }))} inputMode="decimal" suffix={m.unit} />
                      </Field>
                      <Button type="submit" variant="secondary" size="sm" className="mt-0.5" loading={busy === m.id} disabled={!values[m.id]?.trim()}>
                        Enregistrer
                      </Button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dialog && <MeterDialog open onOpenChange={setDialog} equipment={equipment} />}
    </>
  );
}

/** Saisie d'un relevé avec date et remise à zéro (fiche d'un compteur). */
export function ReadingForm({ meter }: { meter: { id: string; name: string; unit: string; kind: "counter" | "measure" } }) {
  const save = useSaveReading();
  const router = useRouter();
  const [value, setValue] = React.useState("");
  const [readAt, setReadAt] = React.useState(() => toLocalInput(new Date()));
  const [reset, setReset] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await save(meter, value, readAt, reset);
        setBusy(false);
        if ("error" in r) setErrors({ [r.field ?? "value"]: r.error });
        else {
          setErrors({});
          setValue("");
          setReset(false);
          router.refresh();
        }
      }}
    >
      <div className="grid grid-cols-1 gap-3">
        <Field label="Valeur" required error={errors.value}>
          <Input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" suffix={meter.unit} autoFocus />
        </Field>
        <Field label="Date et heure du relevé" error={errors.readAt}>
          <Input type="datetime-local" value={readAt} onChange={(e) => setReadAt(e.target.value)} />
        </Field>
      </div>
      {meter.kind === "counter" && (
        <Checkbox checked={reset} onCheckedChange={(c) => setReset(c === true)} label="Compteur remplacé ou remis à zéro (la valeur peut être plus basse)" />
      )}
      <Button type="submit" className="self-start" loading={busy} disabled={!value.trim()}>Enregistrer le relevé</Button>
    </form>
  );
}
