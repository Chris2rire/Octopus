import { can, requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui/display";
import { EXTERNAL_JOBS, JOBS } from "@/lib/jobs/catalog";
import { externalStatus, listJobs } from "@/lib/jobs/engine";
import { ExternalJobCard, JobsPanel, type JobView } from "./jobs-panel";

export const metadata = { title: "Tâches planifiées — Octopus" };
export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const user = await requirePermission("admin", "read");
  const [rows, backups] = await Promise.all([listJobs(), Promise.all(EXTERNAL_JOBS.map((e) => externalStatus(e.key, e.staleAfterHours)))]);
  const allOff = process.env.JOBS_AUTO === "off";
  const jobs: JobView[] = rows.map((r) => {
    const def = JOBS.find((j) => j.key === r.key)!;
    const off = allOff
      ? "Le planificateur est arrêté sur ce serveur (JOBS_AUTO=off) : aucune tâche ne part automatiquement."
      : r.key === "preventive" && process.env.PREVENTIVE_AUTO === "off"
        ? "Création automatique coupée sur ce serveur (PREVENTIVE_AUTO=off dans octopus.env)."
        : undefined;
    return {
      key: r.key, label: def.label, description: def.description, enabled: r.enabled, schedule: r.schedule,
      nextRunAt: r.nextRunAt, running: !!r.runningSince, lastRunAt: r.lastRunAt, lastOk: r.lastOk, lastSummary: r.lastSummary,
      disabledByServer: off,
    };
  });
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Tâches planifiées"
        description="Les actions qu'Octopus lance tout seul, à l'heure de l'usine. Chaque exécution est tracée dans l'historique."
      />
      <JobsPanel jobs={jobs} canEdit={can(user, "admin", "update")} />
      {EXTERNAL_JOBS.map((e, i) => {
        const b = backups[i];
        return (
          <ExternalJobCard
            key={e.key}
            label={e.label}
            description={e.description}
            scheduleText={e.scheduleLabel}
            historyHref={`/taches/${e.key}`}
            last={b.last}
            stale={b.stale}
          />
        );
      })}
    </div>
  );
}
