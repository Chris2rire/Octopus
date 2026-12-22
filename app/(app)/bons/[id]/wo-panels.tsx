"use client";

import * as React from "react";
import { useFormAction } from "@/lib/use-form-action";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Ban, CheckCheck, Lock, Pause, Pencil, Play, PackageX, Plus, RotateCcw, Trash2, CalendarCheck, FileEdit } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/display";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { fmtDateTime, fmtMinutes, fmtMoney, toLocalInput } from "@/lib/format";
import type { LaborLine, WoStatus } from "@/lib/data/workorders";
import {
  addLaborAction, closeAction, deleteLaborAction, reopenAction, saveReportAction, statusAction, timerAction, updateWorkOrderAction, type FormState,
} from "../actions";
import { priorityOptions, typeOptions } from "../work-order-form";

/* ---------------- Changement de statut ---------------- */

const transitionUi: Partial<Record<WoStatus, { label: string; icon: React.ElementType; variant: "primary" | "secondary" | "ghost" }>> = {
  planned: { label: "Marquer planifié", icon: CalendarCheck, variant: "secondary" },
  in_progress: { label: "Démarrer l'intervention", icon: Play, variant: "primary" },
  waiting_parts: { label: "En attente de pièces", icon: PackageX, variant: "secondary" },
  done: { label: "Travail terminé", icon: CheckCheck, variant: "primary" },
  draft: { label: "Repasser en brouillon", icon: FileEdit, variant: "ghost" },
};

export function StatusActions({ id, status, allowed, canCancel }: { id: string; status: WoStatus; allowed: WoStatus[]; canCancel: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const go = async (to: WoStatus) => {
    setBusy(to);
    const r = await statusAction(id, to);
    setBusy(null);
    setConfirmCancel(false);
    if (r.error) toast({ kind: "error", title: r.error });
    else router.refresh();
  };
  const buttons = allowed.filter((s) => s !== "cancelled" && s !== "closed" && transitionUi[s]);
  return (
    <div className="flex flex-wrap gap-2">
      {buttons.map((s) => {
        const ui = s === "in_progress" && status === "done" ? { label: "Reprendre", icon: RotateCcw, variant: "secondary" as const } : s === "in_progress" && status === "waiting_parts" ? { label: "Pièces reçues, reprendre", icon: Play, variant: "primary" as const } : transitionUi[s]!;
        const Icon = ui.icon;
        return (
          <Button key={s} variant={ui.variant} onClick={() => go(s)} loading={busy === s} disabled={!!busy}>
            <Icon /> {ui.label}
          </Button>
        );
      })}
      {canCancel && allowed.includes("cancelled") && (
        <Dialog
          open={confirmCancel}
          onOpenChange={setConfirmCancel}
          busy={busy === "cancelled"}
          size="sm"
          title="Annuler ce bon de travail ?"
          description="Il restera visible dans l'historique avec le statut « Annulé »."
          trigger={
            <Button variant="ghost" className="text-danger hover:bg-danger-soft">
              <Ban /> Annuler le BT
            </Button>
          }
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">Garder le BT</Button>
              </DialogClose>
              <Button variant="danger" loading={busy === "cancelled"} onClick={() => go("cancelled")}>
                Annuler le bon de travail
              </Button>
            </>
          }
        />
      )}
    </div>
  );
}

/* ---------------- Modification (responsable) ---------------- */

