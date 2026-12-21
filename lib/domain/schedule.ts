/*
 * Planification des tâches : calcul de la prochaine exécution, à l'heure de l'usine (Europe/Paris),
 * changements d'heure compris. Fonctions pures, testées dans tests/unit/schedule.test.mjs.
 */

export type Schedule =
  | { kind: "interval"; minutes: number }
  | { kind: "daily"; time: string; days: number[] } // days : 1 = lundi … 7 = dimanche
  | { kind: "monthly"; day: number; time: string }; // day : 1 à 28

const DAY_NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Date et heure locales (fuseau tz) d'un instant. */
function localParts(at: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute };
}

/**
 * Instant UTC correspondant à une date et une heure locales.
 * Heure en double (retour à l'heure d'hiver) : la première. Heure inexistante (passage à l'heure d'été) : décalée d'une heure.
 */
export function localToUtc(y: number, m: number, d: number, time: string, tz: string): Date {
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const offset = (t: number) => {
    const p = localParts(new Date(t), tz);
    return Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm) - t;
  };
  const before = wall - offset(wall - 12 * 3600_000); // avec le décalage de la veille
  const after = wall - offset(wall + 12 * 3600_000); // avec le décalage du lendemain
  const shows = (t: number) => t + offset(t) === wall;
  if (shows(before)) return new Date(before);
  if (shows(after)) return new Date(after);
  return new Date(before); // heure sautée : l'ancien décalage la place une heure plus tard
}

/** Jour de la semaine (1 = lundi … 7 = dimanche) d'une date du calendrier. */
const isoWeekday = (y: number, m: number, d: number) => ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1;

function addDays(y: number, m: number, d: number, n: number) {
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
}

/** Première exécution strictement après `after`. */
export function nextRun(s: Schedule, after: Date, tz = "Europe/Paris"): Date {
  if (s.kind === "interval") return new Date(after.getTime() + s.minutes * 60_000);
  const today = localParts(after, tz);
  if (s.kind === "daily") {
    const days = s.days.length ? s.days : [1, 2, 3, 4, 5, 6, 7];
    for (let i = 0; i <= 8; i++) {
      const c = addDays(today.y, today.m, today.d, i);
      if (!days.includes(isoWeekday(c.y, c.m, c.d))) continue;
      const at = localToUtc(c.y, c.m, c.d, s.time, tz);
      if (at > after) return at;
    }
    throw new Error("Planification sans jour valide");
  }
  for (let i = 0; i <= 13; i++) {
    const mm = ((today.m - 1 + i) % 12) + 1;
    const yy = today.y + Math.floor((today.m - 1 + i) / 12);
    const at = localToUtc(yy, mm, s.day, s.time, tz);
    if (at > after) return at;
  }
  throw new Error("Planification mensuelle impossible");
}

/** Libellé en français : « Toutes les 30 min », « Du lundi au vendredi à 06:00 »… */
export function scheduleLabel(s: Schedule): string {
  if (s.kind === "interval") {
    if (s.minutes % 60 === 0) return s.minutes === 60 ? "Toutes les heures" : `Toutes les ${s.minutes / 60} h`;
    return `Toutes les ${s.minutes} min`;
  }
  if (s.kind === "monthly") return `Le ${s.day === 1 ? "1er" : s.day} de chaque mois à ${s.time}`;
  const days = [...new Set(s.days)].sort();
  if (days.length === 0 || days.length === 7) return `Chaque jour à ${s.time}`;
  if (days.join() === "1,2,3,4,5") return `Du lundi au vendredi à ${s.time}`;
  if (days.join() === "1,2,3,4,5,6") return `Du lundi au samedi à ${s.time}`;
  if (days.length === 1) return `Le ${DAY_NAMES[days[0] - 1]} à ${s.time}`;
  const names = days.map((d) => DAY_NAMES[d - 1]);
  return `Le ${names.slice(0, -1).join(", ")} et le ${names[names.length - 1]} à ${s.time}`;
}

/** Contrôle d'une planification reçue d'un formulaire ou de la base. Renvoie un message d'erreur, ou null. */
export function scheduleError(s: Schedule): string | null {
  const timeOk = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if (s.kind === "interval") return Number.isInteger(s.minutes) && s.minutes >= 5 && s.minutes <= 1440 ? null : "Intervalle : de 5 minutes à 24 heures.";
  if (!timeOk(s.time)) return "Heure invalide (format 06:30).";
  if (s.kind === "daily") return s.days.length && s.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7) ? null : "Cochez au moins un jour.";
  return Number.isInteger(s.day) && s.day >= 1 && s.day <= 28 ? null : "Jour du mois : de 1 à 28.";
}

export const fmtTime = (h: number, m: number) => `${pad(h)}:${pad(m)}`;
