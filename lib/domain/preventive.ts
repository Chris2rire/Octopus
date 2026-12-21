/*
 * Calcul des échéances du préventif (logique pure, sans base de données, testée dans tests/unit).
 * Les échéances sont des jours calendaires (AAAA-MM-JJ) à l'heure de Paris ; le BT est dû ce jour-là à 18 h.
 * Les périodes en mois et en années partent toujours de la date d'ancrage (première échéance) : un plan
 * « tous les mois » commencé le 31 janvier tombe le 28 (ou 29) février puis le 31 mars, sans dériver.
 */

export type IntervalUnit = "day" | "week" | "month" | "year";

export const unitLabel: Record<IntervalUnit, [string, string]> = {
  day: ["jour", "jours"],
  week: ["semaine", "semaines"],
  month: ["mois", "mois"],
  year: ["an", "ans"],
};

/** « Tous les mois », « Toutes les 2 semaines », « Tous les 3 ans ». */
export function intervalLabel(value: number, unit: IntervalUnit) {
  const feminine = unit === "week";
  if (value === 1) return `${feminine ? "Toutes les" : "Tous les"} ${unit === "day" ? "jours" : unit === "week" ? "semaines" : unit === "month" ? "mois" : "ans"}`;
  return `${feminine ? "Toutes les" : "Tous les"} ${value} ${unitLabel[unit][1]}`;
}

const pad = (n: number) => String(n).padStart(2, "0");
const toDay = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m : 1-12

export function isDay(s: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));
}

/** Ajoute n périodes à une date (fin de mois ramenée au dernier jour du mois d'arrivée). */
export function addPeriods(day: string, value: number, unit: IntervalUnit, n = 1): string {
  const [y, m, d] = day.split("-").map(Number);
  if (unit === "day" || unit === "week") {
    const t = new Date(Date.UTC(y, m - 1, d));
    t.setUTCDate(t.getUTCDate() + value * n * (unit === "week" ? 7 : 1));
    return t.toISOString().slice(0, 10);
  }
  const months = value * n * (unit === "year" ? 12 : 1);
  const total = (y * 12 + (m - 1)) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return toDay(ny, nm, Math.min(d, daysIn(ny, nm)));
}

/**
 * Échéance suivante d'un plan calendaire.
 *  - « due_date » : l'échéance d'après l'échéance prévue, en restant calé sur l'ancrage ;
 *  - « completion » : une période après la date de réalisation (clôture du BT).
 */
export function nextCalendarDue(opts: {
  anchor: string; // première échéance du plan
  current: string; // échéance qui vient d'être générée ou réalisée
  value: number;
  unit: IntervalUnit;
  mode: "due_date" | "completion";
  completedOn?: string;
}): string {
  if (opts.mode === "completion") return addPeriods(opts.completedOn ?? opts.current, opts.value, opts.unit);
  // Plus petite occurrence ancre + k périodes strictement après l'échéance courante
  // (k = 0 compris : une échéance avancée avant l'ancrage retombe sur l'ancrage).
  for (let k = 0; k < 100000; k++) {
    const d = addPeriods(opts.anchor, opts.value, opts.unit, k);
    if (d > opts.current) return d;
  }
  return addPeriods(opts.current, opts.value, opts.unit);
}

/** Les n prochaines échéances à partir de « first » (aperçu dans le formulaire du plan). */
export function previewDues(first: string, value: number, unit: IntervalUnit, count = 6): string[] {
  return Array.from({ length: count }, (_, k) => addPeriods(first, value, unit, k));
}

/** Compteur : prochaine valeur de déclenchement, et nouvelle base après un déclenchement. */
export function counterNextAt(base: number, step: number) {
  return base + step;
}
export function counterNewBase(base: number, step: number, reading: number) {
  if (reading < base + step) return base;
  return base + step * Math.floor((reading - base) / step);
}

/** Mesure : hors seuils ? */
export function measureOutOfRange(value: number, min: number | null, max: number | null) {
  return (min !== null && value < min) || (max !== null && value > max);
}
