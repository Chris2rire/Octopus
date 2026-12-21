/** Lecture d'une périodicité saisie librement : « 6 mois », « Mensuel », « Quinzaine », « 2 ANS », « tous les 15 jours »… */
export type Period = { value: number; unit: "day" | "week" | "month" | "year" };

const words: [RegExp, Period][] = [
  [/^(quotidien(ne)?|journalier(e)?|chaque jour)$/, { value: 1, unit: "day" }],
  [/^(hebdo(madaire)?|chaque semaine)$/, { value: 1, unit: "week" }],
  [/^(quinzaine|bimensuel(le)?)$/, { value: 15, unit: "day" }],
  [/^(mensuel(le)?|chaque mois)$/, { value: 1, unit: "month" }],
  [/^(bimestre|bimestriel(le)?)$/, { value: 2, unit: "month" }],
  [/^(trimestre|trimestriel(le)?)$/, { value: 3, unit: "month" }],
  [/^(semestre|semestriel(le)?)$/, { value: 6, unit: "month" }],
  [/^(annuel(le)?|chaque annee)$/, { value: 1, unit: "year" }],
  [/^(biennal(e)?|bisannuel(le)?)$/, { value: 2, unit: "year" }],
];

export function parsePeriod(raw: string): Period | null {
  const f = raw
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/^tou(te)?s les\s+/, "").replace(/\s+/g, " ").trim();
  for (const [re, p] of words) if (re.test(f)) return p;
  const m = f.match(/^(\d{1,4})\s*(j|jours?|d|days?|s|sem|semaines?|w|weeks?|m|mois|months?|a|ans?|annees?|y|years?)\.?$/);
  if (!m) return null;
  const value = +m[1];
  if (value < 1 || value > 1000) return null;
  const u = m[2];
  const unit = /^(j|d)/.test(u) ? "day" : /^(s|w)/.test(u) ? "week" : /^m/.test(u) ? "month" : "year";
  return { value, unit };
}
