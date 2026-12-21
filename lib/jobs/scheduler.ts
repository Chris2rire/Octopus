import "server-only";
import { ensureJobs, tick } from "./engine";

/*
 * Planificateur, lancé dans le processus du serveur (instrumentation.ts) : un passage 30 s après le démarrage,
 * puis toutes les minutes. Chaque tâche suit sa propre planification (écran « Tâches planifiées »).
 * JOBS_AUTO=off coupe tout le planificateur ; PREVENTIVE_AUTO=off coupe seulement la création des BT préventifs.
 */
let started = false;
let busy = false;

export function startScheduler() {
  if (started || process.env.JOBS_AUTO === "off") return;
  started = true;
  const skip = process.env.PREVENTIVE_AUTO === "off" ? ["preventive"] : [];
  const pass = async () => {
    if (busy) return;
    busy = true;
    try {
      await ensureJobs();
      for (const { key, result } of await tick({ skip })) {
        if (result.skipped) continue;
        (result.ok ? console.log : console.error)(`[tâches] ${key} : ${result.summary}`);
      }
    } catch (e) {
      console.error("[tâches] passage impossible :", e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  };
  setTimeout(pass, 30_000).unref();
  setInterval(pass, 60_000).unref();
}
