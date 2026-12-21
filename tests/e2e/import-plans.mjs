// Import des plans préventifs (données de démo requises : npm run db:seed).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/import-plans.mjs
import { chromium } from "playwright";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const dir = mkdtempSync(join(tmpdir(), "octopus-plans-"));
const today = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
const csv = (name, lines) => { const f = join(dir, name); writeFileSync(f, "\uFEFF" + lines.join("\r\n") + "\r\n", "utf8"); return f; };
const head = "Ancien n°;Code équipement;Intitulé;Type;Périodicité;Prochaine échéance;Créer le BT (jours avant);État;Consignes";
const good = csv("plans.csv", [head,
  'T901;CMP-001;CONTROLE TEST SOUPAPE;Réglementaire;1 an;15/03/2027;30;Actif;"A ENVOYER A L\'ASSURANCE\nRapport joint"',
  `T902;PMP-012;GRAISSAGE TEST;Préventif;Mensuel;${today};;Actif;Graisse FMX 1`,
  "T903;PMP-012;NETTOYAGE TEST;Préventif;Quinzaine;04/01/2027;;Suspendu;",
  "T904;ZZZ-404;EQUIPEMENT INCONNU;Préventif;6 mois;01/02/2027;;;",
  "T905;CMP-001;PERIODE BIZARRE;Préventif;parfois;01/02/2027;;;",
  "T901;CMP-001;DOUBLON;Préventif;1 an;01/02/2027;;;",
]);
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" });
const p = await c.newPage();
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await p.goto(BASE + "/login");
await p.getByLabel("Identifiant").fill("cmartin");
await p.getByLabel("Mot de passe").fill("octopus");
await p.getByRole("button", { name: "Se connecter" }).click();
await p.waitForURL((u) => !u.pathname.startsWith("/login"));

await p.goto(BASE + "/preventif");
await p.getByRole("link", { name: "Importer", exact: true }).click();
await p.waitForURL(/type=plans/);
const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Télécharger le modèle" }).click()]);
assert(/plans\.xlsx$/.test(dl.suggestedFilename()), "modèle Excel des plans");
step("bouton Importer depuis Préventif, modèle Excel téléchargé");

await p.setInputFiles('input[type="file"]', good);
await p.getByRole("button", { name: "Vérifier le fichier" }).click();
await p.getByText("6 ligne(s) lue(s)").waitFor();
const row = (t) => p.getByRole("row").filter({ hasText: t });
await row("ZZZ-404").getByText(/introuvable/).waitFor();
await row("PERIODE BIZARRE").getByText(/non reconnue/).waitFor();
await row("DOUBLON").getByText(/en double dans le fichier/).waitFor();
await row("GRAISSAGE TEST").getByText(/Échue/).waitFor();
await row("NETTOYAGE TEST").getByText(/Tous les 15 jours/).waitFor();
await p.getByText("3 à créer").waitFor();
step("vérification : équipement inconnu, périodicité illisible et doublon signalés ; plan échu annoncé");

await p.getByRole("button", { name: /^Importer 3 ligne/ }).click();
await p.getByText("Import terminé : 3 plan(s) créé(s)").waitFor();
await p.getByText(/1 bon\(s\) de travail préventif\(s\) créé\(s\)/).waitFor();
step("import : 3 plans créés, le plan échu a déjà son bon de travail");

await p.goto(BASE + "/preventif?q=TEST");
await p.waitForLoadState("networkidle");
await row("CONTROLE TEST SOUPAPE").getByText("Réglementaire").waitFor();
await row("NETTOYAGE TEST").getByText("Suspendu").waitFor();
await row("CONTROLE TEST SOUPAPE").getByRole("link").first().click();
await p.getByText("A ENVOYER A L'ASSURANCE").waitFor();
await p.getByText("30 jour(s) avant l'échéance").waitFor();
step("plans visibles : type, état, consignes sur plusieurs lignes, jours d'avance");

// Réimport du même fichier : mise à jour, pas de doublon.
await p.goto(BASE + "/import?type=plans");
await p.setInputFiles('input[type="file"]', good);
await p.getByRole("button", { name: "Vérifier le fichier" }).click();
await p.getByText("3 à mettre à jour").waitFor();
step("réimport : les plans déjà importés sont mis à jour (ancien n°)");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
