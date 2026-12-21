// Planification des tâches : node --test --experimental-strip-types tests/unit/schedule.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextRun, scheduleLabel, scheduleError, localToUtc } from "../../lib/domain/schedule.ts";

const iso = (d) => d.toISOString().slice(0, 16);

test("intervalle", () => {
  assert.equal(iso(nextRun({ kind: "interval", minutes: 30 }, new Date("2026-12-21T10:00:00Z"))), "2026-12-21T10:30");
});

test("quotidien, heure d'hiver et d'été", () => {
  const s = { kind: "daily", time: "06:00", days: [1, 2, 3, 4, 5, 6, 7] };
  // 21/12 à 05:00 Paris (04:00 UTC) : aujourd'hui 06:00 Paris = 05:00 UTC
  assert.equal(iso(nextRun(s, new Date("2026-12-21T04:00:00Z"))), "2026-12-21T05:00");
  // déjà passé : demain
  assert.equal(iso(nextRun(s, new Date("2026-12-21T05:00:00Z"))), "2026-12-22T05:00");
  // été : 06:00 Paris = 04:00 UTC
  assert.equal(iso(nextRun(s, new Date("2027-07-01T12:00:00Z"))), "2027-07-02T04:00");
});

test("changement d'heure", () => {
  const s = { kind: "daily", time: "03:30", days: [] };
  // nuit du 27 au 28 mars 2027 : 02:00 → 03:00. 03:30 existe (UTC+2) = 01:30 UTC
  assert.equal(iso(nextRun(s, new Date("2027-03-27T12:00:00Z"))), "2027-03-28T01:30");
  // 02:30 n'existe pas ce jour-là : décalé à 03:30 locale
  assert.equal(iso(localToUtc(2027, 3, 28, "02:30", "Europe/Paris")), "2027-03-28T01:30");
  // nuit du 30 au 31 octobre 2027 : retour à UTC+1, 03:30 = 02:30 UTC
  assert.equal(iso(nextRun(s, new Date("2027-10-30T12:00:00Z"))), "2027-10-31T02:30");
});

test("jours de la semaine", () => {
  const s = { kind: "daily", time: "04:00", days: [7] };
  // lundi 21/12/2026 → dimanche 27/12 04:00 Paris = 03:00 UTC
  assert.equal(iso(nextRun(s, new Date("2026-12-21T10:00:00Z"))), "2026-12-27T03:00");
  const wk = { kind: "daily", time: "06:00", days: [1, 2, 3, 4, 5] };
  // vendredi 25/12 après 06:00 → lundi 28/12
  assert.equal(iso(nextRun(wk, new Date("2026-12-25T10:00:00Z"))), "2026-12-28T05:00");
});

test("mensuel", () => {
  const s = { kind: "monthly", day: 1, time: "05:00" };
  assert.equal(iso(nextRun(s, new Date("2026-12-21T10:00:00Z"))), "2027-01-01T04:00");
  assert.equal(iso(nextRun({ kind: "monthly", day: 28, time: "05:00" }, new Date("2027-01-28T05:00:00Z"))), "2027-02-28T04:00");
});

test("libellés et contrôles", () => {
  assert.equal(scheduleLabel({ kind: "interval", minutes: 30 }), "Toutes les 30 min");
  assert.equal(scheduleLabel({ kind: "interval", minutes: 120 }), "Toutes les 2 h");
  assert.equal(scheduleLabel({ kind: "daily", time: "03:30", days: [1, 2, 3, 4, 5, 6, 7] }), "Chaque jour à 03:30");
  assert.equal(scheduleLabel({ kind: "daily", time: "06:00", days: [1, 2, 3, 4, 5] }), "Du lundi au vendredi à 06:00");
  assert.equal(scheduleLabel({ kind: "daily", time: "04:00", days: [7] }), "Le dimanche à 04:00");
  assert.equal(scheduleLabel({ kind: "daily", time: "04:00", days: [1, 3] }), "Le lundi et le mercredi à 04:00");
  assert.equal(scheduleLabel({ kind: "monthly", day: 1, time: "05:00" }), "Le 1er de chaque mois à 05:00");
  assert.equal(scheduleError({ kind: "interval", minutes: 2 }), "Intervalle : de 5 minutes à 24 heures.");
  assert.equal(scheduleError({ kind: "daily", time: "25:00", days: [1] }), "Heure invalide (format 06:30).");
  assert.equal(scheduleError({ kind: "daily", time: "06:00", days: [] }), "Cochez au moins un jour.");
  assert.equal(scheduleError({ kind: "monthly", day: 31, time: "06:00" }), "Jour du mois : de 1 à 28.");
  assert.equal(scheduleError({ kind: "daily", time: "06:00", days: [1] }), null);
});
