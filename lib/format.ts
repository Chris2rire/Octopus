// Affichage en français, fuseau de l'usine (Europe/Paris par défaut).
const TZ = process.env.NEXT_PUBLIC_TZ ?? "Europe/Paris";

const d = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const dt = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const short = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export const fmtDate = (x?: Date | string | null) => (x ? d.format(new Date(x)) : "—");
export const fmtDateTime = (x?: Date | string | null) => (x ? dt.format(new Date(x)) : "—");
export const fmtShort = (x?: Date | string | null) => (x ? short.format(new Date(x)) : "—");
export const fmtMoney = (cents?: number | null) => (cents == null ? "—" : eur.format(cents / 100));

export function fmtMinutes(m?: number | null) {
  if (m == null) return "—";
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return h ? `${h} h ${String(r).padStart(2, "0")}` : `${r} min`;
}

/** « il y a 3 jours », « dans 2 h » */
export function fmtRelative(x?: Date | string | null) {
  if (!x) return "—";
  const diff = (new Date(x).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });
  const a = Math.abs(diff);
  if (a < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (a < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return fmtDate(x);
}

/** Valeur pour <input type="datetime-local"> dans le fuseau de l'usine. */
export function toLocalInput(x: Date | string) {
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .format(new Date(x))
    .replace(" ", "T");
  return parts;
}

/** <input type="datetime-local"> (heure de l'usine) → Date UTC. */
export function fromLocalInput(v: string): Date {
  // Calcule le décalage du fuseau à cette date (gère l'heure d'été).
  const guess = new Date(v + "Z");
  const asTz = new Date(new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(guess).replace(" ", "T") + "Z");
  return new Date(guess.getTime() - (asTz.getTime() - guess.getTime()));
}

export const criticalityLabel: Record<number, string> = { 1: "1 — Critique", 2: "2 — Importante", 3: "3 — Moyenne", 4: "4 — Faible" };
export const equipmentStatusLabel: Record<string, string> = { active: "En service", stopped: "À l'arrêt", scrapped: "Réformé" };
export const woTypeLabel: Record<string, string> = { corrective: "Correctif", preventive: "Préventif", regulatory: "Réglementaire", improvement: "Amélioration" };

const qtyFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
/** Quantité de stock : « 12 », « 2,5 », « 0,125 ». */
export const fmtQty = (n?: number | null) => (n == null ? "—" : qtyFmt.format(n));
/** Saisie française « 1,5 » ou « 1 250,75 » vers un nombre (NaN si vide ou invalide). */
export const parseDecimal = (v?: string | null) => (v?.trim() ? Number(v.trim().replace(/\s/g, "").replace(",", ".")) : NaN);
export const movementKindLabel: Record<string, string> = {
  in: "Entrée", out: "Sortie", return: "Retour", transfer_in: "Transfert (arrivée)", transfer_out: "Transfert (départ)", adjustment: "Correction",
};
