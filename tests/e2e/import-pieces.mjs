// Import des pièces et de leur stock (données de démo requises : npm run db:seed).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/import-pieces.mjs
import { chromium } from "playwright";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const dir = mkdtempSync(join(tmpdir(), "octopus-pieces-"));
const csv = (name, lines) => { const f = join(dir, name); writeFileSync(f, "\uFEFF" + lines.join("\r\n") + "\r\n", "utf8"); return f; };
const head = "Code pièce;Désignation;Famille;Unité;Gérée en stock;Seuil de réapprovisionnement;Quantité dispo;Quantité réelle;PUMP;Magasin";
const good = csv("pieces.csv", [head,
  "TST001;COUTEAU TEST;AQUARIUS;UNITE;X;2,00;6,00;6,00;12,50;MAG",
  "TST002;TEFLON TEST;DIVERS;ROULEAU;X;0,00;2,00;2,00;0,00;MAG",
  "TST003;CODEUR TEST;AQUARIUS;;X;1,00;0,00;0,00;;MAG",
  "TST004;NON STOCKEE;DIVERS;UNITE;;0;0;0;;",
  "TST001;DOUBLON;AQUARIUS;UNITE;X;1;1;1;;MAG",
  "TST005;MAUVAIS MAGASIN;DIVERS;UNITE;X;1;1;1;;ZZZ",
  "TST006;QUANTITE NEGATIVE;DIVERS;UNITE;X;1;-3;-3;;MAG",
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
await p.getByLabel("Identifiant").fill("lfaure");
await p.getByLabel("Mot de passe").fill("octopus");
await p.getByRole("button", { name: "Se connecter" }).click();
await p.waitForURL((u) => !u.pathname.startsWith("/login"));

await p.goto(BASE + "/pieces");
await p.getByRole("link", { name: "Importer" }).click();
await p.waitForURL(/type=pieces/);
const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Télécharger le modèle" }).click()]);
assert(/pieces\.xlsx$/.test(dl.suggestedFilename()), "modèle Excel des pièces");
step("bouton Importer depuis Pièces, modèle Excel téléchargé");

await p.setInputFiles('input[type="file"]', good);
await p.getByRole("button", { name: "Vérifier le fichier" }).click();
await p.getByText("7 ligne(s) lue(s)").waitFor();
const row = (t) => p.getByRole("row").filter({ hasText: t });
await row("TST001 — DOUBLON").getByText(/Référence en double dans le fichier/).waitFor();
await row("TST006").getByText(/illisible ou négatif/).waitFor();
await p.getByText("5 à créer").waitFor();
await p.getByText(/Magasin/).first().waitFor(); // colonne MicroMaint « Magasin » ignorée : un seul stock
step("vérification : doublon et quantité négative signalés ; colonnes MicroMaint reconnues, colonne Magasin ignorée");

await p.getByRole("button", { name: /^Importer 5 ligne/ }).click();
await p.getByText("Import terminé : 5 pièce(s) créée(s)").waitFor();
await p.goto(BASE + "/pieces?q=TST");
await p.waitForLoadState("networkidle");
await row("TST001").getByText("6 u").waitFor();
await row("TST002").getByText("2 rouleau").waitFor();
await row("TST003").getByText("Rupture").waitFor();
await row("TST004").getByText("Non stocké").waitFor();
await row("TST001").getByText("12,50 €").waitFor();
step("import : stock, unités (UNITE → u, ROULEAU → rouleau), PUMP, rupture et pièce non stockée");

await p.goto(BASE + "/mouvements?q=TST001");
await p.getByRole("row").filter({ hasText: "Reprise de stock (import)" }).first().waitFor();
step("reprise de stock tracée dans le journal");

await b.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "ERREURS: aucune");
process.exit(errors.length ? 1 : 0);
