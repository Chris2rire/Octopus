// Tâches planifiées (données de démo requises : npm run db:seed ; serveur lancé avec PREVENTIVE_AUTO=off).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/taches.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const login = async (ctx, who) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(BASE + "/login");
  await p.getByLabel("Identifiant").fill(who);
  await p.getByLabel("Mot de passe").fill("octopus");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
  return p;
};
const p = await login(await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" }), "admin");
const card = (name) => p.locator("section").filter({ has: p.getByRole("heading", { name }) });

await p.getByRole("link", { name: "Tâches planifiées" }).click();
await p.waitForURL(/\/taches$/);
const prev = card("Création des BT préventifs à échéance");
await prev.getByText("Toutes les 30 min").waitFor();
await prev.getByText(/PREVENTIVE_AUTO=off/).waitFor();
await card("Nettoyage des sessions expirées").getByText("Chaque jour à 03:30").waitFor();
await card("Nettoyage de l'historique des tâches").getByText("Le dimanche à 04:00").waitFor();
await card("Sauvegarde de la base").getByText("Aucune sauvegarde enregistrée pour le moment.").waitFor();
step("menu Pilotage > Tâches planifiées : 3 tâches Octopus avec leur planification, sauvegarde Windows suivie");

await prev.getByRole("button", { name: "Lancer maintenant" }).click();
await p.getByText("Tâche exécutée").first().waitFor();
await prev.getByText(/Aucun BT à créer|BT créé/).first().waitFor();
await prev.getByText("OK", { exact: true }).waitFor();
step("lancer maintenant : résultat affiché (dernière exécution OK)");

await prev.getByRole("button", { name: "Modifier" }).click();
const dlg = p.getByRole("dialog");
await dlg.getByLabel("Chaque jour, ou certains jours de la semaine").check();
await dlg.getByLabel("Heure").fill("06:15");
for (const d of ["Sam", "Dim"]) await dlg.getByText(d, { exact: true }).click();
await dlg.getByText("Du lundi au vendredi à 06:15").waitFor();
await dlg.getByText(/Prochaine exécution : \d\d\/\d\d\/\d{4} 06:15/).waitFor();
for (const d of ["Lun", "Mar", "Mer", "Jeu", "Ven"]) await dlg.getByText(d, { exact: true }).click();
await dlg.getByText("Cochez au moins un jour.").waitFor();
assert(await dlg.getByRole("button", { name: "Enregistrer" }).isDisabled(), "enregistrement bloqué sans jour");
for (const d of ["Lun", "Mar", "Mer", "Jeu", "Ven"]) await dlg.getByText(d, { exact: true }).click();
await dlg.getByRole("button", { name: "Enregistrer" }).click();
await p.getByText("Planification enregistrée").first().waitFor();
await prev.getByText("Du lundi au vendredi à 06:15").waitFor();
step("modifier : du lundi au vendredi à 06:15, aperçu de la prochaine exécution, aucun jour refusé");

const sess = card("Nettoyage des sessions expirées");
await sess.getByRole("button", { name: "Désactiver" }).click();
await p.getByText("Tâche désactivée").first().waitFor();
await sess.getByText("Désactivée", { exact: true }).waitFor();
await sess.getByRole("button", { name: "Activer" }).click();
await sess.getByText("Active", { exact: true }).waitFor();
step("désactiver puis réactiver une tâche");

await sess.getByRole("button", { name: "Lancer maintenant" }).click();
await p.getByText("Tâche exécutée").first().waitFor();
await sess.getByRole("link", { name: "Historique des exécutions" }).click();
await p.getByRole("heading", { name: "Nettoyage des sessions expirées" }).waitFor();
await p.getByRole("row").filter({ hasText: "manuel" }).getByText(/session/).first().waitFor();
step("historique : exécution manuelle tracée avec son résultat");

await p.goto(BASE + "/preventif");
await p.getByText(/du lundi au vendredi à 06:15/).waitFor();
step("page Plans préventifs : rappel de la planification et lien vers les tâches");

const t = await login(await b.newContext({ locale: "fr-FR" }), "kbenali");
await t.goto(BASE + "/taches");
await t.waitForURL(/acces-refuse/);
step("technicien : accès refusé");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
