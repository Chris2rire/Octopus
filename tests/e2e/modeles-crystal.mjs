// Modèles Crystal Reports conservés dans Octopus (données de démo requises : npm run db:seed).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/modeles-crystal.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
// Faux .rpt : la signature d'un fichier composé Microsoft suivie de zéros (aucun vrai état dans le dépôt).
const rpt = (name, fill) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(4096, fill)]) });
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR", acceptDownloads: true });
const p = await c.newPage();
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await p.goto(BASE + "/login");
await p.getByLabel("Identifiant").fill("admin");
await p.getByLabel("Mot de passe").fill("octopus");
await p.getByRole("button", { name: "Se connecter" }).click();
await p.waitForURL((u) => !u.pathname.startsWith("/login"));

await p.goto(BASE + "/parametres?onglet=editions");
await p.getByText("Aucun modèle pour le moment.").waitFor();
await p.getByRole("button", { name: "Ajouter un modèle" }).click();
const dlg = p.getByRole("dialog");
await dlg.getByLabel("Nom du modèle").fill("Fiche BT");
await dlg.getByLabel("Édition d'Octopus correspondante").selectOption("fiche-bt");
await dlg.locator('input[name="file"]').setInputFiles({ name: "Fich_BT.rpt", mimeType: "application/octet-stream", buffer: Buffer.from("pas un etat crystal") });
await dlg.getByRole("button", { name: "Ajouter le modèle" }).click();
await dlg.getByText("Ce fichier n'est pas un état Crystal Reports (.rpt).").waitFor();
await dlg.locator('input[name="file"]').setInputFiles(rpt("Fich_BT.rpt", 1));
await dlg.getByLabel("Commentaire de version").fill("Repris de MicroMaint");
await dlg.getByRole("button", { name: "Ajouter le modèle" }).click();
await p.getByText("Modèle ajouté").first().waitFor();
await p.getByText(/Fich_BT\.rpt · v1/).waitFor();
step("ajout : faux fichier refusé, modèle « Fiche BT » enregistré et lié à la fiche BT");

const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Télécharger" }).first().click()]);
assert(dl.suggestedFilename() === "Fich_BT.rpt", "téléchargement du .rpt");
step("téléchargement du fichier d'origine");

await p.getByRole("button", { name: "Déposer une nouvelle version de Fiche BT" }).click();
await p.getByRole("dialog").locator('input[name="file"]').setInputFiles(rpt("Fich_BT_v2.rpt", 2));
await p.getByRole("dialog").getByLabel("Ce qui a changé").fill("Ajout du logo");
await p.getByRole("dialog").getByRole("button", { name: "Enregistrer la version 2" }).click();
await p.getByText("Nouvelle version enregistrée").first().waitFor();
await p.getByText(/Fich_BT_v2\.rpt · v2/).waitFor();
await p.getByRole("button", { name: "Historique des versions de Fiche BT" }).click();
await p.getByRole("dialog").getByText("Repris de MicroMaint").waitFor();
await p.getByRole("dialog").getByText("Ajout du logo").waitFor();
await p.keyboard.press("Escape");
step("nouvelle version : v2 en tête, v1 gardée dans l'historique");

// Une seule fiche BT par modèle.
await p.getByRole("button", { name: "Ajouter un modèle" }).click();
await p.getByRole("dialog").getByLabel("Nom du modèle").fill("Autre fiche");
await p.getByRole("dialog").getByLabel("Édition d'Octopus correspondante").selectOption("fiche-bt");
await p.getByRole("dialog").locator('input[name="file"]').setInputFiles(rpt("Autre.rpt", 3));
await p.getByRole("dialog").getByRole("button", { name: "Ajouter le modèle" }).click();
await p.getByRole("dialog").getByText(/déjà liée au modèle « Fiche BT »/).waitFor();
await p.keyboard.press("Escape");
step("une édition ne peut être liée qu'à un seul modèle");

await p.goto(BASE + "/bons");
await p.getByRole("cell").getByRole("link", { name: /^BT-/ }).first().click();
await p.waitForURL(/\/bons\/[0-9a-f-]{36}/);
const id = p.url().split("/bons/")[1].split("?")[0];
await p.goto(BASE + "/fiche-bt/" + id);
await p.getByText("Modèle : Fich_BT_v2.rpt (v2)").waitFor();
step("fiche BT : nom du modèle et version en pied de page");

// Un technicien n'a pas accès aux modèles.
const t = await (await b.newContext({ locale: "fr-FR" })).newPage();
await t.goto(BASE + "/login");
await t.getByLabel("Identifiant").fill("kbenali");
await t.getByLabel("Mot de passe").fill("octopus");
await t.getByRole("button", { name: "Se connecter" }).click();
await t.waitForURL((u) => !u.pathname.startsWith("/login"));
const href = await (async () => { await p.goto(BASE + "/parametres?onglet=editions"); return p.getByRole("link", { name: "Télécharger" }).first().getAttribute("href"); })();
const r = await t.request.get(BASE + href);
assert(r.status() === 403, "téléchargement refusé à un technicien");
step("téléchargement réservé au paramétrage");

await p.getByRole("button", { name: "Supprimer Fiche BT" }).click();
await p.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
await p.getByText("Modèle supprimé").first().waitFor();
await p.getByText("Aucun modèle pour le moment.").waitFor();
await p.goto(BASE + "/fiche-bt/" + id);
assert((await p.getByText(/Modèle :/).count()) === 0, "plus de modèle en pied de page");
step("suppression : le pied de page n'affiche plus de modèle");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
