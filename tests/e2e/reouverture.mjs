// Réouverture (déclôture) d'un BT clôturé (données de démo requises : npm run db:seed).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/reouverture.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const login = async (who) => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" })).newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(BASE + "/login");
  await p.getByLabel("Identifiant").fill(who);
  await p.getByLabel("Mot de passe").fill("octopus");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
  return p;
};
const openBt = async (p, title) => {
  await p.goto(BASE + "/bons?vue=closed");
  await p.getByRole("row").filter({ hasText: title }).getByRole("link", { name: /^BT-/ }).first().click();
  await p.waitForURL(/\/bons\/[0-9a-f-]{36}/);
};

// Un technicien ne peut pas rouvrir.
const t = await login("kbenali");
await openBt(t, "Fuite d'huile au joint d'arbre");
await t.getByText(/Bon de travail clôturé le/).waitFor();
assert((await t.getByRole("button", { name: "Rouvrir le BT" }).count()) === 0, "technicien : pas de réouverture");
step("technicien : BT clôturé en lecture seule, sans bouton « Rouvrir »");

const p = await login("cmartin");
await openBt(p, "Fuite d'huile au joint d'arbre");
await p.getByRole("button", { name: "Rouvrir le BT" }).click();
const dlg = p.getByRole("dialog");
await dlg.getByRole("button", { name: "Rouvrir le BT" }).click();
await dlg.getByText("Indiquez pourquoi le bon est rouvert.").waitFor();
await dlg.getByLabel(/^Motif/).fill("Temps de démontage oublié");
await dlg.getByRole("button", { name: "Rouvrir le BT" }).click();
await p.getByText(/rouvert/).first().waitFor();
await p.locator("header, main").getByText("Terminé", { exact: true }).first().waitFor();
assert((await p.getByText(/Bon de travail clôturé le/).count()) === 0, "plus en lecture seule");
await p.getByText("Bon rouvert").waitFor();
await p.getByText("Motif : Temps de démontage oublié").waitFor();
step("responsable : motif obligatoire, BT repassé « Terminé », réouverture et motif au journal");

// Corriger : ajouter un temps, puis clôturer à nouveau.
await p.getByRole("button", { name: "Saisir un temps" }).click();
const ld = p.getByRole("dialog");
await ld.getByLabel(/^Durée/).fill("0,5");
await ld.getByRole("button", { name: "Ajouter" }).click();
await ld.waitFor({ state: "detached" });
await p.getByRole("button", { name: "Clôturer", exact: true }).click();
await p.getByRole("dialog").getByRole("button", { name: "Clôturer le BT" }).click();
await p.getByText(/Bon de travail clôturé le/).waitFor();
step("temps ajouté puis BT clôturé à nouveau");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
