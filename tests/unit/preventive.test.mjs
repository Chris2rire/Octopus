// Tests du calcul des échéances : node --test --experimental-strip-types tests/unit/preventive.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { addPeriods, nextCalendarDue, previewDues, counterNewBase, measureOutOfRange, intervalLabel } from "../../lib/domain/preventive.ts";

test("jours et semaines", () => {
  assert.equal(addPeriods("2026-12-28", 7, "day"), "2027-01-04");
  assert.equal(addPeriods("2026-12-21", 2, "week"), "2027-01-04");
  assert.equal(addPeriods("2028-02-28", 1, "day"), "2028-02-29"); // bissextile
});

test("mois : fin de mois ramenée au dernier jour", () => {
  assert.equal(addPeriods("2027-01-31", 1, "month"), "2027-02-28");
  assert.equal(addPeriods("2028-01-31", 1, "month"), "2028-02-29");
  assert.equal(addPeriods("2026-11-30", 3, "month"), "2027-02-28");
  assert.equal(addPeriods("2026-12-15", 1, "month"), "2027-01-15");
  assert.equal(addPeriods("2028-02-29", 1, "year"), "2029-02-28");
});

test("pas de dérive : ancrage au 31", () => {
  assert.deepEqual(previewDues("2027-01-31", 1, "month", 4), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.equal(nextCalendarDue({ anchor: "2027-01-31", current: "2027-02-28", value: 1, unit: "month", mode: "due_date" }), "2027-03-31");
});

test("recalcul depuis la date prévue ou depuis la clôture", () => {
  assert.equal(nextCalendarDue({ anchor: "2026-01-10", current: "2026-07-10", value: 6, unit: "month", mode: "due_date", completedOn: "2026-08-20" }), "2027-01-10");
  assert.equal(nextCalendarDue({ anchor: "2026-01-10", current: "2026-07-10", value: 6, unit: "month", mode: "completion", completedOn: "2026-08-20" }), "2027-02-20");
});

test("échéance avancée avant l'ancrage : on retombe sur l'ancrage", () => {
  assert.equal(nextCalendarDue({ anchor: "2027-02-04", current: "2026-12-20", value: 1, unit: "year", mode: "due_date" }), "2027-02-04");
});

test("compteur et mesure", () => {
  assert.equal(counterNewBase(12000, 500, 12499), 12000);
  assert.equal(counterNewBase(12000, 500, 12500), 12500);
  assert.equal(counterNewBase(12000, 500, 13720), 13500); // plusieurs pas franchis : une seule intervention, base recalée
  assert.equal(measureOutOfRange(82, null, 80), true);
  assert.equal(measureOutOfRange(75, 10, 80), false);
  assert.equal(measureOutOfRange(5, 10, null), true);
});

test("libellés", () => {
  assert.equal(intervalLabel(1, "month"), "Tous les mois");
  assert.equal(intervalLabel(2, "week"), "Toutes les 2 semaines");
  assert.equal(intervalLabel(3, "year"), "Tous les 3 ans");
});

import { parsePeriod } from "../../lib/import/period.ts";

test("périodicités de l'import", () => {
  const cases = {
    "6 MOIS": [6, "month"], "Mensuel": [1, "month"], "Annuel": [1, "year"], "1 AN": [1, "year"], "2 ANS": [2, "year"],
    "Quinzaine": [15, "day"], "TRIMESTRE": [3, "month"], "10 ANS": [10, "year"], "18 mois": [18, "month"],
    "2 semaines": [2, "week"], "tous les 15 jours": [15, "day"], "Hebdomadaire": [1, "week"], "3 années": [3, "year"],
  };
  for (const [k, [v, u]] of Object.entries(cases)) assert.deepEqual(parsePeriod(k), { value: v, unit: u }, k);
  for (const bad of ["", "parfois", "0 mois", "6", "500 h"]) assert.equal(parsePeriod(bad), null, bad);
});
