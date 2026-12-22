// Test de bout en bout du stock (un seul stock par site, sans magasins) : pièces (S18, S19), mouvements (S20), pièces sur un BT (F06).
// Données de démo requises (npm run db:seed). Usage : BASE_URL=http://localhost:3000 node tests/e2e/stock.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = new URL("../../replica/clone-screens", import.meta.url).pathname;
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const ctx = (w = 1440, h = 900) => b.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", timezoneId: "Europe/Paris" });
const watch = (p, tag) => {
  p.on("console", (m) => m.type() === "error" && errors.push(`${tag}: ${m.text()}`));
  p.on("pageerror", (e) => errors.push(`${tag}: ${e.message}`));
};
const go = async (p, url) => { await p.goto(url); await p.waitForLoadState("networkidle"); await p.waitForTimeout(300); };
async function login(p, user) {
  await go(p, BASE + "/login");
  await p.getByLabel("Identifiant").fill(user);
  await p.getByLabel("Mot de passe").fill("octopus");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const assert = (c, msg) => { if (!c) throw new Error("Échec : " + msg); };
const toast = (p, t) => p.getByText(t).first().waitFor();
const row = (p, text) => p.getByRole("row").filter({ hasText: text });
async function choosePart(dlg, p, ref) {
  const combo = dlg.getByRole("combobox", { name: /^Pièce/ });
  if (!(await combo.count())) await dlg.getByRole("button", { name: /cliquer pour changer/ }).click();
  await combo.fill(ref);
  await p.getByRole("option", { name: new RegExp(ref) }).first().click();
}

// ---------- Magasinier ----------
const c = await ctx(); const p = await c.newPage(); watch(p, "stock");
await login(p, "lfaure");
await go(p, BASE + "/articles"); // ancien lien : redirigé vers /pieces
await p.waitForURL(/\/pieces$/);
await row(p, "ROU-6205-2RS").waitFor();
const navCount = async () => (await p.getByRole("link", { name: /^Pièces \d+ pièce/ }).first().innerText()).replace(/\D/g, "");
assert((await navCount()) === "2", "le menu Pièces affiche 2 alertes");
await p.getByRole("link", { name: "Sous le seuil", exact: true }).click();
await p.waitForURL(/alerte=seuil/);
await p.getByText("2 pièces référencées").waitFor();
await row(p, "CONT-LC1D18").getByText("Rupture").waitFor();
await row(p, "COUR-SPZ-1250").getByText("Sous le seuil").waitFor();
await go(p, BASE + "/pieces");
await p.screenshot({ path: `${OUT}/S18.png`, fullPage: true });
step("liste des pièces (ancien lien /articles redirigé), alertes de seuil et de rupture, compteur dans le menu");

// Plus de magasins : l'ancienne adresse ramène à la liste des pièces.
assert((await p.getByRole("link", { name: "Magasins", exact: true }).count()) === 0, "pas de bouton Magasins");
await go(p, BASE + "/parametres/magasins");
await p.waitForURL(/\/pieces$/);
step("plus de magasins : bouton retiré, ancienne adresse redirigée");

// Nouvelle pièce avec stock initial
await go(p, BASE + "/pieces/nouveau");
await p.getByLabel(/^Référence/).fill("ROU-6205-2RS");
await p.getByLabel(/^Désignation/).fill("Doublon");
await p.getByRole("button", { name: "Créer la pièce" }).click();
await p.getByText("Cette référence existe déjà.").waitFor();
await p.getByLabel(/^Référence/).fill("COUR-SPZ-1400");
await p.getByLabel(/^Désignation/).fill("Courroie trapézoïdale SPZ 1400");
assert((await p.getByLabel(/^Magasin/).count()) === 0, "pas de choix de magasin");
await p.getByLabel(/^Emplacement/).fill("B-03-02");
await p.getByLabel(/^Quantité en stock/).fill("5");
await p.getByLabel(/^Prix unitaire/).fill("21,50");
await p.getByLabel(/^Seuil minimum/).fill("2");
await p.getByRole("button", { name: "Créer la pièce" }).click();
await p.waitForURL(/\/pieces\/[0-9a-f-]{36}$/);
await p.getByText("21,50 €").first().waitFor();
await p.getByText("B-03-02").first().waitFor();
await p.getByText("5 u").first().waitFor();
step("création d'une pièce avec stock initial ; référence en double refusée");

// Pièce sans stock ni seuil : « Stock vide », jamais « En stock ».
await go(p, BASE + "/pieces/nouveau");
await p.getByLabel(/^Référence/).fill("VIS-M8-30");
await p.getByLabel(/^Désignation/).fill("Vis H M8 x 30");
await p.getByRole("button", { name: "Créer la pièce" }).click();
await p.waitForURL(/\/pieces\/[0-9a-f-]{36}$/);
await p.getByText("Stock vide").first().waitFor();
await go(p, BASE + "/pieces?alerte=vide");
await row(p, "VIS-M8-30").getByText("Stock vide").waitFor();
await row(p, "CONT-LC1D18").getByText("Rupture").waitFor();
assert((await row(p, "VIS-M8-30").getByText("En stock").count()) === 0, "pas « En stock » à zéro");
step("pièce à zéro sans seuil : « Stock vide », filtre « Stock à zéro »");

// Entrée sur la pièce en rupture : CMUP et fin d'alerte
await go(p, BASE + "/pieces?q=CONT-LC1D18");
await p.getByRole("link", { name: "CONT-LC1D18" }).click();
await p.waitForURL(/\/pieces\/[0-9a-f-]{36}$/);
await p.getByRole("button", { name: "Mouvement" }).click();
let dlg = p.getByRole("dialog");
await dlg.getByRole("radio", { name: /Entrée/ }).click();
await dlg.getByLabel(/^Quantité/).fill("3");
await dlg.getByLabel(/^Prix unitaire/).fill("70");
await dlg.getByLabel(/^Commentaire/).fill("BL 2026-1187");
await dlg.getByRole("button", { name: "Enregistrer l'entrée" }).click();
await toast(p, "Entrée enregistrée : CONT-LC1D18");
await dlg.waitFor({ state: "detached" });
await p.reload(); await p.waitForLoadState("networkidle");
await p.getByRole("definition").filter({ hasText: "3 u" }).first().waitFor();
await p.getByText("70,00 €").first().waitFor(); // 0 u à 64 € + 3 u à 70 € : CMUP 70 €
assert((await navCount()) === "1", "plus qu'une alerte dans le menu (le stock vide sans seuil n'est pas une alerte)");
step("entrée : stock, coût moyen pondéré et alertes mis à jour");

// Sortie trop grande, correction sans motif, transfert
await p.getByRole("button", { name: "Mouvement" }).click();
dlg = p.getByRole("dialog");
await dlg.getByLabel(/^Quantité/).fill("10");
await dlg.getByRole("button", { name: "Enregistrer la sortie" }).click();
await dlg.getByText(/Stock insuffisant : 3 u disponible/).waitFor();
await dlg.getByRole("radio", { name: /Correction/ }).click();
await dlg.getByLabel(/^Stock compté/).fill("2");
await dlg.getByRole("button", { name: "Enregistrer la correction" }).click();
await dlg.getByText("Indiquez la raison de la correction.").waitFor();
await dlg.getByLabel(/^Commentaire/).fill("Une pièce cassée au déballage");
await dlg.getByRole("button", { name: "Enregistrer la correction" }).click();
await toast(p, "Stock corrigé");
await dlg.waitFor({ state: "detached" });
await p.getByRole("button", { name: "Mouvement" }).click();
dlg = p.getByRole("dialog");
assert((await dlg.getByRole("radio", { name: /Transfert/ }).count()) === 0, "plus de transfert");
assert((await dlg.getByLabel(/^Magasin|^Site/).count()) === 0, "un seul site : pas de choix de stock");
await dlg.getByRole("button", { name: "Annuler" }).click();
await p.reload(); await p.waitForLoadState("networkidle");
await p.getByRole("definition").filter({ hasText: "2 u" }).first().waitFor();
await p.screenshot({ path: `${OUT}/S19.png`, fullPage: true });
step("sortie refusée si stock insuffisant, correction avec motif obligatoire ; ni transfert ni choix de magasin");

// Réglages du stock (seuil, emplacement)
await p.getByRole("button", { name: "Régler" }).click();
dlg = p.getByRole("dialog");
await dlg.getByLabel(/^Seuil minimum/).fill("1");
await dlg.getByLabel(/^Emplacement/).fill("Armoire 3");
await dlg.getByRole("button", { name: "Enregistrer" }).click();
await toast(p, "Réglages du stock enregistrés");
await p.getByRole("definition").filter({ hasText: "Armoire 3" }).waitFor();
step("réglage du seuil et de l'emplacement");

// Journal des mouvements
await go(p, BASE + "/mouvements");
await p.getByRole("link", { name: "Corrections", exact: true }).click();
await p.waitForURL(/type=correction/);
await row(p, "Une pièce cassée au déballage").waitFor();
await p.screenshot({ path: `${OUT}/S20.png`, fullPage: true });
step("journal des mouvements filtré par type");
await c.close();

// ---------- Technicien sur un BT ----------
{
  const c2 = await ctx(); const t = await c2.newPage(); watch(t, "BT");
  await login(t, "kbenali");
  await go(t, BASE + "/bons");
  await t.getByRole("row").filter({ hasText: "Fuite au joint de la pompe" }).getByRole("link").first().click();
  await t.waitForURL(/\/bons\/[0-9a-f-]{36}/);
  const panel = t.locator("section, div").filter({ has: t.getByRole("heading", { name: "Pièces", exact: true }) }).last();
  await panel.getByText("JOINT-SPI-40").waitFor();
  await panel.getByText("Pièces prévues pour cette intervention").waitFor();
  await panel.getByRole("button", { name: "Consommer ROU-6205-2RS" }).click();
  let d = t.getByRole("dialog");
  await d.getByLabel(/^Quantité/).fill("2");
  await d.getByRole("button", { name: "Enregistrer la consommation" }).click();
  await toast(t, "Pièce consommée : ROU-6205-2RS");
  await t.getByText("Stock : 12 u.").first().waitFor(); // 14 en stock, 2 consommés
  await d.waitFor({ state: "detached" });
  await t.getByRole("row").filter({ hasText: "ROU-6205-2RS" }).getByText("2 u").waitFor();
  await t.getByText("25,20 €").waitFor(); // 2 joints à 4,20 + 2 roulements à 8,40
  await panel.getByRole("button", { name: "Remettre en stock" }).click();
  d = t.getByRole("dialog");
  await choosePart(d, t, "ROU-6205-2RS");
  await d.getByLabel(/^Quantité/).fill("5");
  await d.getByRole("button", { name: "Remettre en stock" }).click();
  await d.getByText(/Seulement 2 u de cette pièce ont été consommés/).waitFor();
  await d.getByLabel(/^Quantité/).fill("1");
  await d.getByRole("button", { name: "Remettre en stock" }).click();
  await toast(t, "Pièce remise en stock");
  await t.getByText("Stock : 13 u.").first().waitFor();
  await d.waitFor({ state: "detached" });
  await t.getByText("Sorti du stock : 2 · remis en stock : 1").waitFor();
  await t.getByText("16,80 €").waitFor();
  await t.screenshot({ path: `${OUT}/S11-pieces.png`, fullPage: true });
  step("BT : consommation d'une pièce habituelle (déstockée), remise en stock limitée au consommé, coût des pièces à jour");

  await go(t, BASE + "/pieces");
  assert((await t.getByRole("link", { name: "Nouvelle pièce" }).count()) === 0, "pas de création de pièce pour un technicien");
  await t.getByRole("button", { name: "Mouvement" }).click();
  d = t.getByRole("dialog");
  const kinds = await d.getByRole("radio").allInnerTexts();
  assert(kinds.join(",") === "Sortie,Retour", `technicien : sortie et retour seulement (${kinds})`);
  await d.getByRole("button", { name: "Annuler" }).click();
  step("droits : le technicien ne fait que des sorties et des retours");
  await c2.close();
}

// ---------- Fiche équipement, mobile, droits ----------
{
  const c3 = await ctx(); const a = await c3.newPage(); watch(a, "admin");
  await login(a, "admin");
  await go(a, BASE + "/equipements?vue=liste&q=PMP-012");
  await a.getByRole("link", { name: /PMP-012/ }).first().click();
  await a.getByRole("tab", { name: /Pièces/ }).click();
  await a.getByRole("tabpanel").getByText("JOINT-SPI-40").waitFor();
  step("fiche équipement : onglet Pièces");
  await c3.close();

  const c4 = await ctx(390, 844); const m = await c4.newPage(); watch(m, "390");
  await login(m, "lfaure");
  for (const url of ["/pieces", "/mouvements"]) {
    await go(m, BASE + url);
    const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(over <= 1, `${url} : pas de débordement horizontal (${over}px)`);
  }
  await go(m, BASE + "/pieces");
  await m.getByRole("link", { name: /ROU-6205-2RS/ }).last().click();
  await m.waitForURL(/\/pieces\/[0-9a-f-]{36}$/);
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(over <= 1, `fiche pièce : pas de débordement horizontal (${over}px)`);
  await m.screenshot({ path: `${OUT}/S19-390.png`, fullPage: true });
  step("390 px : liste, fiche et mouvements sans débordement");
  await c4.close();

  const c5 = await ctx(); const d = await c5.newPage(); watch(d, "demandeur");
  await login(d, "pdurand"); await d.goto(BASE + "/pieces");
  await d.waitForURL(/acces-refuse/);
  step("droits : le demandeur n'a pas accès au stock");
  await c5.close();
}

await b.close();
const real = errors.filter((e) => !e.includes("acces-refuse") && !e.includes("403"));
console.log(real.length ? "ERREURS:\n" + real.join("\n") : "ERREURS: aucune");
process.exit(real.length ? 1 : 0);
