import "server-only";
import { generateDue } from "../data/preventive";

/*
 * Tâches planifiées, lancées dans le processus du serveur (instrumentation.ts) :
 * la génération des BT préventifs une minute après le démarrage, puis toutes les 30 minutes.
 * Un verrou en base garantit une seule génération à la fois. Désactivable avec PREVENTIVE_AUTO=off.
 */
let started = false;

export function startScheduler() {
  if (started || process.env.PREVENTIVE_AUTO === "off") return;
  started = true;
  const run = async () => {
    try {
      const r = await generateDue({ source: "automatique" });
      if (r.created.length) console.log(`[préventif] ${r.created.length} BT créé(s) : ${r.created.map((c) => c.number).join(", ")}`);
      if (r.errors.length) console.error("[préventif] erreurs :", r.errors.join(" | "));
    } catch (e) {
      console.error("[préventif] génération impossible :", e instanceof Error ? e.message : e);
    }
  };
  setTimeout(run, 60_000).unref();
  setInterval(run, 30 * 60_000).unref();
}
