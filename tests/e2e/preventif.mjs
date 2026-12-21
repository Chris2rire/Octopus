// Test de bout en bout du préventif : plans (S13, S14), gammes (S15), relevés (S16), génération des BT, opérations à cocher.
// Données de démo requises (npm run db:seed). Usage : BASE_URL=http://localhost:3000 node tests/e2e/preventif.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = new URL("../../replica/clone-screens", import.meta.url).pathname;
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const ctx = (w = 1440, h = 950) => b.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", timezoneId: "Europe/Paris" });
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
const row = (p, t) => p.getByRole("row").filter({ hasText: t });
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const plus = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x; };
const frDay = (x) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(x);

const c = await ctx(); const p = await c.newPage(); watch(p, "préventif");
await login(p, "cmartin");

// 1. Liste
await go(p, BASE + "/preventif");
for (const n of ["Graissage mensuel des paliers", "Entretien compresseur 500 h", "Surveillance de la température du palier", "Vidange semestrielle du réducteur", "Vérification électrique annuelle"]) {
  await row(p, n).waitFor();
}
await row(p, "Entretien compresseur 500 h").getByText("reste 70 h (relevé 12 230)").waitFor();
await row(p, "Graissage mensuel des paliers").getByText(/en retard de 1 j/).waitFor();
await p.getByRole("link", { name: /^En retard/ }).click();
await p.waitForURL(/retard=1/);
assert((await p.locator("tbody tr").count()) === 1, "un seul plan en retard");
await go(p, BASE + "/preventif");
await p.screenshot({ path: `${OUT}/S13.png`, fullPage: true });
step("liste des plans : échéances, compteur, retard, filtre");

// 2. Création d'un plan calendaire dû aujourd'hui : BT créé tout de suite
await p.getByRole("link", { name: "Nouveau plan" }).click();
await p.waitForURL(/nouveau/);
await p.getByRole("button", { name: "Créer le plan" }).click();
await p.getByText("Indiquez le nom du plan (3 caractères au minimum).").waitFor();
await p.getByText("Choisissez l'équipement.").waitFor();
await p.getByLabel(/Nom du plan/).fill("Contrôle des sécurités du convoyeur");
await p.getByRole("combobox", { name: /Équipement/ }).fill("CNV-204");
await p.getByRole("option", { name: /CNV-204/ }).click();
await p.getByLabel("Nombre").fill("2");
await p.getByLabel("Unité").selectOption("week");
await p.getByLabel("Jours d'avance").fill("0");
await p.getByText("BT créé dès l'enregistrement").waitFor();
await p.getByLabel(/Gamme opératoire/).selectOption({ label: "Graissage des paliers de convoyeur" });
await p.getByLabel(/Intervenant par défaut/).selectOption({ label: "Karim Benali (Équipe jour)" });
await p.screenshot({ path: `${OUT}/S14.png`, fullPage: true });
await p.getByRole("button", { name: "Créer le plan" }).click();
await p.waitForURL(/\/preventif\/[0-9a-f-]{36}\?cree=BT-/);
await p.getByText("Bon de travail créé").waitFor();
await p.getByText(frDay(plus(today, 14))).first().waitFor();
await p.getByText("Toutes les 2 semaines").first().waitFor();
const woLink = p.getByRole("cell").getByRole("link", { name: /^BT-/ }).first();
const newWo = await woLink.innerText();
step(`plan calendaire créé, ${newWo} généré aussitôt, échéance suivante dans 14 jours`);

