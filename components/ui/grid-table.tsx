"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, FilterX, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Checkbox } from "./checkbox";
import { Skeleton } from "./display";

/*
 * Tableau commun d'Octopus : tri en cliquant sur un en-tête, filtre en tapant sous chaque en-tête.
 * Les cellules sont du contenu React (liens, badges…) ; le tri et le filtre se font sur des valeurs simples
 * fournies à côté (`sort` et `text`). Le choix de tri et les filtres sont gardés pendant la session du navigateur.
 */

export type GridColumn = {
  key: string;
  label: string;
  align?: "left" | "right";
  /** number : filtre « >10 », « <=5 »… ; date : tri chronologique, filtre sur la date affichée (« 21/12 »). */
  type?: "text" | "number" | "date";
  /** Valeurs à choix (statut, type, site…) : le filtre est une liste déroulante des valeurs présentes. */
  choice?: boolean;
  sortable?: boolean; // par défaut oui
  filterable?: boolean; // par défaut oui
  width?: string;
  className?: string; // classes des cellules
};

export type GridValue = string | number | null | undefined;

export type GridRow = {
  key: string;
  cells: Record<string, React.ReactNode>;
  /** Valeur de tri par colonne (nombre, texte, ou date ISO). */
  sort: Record<string, GridValue>;
  /** Texte de recherche par colonne, si différent de la valeur de tri (ex. libellé d'un statut). */
  text?: Record<string, string | null | undefined>;
  className?: string;
};

type SortState = { key: string; dir: "asc" | "desc" } | null;
type GridState = { sort: SortState; filters: Record<string, string> };

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

function compare(a: GridValue, b: GridValue) {
  const na = a === null || a === undefined || a === "";
  const nb = b === null || b === undefined || b === "";
  if (na || nb) return na && nb ? 0 : na ? 1 : -1; // vides toujours à la fin
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
}

/** Une valeur passe-t-elle le filtre saisi ? Mots séparés = tous présents ; nombres : >, >=, <, <=, =. */
export function matchFilter(filter: string, text: string, value: GridValue, type: GridColumn["type"]): boolean {
  const f = filter.trim();
  if (!f) return true;
  if (type === "number" && typeof value === "number") {
    const m = f.replace(",", ".").match(/^(>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)$/);
    if (m) {
      const n = Number(m[2]);
      return m[1] === ">" ? value > n : m[1] === ">=" ? value >= n : m[1] === "<" ? value < n : m[1] === "<=" ? value <= n : value === n;
    }
  }
  const t = fold(text);
  if (f.startsWith("=")) return t === fold(f.slice(1).trim());
  return fold(f).split(/\s+/).every((w) => t.includes(w));
}

const EMPTY_CHOICE = "(vide)";
const cellText = (r: GridRow, k: string) => {
  const v = r.sort[k];
  return r.text?.[k] ?? (v === null || v === undefined ? "" : String(v));
};

/** Valeurs proposées dans la liste d'une colonne à choix, dans l'ordre de tri de la colonne, avec leur nombre de lignes. */
export function choiceOptions(rows: GridRow[], key: string) {
  const seen = new Map<string, { label: string; sort: GridValue; count: number }>();
  for (const r of rows) {
    const label = cellText(r, key).trim();
    const o = seen.get(label);
    if (o) o.count++;
    else seen.set(label, { label, sort: r.sort[key], count: 1 });
  }
  return [...seen.values()].sort((a, b) => (a.label === "" ? 1 : b.label === "" ? -1 : compare(a.sort, b.sort) || compare(a.label, b.label)));
}

