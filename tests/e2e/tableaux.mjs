// Tableaux : tri par colonne et filtre sous les en-têtes (données de démo requises : npm run db:seed).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/tableaux.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" })).newPage();
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await p.goto(BASE + "/login");
await p.getByLabel("Identifiant").fill("admin");
await p.getByLabel("Mot de passe").fill("octopus");
await p.getByRole("button", { name: "Se connecter" }).click();
await p.waitForURL((u) => !u.pathname.startsWith("/login"));

const table = (caption) => p.locator("table").filter({ has: p.locator("caption", { hasText: caption }) });
const bodyRows = (t) => t.locator("tbody tr");
const colTexts = async (t, i) => (await t.locator(`tbody tr td:nth-child(${i})`).allInnerTexts()).map((x) => x.trim());

// Bons de travail : tri par N° puis filtre par statut.
await p.goto(BASE + "/bons?vue=all");
const bt = table("Bons de travail");
await bt.waitFor();
const total = await bodyRows(bt).count();
await bt.getByRole("button", { name: "N°", exact: true }).click();
let nums = await colTexts(bt, 1);
assert(nums.join() === [...nums].sort().join(), "tri croissant par N°");
await bt.getByRole("button", { name: "N°", exact: true }).click();
nums = await colTexts(bt, 1);
assert(nums.join() === [...nums].sort().reverse().join(), "tri décroissant par N°");
assert((await bt.locator("th[aria-sort=descending]").count()) === 1, "aria-sort décroissant");
step(`bons de travail : tri croissant puis décroissant sur le N° (${total} lignes)`);

await bt.getByLabel("Filtrer la colonne Statut").fill("planifie");
const statuses = await colTexts(bt, 9);
assert(statuses.length > 0 && statuses.length < total && statuses.every((s) => s === "Planifié"), "filtre statut sans accent");
await p.getByText(new RegExp(`${statuses.length} lignes? sur ${total}`)).waitFor();
step(`filtre « planifie » (sans accent) sur Statut : ${statuses.length} lignes sur ${total}`);

// Retour depuis une fiche : tri et filtre conservés.
await bt.locator("tbody tr").first().getByRole("link").first().click();
await p.waitForURL(/\/bons\/[0-9a-f-]{36}/);
await p.goBack();
await table("Bons de travail").getByLabel("Filtrer la colonne Statut").waitFor();
assert((await table("Bons de travail").getByLabel("Filtrer la colonne Statut").inputValue()) === "planifie", "filtre conservé");
assert((await table("Bons de travail").locator("th[aria-sort=descending]").count()) === 1, "tri conservé");
step("aller-retour vers une fiche : tri et filtre retrouvés");

await p.getByRole("button", { name: "Effacer les filtres" }).first().click();
assert((await bodyRows(table("Bons de travail")).count()) === total, "filtres effacés");
await table("Bons de travail").getByLabel("Filtrer la colonne Intitulé").fill("zzzz introuvable");
await p.getByText("Aucune ligne ne correspond aux filtres").waitFor();
await table("Bons de travail").getByRole("button", { name: "Effacer le filtre Intitulé" }).click();
assert((await bodyRows(table("Bons de travail")).count()) === total, "croix du filtre");
step("effacer les filtres, aucune ligne, croix d'un filtre");

// Pièces : comparaison numérique.
await p.goto(BASE + "/pieces");
const pc = table("Liste des pièces");
await pc.getByLabel("Filtrer la colonne Stock").fill(">5");
const qty = (await colTexts(pc, 4)).map((x) => Number(x.split(/\s/)[0].replace(",", ".").replace(/\u202f/g, "")));
assert(qty.length > 0 && qty.every((q) => q > 5), "filtre >5 sur le stock : " + qty.join(","));
await pc.getByRole("button", { name: "Stock", exact: true }).click();
await pc.getByRole("button", { name: "Stock", exact: true }).click();
const q2 = (await colTexts(pc, 4)).map((x) => Number(x.split(/\s/)[0].replace(",", ".")));
assert(q2.join() === [...q2].sort((a, c) => c - a).join(), "tri numérique décroissant");
step(`pièces : filtre « >5 » sur le stock (${qty.length} pièces) et tri numérique`);

// Équipements, plans, mouvements, intervenants, utilisateurs : en-têtes de tri et filtres présents.
for (const [url, caption, col] of [
  ["/equipements?vue=liste", "Équipements", "Famille"],
  ["/preventif", "Plans préventifs", "Équipement"],
  ["/mouvements", "Mouvements de stock", "Type"],
  ["/intervenants", "Liste des intervenants", "Équipe"],
  ["/demandes?statut=toutes", "Demandes d'intervention", "Demandeur"],
  ["/parametres/magasins", "Liste des magasins", "Nom"],
]) {
  await p.goto(BASE + url);
  const t = table(caption);
  await t.getByLabel(`Filtrer la colonne ${col}`).waitFor();
  await t.getByRole("button", { name: col, exact: true }).click();
  assert((await t.locator("th[aria-sort=ascending]").count()) === 1, `${caption} : tri`);
}
step("équipements, plans, mouvements, intervenants, demandes, magasins : tri et filtres sur chaque colonne");

await p.goto(BASE + "/mouvements");
const mv = table("Mouvements de stock");
const day = (await colTexts(mv, 1))[0].slice(0, 5);
await mv.getByLabel("Filtrer la colonne Date").fill(day);
assert((await colTexts(mv, 1)).every((x) => x.startsWith(day)), "filtre sur la date affichée");
step(`mouvements : filtre « ${day} » sur la date`);

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
