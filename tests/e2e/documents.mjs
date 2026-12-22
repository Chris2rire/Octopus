// Documents associés : équipements, plans préventifs, BT ; reprise des documents du plan sur le BT généré.
// Données de démo requises (npm run db:seed). Usage : BASE_URL=http://localhost:3000 node tests/e2e/documents.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = new URL("../../replica/clone-screens", import.meta.url).pathname;
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const ctx = (w = 1440, h = 1000) => b.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", timezoneId: "Europe/Paris" });
const login = async (who, w, h) => {
  const c = await ctx(w, h);
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/status of 404/.test(m.text()) && errors.push(`${who}: ${m.text()}`));
  await p.goto(BASE + "/login");
  await p.getByLabel("Identifiant").fill(who);
  await p.getByLabel("Mot de passe").fill("octopus");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
  return p;
};
const go = async (p, url) => { await p.goto(BASE + url); await p.waitForLoadState("networkidle"); };
const row = (p, t) => p.getByRole("row").filter({ hasText: t });

// Fichiers factices (aucune donnée réelle).
const pdf = (text) => {
  const body = `BT /F1 18 Tf 50 750 Td (${text}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
};
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAE/AH/1XcY3wAAAABJRU5ErkJggg==", "base64");
const file = (name, mimeType, buffer) => ({ name, mimeType, buffer });

const attach = async (p, files, title) => {
  await p.getByRole("button", { name: "Joindre" }).first().click();
  const d = p.getByRole("dialog");
  await d.locator('input[type="file"]').setInputFiles(files);
  if (title) await d.getByLabel("Titre").fill(title);
  await d.getByRole("button", { name: /^Joindre/ }).click();
  return d;
};

const p = await login("cmartin");

// 1. Équipement : onglet Documents
await go(p, "/equipements?vue=liste&q=CMP-001");
await p.getByRole("link", { name: /CMP-001/ }).first().click();
await p.waitForURL(/\/equipements\/[0-9a-f-]{36}/);
const eqUrl = p.url();
await p.getByRole("tab", { name: /Documents/ }).click();
await p.getByText("Aucun document").waitFor();
let d = await attach(p, [file("notice-compresseur.pdf", "application/pdf", pdf("Notice factice du compresseur"))], "Notice constructeur");
await d.waitFor({ state: "detached" });
await p.getByText("Document ajouté").first().waitFor();
await p.getByRole("tabpanel").getByText("Notice constructeur").waitFor();
await p.getByRole("tabpanel").getByText("notice-compresseur.pdf").waitFor();
// Refus : programme, doublon
d = await attach(p, [file("outil.exe", "application/octet-stream", Buffer.from("MZ factice"))]);
await d.getByText(/programmes et scripts ne peuvent pas être joints/).waitFor();
await d.locator('input[type="file"]').setInputFiles([file("copie.pdf", "application/pdf", pdf("Notice factice du compresseur"))]);
await d.getByRole("button", { name: /^Joindre/ }).click();
await d.getByText(/est déjà joint \(sous le nom « notice-compresseur\.pdf »\)/).waitFor();
await d.getByRole("button", { name: "Annuler" }).click();
await p.goto(eqUrl + "?onglet=documents");
await p.getByRole("tab", { name: /Documents/, selected: true }).waitFor();
step("équipement : onglet Documents, ajout avec titre ; programme et doublon refusés");

// Consultation : PDF affiché dans le navigateur, téléchargement à la demande
const href = await p.getByRole("link", { name: /Consulter Notice constructeur/ }).getAttribute("href");
let r = await p.request.get(BASE + href);
assert(r.ok() && r.headers()["content-type"] === "application/pdf", "PDF servi en application/pdf");
assert(/^inline/.test(r.headers()["content-disposition"]), "PDF affiché (inline)");
assert((await r.body()).subarray(0, 5).toString() === "%PDF-", "contenu intact");
r = await p.request.get(BASE + href + "?telecharger=1");
assert(/^attachment/.test(r.headers()["content-disposition"]), "téléchargement");
// (Chromium sans interface télécharge les PDF au lieu de les afficher : on vérifie le lien.)
assert((await p.getByRole("link", { name: /Consulter Notice constructeur/ }).getAttribute("target")) === "_blank", "nouvel onglet");
step("consultation : PDF ouvert dans un nouvel onglet, téléchargement possible");

// 2. Plan préventif en brouillon, avec documents, puis activation : BT créé avec les documents du plan
await go(p, "/preventif/nouveau");
await p.getByLabel(/Nom du plan/).fill("Contrôle annuel des soupapes");
await p.getByRole("combobox", { name: /Équipement/ }).fill("CMP-001");
await p.getByRole("option", { name: /CMP-001/ }).click();
await p.getByLabel("Nombre").fill("1");
await p.getByLabel("Unité").selectOption("year");
await p.getByLabel("Jours d'avance").fill("0");
await p.getByText("Plan actif (les bons de travail seront créés automatiquement)").click();
await p.getByRole("button", { name: "Créer le plan" }).click();
await p.waitForURL(/\/preventif\/[0-9a-f-]{36}/);
const planUrl = p.url().split("?")[0];
d = await attach(p, [
  file("mode-operatoire-soupapes.pdf", "application/pdf", pdf("Mode operatoire factice")),
  file("repere-soupape.png", "image/png", png),
  file("check-list.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.from("PK factice")),
]);
await d.waitFor({ state: "detached" });
await p.getByText("3 documents ajoutés").first().waitFor();
await p.getByText("Documents (3)").waitFor();
await row(p, "check-list.docx").getByRole("link", { name: /Ouvrir check-list/ }).waitFor();
await p.getByRole("button", { name: "Activer" }).click();
const toast = p.getByText(/Bon de travail créé : BT-\d+/).first();
await toast.waitFor();
const wo = /BT-\d+/.exec(await toast.innerText())[0];
step(`plan préventif : 3 documents joints, ${wo} créé à l'activation`);

await go(p, "/bons?q=" + wo);
await p.getByRole("link", { name: wo }).first().click();
await p.waitForURL(/\/bons\/[0-9a-f-]{36}/);
const woUrl = p.url();
await p.getByText(/Documents \(4\)/).waitFor();
for (const n of ["mode-operatoire-soupapes.pdf", "repere-soupape.png", "check-list.docx"]) {
  await row(p, n).getByText("Plan préventif").waitFor();
}
await row(p, "Notice constructeur").getByText("Équipement").waitFor();
// Filtre dans l'en-tête de colonne
await p.getByRole("combobox", { name: "Filtrer la colonne Provenance" }).selectOption({ label: "Équipement (1)" });
await p.getByText(/ligne sur 4/).first().waitFor();
assert((await p.locator("tbody tr").filter({ hasText: "Plan préventif" }).count()) === 0, "filtre appliqué");
await p.getByRole("button", { name: "Effacer les filtres" }).click();
r = await p.request.get(BASE + (await row(p, "repere-soupape.png").getByRole("link", { name: /Consulter/ }).getAttribute("href")));
assert(r.headers()["content-type"] === "image/png" && /sandbox/.test(r.headers()["content-security-policy"] ?? ""), "image affichée, protégée");
await p.screenshot({ path: `${OUT}/S11-documents.png`, fullPage: true });
step("BT préventif : documents du plan repris (provenance « Plan préventif ») + ceux de l'équipement ; filtre par colonne");

// Retirer un document du plan : le BT existant le garde
await p.goto(planUrl);
await row(p, "repere-soupape.png").getByRole("button", { name: /Retirer/ }).click();
await p.getByRole("dialog").getByText("Les bons déjà créés le gardent.").waitFor();
await p.getByRole("dialog").getByRole("button", { name: "Retirer" }).click();
await p.getByText("Documents (2)").waitFor();
await p.goto(woUrl);
await row(p, "repere-soupape.png").waitFor();
r = await p.request.get(BASE + (await row(p, "repere-soupape.png").getByRole("link", { name: /Consulter/ }).getAttribute("href")));
assert(r.ok(), "le fichier reste disponible pour le BT");
step("retrait sur le plan : le BT déjà créé garde le document");

// 3. Technicien : joint une photo, ne retire que la sienne
const t = await login("kbenali");
await t.goto(woUrl);
d = await attach(t, [file("photo-intervention.png", "image/png", Buffer.concat([png, Buffer.from("photo")]))], "Photo après remontage");
await d.waitFor({ state: "detached" });
await row(t, "Photo après remontage").getByText("Bon de travail").waitFor();
assert((await row(t, "mode-operatoire-soupapes.pdf").getByRole("button", { name: /Retirer/ }).count()) === 0, "pas de retrait d'un document du plan");
assert((await row(t, "Notice constructeur").getByRole("button", { name: /Retirer/ }).count()) === 0, "pas de retrait d'un document de l'équipement");
await row(t, "Photo après remontage").getByRole("button", { name: /Retirer/ }).click();
await t.getByRole("dialog").getByRole("button", { name: "Retirer" }).click();
await t.getByText("Document retiré").first().waitFor();
await t.getByText("Document joint").first().waitFor();   // journal
await t.getByText("Document retiré").nth(1).waitFor();
step("technicien : joint et retire sa photo, ne touche pas aux documents du plan ni de l'équipement ; journal du BT");

// BT clôturé : consultation seulement
await t.goto(BASE + "/bons?vue=closed");
await t.getByRole("row").filter({ hasText: "Fuite d'huile au joint d'arbre" }).getByRole("link", { name: /^BT-/ }).first().click();
await t.getByText(/Bon de travail clôturé le/).waitFor();
assert((await t.getByRole("button", { name: "Joindre" }).count()) === 0, "pas d'ajout sur un BT clôturé");
step("BT clôturé : pas d'ajout de document");

// 4. Demandeur : pas d'accès aux documents
const dm = await login("pdurand");
r = await dm.request.get(BASE + href);
assert(r.status() === 404, "demandeur : document inaccessible");
step("droits : le demandeur n'accède pas aux documents");

// 5. Mobile
const m = await login("cmartin", 390, 844);
for (const url of [woUrl, planUrl, eqUrl + "?onglet=documents"]) {
  await m.goto(url); await m.waitForLoadState("networkidle");
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(over <= 1, `${url} : pas de débordement horizontal (${over}px)`);
}
step("390 px : BT, plan et équipement sans débordement");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
