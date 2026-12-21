import "server-only";
import { sql } from "../db";
import { generateDue } from "../data/preventive";
import type { Schedule } from "../domain/schedule";

export type JobContext = { source: "automatique" | "manuel"; userId: string | null };
export type JobOutcome = { ok: boolean; summary: string; details?: Record<string, unknown> };

export type JobDef = {
  key: string;
  label: string;
  description: string;
  defaultSchedule: Schedule;
  run: (ctx: JobContext) => Promise<JobOutcome>;
  /** La tâche écrit elle-même dans job_runs (le moteur n'ajoute pas de ligne). */
  selfLogged?: boolean;
};

/** Tâches exécutées par Octopus. Pour en ajouter une : une entrée ici, rien d'autre. */
export const JOBS: JobDef[] = [
  {
    key: "preventive",
    label: "Création des BT préventifs à échéance",
    description: "Crée le bon de travail des plans préventifs arrivés à échéance (en tenant compte des jours d'avance), et ceux déclenchés par un compteur ou une mesure.",
    defaultSchedule: { kind: "interval", minutes: 30 },
    selfLogged: true,
    run: async (ctx) => {
      const r = await generateDue({ userId: ctx.userId ?? undefined, source: ctx.source });
      const nums = r.created.map((c) => c.number);
      const summary = nums.length
        ? `${nums.length} BT créé(s) : ${nums.slice(0, 8).join(", ")}${nums.length > 8 ? "…" : ""}`
        : "Aucun BT à créer.";
      return { ok: r.errors.length === 0, summary: r.errors.length ? `${summary} ${r.errors.length} erreur(s) : ${r.errors[0]}` : summary };
    },
  },
  {
    key: "sessions-purge",
    label: "Nettoyage des sessions expirées",
    description: "Supprime les connexions expirées pour garder la base légère.",
    defaultSchedule: { kind: "daily", time: "03:30", days: [1, 2, 3, 4, 5, 6, 7] },
    run: async () => {
      const r = await sql`delete from sessions where expires_at < now()`;
      return { ok: true, summary: r.count ? `${r.count} session(s) expirée(s) supprimée(s).` : "Aucune session expirée.", details: { deleted: r.count } };
    },
  },
  {
    key: "history-purge",
    label: "Nettoyage de l'historique des tâches",
    description: "Efface les traces d'exécution des tâches de plus de 6 mois (les bons, plans et mouvements ne sont jamais touchés).",
    defaultSchedule: { kind: "daily", time: "04:00", days: [7] },
    run: async () => {
      const r = await sql`delete from job_runs where started_at < now() - interval '6 months'`;
      return { ok: true, summary: r.count ? `${r.count} trace(s) de plus de 6 mois effacée(s).` : "Rien à effacer.", details: { deleted: r.count } };
    },
  },
];

/** Tâches exécutées en dehors d'Octopus, dont on suit seulement le résultat. */
export const EXTERNAL_JOBS = [
  {
    key: "backup",
    label: "Sauvegarde de la base",
    description: "Tâche Windows « Octopus - sauvegarde » sur le serveur, chaque nuit à 2 h. Octopus affiche son dernier résultat.",
    scheduleLabel: "Chaque jour à 02:00 (tâche Windows)",
    staleAfterHours: 36,
  },
];

export const jobDef = (key: string) => JOBS.find((j) => j.key === key) ?? null;
