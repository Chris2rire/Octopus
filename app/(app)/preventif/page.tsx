import Link from "next/link";
import { GridTable } from "@/components/ui/grid-table";
import { CalendarClock, FileUp, ListChecks, Plus, Search } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { lastJobRun, listPlans, todayParis } from "@/lib/data/preventive";
import { sql } from "@/lib/db";
import { scheduleLabel, type Schedule } from "@/lib/domain/schedule";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { fmtDateTime } from "@/lib/format";
import { GenerateButton } from "./plan-buttons";
import { NextDue, PlanStatusBadge, fmtDay, triggerLabel } from "./plan-ui";

export const metadata = { title: "Plans préventifs — Octopus" };

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; retard?: string; declenchement?: string; type?: string; etat?: string }>;
}) {
  const user = await requirePermission("preventive", "read");
  const sp = await searchParams;
  const trigger = ["calendar", "counter", "measure"].includes(sp.declenchement ?? "") ? sp.declenchement : undefined;
  const status = ["active", "suspended", "draft"].includes(sp.etat ?? "") ? sp.etat : undefined;
  const [rows, all, run, job] = await Promise.all([
    listPlans(user, { q: sp.q, late: sp.retard === "1", trigger, type: sp.type === "regulatory" ? "regulatory" : undefined, status }),
    listPlans(user),
    lastJobRun(),
    sql<{ enabled: boolean; schedule: Schedule }[]>`select enabled, schedule from scheduled_jobs where key = 'preventive'`.then((r) => r[0] ?? null),
  ]);
  const today = todayParis();
  const lateCount = all.filter((p) => p.late).length;
  const keep = { q: sp.q, retard: sp.retard, declenchement: sp.declenchement, type: sp.type, etat: sp.etat };
  const filtered = Object.values(keep).some(Boolean);
  const canCreate = can(user, "preventive", "create");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Plans préventifs"
        description="Ce qui doit être fait, sur quel équipement et à quel rythme. Les bons de travail sont créés automatiquement à l'échéance."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href="/gammes"><ListChecks /> Gammes</Link>
            </Button>
            {canCreate && <GenerateButton />}
            {canCreate && (
              <Button asChild variant="secondary">
                <Link href="/import?type=plans"><FileUp /> Importer</Link>
              </Button>
            )}
            {canCreate && (
              <Button asChild>
                <Link href="/preventif/nouveau"><Plus /> Nouveau plan</Link>
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <form role="search" className="relative w-full sm:w-72">
          <label htmlFor="plan-q" className="sr-only">Rechercher un plan</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="plan-q" name="q" defaultValue={sp.q} placeholder="Plan ou équipement" className="h-9 w-full rounded-md border border-border-input bg-bg pl-9 pr-3 text-base max-lg:h-11" />
          {Object.entries(keep).filter(([k, v]) => k !== "q" && v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        </form>
        <FilterLink param="retard" value="1" label={`En retard${lateCount ? ` (${lateCount})` : ""}`} current={sp.retard} extra={{ ...keep, retard: undefined }} />
        <FilterLink param="declenchement" value="calendar" label="Calendrier" current={sp.declenchement} extra={{ ...keep, declenchement: undefined }} />
        <FilterLink param="declenchement" value="counter" label="Compteur" current={sp.declenchement} extra={{ ...keep, declenchement: undefined }} />
        <FilterLink param="declenchement" value="measure" label="Mesure" current={sp.declenchement} extra={{ ...keep, declenchement: undefined }} />
        <FilterLink param="type" value="regulatory" label="Réglementaires" current={sp.type} extra={{ ...keep, type: undefined }} />
        <FilterLink param="etat" value="suspended" label="Suspendus" current={sp.etat} extra={{ ...keep, etat: undefined }} />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<CalendarClock />}
          title={filtered ? "Aucun plan ne correspond" : "Aucun plan préventif"}
          action={
            filtered ? (
              <Button asChild variant="secondary"><Link href="/preventif">Effacer les filtres</Link></Button>
            ) : canCreate ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild><Link href="/preventif/nouveau"><Plus /> Créer le premier plan</Link></Button>
                <Button asChild variant="secondary"><Link href="/import?type=plans"><FileUp /> Importer des plans</Link></Button>
              </div>
            ) : undefined
          }
        >
          {filtered
            ? "Modifiez la recherche ou retirez un filtre."
            : "Un plan décrit une intervention à répéter : tous les mois, toutes les 500 heures, ou quand une mesure dépasse un seuil."}
        </EmptyState>
      ) : (
        <>
          <div className="max-md:hidden">
            <GridTable
              caption="Plans préventifs"
              storageKey="preventif"
              columns={[
                { key: "name", label: "Plan", className: "min-w-56" },
                { key: "equipment", label: "Équipement", className: "" },
                { key: "trigger", label: "Déclenchement", choice: true, className: "text-sm" },
                { key: "next", label: "Prochaine échéance", type: "date", className: "" },
                { key: "wo", label: "BT en cours", className: "whitespace-nowrap text-sm" },
                { key: "status", label: "État", choice: true },
              ]}
              rows={rows.map((p) => {
                const day = p.status === "active" && p.triggerKind === "calendar" ? (p.openWoDueDay ?? p.nextDueDay) : null;
                const status = p.status === "suspended" ? "Suspendu" : p.status === "draft" ? "Brouillon" : p.late ? "En retard" : "Actif";
                return {
                  key: p.id,
                  className: "align-top",
                  cells: {
                    name: (
                      <>
                        <Link href={`/preventif/${p.id}`} className="font-medium text-accent hover:underline">{p.name}</Link>
                        {p.woType === "regulatory" && <Badge tone="info" className="ml-2">Réglementaire</Badge>}
                        {p.taskListName && <span className="block text-xs text-muted">Gamme : {p.taskListName}</span>}
                      </>
                    ),
                    equipment: (
                      <Link href={`/equipements/${p.equipmentId}`} className="hover:underline">
                        <span className="font-mono text-sm">{p.equipmentCode}</span>
                        <span className="block text-sm text-muted">{p.equipmentName}</span>
                      </Link>
                    ),
                    trigger: triggerLabel(p),
                    next: <NextDue p={p} today={today} />,
                    wo: p.openWoId ? <Link href={`/bons/${p.openWoId}`} className="font-mono text-accent hover:underline">{p.openWoNumber}</Link> : undefined,
                    status: <PlanStatusBadge p={p} />,
                  },
                  sort: { name: p.name, equipment: p.equipmentCode, trigger: triggerLabel(p), next: day, wo: p.openWoNumber, status },
                  text: {
                    name: `${p.name} ${p.woType === "regulatory" ? "réglementaire" : "préventif"} ${p.taskListName ?? ""}`,
                    equipment: `${p.equipmentCode} ${p.equipmentName}`,
                    next: day ? fmtDay(day) : p.triggerKind === "counter" ? "compteur" : p.triggerKind === "measure" ? "mesure" : "",
                  },
                };
              })}
            />
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((p) => (
              <li key={p.id} className="rounded-lg border border-border bg-bg p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/preventif/${p.id}`} className="min-w-0 font-medium text-accent hover:underline">{p.name}</Link>
                  <PlanStatusBadge p={p} />
                </div>
                <p className="text-sm text-muted"><span className="font-mono">{p.equipmentCode}</span> · {triggerLabel(p)}</p>
                <div className="mt-2 text-sm"><NextDue p={p} today={today} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-sm text-muted">
        Les bons de travail sont créés automatiquement par la tâche « Création des BT préventifs à échéance »
        {job ? ` (${scheduleLabel(job.schedule).toLowerCase()}${job.enabled ? "" : ", actuellement désactivée"})` : ""}.
        {run && ` Dernière vérification : ${fmtDateTime(run.startedAt)}${run.details?.created?.length ? ` (${run.details.created.length} bon(s) créé(s))` : ""}.`}
        {can(user, "admin", "read") && <> <Link href="/taches" className="font-medium text-accent hover:underline">Voir les tâches planifiées</Link></>}
      </p>
    </div>
  );
}
