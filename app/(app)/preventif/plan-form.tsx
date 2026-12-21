"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Gauge, Plus, Thermometer, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { addPeriods, intervalLabel, isDay, previewDues, type IntervalUnit } from "@/lib/domain/preventive";
import { EquipmentPicker, type PickerEquipment } from "@/components/equipment-picker";
import { PartPicker, type PickerPart } from "@/components/part-picker";
import { MeterDialog, meterOptionLabel } from "@/components/meter-dialog";
import { Button, IconButton } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/display";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/field";
import { savePlanAction } from "./actions";

export type PlanFormValues = {
  name: string; equipmentId: string; woType: "preventive" | "regulatory"; triggerKind: "calendar" | "counter" | "measure";
  intervalValue: string; intervalUnit: IntervalUnit; firstDue: string; rescheduleFrom: "due_date" | "completion"; leadDays: string;
  meterId: string; counterStep: string; counterStart: string; minThreshold: string; maxThreshold: string;
  taskListId: string; estimatedHours: string; technicianId: string; priority: string; instructions: string;
  status: "draft" | "active" | "suspended"; parts: { partId: string; quantity: string }[];
};
export type FormMeter = { id: string; equipmentId: string; name: string; unit: string; kind: "counter" | "measure"; lastValue: number | null; minThreshold: number | null; maxThreshold: number | null };

const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fmtDay = (d: string) => dayFmt.format(new Date(`${d}T12:00:00Z`));

