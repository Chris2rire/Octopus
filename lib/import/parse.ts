import "server-only";
import ExcelJS from "exceljs";
import { headerMap, type ImportKind } from "./columns";
import { fromLocalInput } from "../format";

export type Cell = string | number | Date | null;
export type ParsedRow = { line: number; values: Record<string, Cell> };
export type ParsedFile = { rows: ParsedRow[]; missing: string[]; ignored: string[]; sheet?: string; columns: string[] };

export const MAX_ROWS = 20000;

/** Lit un fichier .xlsx ou .csv (séparateur ; ou , ; UTF-8 ou Windows-1252). */
export async function parseImportFile(kind: ImportKind, name: string, buf: Buffer): Promise<ParsedFile> {
  const lower = name.toLowerCase();
  let table: Cell[][];
  let sheetName: string | undefined;
  if (lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    // La première feuille qui contient des données (on saute « Mode d'emploi »).
    const sheet = wb.worksheets.find((w) => !/mode d.emploi|aide|instructions/i.test(w.name) && w.actualRowCount > 0) ?? wb.worksheets[0];
    if (!sheet) throw new Error("Le fichier Excel ne contient aucune feuille.");
    sheetName = sheet.name;
    table = [];
    sheet.eachRow({ includeEmpty: true }, (row, n) => {
      const vals: Cell[] = [];
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        vals[col - 1] = cellValue(cell.value);
      });
      table[n - 1] = vals;
    });
  } else if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    table = parseCsv(decodeText(buf));
  } else if (lower.endsWith(".xls")) {
    throw new Error("Ancien format Excel (.xls) : ouvrez le fichier dans Excel puis « Enregistrer sous » au format .xlsx.");
  } else {
    throw new Error("Format non reconnu : utilisez un fichier Excel (.xlsx) ou CSV.");
  }

  // La ligne d'en-têtes est la première ligne non vide.
  let h = 0;
  while (h < table.length && !(table[h] ?? []).some((v) => v !== null && String(v).trim() !== "")) h++;
  if (h >= table.length) throw new Error("Le fichier est vide.");
  const headers = (table[h] ?? []).map((v) => (v === null ? "" : String(v)));
  const { map, missing, ignored } = headerMap(kind, headers);

  const rows: ParsedRow[] = [];
  for (let i = h + 1; i < table.length; i++) {
    const r = table[i] ?? [];
    if (!r.some((v) => v !== null && String(v).trim() !== "")) continue;
    const values: Record<string, Cell> = {};
    for (const [col, key] of map) values[key] = r[col] ?? null;
    rows.push({ line: i + 1, values });
    if (rows.length > MAX_ROWS) throw new Error(`Trop de lignes : ${MAX_ROWS} au maximum par fichier. Découpez le fichier.`);
  }
  return { rows, missing, ignored, sheet: sheetName, columns: [...map.values()] };
}

function cellValue(v: ExcelJS.CellValue): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "number" || typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "oui" : "non";
  if (typeof v === "object") {
    if ("result" in v) return cellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join("");
    if ("text" in v) return String((v as ExcelJS.CellHyperlinkValue).text);
  }
  return String(v);
}

function decodeText(buf: Buffer) {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buf).replace(/^\uFEFF/, "");
  // Caractère de remplacement présent : le fichier vient probablement d'Excel en Windows-1252.
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}

/** CSV avec guillemets ; séparateur détecté sur la première ligne (; prioritaire, usage français). */
export function parseCsv(text: string): Cell[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? ";" : first.includes("\t") ? "\t" : ",";
  const out: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); out.push(row); row = []; cur = "";
    } else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); out.push(row); }
  return out.map((r) => r.map((v) => (v.trim() === "" ? null : v.trim())));
}

/* ---------------- Conversions tolérantes ---------------- */

export const text = (v: Cell | undefined): string | null => {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  return s === "" ? null : s;
};

/** « 1 234,50 », « 1234.5 », « 12 400 € » → 1234.5 ; null si vide ; NaN si illisible. */
export function num(v: Cell | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  if (v instanceof Date) return NaN;
  let s = String(v).replace(/[€\s\u00a0\u202f]/g, "").replace(/h$/i, "");
  if (s === "") return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Date française ou ISO, avec heure facultative, interprétée à l'heure de l'usine.
 * Une date Excel sans heure arrive en minuit UTC : on garde le jour et on applique `defaultTime`.
 */
export function date(v: Cell | undefined, defaultTime = "08:00"): { at: Date; hasTime: boolean } | null | "invalid" {
  if (v === null || v === undefined) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (v instanceof Date) {
    const hasTime = v.getUTCHours() !== 0 || v.getUTCMinutes() !== 0;
    const day = `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
    const time = hasTime ? `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}` : defaultTime;
    return { at: fromLocalInput(`${day}T${time}`), hasTime };
  }
  if (typeof v === "number") {
    // Numéro de série Excel (jours depuis le 30/12/1899)
    if (v < 1 || v > 80000) return "invalid";
    const ms = Math.round((v - 25569) * 86400000);
    return date(new Date(ms), defaultTime);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ T](\d{1,2})[:h](\d{2}))?/);
  let y: number, mo: number, d: number;
  if (m) {
    d = +m[1]; mo = +m[2]; y = +m[3];
    if (y < 100) y += 2000;
  } else {
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (!m) return "invalid";
    y = +m[1]; mo = +m[2]; d = +m[3];
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1950 || y > 2100) return "invalid";
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1) return "invalid";
  const hasTime = m[4] !== undefined;
  const time = hasTime ? `${pad(+m[4])}:${m[5]}` : defaultTime;
  return { at: fromLocalInput(`${y}-${pad(mo)}-${pad(d)}T${time}`), hasTime };
}

/** Comparaison sans accents ni casse. */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** « Bâtiment A — Production » → « BATIMENT-A-PRODUCTION » (30 caractères au maximum). */
export const slugCode = (s: string) =>
  fold(s).toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "X";
