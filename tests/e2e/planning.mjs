// Test de bout en bout du planning S12 (données de démo requises : npm run db:seed).
// Usage : npm run build && npm start, puis BASE_URL=http://localhost:3000 node tests/e2e/planning.mjs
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
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const dayLong = (d) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const weekdays = (from) => {
  const d = new Date(`${from}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 5 }, (_, i) => { const x = new Date(d); x.setUTCDate(d.getUTCDate() + i); return x.toISOString().slice(0, 10); });
};
const week = weekdays(today);
const backlog = (p) => p.getByRole("complementary", { name: "À planifier" });

// 1. Le responsable voit la grille, la charge et les absences
const c = await ctx(); const p = await c.newPage(); watch(p, "S12");
await login(p, "cmartin");
await go(p, BASE + "/planning");
await p.getByRole("rowheader", { name: /Karim Benali/ }).waitFor();
const cellToday = p.getByRole("cell", { name: `Karim Benali, ${dayLong(today)}` });
if (week.includes(today)) {
  assert(await cellToday.getByText("Surcharge").isVisible(), "la surcharge du jour est signalée");
  step("grille par intervenant et par jour, surcharge signalée");
}
const backlogCount = await backlog(p).getByRole("listitem").count();
assert(backlogCount >= 4, `au moins 4 BT à planifier (${backlogCount})`);
step(`${backlogCount} bons de travail à planifier dans le panneau latéral`);
await p.screenshot({ path: `${OUT}/S12.png`, fullPage: true });

// 2. Glisser-déposer un BT du panneau vers une case
const card = backlog(p).getByRole("listitem").filter({ hasText: "Réglage du capteur de présence sac" });
await card.dragTo(p.getByRole("cell", { name: `Julie Roux, ${dayLong(week[0])}` }));
await p.getByText("planifié", { exact: false }).first().waitFor();
await p.waitForTimeout(800);
assert(!(await backlog(p).getByText("Réglage du capteur de présence sac").isVisible()), "le BT a quitté le panneau");
step("glisser-déposer du panneau vers la grille");

// 3. Planifier au clavier, sur un intervenant absent : alerte mais pas de blocage
await backlog(p).getByRole("button", { name: /Planifier BT-/ }).first().focus();
await p.keyboard.press("Enter");
const dlg = p.getByRole("dialog");
await dlg.waitFor();
await dlg.getByLabel(/Intervenant/).selectOption({ label: "Julie Roux (Équipe jour)" });
const absentDay = new Date(`${today}T12:00:00Z`); absentDay.setUTCDate(absentDay.getUTCDate() + 1);
await dlg.getByLabel(/^Jour/).fill(absentDay.toISOString().slice(0, 10));
await dlg.getByText("Intervenant absent ce jour-là").waitFor();
await dlg.getByLabel(/^Heure/).fill("10:30");
await dlg.getByLabel("Durée prévue").fill("1,5");
await dlg.getByRole("button", { name: "Planifier" }).click();
await p.getByText("planifié avec une alerte").first().waitFor();
await dlg.waitFor({ state: "detached" });
step("planification au clavier avec heure et durée, alerte d'absence");

// 4. Remettre un BT à planifier en le glissant vers le panneau
const moved = p.getByRole("table").getByRole("listitem").filter({ hasText: "Réglage du capteur de présence sac" });
await moved.dragTo(backlog(p));
await p.getByText("remis à planifier").first().waitFor();
await p.waitForTimeout(800);
await backlog(p).getByText("Réglage du capteur de présence sac").waitFor();
step("retour d'un BT dans le panneau « À planifier »");

// 5. Un BT en cours ne se déplace pas
const inProgress = p.getByRole("table").getByRole("listitem").filter({ hasText: "Fuite au joint de la pompe" });
if (await inProgress.count()) {
  assert((await inProgress.getAttribute("draggable")) !== "true", "BT en cours non déplaçable");
  step("un BT en cours n'est pas déplaçable");
}

// 6. Semaine suivante et retour
await p.getByRole("link", { name: "Semaine suivante" }).click();
await p.waitForURL(/semaine=/);
await p.getByRole("link", { name: "Cette semaine" }).click();
await p.waitForURL((u) => !u.search.includes("semaine"));
step("navigation entre les semaines");
await c.close();

// 7. Mobile
{
  const c2 = await ctx(390, 844); const m = await c2.newPage(); watch(m, "S12-390");
  await login(m, "cmartin"); await go(m, BASE + "/planning");
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(over <= 1, `pas de débordement horizontal de la page (${over}px)`);
  await m.screenshot({ path: `${OUT}/S12-390.png`, fullPage: true });
  step("390 px : la grille défile dans son cadre, la page ne déborde pas");
  await c2.close();
}

// 8. Droits : le technicien n'a pas accès au planning
{
  const c3 = await ctx(); const t = await c3.newPage(); watch(t, "S12-tech");
  await login(t, "kbenali"); await t.goto(BASE + "/planning");
  await t.waitForURL(/acces-refuse/);
  step("droits : technicien redirigé");
  await c3.close();
}

await b.close();
const real = errors.filter((e) => !e.includes("acces-refuse") && !e.includes("403"));
console.log(real.length ? "ERREURS:\n" + real.join("\n") : "ERREURS: aucune");
process.exit(real.length ? 1 : 0);