/* Mémoire de session : le tableau retrouve son tri et ses filtres après un aller-retour vers une fiche. */
const noop = () => () => {};
function useStoredState(storageKey: string | undefined, initial: GridState) {
  const stored = React.useSyncExternalStore(
    noop,
    () => {
      if (!storageKey) return null;
      try {
        return sessionStorage.getItem(`octopus.table.${storageKey}`);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const [own, setOwn] = React.useState<GridState | null>(null);
  let state = own;
  if (!state && stored) {
    try {
      state = JSON.parse(stored) as GridState;
    } catch {
      state = null;
    }
  }
  const effective = state ?? initial;
  const set = (next: GridState) => {
    setOwn(next);
    if (!storageKey) return;
    try {
      sessionStorage.setItem(`octopus.table.${storageKey}`, JSON.stringify(next));
    } catch {
      /* stockage indisponible : l'état reste en mémoire */
    }
  };
  return [effective, set] as const;
}

export function GridTable({
  caption,
  columns,
  rows,
  defaultSort = null,
  storageKey,
  empty,
  loading,
  selectable,
  dense,
  minWidth,
  bare,
}: {
  caption: string;
  columns: GridColumn[];
  rows: GridRow[];
  defaultSort?: SortState;
  /** Identifiant pour garder tri et filtres pendant la session (ex. « bons »). */
  storageKey?: string;
  empty?: React.ReactNode;
  loading?: boolean;
  selectable?: boolean;
  dense?: boolean;
  minWidth?: string;
  /** Sans cadre (tableau déjà dans une carte). */
  bare?: boolean;
}) {
  const [state, setState] = useStoredState(storageKey, { sort: defaultSort, filters: {} });
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const filters = state.filters;
  const activeFilters = Object.entries(filters).filter(([k, v]) => v.trim() && columns.some((c) => c.key === k));

  const visible = React.useMemo(() => {
    let out = rows;
    if (activeFilters.length) {
      out = rows.filter((r) =>
        activeFilters.every(([k, f]) => {
          const col = columns.find((c) => c.key === k)!;
          return matchFilter(f, cellText(r, k), r.sort[k], col.choice ? "text" : col.type);
        }),
      );
    }
    const s = state.sort;
    if (s && columns.some((c) => c.key === s.key)) {
      const dir = s.dir === "asc" ? 1 : -1;
      out = [...out].sort((a, b) => {
        const c = compare(a.sort[s.key], b.sort[s.key]);
        // les vides restent en bas quel que soit le sens
        const emptyA = a.sort[s.key] === null || a.sort[s.key] === undefined || a.sort[s.key] === "";
        const emptyB = b.sort[s.key] === null || b.sort[s.key] === undefined || b.sort[s.key] === "";
        return emptyA || emptyB ? c : c * dir;
      });
    }
    return out;
  }, [rows, columns, activeFilters, state.sort]);

  const toggleSort = (key: string) => {
    const s = state.sort;
    const next: SortState = s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : defaultSort?.key === key ? { key, dir: "asc" } : null;
    setState({ ...state, sort: next });
  };
  const setFilter = (key: string, value: string) => setState({ ...state, filters: { ...filters, [key]: value } });
  const clearFilters = () => setState({ ...state, filters: {} });

  const rowH = dense ? "h-8" : "h-10 max-lg:h-11";
  const all = visible.length > 0 && visible.every((r) => sel.has(r.key));
  const some = !all && visible.some((r) => sel.has(r.key));
  const filtering = activeFilters.length > 0;

  return (
    <div className={cn(!bare && "overflow-hidden rounded-lg border border-border bg-bg")}>
      {(filtering || sel.size > 0) && (
        <div className={cn("flex flex-wrap items-center gap-3 border-b border-border px-3 py-1.5 text-sm", sel.size > 0 ? "bg-accent-soft" : "bg-surface")} aria-live="polite">
          {sel.size > 0 ? (
            <>
              <span className="font-semibold text-accent tabular">{sel.size} sélectionné{sel.size > 1 ? "s" : ""}</span>
              <button className="font-medium text-accent hover:underline" onClick={() => setSel(new Set())}>Tout désélectionner</button>
            </>
          ) : (
            <>
              <span className="tabular text-muted">
                <span className="font-semibold text-text">{visible.length}</span> ligne{visible.length > 1 ? "s" : ""} sur {rows.length}
              </span>
              <button className="inline-flex items-center gap-1 font-medium text-accent hover:underline" onClick={clearFilters}>
                <FilterX className="size-3.5" aria-hidden /> Effacer les filtres
              </button>
            </>
          )}
        </div>
      )}
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse text-base" style={{ minWidth }}>
          <caption className="sr-only">{caption}{filtering ? ` (filtré : ${visible.length} sur ${rows.length})` : ""}</caption>
          <thead className="bg-surface">
            <tr>
              {selectable && (
                <th scope="col" rowSpan={2} className="w-10 border-b border-border px-3">
                  <Checkbox
                    aria-label="Tout sélectionner"
                    checked={all ? true : some ? "indeterminate" : false}
                    onCheckedChange={() => setSel(all ? new Set() : new Set(visible.map((r) => r.key)))}
                  />
                </th>
              )}
              {columns.map((c) => {
                const active = state.sort?.key === c.key;
                const dir = active ? state.sort!.dir : null;
                const SortIcon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
                const sortable = c.sortable !== false;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    style={{ width: c.width }}
                    aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("h-9 whitespace-nowrap px-3 pt-1 text-sm font-semibold text-muted", c.align === "right" ? "text-right" : "text-left")}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        title={`Trier par ${c.label.toLowerCase()}`}
                        className={cn("inline-flex items-center gap-1 rounded-xs hover:text-text focus-visible:text-text", active && "text-text", c.align === "right" && "flex-row-reverse")}
                      >
                        {c.label}
                        <SortIcon className={cn("size-3.5", !active && "opacity-40")} aria-hidden />
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
            <tr className="border-b border-border">
              {columns.map((c) => (
                <td key={c.key} className="px-2 pb-1.5">
                  {c.filterable !== false && c.choice && <ChoiceFilter column={c} rows={rows} value={filters[c.key] ?? ""} onChange={(v) => setFilter(c.key, v)} />}
                  {c.filterable !== false && !c.choice && (
                    <span className="relative block">
                      <input
                        type="text"
                        inputMode={c.type === "number" ? "decimal" : undefined}
                        value={filters[c.key] ?? ""}
                        onChange={(e) => setFilter(c.key, e.target.value)}
                        aria-label={`Filtrer la colonne ${c.label}`}
                        placeholder="Filtrer…"
                        title={c.type === "number" ? "Contient… ou comparaison : >10, <=5, =3" : "Contient… (plusieurs mots : tous présents ; =texte : valeur exacte)"}
                        className={cn(
                          "h-7 w-full min-w-16 rounded-sm border border-border-input bg-bg px-1.5 text-sm font-normal text-text placeholder:text-disabled max-lg:h-9",
                          filters[c.key]?.trim() && "border-accent bg-accent-soft/40 pr-6",
                          c.align === "right" && "text-right",
                        )}
                      />
                      {filters[c.key]?.trim() && (
                        <button
                          type="button"
                          onClick={() => setFilter(c.key, "")}
                          aria-label={`Effacer le filtre ${c.label}`}
                          className="absolute right-1 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-xs text-muted hover:text-text"
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      )}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className={cn("border-b border-border last:border-0", rowH)}>
                  {selectable && <td className="px-3" />}
                  {columns.map((c) => (
                    <td key={c.key} className="px-3"><Skeleton className="h-3.5 w-3/4" /></td>
                  ))}
                </tr>
              ))}
            {!loading &&
              visible.map((r) => {
                const selected = sel.has(r.key);
                return (
                  <tr
                    key={r.key}
                    aria-selected={selectable ? selected : undefined}
                    className={cn("border-b border-border last:border-0 hover:bg-surface", rowH, selected && "bg-accent-soft hover:bg-accent-soft", r.className)}
                  >
                    {selectable && (
                      <td className="px-3">
                        <Checkbox
                          aria-label={`Sélectionner la ligne ${r.key}`}
                          checked={selected}
                          onCheckedChange={() => {
                            const n = new Set(sel);
                            if (n.has(r.key)) n.delete(r.key);
                            else n.add(r.key);
                            setSel(n);
                          }}
                        />
                      </td>
                    )}
                    {columns.map((c) => (
                      <td key={c.key} className={cn("px-3 py-1.5", c.align === "right" && "text-right tabular", c.className ?? "whitespace-nowrap")}>
                        {r.cells[c.key] ?? <span className="text-disabled">—</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
          </tbody>
        </table>
        {!loading && rows.length === 0 && empty}
        {!loading && rows.length > 0 && visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <p className="font-semibold">Aucune ligne ne correspond aux filtres</p>
            <button className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline" onClick={clearFilters}>
              <FilterX className="size-3.5" aria-hidden /> Effacer les filtres
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Filtre d'une colonne à choix : « Tous » ou une des valeurs présentes (filtre exact « =valeur »). */
function ChoiceFilter({ column, rows, value, onChange }: { column: GridColumn; rows: GridRow[]; value: string; onChange: (v: string) => void }) {
  const options = React.useMemo(() => choiceOptions(rows, column.key), [rows, column.key]);
  const known = value === "" || options.some((o) => `=${o.label}` === value);
  const active = value.trim() !== "";
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={`Filtrer la colonne ${column.label}`}
      title="Afficher seulement les lignes ayant cette valeur"
      className={cn(
        "h-7 w-full min-w-16 max-w-44 rounded-sm border border-border-input bg-bg px-1 text-sm font-normal text-text max-lg:h-9",
        active ? "border-accent bg-accent-soft/40" : "text-muted",
      )}
    >
      <option value="">Tous</option>
      {options.map((o) => (
        <option key={o.label} value={`=${o.label}`}>
          {o.label || EMPTY_CHOICE} ({o.count})
        </option>
      ))}
      {!known && <option value={value}>{value.replace(/^=/, "")} (0)</option>}
    </select>
  );
}
