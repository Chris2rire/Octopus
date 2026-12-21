"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, History, Pencil, Play, Power, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/display";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, NativeSelect } from "@/components/ui/field";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { useFormAction } from "@/lib/use-form-action";
import { nextRun, scheduleError, scheduleLabel, type Schedule } from "@/lib/domain/schedule";
import { fmtDateTime, fmtRelative } from "@/lib/format";
import { runJobAction, saveJobAction, toggleJobAction, type JobFormState } from "./actions";

export type JobView = {
  key: string; label: string; description: string; enabled: boolean; schedule: Schedule;
  nextRunAt: Date | null; running: boolean; lastRunAt: Date | null; lastOk: boolean | null; lastSummary: string | null;
  disabledByServer?: string;
};

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const INTERVALS = [5, 10, 15, 30, 60, 120, 240, 360, 720, 1440].map((m) => ({ value: String(m), label: scheduleLabel({ kind: "interval", minutes: m }).replace("Toutes les ", "") }));

function ScheduleDialog({ job }: { job: JobView }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const toast = useToast();
  const s = job.schedule;
  const [kind, setKind] = React.useState<Schedule["kind"]>(s.kind);
  const [minutes, setMinutes] = React.useState(s.kind === "interval" ? String(s.minutes) : "30");
  const [time, setTime] = React.useState(s.kind === "interval" ? "06:00" : s.time);
  const [days, setDays] = React.useState<number[]>(s.kind === "daily" ? s.days : [1, 2, 3, 4, 5, 6, 7]);
  const [day, setDay] = React.useState(s.kind === "monthly" ? String(s.day) : "1");
  const [enabled, setEnabled] = React.useState(job.enabled);
  const draft: Schedule = kind === "interval" ? { kind, minutes: Number(minutes) } : kind === "monthly" ? { kind, day: Number(day), time } : { kind, time, days };
  const err = scheduleError(draft);
  const [state, onSubmit, pending] = useFormAction<JobFormState>(async (st, f) => {
    const r = await saveJobAction(job.key, st, f);
    if (r.ok) {
      setOpen(false);
      toast({ kind: "success", title: "Planification enregistrée", description: `${job.label} : ${scheduleLabel(draft).toLowerCase()}.` });
      router.refresh();
    }
    return r;
  }, {});

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      busy={pending}
      size="md"
      title={`Planification : ${job.label}`}
      trigger={<Button size="sm" variant="secondary"><Pencil /> Modifier</Button>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {state.error && <Alert tone="danger" title={state.error} />}
        <Checkbox name="enabled" checked={enabled} onCheckedChange={(c) => setEnabled(c === true)} label="Tâche active" />
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-base font-medium">Fréquence</legend>
          {([
            ["interval", "À intervalle régulier"],
            ["daily", "Chaque jour, ou certains jours de la semaine"],
            ["monthly", "Une fois par mois"],
          ] as const).map(([k, l]) => (
            <label key={k} className="flex min-h-8 cursor-pointer items-center gap-2 text-base">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="accent-[var(--mm-accent)]" />
              {l}
            </label>
          ))}
        </fieldset>
        {kind === "interval" && (
          <Field label="Toutes les">
            <NativeSelect name="minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} options={INTERVALS} className="max-w-48" />
          </Field>
        )}
        {kind !== "interval" && (
          <div className="flex flex-wrap gap-4">
            {kind === "monthly" && (
              <Field label="Jour du mois" help="De 1 à 28.">
                <Input name="day" type="number" min={1} max={28} value={day} onChange={(e) => setDay(e.target.value)} className="w-24" />
              </Field>
            )}
            <Field label="Heure">
              <Input name="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-32" />
            </Field>
          </div>
        )}
        {kind === "daily" && (
          <fieldset>
            <legend className="mb-1 text-base font-medium">Jours</legend>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d, i) => {
                const n = i + 1;
                const on = days.includes(n);
                return (
                  <label key={d} className={`flex h-9 min-w-12 cursor-pointer items-center justify-center rounded-md border px-2 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${on ? "border-accent bg-accent-soft text-accent" : "border-border-input text-muted"}`}>
                    <input type="checkbox" name="days" value={n} checked={on} onChange={() => setDays(on ? days.filter((x) => x !== n) : [...days, n].sort())} className="sr-only" />
                    {d}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <div className="rounded-md border border-border bg-surface p-3 text-sm" aria-live="polite">
          {err ? (
            <p className="font-medium text-danger">{err}</p>
          ) : (
            <>
              <p className="font-semibold">{scheduleLabel(draft)}</p>
              <p className="text-muted">{enabled ? `Prochaine exécution : ${fmtDateTime(nextRun(draft, new Date()))}` : "Tâche désactivée : elle ne sera pas lancée."}</p>
            </>
          )}
        </div>
        <div className="-mx-5 -mb-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-5 py-3">
          <DialogClose asChild><Button variant="secondary" disabled={pending}>Annuler</Button></DialogClose>
          <Button type="submit" loading={pending} disabled={!!err}>Enregistrer</Button>
        </div>
      </form>
    </Dialog>
  );
}

function JobCard({ job, canEdit }: { job: JobView; canEdit: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = React.useState<null | "run" | "toggle">(null);
  const run = async () => {
    setBusy("run");
    try {
      const r = await runJobAction(job.key);
      toast({ kind: r.busy ? "info" : r.ok ? "success" : "error", title: r.busy ? "Déjà en cours" : r.ok ? "Tâche exécutée" : "La tâche a échoué", description: r.summary });
      router.refresh();
    } finally {
      setBusy(null);
    }
  };
  const toggle = async () => {
    setBusy("toggle");
    try {
      const r = await toggleJobAction(job.key, !job.enabled);
      if (r.error) toast({ kind: "error", title: r.error });
      else toast({ kind: "success", title: job.enabled ? "Tâche désactivée" : "Tâche activée", description: job.label });
      router.refresh();
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="flex flex-wrap items-center gap-2 text-md font-semibold">
              {job.label}
              {job.running ? <Badge tone="info" dot>En cours</Badge> : job.enabled ? <Badge tone="success" dot>Active</Badge> : <Badge tone="neutral" dot>Désactivée</Badge>}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{job.description}</p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={run} loading={busy === "run"} disabled={busy !== null}><Play /> Lancer maintenant</Button>
              <ScheduleDialog job={job} />
              <Button size="sm" variant="ghost" onClick={toggle} loading={busy === "toggle"} disabled={busy !== null}>
                {job.enabled ? <><PowerOff /> Désactiver</> : <><Power /> Activer</>}
              </Button>
            </div>
          )}
        </div>
        {job.disabledByServer && <Alert tone="warning" title={job.disabledByServer} />}
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Planification</dt>
            <dd className="font-medium">{scheduleLabel(job.schedule)}</dd>
          </div>
          <div>
            <dt className="text-muted">Prochaine exécution</dt>
            <dd className="font-medium">
              {job.enabled && job.nextRunAt && !job.disabledByServer ? <>{fmtDateTime(job.nextRunAt)} <span className="font-normal text-muted">({fmtRelative(job.nextRunAt)})</span></> : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Dernière exécution</dt>
            <dd>
              {job.lastRunAt ? (
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{fmtDateTime(job.lastRunAt)}</span>
                  {job.lastOk === false ? <Badge tone="danger">Échec</Badge> : <Badge tone="success">OK</Badge>}
                </span>
              ) : (
                <span className="text-muted">Jamais lancée</span>
              )}
            </dd>
          </div>
        </dl>
        {job.lastSummary && <p className={`rounded-md px-3 py-2 text-sm ${job.lastOk === false ? "bg-danger-soft" : "bg-surface"}`}>{job.lastSummary}</p>}
        <Link href={`/taches/${job.key}`} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-accent hover:underline">
          <History className="size-4" aria-hidden /> Historique des exécutions
        </Link>
      </div>
    </Card>
  );
}

export function JobsPanel({ jobs, canEdit }: { jobs: JobView[]; canEdit: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      {jobs.map((j) => <JobCard key={j.key} job={j} canEdit={canEdit} />)}
    </div>
  );
}

export function ExternalJobCard({ label, description, scheduleText, last, stale, historyHref }: {
  label: string; description: string; scheduleText: string; historyHref: string;
  last: { at: Date; ok: boolean | null; summary: string | null } | null; stale: boolean;
}) {
  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-md font-semibold">
            <CalendarClock className="size-5 text-muted" aria-hidden /> {label}
            <Badge tone="neutral">Tâche Windows</Badge>
          </h2>
          <p className="mt-0.5 text-sm text-muted">{description}</p>
        </div>
        {(stale || !last) && (
          <Alert tone="warning" title={last ? "Pas de sauvegarde réussie depuis plus de 36 heures." : "Aucune sauvegarde enregistrée pour le moment."}>
            {last ? "Vérifiez la tâche « Octopus - sauvegarde » sur le serveur et le journal sauvegardes.log." : "Le résultat apparaîtra ici après la prochaine sauvegarde de la nuit (ou un lancement manuel de backup.ps1)."}
          </Alert>
        )}
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          <div><dt className="text-muted">Planification</dt><dd className="font-medium">{scheduleText}</dd></div>
          <div>
            <dt className="text-muted">Dernière sauvegarde</dt>
            <dd>{last ? <span className="flex flex-wrap items-center gap-1.5"><span className="font-medium">{fmtDateTime(last.at)}</span>{last.ok === false ? <Badge tone="danger">Échec</Badge> : <Badge tone="success">OK</Badge>}</span> : <span className="text-muted">—</span>}</dd>
          </div>
        </dl>
        {last?.summary && <p className={`rounded-md px-3 py-2 text-sm ${last.ok === false ? "bg-danger-soft" : "bg-surface"}`}>{last.summary}</p>}
        <Link href={historyHref} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-accent hover:underline">
          <History className="size-4" aria-hidden /> Historique des sauvegardes
        </Link>
      </div>
    </Card>
  );
}
