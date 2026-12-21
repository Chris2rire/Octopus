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
const [sheet] = await Promise.all([c.waitForEvent("page"), p.getByRole("link", { name: "Imprimer la fiche" }).click()]);
sheet.on("pageerror", (e) => errors.push(e.message));
await sheet.waitForLoadState("networkidle");
assert(/\/fiche-bt\//.test(sheet.url()), "la fiche s'ouvre dans un nouvel onglet");
await sheet.getByRole("heading", { name: "Graissage mensuel des paliers" }).waitFor();
await sheet.getByText("CNV-101 — Convoyeur").first().waitFor();
await sheet.getByText("1. Consigner le convoyeur").waitFor();
await sheet.getByText("Ligne propre").waitFor();
await sheet.getByText("Plan préventif").waitFor();
await sheet.getByRole("button", { name: "Imprimer" }).waitFor();
step("bouton « Imprimer la fiche » : nouvel onglet avec équipement, opérations, contrôles de fin et bouton Imprimer");

await sheet.emulateMedia({ media: "print" });
assert(!(await sheet.getByRole("button", { name: "Imprimer" }).isVisible()), "barre d'outils masquée à l'impression");
const pdf = await sheet.pdf({ format: "A4", preferCSSPageSize: true });
assert(pdf.length > 10000, "PDF généré");
step("impression : barre masquée, PDF A4 généré");

await p.goto(BASE + "/fiche-bt/00000000-0000-0000-0000-000000000000");
await p.getByText(/introuvable|n'existe pas|404/i).first().waitFor();
step("bon inexistant : page introuvable");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
