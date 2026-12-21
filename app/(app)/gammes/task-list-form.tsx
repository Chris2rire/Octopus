"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { fmtMinutes } from "@/lib/format";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, Card } from "@/components/ui/display";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/field";
import { saveTaskListAction } from "../preventif/actions";

type Step = { key: number; label: string; duration: string };

export function TaskListForm({
  id,
  initial,
  families,
  canEdit,
}: {
  id: string | null;
  initial: { name: string; description: string; safetyNotes: string; familyId: string; active: boolean; steps: { label: string; duration: string }[] };
  families: { id: string; name: string }[];
  canEdit: boolean;
}) {
  // Clés stables des lignes : les premières viennent de leur position, les suivantes d'un compteur.
  const [steps, setSteps] = React.useState<Step[]>(() =>
    (initial.steps.length ? initial.steps : [{ label: "", duration: "" }]).map((s, i) => ({ ...s, key: i })),
  );
  const nextKey = () => Math.max(-1, ...steps.map((s) => s.key)) + 1;
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const listRef = React.useRef<HTMLOListElement>(null);
  const total = steps.reduce((t, s) => t + (Number(s.duration) || 0), 0);

  const move = (i: number, d: -1 | 1) =>
    setSteps((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const c = [...xs];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const add = () => {
    const key = nextKey();
    setSteps((xs) => [...xs, { label: "", duration: "", key }]);
    setTimeout(() => listRef.current?.querySelector<HTMLInputElement>("li:last-child input")?.focus());
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await saveTaskListAction(id, {
      name: String(f.get("name") ?? ""),
      description: String(f.get("description") ?? ""),
      safetyNotes: String(f.get("safetyNotes") ?? ""),
      familyId: String(f.get("familyId") ?? ""),
      active: id ? f.get("active") === "on" : true,
      steps: steps.map((s) => ({ label: s.label, duration: s.duration })),
    });
    setBusy(false);
    if (r) {
      setErrors(r.errors ?? {});
      setError(r.error ?? null);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-5">
      {error && <Alert tone="danger" title="Gamme non enregistrée">{error}</Alert>}
      <fieldset disabled={!canEdit} className="contents">
        <Card title="Gamme">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nom" required error={errors.name} className="sm:col-span-2">
              <Input name="name" defaultValue={initial.name} maxLength={160} placeholder="Ex. : Entretien compresseur 500 h" />
            </Field>
            <Field label="Famille d'équipements" help="Facultatif : pour retrouver la gamme plus vite.">
              <NativeSelect name="familyId" defaultValue={initial.familyId} placeholder="Toutes" options={families.map((f) => ({ value: f.id, label: f.name }))} />
            </Field>
            <Field label="Description" error={errors.description}>
              <Input name="description" defaultValue={initial.description} maxLength={2000} />
            </Field>
            <Field label="Consignes de sécurité" className="sm:col-span-2" error={errors.safetyNotes} help="Recopiées en tête de chaque bon de travail.">
              <Textarea name="safetyNotes" defaultValue={initial.safetyNotes} rows={2} maxLength={4000} placeholder="Consignation, équipements de protection, risques particuliers…" />
            </Field>
            {id && <Checkbox name="active" defaultChecked={initial.active} label="Gamme utilisable dans les nouveaux plans" />}
          </div>
        </Card>

        <Card title="Opérations" actions={<span className="text-sm text-muted tabular">Total : {total ? fmtMinutes(total) : "—"}</span>}>
          {errors.steps && <p role="alert" className="mb-2 text-sm text-danger">{errors.steps}</p>}
          <ol ref={listRef} className="flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={s.key} className="grid grid-cols-[2rem_1fr_6.5rem_auto] items-start gap-2">
                <span className="pt-2 text-right font-medium tabular text-muted" aria-hidden>{i + 1}.</span>
                <Field label={`Opération ${i + 1}`} labelHidden error={errors[`steps.${i}`]}>
                  <Input value={s.label} onChange={(e) => setSteps((xs) => xs.map((x) => (x.key === s.key ? { ...x, label: e.target.value } : x)))} maxLength={500} placeholder="Décrire l'opération" />
                </Field>
                <Field label={`Durée de l'opération ${i + 1} (minutes)`} labelHidden>
                  <Input value={s.duration} inputMode="numeric" onChange={(e) => setSteps((xs) => xs.map((x) => (x.key === s.key ? { ...x, duration: e.target.value } : x)))} suffix="min" />
                </Field>
                <div className="flex">
                  <IconButton label={`Monter l'opération ${i + 1}`} icon={<ArrowUp />} size="sm" disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton label={`Descendre l'opération ${i + 1}`} icon={<ArrowDown />} size="sm" disabled={i === steps.length - 1} onClick={() => move(i, 1)} />
                  <IconButton label={`Supprimer l'opération ${i + 1}`} icon={<Trash2 />} size="sm" disabled={steps.length === 1} onClick={() => setSteps((xs) => xs.filter((x) => x.key !== s.key))} />
                </div>
              </li>
            ))}
          </ol>
          <Button type="button" variant="ghost" className="mt-2" onClick={add}><Plus /> Ajouter une opération</Button>
        </Card>
      </fieldset>
      {canEdit && (
        <div className="flex justify-end gap-2">
          <Button asChild variant="secondary"><Link href="/gammes">Annuler</Link></Button>
          <Button type="submit" loading={busy}>{id ? "Enregistrer" : "Créer la gamme"}</Button>
        </div>
      )}
    </form>
  );
}