export function PlanForm({
  id,
  initial,
  equipment,
  meters,
  taskLists,
  technicians,
  parts,
  equipmentSites,
}: {
  id: string | null;
  initial: PlanFormValues;
  equipment: PickerEquipment[];
  meters: FormMeter[];
  taskLists: { id: string; name: string; totalMinutes: number; stepCount: number }[];
  technicians: { id: string; fullName: string; siteId: string; team: string | null }[];
  parts: PickerPart[];
  equipmentSites: Record<string, string>;
}) {
  const router = useRouter();
  const [v, setV] = React.useState<PlanFormValues>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [meterDialog, setMeterDialog] = React.useState(false);
  const set = <K extends keyof PlanFormValues>(k: K, val: PlanFormValues[K]) => setV((x) => ({ ...x, [k]: val }));
  const field = (k: keyof PlanFormValues) => ({
    value: v[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set(k, e.target.value as never),
  });

  const eqMeters = meters.filter((m) => m.equipmentId === v.equipmentId && (v.triggerKind === "calendar" || m.kind === (v.triggerKind === "counter" ? "counter" : "measure")));
  const meter = meters.find((m) => m.id === v.meterId);
  const siteId = equipmentSites[v.equipmentId];
  const techs = technicians.filter((t) => !siteId || t.siteId === siteId);
  const taskList = taskLists.find((t) => t.id === v.taskListId);
  const n = Number(v.intervalValue);
  const preview =
    v.triggerKind === "calendar" && isDay(v.firstDue) && Number.isInteger(n) && n > 0 ? previewDues(v.firstDue, n, v.intervalUnit, 5) : [];
  const lead = Number(v.leadDays) || 0;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await savePlanAction(id, { ...v, parts: v.parts.filter((p) => p.partId) } as never);
    // En cas de succès, l'action redirige vers la fiche du plan.
    setBusy(false);
    if (r) {
      setErrors(r.errors ?? {});
      setError(r.error ?? null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex max-w-4xl flex-col gap-5">
      {error && <Alert tone="danger" title="Plan non enregistré">{error}</Alert>}

      <Card title="1. Quoi et sur quel équipement">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nom du plan" required error={errors.name} className="sm:col-span-2" help="Il devient l'intitulé des bons de travail créés.">
            <Input {...field("name")} maxLength={160} placeholder="Ex. : Graissage mensuel des paliers" />
          </Field>
          <Field label="Équipement" required error={errors.equipmentId}>
            <EquipmentPicker
              name="equipmentId"
              items={equipment}
              defaultValue={v.equipmentId}
              onChange={(id) => setV((x) => ({ ...x, equipmentId: id, meterId: "", technicianId: "" }))}
            />
          </Field>
          <Field label="Type d'intervention" required>
            <NativeSelect
              {...field("woType")}
              options={[
                { value: "preventive", label: "Préventif" },
                { value: "regulatory", label: "Réglementaire (contrôle obligatoire)" },
              ]}
            />
          </Field>
        </div>
      </Card>

      <Card title="2. Quand déclencher l'intervention">
        <div role="radiogroup" aria-label="Déclenchement" className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {([
            ["calendar", <CalendarDays key="c" />, "Calendrier", "Tous les N jours, semaines, mois ou ans."],
            ["counter", <Gauge key="g" />, "Compteur", "Toutes les N heures, cycles, km…"],
            ["measure", <Thermometer key="t" />, "Mesure", "Quand un relevé sort des seuils."],
          ] as const).map(([k, icon, label, help]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={v.triggerKind === k}
              onClick={() => setV((x) => ({ ...x, triggerKind: k, meterId: "" }))}
              className={cn(
                "flex gap-2.5 rounded-md border p-3 text-left [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0",
                v.triggerKind === k ? "border-accent bg-accent-soft [&_svg]:text-accent" : "border-border-strong hover:bg-surface [&_svg]:text-muted",
              )}
            >
              {icon}
              <span>
                <span className="block font-medium">{label}</span>
                <span className="block text-sm text-muted">{help}</span>
              </span>
            </button>
          ))}
        </div>

        {v.triggerKind === "calendar" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_16rem]">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Périodicité" required error={errors.intervalValue ?? errors.intervalUnit}>
                <div className="flex gap-2">
                  <span className="self-center text-base text-muted">Tous les</span>
                  <Input {...field("intervalValue")} inputMode="numeric" className="w-20" aria-label="Nombre" />
                  <NativeSelect
                    {...field("intervalUnit")}
                    id="plan-interval-unit"
                    aria-label="Unité"
                    options={[
                      { value: "day", label: "jours" },
                      { value: "week", label: "semaines" },
                      { value: "month", label: "mois" },
                      { value: "year", label: "ans" },
                    ]}
                  />
                </div>
              </Field>
              <Field label="Prochaine intervention" required error={errors.firstDue} help={id ? "Changer cette date recale toutes les suivantes." : undefined}>
                <Input type="date" {...field("firstDue")} />
              </Field>
              <Field label="Créer le bon de travail" error={errors.leadDays}>
                <div className="flex items-center gap-2">
                  <Input {...field("leadDays")} inputMode="numeric" className="w-20" aria-label="Jours d'avance" />
                  <span className="text-base text-muted">jour(s) avant l&apos;échéance</span>
                </div>
              </Field>
              <fieldset className="flex flex-col gap-1.5">
                <legend className="mb-1 text-sm font-medium">Échéance suivante calculée depuis</legend>
                {([
                  ["due_date", "La date prévue", "Rythme fixe, même si l'intervention a pris du retard."],
                  ["completion", "La date de réalisation", "L'intervalle repart de la clôture du bon."],
                ] as const).map(([k, l, h]) => (
                  <label key={k} className="flex cursor-pointer items-start gap-2">
                    <input type="radio" name="rescheduleFrom" value={k} checked={v.rescheduleFrom === k} onChange={() => set("rescheduleFrom", k)} className="mt-1 accent-[var(--mm-accent)]" />
                    <span>
                      <span className="block text-base">{l}</span>
                      <span className="block text-xs text-muted">{h}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </div>
            <div className="rounded-md border border-border bg-surface p-3" aria-live="polite">
              <p className="text-sm font-semibold">Prochaines échéances</p>
              {preview.length === 0 ? (
                <p className="mt-1 text-sm text-muted">Indiquez la périodicité et la date.</p>
              ) : (
                <>
                  <p className="text-xs text-muted">{intervalLabel(n, v.intervalUnit)}</p>
                  <ol className="mt-2 flex flex-col gap-1 text-sm">
                    {preview.map((d, i) => (
                      <li key={d} className={cn("tabular", i === 0 && "font-medium")}>
                        {fmtDay(d)}
                        {i === 0 && (
                          <span className="block text-xs font-normal text-muted">
                            {addPeriods(d, -lead, "day") <= today
                              ? v.status === "active" ? "BT créé dès l'enregistrement" : "BT créé à l'activation du plan"
                              : `BT créé le ${fmtDay(addPeriods(d, -lead, "day"))}`}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                  {v.rescheduleFrom === "completion" && <p className="mt-2 text-xs text-muted">Indicatif : les dates suivantes dépendront des clôtures réelles.</p>}
                </>
              )}
            </div>
          </div>
        )}

        {v.triggerKind !== "calendar" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={v.triggerKind === "counter" ? "Compteur" : "Mesure"}
              required
              error={errors.meterId}
              help={!v.equipmentId ? "Choisissez d'abord l'équipement." : eqMeters.length === 0 ? `Aucun${v.triggerKind === "counter" ? " compteur" : "e mesure"} sur cet équipement : créez-en un.` : undefined}
            >
              <div className="flex gap-2">
                <NativeSelect
                  value={v.meterId}
                  onChange={(e) => {
                    const m = meters.find((x) => x.id === e.target.value);
                    setV((x) => ({
                      ...x,
                      meterId: e.target.value,
                      minThreshold: m?.minThreshold != null ? String(m.minThreshold).replace(".", ",") : x.minThreshold,
                      maxThreshold: m?.maxThreshold != null ? String(m.maxThreshold).replace(".", ",") : x.maxThreshold,
                    }));
                  }}
                  placeholder="Choisir…"
                  disabled={!v.equipmentId}
                  options={eqMeters.map((m) => ({ value: m.id, label: meterOptionLabel(m) }))}
                />
                <Button type="button" variant="secondary" disabled={!v.equipmentId} onClick={() => setMeterDialog(true)} aria-label="Créer un compteur ou une mesure">
                  <Plus />
                </Button>
              </div>
            </Field>
            {v.triggerKind === "counter" ? (
              <>
                <Field label="Intervention toutes les" required error={errors.counterStep}>
                  <Input {...field("counterStep")} inputMode="decimal" suffix={meter?.unit} placeholder="500" />
                </Field>
                <Field
                  label="Valeur à la dernière intervention"
                  error={errors.counterStart}
                  help={id ? "Laissez vide pour garder la base actuelle du plan." : `Vide : le dernier relevé${meter?.lastValue != null ? ` (${meter.lastValue.toLocaleString("fr-FR")} ${meter.unit})` : ""}.`}
                >
                  <Input {...field("counterStart")} inputMode="decimal" suffix={meter?.unit} />
                </Field>
                {meter && v.counterStep && (
                  <p className="self-end text-sm text-muted">
                    Prochaine intervention à{" "}
                    <strong className="text-text">
                      {((Number(v.counterStart.replace(",", ".")) || meter.lastValue || 0) + Number(v.counterStep.replace(",", "."))).toLocaleString("fr-FR")} {meter.unit}
                    </strong>
                    .
                  </p>
                )}
              </>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Seuil mini" error={errors.minThreshold}>
                  <Input {...field("minThreshold")} inputMode="decimal" suffix={meter?.unit} />
                </Field>
                <Field label="Seuil maxi" error={errors.maxThreshold}>
                  <Input {...field("maxThreshold")} inputMode="decimal" suffix={meter?.unit} />
                </Field>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card title="3. Comment : gamme, durée, intervenant">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Gamme opératoire" help={taskList ? `${taskList.stepCount} opération(s) recopiée(s) dans chaque bon.` : "Liste d'opérations à cocher sur le bon de travail."}>
            <NativeSelect
              value={v.taskListId}
              onChange={(e) => {
                const t = taskLists.find((x) => x.id === e.target.value);
                setV((x) => ({ ...x, taskListId: e.target.value, estimatedHours: t && !x.estimatedHours ? String(Math.round((t.totalMinutes / 60) * 100) / 100).replace(".", ",") : x.estimatedHours }));
              }}
              placeholder="Aucune"
              options={taskLists.map((t) => ({ value: t.id, label: t.name }))}
            />
          </Field>
          <div className="flex items-end">
            <Link href="/gammes/nouvelle" target="_blank" className="pb-2 text-sm font-medium text-accent hover:underline">Créer une gamme (nouvel onglet)</Link>
          </div>
          <Field label="Durée estimée" error={errors.estimatedMinutes} help="Sert au planning et à la charge des intervenants.">
            <Input {...field("estimatedHours")} inputMode="decimal" suffix="h" />
          </Field>
          <Field label="Intervenant par défaut" error={errors.technicianId} help="Facultatif : sinon le bon arrive dans « À planifier ».">
            <NativeSelect {...field("technicianId")} placeholder="Aucun" options={techs.map((t) => ({ value: t.id, label: t.team ? `${t.fullName} (${t.team})` : t.fullName }))} />
          </Field>
          <Field label="Priorité">
            <NativeSelect
              {...field("priority")}
              options={[
                { value: "1", label: "P1 — Urgente" },
                { value: "2", label: "P2 — Haute" },
                { value: "3", label: "P3 — Normale" },
                { value: "4", label: "P4 — Basse" },
              ]}
            />
          </Field>
          <Field label="Consignes pour l'intervenant" className="sm:col-span-2" error={errors.instructions}>
            <Textarea {...field("instructions")} rows={3} maxLength={4000} placeholder="Ce qu'il faut savoir avant d'intervenir." />
          </Field>
        </div>
      </Card>

      <Card title="4. Pièces à prévoir">
        {v.parts.length === 0 && <p className="mb-3 text-base text-muted">Aucune pièce. Elles seront proposées à la consommation sur chaque bon de travail.</p>}
        <ul className="flex flex-col gap-2">
          {v.parts.map((p, i) => (
            <li key={i} className="grid grid-cols-[1fr_7rem_auto] items-start gap-2">
              <PartPicker
                name={`part-${i}`}
                items={parts}
                value={p.partId}
                onChange={(pid) => set("parts", v.parts.map((x, j) => (j === i ? { ...x, partId: pid } : x)))}
              />
              <Input
                aria-label="Quantité"
                inputMode="decimal"
                value={p.quantity}
                onChange={(e) => set("parts", v.parts.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
                suffix={parts.find((x) => x.id === p.partId)?.unit}
              />
              <IconButton label="Retirer la pièce" icon={<Trash2 />} onClick={() => set("parts", v.parts.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
        {errors.parts && <p role="alert" className="mt-2 text-sm text-danger">{errors.parts}</p>}
        <Button type="button" variant="ghost" className="mt-2" onClick={() => set("parts", [...v.parts, { partId: "", quantity: "1" }])}>
          <Plus /> Ajouter une pièce
        </Button>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-base">
          <input type="checkbox" checked={v.status === "active"} onChange={(e) => set("status", e.target.checked ? "active" : id ? "suspended" : "draft")} className="size-4 accent-[var(--mm-accent)]" />
          Plan actif (les bons de travail seront créés automatiquement)
        </label>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => router.back()}>Annuler</Button>
          <Button type="submit" loading={busy}>{id ? "Enregistrer" : "Créer le plan"}</Button>
        </div>
      </div>

      {meterDialog && (
        <MeterDialog
          open
          onOpenChange={setMeterDialog}
          equipment={equipment}
          initial={{ equipmentId: v.equipmentId, kind: v.triggerKind === "measure" ? "measure" : "counter" }}
          onSaved={(mid) => {
            set("meterId", mid);
            router.refresh();
          }}
        />
      )}
    </form>
  );
}