export function EditWorkOrder({
  id,
  initial,
  technicians,
}: {
  id: string;
  initial: Record<string, string>;
  technicians: { value: string; label: string }[];
}) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const toast = useToast();
  const [state, action, pending] = useFormAction<FormState>(async (s, f) => {
    const r = await updateWorkOrderAction(id, s, f);
    if (r.ok) {
      setOpen(false);
      toast({ kind: "success", title: "Bon de travail modifié" });
      router.refresh();
    }
    return r;
  }, {});
  const v = state.values ?? initial;
  const e = state.errors ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen} busy={pending} size="md" title="Modifier le bon de travail" trigger={<Button variant="secondary"><Pencil /> Modifier</Button>}>
      <form onSubmit={action} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="updatedAt" value={initial.updatedAt} />
        {state.error && <Alert tone="danger" title={state.error} />}
        <Field label="Intitulé" required error={e.title}>
          <Input name="title" defaultValue={v.title} maxLength={160} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" required error={e.woType}>
            <NativeSelect name="woType" defaultValue={v.woType} options={typeOptions} />
          </Field>
          <Field label="Priorité" required error={e.priority}>
            <NativeSelect name="priority" defaultValue={v.priority} options={priorityOptions} />
          </Field>
          <Field label="Intervenant" error={e.technicianId}>
            <NativeSelect name="technicianId" defaultValue={v.technicianId} placeholder="— Non affecté —" options={technicians} />
          </Field>
          <Field label="Durée prévue" error={e.plannedMinutes}>
            <Input name="plannedHours" inputMode="decimal" defaultValue={v.plannedHours} suffix="h" className="tabular text-right" />
          </Field>
          <Field label="À faire avant le" className="sm:col-span-2" error={e.dueAt}>
            <Input name="dueAt" type="datetime-local" defaultValue={v.dueAt} />
          </Field>
        </div>
        <Field label="Description du travail" error={e.description}>
          <Textarea name="description" defaultValue={v.description} rows={4} maxLength={8000} />
        </Field>
        <div className="-mx-5 -mb-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-5 py-3">
          <DialogClose asChild>
            <Button variant="secondary" disabled={pending}>Annuler</Button>
          </DialogClose>
          <Button type="submit" loading={pending}>Enregistrer</Button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------------- Temps passés ---------------- */

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return (
    <span className="font-mono text-xl tabular">
      {String(Math.floor(s / 3600)).padStart(2, "0")}:{String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

export function LaborPanel({
  id,
  locked,
  labor,
  isTechnician,
  myTechnicianId,
  myTimer,
  canManageAll,
  technicians,
}: {
  id: string;
  locked: boolean;
  labor: LaborLine[];
  isTechnician: boolean;
  myTechnicianId: string | null;
  myTimer: { workOrderId: string; number: string; startedAt: string; kind: string } | null;
  canManageAll: boolean;
  technicians: { value: string; label: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [kind, setKind] = React.useState<"work" | "travel">("work");
  const [adding, setAdding] = React.useState(false);
  const runningHere = myTimer?.workOrderId === id;
  const runningElsewhere = myTimer && !runningHere;

  const [timerPending, setTimerPending] = React.useState(false);
  const timer = async (op: "start" | "stop") => {
    setTimerPending(true);
    const r = await timerAction(id, op, kind).finally(() => setTimerPending(false));
    if (r.error) toast({ kind: "error", title: r.error });
    router.refresh();
  };

  const [state, action, pending] = useFormAction<FormState>(async (s, f) => {
    const r = await addLaborAction(id, s, f);
    if (r.ok) {
      setAdding(false);
      toast({ kind: "success", title: "Temps ajouté" });
      router.refresh();
    }
    return r;
  }, {});
  const e = state.errors ?? {};
  const v = state.values ?? { technicianId: myTechnicianId ?? technicians[0]?.value ?? "", kind: "work", startedAt: toLocalInput(new Date()), hours: "1" };
  const total = labor.reduce((a, l) => a + (l.minutes ?? 0), 0);

  return (
    <Card title="Temps passés" actions={<span className="text-sm text-muted tabular">Total : <strong className="text-text">{fmtMinutes(total)}</strong></span>}>
      <div className="flex flex-col gap-4">
        {!locked && isTechnician && (
          runningElsewhere ? (
            <Alert tone="warning" title="Chronomètre ouvert sur un autre BT">
              Vous avez un chronomètre en cours sur{" "}
              <Link className="font-mono font-semibold text-accent underline" href={`/bons/${myTimer!.workOrderId}`}>{myTimer!.number}</Link>. Arrêtez-le avant d&apos;en démarrer un ici.
            </Alert>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface p-3">
              <div role="radiogroup" aria-label="Type de temps" className="flex rounded-md border border-border-strong bg-bg p-0.5">
                {(["work", "travel"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={(runningHere ? myTimer!.kind : kind) === k}
                    disabled={runningHere || timerPending}
                    onClick={() => setKind(k)}
                    className={cn("h-9 rounded-sm px-3 text-base font-medium max-lg:h-10", (runningHere ? myTimer!.kind : kind) === k ? "bg-accent-soft text-accent" : "text-muted hover:text-text", "disabled:cursor-default")}
                  >
                    {k === "work" ? "Travail" : "Trajet"}
                  </button>
                ))}
              </div>
              {runningHere ? (
                <span className="flex items-center gap-2" aria-live="off">
                  <span aria-hidden className="size-2.5 rounded-pill bg-success animate-[mm-pulse_1.2s_ease-in-out_infinite]" />
                  <Elapsed since={myTimer!.startedAt} />
                </span>
              ) : (
                <span className="font-mono text-xl text-disabled tabular">00:00:00</span>
              )}
              <Button size="lg" variant={runningHere ? "danger" : "primary"} className="ml-auto" loading={timerPending} onClick={() => timer(runningHere ? "stop" : "start")}>
                {runningHere ? <Pause /> : <Play />}
                {runningHere ? "Arrêter" : "Démarrer le chrono"}
              </Button>
            </div>
          )
        )}

        {labor.length === 0 ? (
          <p className="text-muted">Aucun temps saisi pour l&apos;instant.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-base">
              <caption className="sr-only">Temps passés</caption>
              <thead>
                <tr className="border-b border-border text-left text-sm text-muted">
                  <th scope="col" className="py-2 pr-3 font-semibold">Intervenant</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Type</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Début</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Durée</th>
                  {canManageAll && <th scope="col" className="py-2 pr-3 text-right font-semibold">Coût</th>}
                  <th scope="col" className="w-10"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {labor.map((l) => (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3">
                      {l.technician}
                      {l.comment && <span className="block text-sm text-muted">{l.comment}</span>}
                    </td>
                    <td className="py-2 pr-3">{l.kind === "work" ? "Travail" : "Trajet"}</td>
                    <td className="whitespace-nowrap py-2 pr-3 tabular">{fmtDateTime(l.startedAt)}</td>
                    <td className="py-2 pr-3 text-right tabular">{l.endedAt ? fmtMinutes(l.minutes) : <span className="font-medium text-success">En cours</span>}</td>
                    {canManageAll && <td className="py-2 pr-3 text-right tabular">{l.minutes ? fmtMoney(Math.round((l.minutes * l.hourlyCostCents) / 60)) : "—"}</td>}
                    <td className="py-1 text-right">
                      {!locked && l.endedAt && (canManageAll || l.technicianId === myTechnicianId) && (
                        <IconButton
                          size="sm"
                          label={`Supprimer la ligne de ${l.technician}`}
                          icon={<Trash2 />}
                          onClick={async () => {
                            const r = await deleteLaborAction(id, l.id);
                            if (r.error) toast({ kind: "error", title: r.error });
                            router.refresh();
                          }}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!locked && (canManageAll || myTechnicianId) && (
          <Dialog open={adding} onOpenChange={setAdding} busy={pending} size="sm" title="Saisir un temps" trigger={<Button variant="secondary" className="self-start"><Plus /> Saisir un temps</Button>}>
            <form onSubmit={action} className="flex flex-col gap-4" noValidate>
              {state.error && <Alert tone="danger" title={state.error} />}
              <Field label="Intervenant" required error={e.technicianId}>
                <NativeSelect name="technicianId" defaultValue={v.technicianId} options={canManageAll ? technicians : technicians.filter((t) => t.value === myTechnicianId)} />
              </Field>
              <Field label="Type" required error={e.kind}>
                <NativeSelect name="kind" defaultValue={v.kind} options={[{ value: "work", label: "Travail" }, { value: "travel", label: "Trajet" }]} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Début" required error={e.startedAt}>
                  <Input name="startedAt" type="datetime-local" defaultValue={v.startedAt} />
                </Field>
                <Field label="Durée" required help="Ex. : 1,5 pour 1 h 30" error={e.minutes}>
                  <Input name="hours" inputMode="decimal" defaultValue={v.hours} suffix="h" className="tabular text-right" />
                </Field>
              </div>
              <Field label="Commentaire" error={e.comment}>
                <Input name="comment" defaultValue={v.comment} maxLength={500} />
              </Field>
              <div className="-mx-5 -mb-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-5 py-3">
                <DialogClose asChild>
                  <Button variant="secondary" disabled={pending}>Annuler</Button>
                </DialogClose>
                <Button type="submit" loading={pending}>Ajouter</Button>
              </div>
            </form>
          </Dialog>
        )}
      </div>
    </Card>
  );
}

/* ---------------- Compte rendu et clôture ---------------- */

export function ReportPanel({
  id,
  status,
  report,
  downtime,
  equipmentStopped,
  canClose,
}: {
  id: string;
  status: WoStatus;
  report: string;
  downtime: string;
  equipmentStopped: boolean;
  canClose: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = React.useState(report);
  const [down, setDown] = React.useState(downtime);
  const [saving, setSaving] = React.useState(false);
  const [closing, setClosing] = React.useState(false);
  const dirty = text !== report || down !== downtime;
  const closable = ["in_progress", "done", "waiting_parts"].includes(status);

  const [state, action, pending] = useFormAction<FormState>(async (s, f) => {
    const r = await closeAction(id, s, f);
    if (r.ok) {
      setClosing(false);
      toast({ kind: "success", title: "Bon de travail clôturé", description: "Il apparaît maintenant dans l'historique de l'équipement." });
      router.refresh();
    }
    return r;
  }, {});

  return (
    <Card title="Compte rendu">
      <div className="flex flex-col gap-4">
        <Field label="Ce qui a été fait" help="Constat, cause, travaux réalisés, pièces changées, conseils pour la prochaine fois.">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={8000} className="text-md" />
        </Field>
        <Field label="Arrêt de production causé" help="En minutes. Laisser vide s'il n'y a pas eu d'arrêt.">
          <Input value={down} onChange={(e) => setDown(e.target.value)} inputMode="numeric" suffix="min" className="max-w-40 tabular text-right" />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!dirty}
            loading={saving}
            onClick={async () => {
              setSaving(true);
              const r = await saveReportAction(id, text, down);
              setSaving(false);
              if (r.error) toast({ kind: "error", title: r.error });
              else {
                toast({ kind: "success", title: "Compte rendu enregistré" });
                router.refresh();
              }
            }}
          >
            Enregistrer le brouillon
          </Button>
          {canClose && (
            <Dialog
              open={closing}
              onOpenChange={setClosing}
              busy={pending}
              size="md"
              title="Clôturer le bon de travail"
              description="Les chronomètres en cours seront arrêtés et les coûts figés. Le BT ne sera plus modifiable (un responsable pourra le rouvrir si besoin)."
              trigger={
                <Button disabled={!closable} title={closable ? undefined : "Démarrez l'intervention avant de la clôturer."}>
                  <Lock /> Clôturer
                </Button>
              }
            >
              <form onSubmit={action} className="flex flex-col gap-4" noValidate>
                {state.error && <Alert tone="danger" title={state.error} />}
                <Field label="Compte rendu" required error={state.errors?.report}>
                  <Textarea name="report" defaultValue={state.values?.report ?? text} rows={5} maxLength={8000} />
                </Field>
                <Field label="Arrêt de production (minutes)" error={state.errors?.downtimeMinutes}>
                  <Input name="downtimeMinutes" defaultValue={state.values?.downtimeMinutes ?? down} inputMode="numeric" suffix="min" className="max-w-40 tabular text-right" />
                </Field>
                {equipmentStopped && <Checkbox name="equipmentBackInService" defaultChecked label="Remettre l'équipement en service" />}
                <div className="-mx-5 -mb-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-5 py-3">
                  <DialogClose asChild>
                    <Button variant="secondary" disabled={pending}>Annuler</Button>
                  </DialogClose>
                  <Button type="submit" loading={pending}><Lock /> Clôturer le BT</Button>
                </div>
              </form>
            </Dialog>
          )}
        </div>
      </div>
    </Card>
  );
}

/** Rouvrir (déclôturer) un BT clôturé : motif obligatoire, le BT repasse « Terminé ». */
export function ReopenButton({ id, number }: { id: string; number: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await reopenAction(id, reason);
    setBusy(false);
    if (r.ok) {
      setOpen(false);
      toast({ kind: "success", title: `${number} rouvert`, description: "Il est de nouveau modifiable. Pensez à le clôturer à nouveau." });
      router.refresh();
    } else setError(r.errors?.reason ?? r.error ?? "Réouverture impossible.");
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { setOpen(o); if (o) { setReason(""); setError(null); } }}
      busy={busy}
      size="sm"
      title={`Rouvrir ${number} ?`}
      description="Le bon repasse « Terminé » : temps, pièces et compte rendu redeviennent modifiables. Il faudra le clôturer à nouveau ; les coûts seront alors recalculés."
      trigger={<Button variant="secondary"><RotateCcw /> Rouvrir le BT</Button>}
      footer={
        <>
          <DialogClose asChild><Button variant="secondary" disabled={busy}>Annuler</Button></DialogClose>
          <Button type="submit" form="reopen-form" loading={busy}>Rouvrir le BT</Button>
        </>
      }
    >
      <form id="reopen-form" onSubmit={submit} noValidate>
        <Field label="Motif" required error={error ?? undefined} help="Inscrit au journal du bon. Ex. : temps oublié, pièce à ajouter, compte rendu incomplet.">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus />
        </Field>
      </form>
    </Dialog>
  );
}