// 3. Le BT généré : intervenant, gamme recopiée, opérations à cocher
await woLink.click();
await p.waitForURL(/\/bons\//);
await p.getByRole("link", { name: "Contrôle des sécurités du convoyeur" }).waitFor();
await p.getByText("Karim Benali").first().waitFor();
await p.getByText("0 / 4 faite").waitFor();
await p.getByRole("checkbox", { name: /Consigner le convoyeur/ }).check();
await p.getByRole("checkbox", { name: /Nettoyer les graisseurs/ }).check();
await p.getByText("2 / 4 faites").waitFor();
await p.reload(); await p.waitForLoadState("networkidle");
await p.getByText("2 / 4 faites").waitFor();
await p.screenshot({ path: `${OUT}/S11-operations.png`, fullPage: true });
step("BT préventif : plan d'origine, opérations de la gamme cochées et conservées");

// 4. Relevé de compteur : seuil franchi → BT ; baisse refusée
await go(p, BASE + "/releves");
const cmp = row(p, "Heures de fonctionnement");
await cmp.getByRole("textbox").fill("12350");
await cmp.getByRole("button", { name: "Enregistrer" }).click();
await p.getByText(/Bon de travail préventif créé : BT-/).first().waitFor();
await cmp.getByRole("textbox").fill("12000");
await cmp.getByRole("button", { name: "Enregistrer" }).click();
await cmp.getByText(/Valeur inférieure au relevé précédent/).waitFor();
await p.screenshot({ path: `${OUT}/S16.png`, fullPage: true });
await go(p, BASE + "/preventif?declenchement=counter");
await row(p, "Entretien compresseur 500 h").getByText("à 12 800 h").waitFor();
await row(p, "Entretien compresseur 500 h").getByRole("link", { name: /^BT-/ }).waitFor();
step("relevé de compteur : BT créé à 12 350 h, prochaine échéance 12 800 h, relevé en baisse refusé");

// 5. Mesure hors seuil (fiche du compteur, avec date)
await go(p, BASE + "/releves");
await p.getByRole("link", { name: "Température du palier" }).click();
await p.getByLabel(/^Valeur/).fill("85,5");
await p.getByRole("button", { name: "Enregistrer le relevé" }).click();
await p.getByText(/Valeur hors seuil \(maxi 80 °C\)/).first().waitFor();
await p.getByText(/Bon de travail préventif créé/).first().waitFor();
await p.getByRole("row").filter({ hasText: "85,5 °C" }).waitFor();
step("mesure hors seuil : alerte et BT créé, courbe et historique mis à jour");

// 6. Gamme : création, ordre des opérations, opération vide refusée
await go(p, BASE + "/gammes/nouvelle");
await p.getByLabel(/^Nom/).fill("Contrôle mensuel de l'ensacheuse");
await p.getByRole("button", { name: "Créer la gamme" }).click();
await p.getByText("Ajoutez au moins une opération.").waitFor();
await p.getByLabel("Opération 1", { exact: true }).fill("Contrôler les capteurs de présence");
await p.getByLabel("Durée de l'opération 1 (minutes)").fill("10");
await p.getByRole("button", { name: "Ajouter une opération" }).click();
await p.getByLabel("Opération 2", { exact: true }).fill("Consigner l'ensacheuse");
await p.getByLabel("Durée de l'opération 2 (minutes)").fill("5");
await p.getByRole("button", { name: "Monter l'opération 2" }).click();
assert((await p.getByLabel("Opération 1", { exact: true }).inputValue()) === "Consigner l'ensacheuse", "réordonnancement");
await p.getByText("Total : 15 min").waitFor();
await p.getByRole("button", { name: "Créer la gamme" }).click();
await p.waitForURL(/\/gammes\/[0-9a-f-]{36}\?enregistre=1/);
await p.getByText("Gamme enregistrée").waitFor();
assert((await p.getByLabel("Opération 1", { exact: true }).inputValue()) === "Consigner l'ensacheuse", "ordre conservé");
step("gamme : création, réordonnancement, validation");

// 7. Suspendre puis réactiver un plan
await go(p, BASE + "/preventif");
await p.getByRole("link", { name: "Vidange semestrielle du réducteur" }).click();
await p.getByRole("button", { name: "Suspendre" }).click();
await p.getByText("Plan suspendu").first().waitFor();
await p.getByText("Suspendu", { exact: true }).first().waitFor();
await p.getByRole("button", { name: "Activer" }).click();
await p.getByText("Plan activé").first().waitFor();
await p.getByText("Huile hydraulique ISO VG 46").waitFor();
step("suspension et réactivation d'un plan ; pièces à prévoir affichées");

// 8. Fiche équipement
await go(p, BASE + "/equipements?vue=liste&q=CMP-001");
await p.getByRole("link", { name: /CMP-001/ }).first().click();
await p.getByRole("tab", { name: /Préventif/ }).click();
await p.getByRole("tabpanel").getByRole("link", { name: "Entretien compresseur 500 h" }).waitFor();
await p.getByRole("tabpanel").getByText(/Heures de fonctionnement : 12/).waitFor();
step("fiche équipement : onglet Préventif avec plans et compteurs");
await c.close();

// 9. Technicien : lecture du préventif, saisie des relevés ; mobile ; demandeur
{
  const c2 = await ctx(); const t = await c2.newPage(); watch(t, "technicien");
  await login(t, "kbenali");
  await go(t, BASE + "/preventif");
  assert((await t.getByRole("link", { name: "Nouveau plan" }).count()) === 0, "pas de création de plan pour un technicien");
  assert((await t.getByRole("button", { name: /Générer/ }).count()) === 0, "pas de génération manuelle pour un technicien");
  await go(t, BASE + "/releves");
  await row(t, "Température du palier").getByRole("textbox").waitFor();
  step("droits : le technicien consulte les plans et saisit les relevés");
  await c2.close();

  const c3 = await ctx(390, 844); const m = await c3.newPage(); watch(m, "390");
  await login(m, "cmartin");
  for (const url of ["/preventif", "/preventif/nouveau", "/gammes", "/gammes/nouvelle", "/releves"]) {
    await go(m, BASE + url);
    const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(over <= 1, `${url} : pas de débordement horizontal (${over}px)`);
  }
  await m.screenshot({ path: `${OUT}/S13-390.png`, fullPage: true });
  step("390 px : plans, formulaire, gammes et relevés sans débordement");
  await c3.close();

  const c4 = await ctx(); const d = await c4.newPage(); watch(d, "demandeur");
  await login(d, "pdurand"); await d.goto(BASE + "/preventif");
  await d.waitForURL(/acces-refuse/);
  step("droits : le demandeur n'a pas accès au préventif");
  await c4.close();
}

await b.close();
const real = errors.filter((e) => !e.includes("acces-refuse") && !e.includes("403"));
console.log(real.length ? "ERREURS:\n" + real.join("\n") : "ERREURS: aucune");
process.exit(real.length ? 1 : 0);
