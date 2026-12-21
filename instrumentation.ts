// Démarrage du serveur : lance le planificateur des tâches (écran « Tâches planifiées »).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startScheduler } = await import("./lib/jobs/scheduler");
  startScheduler();
}
