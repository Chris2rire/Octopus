// Fiche BT imprimable (données de démo requises : npm run db:seed).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/fiche-bt.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" });
const p = await c.newPage();
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && !/status of 404/.test(m.text()) && errors.push(m.text()));
await p.goto(BASE + "/login");
await p.getByLabel("Identifiant").fill("jroux");
await p.getByLabel("Mot de passe").fill("octopus");
await p.getByRole("button", { name: "Se connecter" }).click();
await p.waitForURL((u) => !u.pathname.startsWith("/login"));

await p.goto(BASE + "/bons?q=Graissage mensuel");
await p.getByRole("row").filter({ hasText: "Graissage mensuel des paliers" }).getByRole("link", { name: /^BT-/ }).first().click();
await p.waitForURL(/\/bons\/[0-9a-f-]{36}/);
const [sheet] = await Promise.all([c.waitForEvent("page"), p.getByRole("link", { name: "Imprimer le BT" }).click()]);
sheet.on("pageerror", (e) => errors.push(e.message));
await sheet.waitForLoadState("networkidle");
assert(/\/fiche-bt\//.test(sheet.url()), "la fiche s'ouvre dans un nouvel onglet");
await sheet.getByRole("heading", { name: "Graissage mensuel des paliers" }).waitFor();
await sheet.getByText("CNV-101 — Convoyeur").first().waitFor();
await sheet.getByText("1. Consigner le convoyeur").waitFor();
await sheet.getByText("Ligne propre").waitFor();
await sheet.getByText("Plan préventif").waitFor();
await sheet.getByRole("button", { name: "Imprimer" }).waitFor();
step("bouton « Imprimer le BT » : nouvel onglet avec équipement, opérations, contrôles de fin et bouton Imprimer");

await sheet.emulateMedia({ media: "print" });
assert(!(await sheet.getByRole("button", { name: "Imprimer" }).isVisible()), "barre d'outils masquée à l'impression");
const pdf = await sheet.pdf({ format: "A4", preferCSSPageSize: true });
assert(pdf.length > 10000, "PDF généré");
step("impression : barre masquée, PDF A4 généré");

// Logo des éditions : un administrateur le dépose dans Paramétrage > Éditions.
{
  // Petite image PNG fabriquée ici (40 × 16, gris) : aucun vrai logo dans le dépôt.
  const crc = (buf) => { let c, k = -1; for (const b of buf) { c = (k ^ b) & 0xff; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; k = (k >>> 8) ^ c; } return (k ^ -1) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const { deflateSync } = await import("node:zlib");
  const W = 40, H = 16, ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 0;
  const raw = Buffer.alloc((W + 1) * H, 0x60); for (let y = 0; y < H; y++) raw[y * (W + 1)] = 0;
  const LOGO = { name: "logo-test.png", mimeType: "image/png", buffer: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]) };
  const a = await (await b.newContext({ locale: "fr-FR" })).newPage();
  a.on("pageerror", (e) => errors.push(e.message));
  await a.goto(BASE + "/login");
  await a.getByLabel("Identifiant").fill("admin");
  await a.getByLabel("Mot de passe").fill("octopus");
  await a.getByRole("button", { name: "Se connecter" }).click();
  await a.waitForURL((u) => !u.pathname.startsWith("/login"));
  await a.goto(BASE + "/parametres?onglet=editions");
  await a.setInputFiles("#print-logo", { name: "faux.png", mimeType: "image/png", buffer: Buffer.from("pas une image") });
  await a.getByText(/Format non reconnu/).waitFor();
  await a.setInputFiles("#print-logo", LOGO);
  await a.getByText("Logo enregistré").first().waitFor();
  await a.getByRole("img", { name: /Logo des éditions/ }).waitFor();
  step("Paramétrage > Éditions : faux fichier refusé, logo enregistré et prévisualisé");
  await sheet.reload();
  await sheet.waitForLoadState("networkidle");
  const ok = await sheet.getByRole("img", { name: "Logo de l'entreprise" }).evaluate((img) => img.complete && img.naturalWidth > 0);
  assert(ok, "logo de l'entreprise affiché sur la fiche");
  step("fiche BT : logo de l'entreprise en haut à gauche");
  await a.getByRole("button", { name: "Retirer" }).click();
  await a.getByText("Logo retiré").first().waitFor();
  await sheet.reload();
  assert((await sheet.getByRole("img", { name: "Logo de l'entreprise" }).count()) === 0, "logo retiré");
  step("logo retiré : retour au logo Octopus");
}

await p.goto(BASE + "/fiche-bt/00000000-0000-0000-0000-000000000000");
await p.getByText(/introuvable|n'existe pas|404/i).first().waitFor();
step("bon inexistant : page introuvable");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
