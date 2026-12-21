import "server-only";
import { sql } from "../db";
import { nextRun, scheduleError, type Schedule } from "../domain/schedule";
import { JOBS, jobDef, type JobContext, type JobOutcome } from "./catalog";

const STALE_LOCK = "2 hours";

/** Crée les tâches du catalogue absentes de la base (première exécution : tout de suite). */
export async function ensureJobs() {
  for (const j of JOBS) {
    const first = j.defaultSchedule.kind === "interval" ? new Date() : nextRun(j.defaultSchedule, new Date());
    await sql`insert into scheduled_jobs (key, schedule, next_run_at) values (${j.key}, ${sql.json(j.defaultSchedule)}, ${first}) on conflict (key) do nothing`;
  }
}

export type RunResult = JobOutcome & { skipped?: string };

/**
 * Exécute une tâche. Un verrou en base (running_since) garantit une seule exécution à la fois,
 * même si plusieurs serveurs ou une exécution manuelle tombent en même temps.
 * Automatique : seulement si elle est active et à échéance ; la prochaine exécution est calculée avant de lancer.
 */
export async function runJob(key: string, ctx: JobContext): Promise<RunResult> {
  const def = jobDef(key);
  if (!def) return { ok: false, summary: "Tâche inconnue.", skipped: "unknown" };
  const [row] = await sql<{ schedule: Schedule }[]>`select schedule from scheduled_jobs where key = ${key}`;
  if (!row) return { ok: false, summary: "Tâche introuvable.", skipped: "unknown" };
  const auto = ctx.source === "automatique";
  const next = nextRun(row.schedule, new Date());
  const claimed = auto
    ? await sql`update scheduled_jobs set running_since = now(), next_run_at = ${next}
                where key = ${key} and enabled and next_run_at <= now()
                  and (running_since is null or running_since < now() - ${STALE_LOCK}::interval) returning key`
    : await sql`update scheduled_jobs set running_since = now()
                where key = ${key} and (running_since is null or running_since < now() - ${STALE_LOCK}::interval) returning key`;
  if (claimed.length === 0) return { ok: true, summary: "Déjà en cours d'exécution.", skipped: "busy" };

  let runId: number | null = null;
  if (!def.selfLogged) {
    const [r] = await sql<{ id: number }[]>`insert into job_runs (job) values (${key}) returning id`;
    runId = r.id;
  }
  let out: JobOutcome;
  try {
    out = await def.run(ctx);
  } catch (e) {
    out = { ok: false, summary: `Échec : ${e instanceof Error ? e.message : String(e)}`.slice(0, 500) };
  }
  if (runId !== null) {
    await sql`update job_runs set finished_at = now(), ok = ${out.ok},
              details = ${sql.json({ source: ctx.source, summary: out.summary, ...(out.details ?? {}) } as never)} where id = ${runId}`;
  }
  await sql`update scheduled_jobs set running_since = null, last_run_at = now(), last_ok = ${out.ok}, last_summary = ${out.summary} where key = ${key}`;
  return out;
}

/** Un passage du planificateur : lance, l'une après l'autre, les tâches à échéance. */
export async function tick(opts: { skip?: string[] } = {}) {
  const due = await sql<{ key: string }[]>`
    select key from scheduled_jobs where enabled and next_run_at <= now()
      and (running_since is null or running_since < now() - ${STALE_LOCK}::interval) order by next_run_at`;
  const results: { key: string; result: RunResult }[] = [];
  for (const { key } of due) {
    if (!jobDef(key)) continue;
    if (opts.skip?.includes(key)) {
      // Désactivée par la configuration du serveur : on repousse sans exécuter.
      const [r] = await sql<{ schedule: Schedule }[]>`select schedule from scheduled_jobs where key = ${key}`;
      await sql`update scheduled_jobs set next_run_at = ${nextRun(r.schedule, new Date())} where key = ${key}`;
      continue;
    }
    results.push({ key, result: await runJob(key, { source: "automatique", userId: null }) });
  }
  return results;
}

export type JobRow = {
  key: string; enabled: boolean; schedule: Schedule; nextRunAt: Date | null; runningSince: Date | null;
  lastRunAt: Date | null; lastOk: boolean | null; lastSummary: string | null; updatedAt: Date; updatedBy: string | null;
};

export async function listJobs(): Promise<JobRow[]> {
  await ensureJobs();
  const rows = await sql<JobRow[]>`
    select j.key, j.enabled, j.schedule, j.next_run_at, j.running_since, j.last_run_at, j.last_ok, j.last_summary, j.updated_at, u.full_name as updated_by
    from scheduled_jobs j left join users u on u.id = j.updated_by`;
  const order = new Map(JOBS.map((j, i) => [j.key, i]));
  return rows.filter((r) => order.has(r.key)).sort((a, b) => order.get(a.key)! - order.get(b.key)!);
}

export async function lastExternalRun(key: string) {
  const [r] = await sql<{ startedAt: Date; finishedAt: Date | null; ok: boolean | null; details: Record<string, unknown> | null }[]>`
    select started_at, finished_at, ok, details from job_runs where job = ${key} order by started_at desc limit 1`;
  return r ?? null;
}

export async function jobHistory(key: string, limit = 100) {
  return sql<{ id: number; startedAt: Date; finishedAt: Date | null; ok: boolean | null; details: Record<string, unknown> | null }[]>`
    select id, started_at, finished_at, ok, details from job_runs where job = ${key} order by started_at desc limit ${limit}`;
}

export async function updateJob(userId: string, key: string, input: { enabled: boolean; schedule: Schedule }): Promise<{ ok: true; nextRunAt: Date } | { error: string }> {
  if (!jobDef(key)) return { error: "Tâche inconnue." };
  const err = scheduleError(input.schedule);
  if (err) return { error: err };
  const next = nextRun(input.schedule, new Date());
  const r = await sql`update scheduled_jobs set enabled = ${input.enabled}, schedule = ${sql.json(input.schedule)}, next_run_at = ${next},
                      updated_by = ${userId}, updated_at = now() where key = ${key}`;
  if (r.count === 0) return { error: "Tâche introuvable." };
  await sql`insert into audit_log (entity_type, entity_id, action, changes, user_id)
            values ('scheduled_job', gen_random_uuid(), ${`update:${key}`}, ${sql.json({ enabled: input.enabled, schedule: input.schedule })}, ${userId})`;
  return { ok: true, nextRunAt: next };
}

export async function setJobEnabled(userId: string, key: string, enabled: boolean) {
  const [r] = await sql<{ schedule: Schedule }[]>`select schedule from scheduled_jobs where key = ${key}`;
  if (!r) return { error: "Tâche introuvable." };
  return updateJob(userId, key, { enabled, schedule: r.schedule });
}

/** Dernier résultat d'une tâche extérieure (sauvegarde Windows) et alerte si la dernière réussite est trop ancienne. */
export async function externalStatus(key: string, staleAfterHours: number) {
  const last = await lastExternalRun(key);
  const [ok] = await sql<{ at: Date }[]>`select coalesce(finished_at, started_at) as at from job_runs where job = ${key} and ok order by started_at desc limit 1`;
  const stale = !ok || Date.now() - ok.at.getTime() > staleAfterHours * 3600_000;
  return {
    last: last ? { at: last.finishedAt ?? last.startedAt, ok: last.ok, summary: (last.details?.summary as string | undefined) ?? null } : null,
    stale: !!last && stale,
  };
}
