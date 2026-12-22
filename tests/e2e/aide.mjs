// Aide en ligne (données de démo requises : npm run db:seed).
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/aide.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const assert = (c, m) => { if (!c) throw new Error("Échec : " + m); };
const login = async (who, viewport = { width: 1440, height: 1000 }) => {
  const p = await (await b.newContext({ viewport, locale: "fr-FR" })).newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(BASE + "/login");
  await p.getByLabel("Identifiant").fill(who);
  await p.getByLabel("Mot de passe").fill("octopus");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
  return p;
};

const p = await login("cmartin");
await p.goto(BASE + "/bons");
await p.getByRole("cell").getByRole("link", { name: /^BT-/ }).first().click();
await p.waitForURL(/\/bons\/[0-9a-f-]{36}/);
await p.getByRole("button", { name: "Aide sur cet écran (F1)" }).click();
const panel = p.getByRole("dialog");
await panel.getByRole("heading", { name: "Fiche d'un bon de travail" }).waitFor();
await panel.getByRole("heading", { name: "Compte rendu et clôture" }).waitFor();
step("bouton « ? » sur la fiche BT : aide de l'écran dans un panneau");
await panel.getByRole("link", { name: "Statuts des demandes et des bons de travail" }).click();
await p.waitForURL(/\/aide\/cycle-bt$/);
await p.getByRole("heading", { name: "Statuts d'un bon de travail" }).waitFor();
assert((await p.getByRole("dialog").count()) === 0, "panneau fermé après navigation");
step("« Voir aussi » : ouvre la rubrique en pleine page");

await p.goto(BASE + "/planning");
await p.getByRole("heading", { name: "Planning" }).first().waitFor();
await p.keyboard.press("F1");
await p.getByRole("dialog").getByText("Glissez un BT sur un intervenant et un jour ; il passe « Planifié ».").waitFor();
await p.keyboard.press("Escape");
step("touche F1 sur le planning : aide du planning");

await p.goto(BASE + "/bons/nouveau");
await p.getByLabel(/Intitulé/).first().click();
await p.keyboard.type("?");
assert((await p.getByRole("dialog").count()) === 0, "« ? » tapé dans un champ n'ouvre pas l'aide");
step("« ? » tapé dans un champ de saisie reste du texte");

await p.goto(BASE + "/aide");
await p.getByRole("heading", { name: "Aide et guide d'utilisation" }).waitFor();
await p.getByRole("link", { name: "Comprendre Octopus" }).waitFor();
await p.getByPlaceholder(/Chercher dans l'aide/).fill("compteur remis");
await p.getByText(/1 rubrique trouvée/).waitFor();
await p.getByRole("link", { name: "Relevés de compteurs et de mesures" }).click();
await p.waitForURL(/\/aide\/releves$/);
await p.getByRole("link", { name: "Aller à l'écran" }).click();
await p.waitForURL(/\/releves$/);
step("sommaire : recherche sans accents, rubrique, puis « Aller à l'écran »");

const d = await login("pdurand", { width: 390, height: 844 });
await d.goto(BASE + "/aide");
await d.getByRole("link", { name: "Signaler un problème" }).waitFor();
assert((await d.getByRole("link", { name: "Tâches planifiées" }).count()) === 0, "demandeur : pas de rubriques d'administration");
assert((await d.getByText("Paramétrage et administration").count()) === 0, "demandeur : pas de bloc paramétrage");
await d.goto(BASE + "/aide/taches");
await d.getByText(/introuvable|404/i).first().waitFor();
await d.goto(BASE + "/demandes/nouvelle");
await d.getByRole("button", { name: "Aide sur cet écran (F1)" }).click();
await d.getByRole("dialog").getByRole("heading", { name: "Signaler un problème" }).waitFor();
step("demandeur (mobile) : sommaire limité à ses écrans, aide du formulaire de demande");

await b.close();
const real = errors.filter((e) => !/status of 404/.test(e));
console.log(real.length ? "ERREURS:\n" + real.join("\n") : "ERREURS: aucune");
process.exit(real.length ? 1 : 0);
