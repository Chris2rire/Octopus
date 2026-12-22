"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Building2, Factory, MapPin, Cog, Layers, Check } from "lucide-react";
import { GridTable, type GridColumn, type GridRow, type GridValue } from "./grid-table";
import { cn } from "@/lib/cn";

/* ---------------- DataTable : tableau d'objets, tri et filtre par colonne (voir GridTable) ---------------- */

export type Column<R> = {
  key: string;
  header: string;
  align?: "left" | "right";
  mono?: boolean;
  sortable?: boolean;
  filterable?: boolean;
  type?: GridColumn["type"];
  /** Valeurs à choix : filtre en liste déroulante (le texte filtré est `text`, sinon `value`, sinon la propriété). */
  choice?: boolean;
  width?: string;
  render?: (row: R) => React.ReactNode;
  /** Valeur de tri (par défaut : la propriété `key` de la ligne). */
  value?: (row: R) => GridValue;
  /** Texte de filtre, s'il diffère de la valeur (libellé d'un statut, date affichée…). */
  text?: (row: R) => string | null | undefined;
};

export function DataTable<R extends { id: string; overdue?: boolean }>({
  columns,
  rows,
  loading,
  empty,
  selectable,
  dense,
  caption,
  defaultSort,
  storageKey,
}: {
  columns: Column<R>[];
  rows: R[];
  loading?: boolean;
  empty?: React.ReactNode;
  selectable?: boolean;
  dense?: boolean;
  caption: string;
  defaultSort?: { key: string; dir: "asc" | "desc" };
  storageKey?: string;
}) {
  const cols: GridColumn[] = columns.map((c) => ({
    key: c.key, label: c.header, align: c.align, type: c.type, choice: c.choice, sortable: c.sortable, filterable: c.filterable, width: c.width,
    className: cn("whitespace-nowrap", c.mono && "font-mono text-sm"),
  }));
  const gridRows: GridRow[] = rows.map((r) => {
    const cells: GridRow["cells"] = {};
    const sort: GridRow["sort"] = {};
    const text: NonNullable<GridRow["text"]> = {};
    for (const c of columns) {
      const raw = (r as Record<string, unknown>)[c.key];
      const v = c.value ? c.value(r) : raw instanceof Date ? raw.toISOString() : (raw as GridValue);
      sort[c.key] = v;
      if (c.text) text[c.key] = c.text(r);
      cells[c.key] = c.render ? c.render(r) : raw === null || raw === undefined || raw === "" ? undefined : String(raw);
    }
    return { key: r.id, cells, sort, text, className: r.overdue ? "shadow-[inset_3px_0_0_var(--mm-danger)]" : undefined };
  });
  return (
    <GridTable
      caption={caption}
      columns={cols}
      rows={gridRows}
      loading={loading}
      empty={empty}
      selectable={selectable}
      dense={dense}
      defaultSort={defaultSort ?? null}
      storageKey={storageKey}
    />
  );
}

/* ---------------- Tree (arborescence du patrimoine) ---------------- */

export type TreeNode = { id: string; label: string; code?: string; kind: "site" | "building" | "floor" | "zone" | "line" | "other" | "equipment"; href?: string; children?: TreeNode[]; stopped?: boolean };
const kindIcon = { site: Factory, building: Building2, floor: Building2, zone: MapPin, line: Layers, other: MapPin, equipment: Cog };

export function Tree({ nodes, label, defaultExpanded = [] }: { nodes: TreeNode[]; label: string; defaultExpanded?: string[] }) {
  const [open, setOpen] = React.useState<Set<string>>(new Set(defaultExpanded));
  const [selected, setSelected] = React.useState<string | null>(null);
  const router = useRouter();
  const choose = (n: TreeNode) => {
    setSelected(n.id);
    if (n.href) router.push(n.href);
  };
  const toggle = (id: string) => {
    const n = new Set(open);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setOpen(n);
  };
  const render = (list: TreeNode[], level: number): React.ReactNode =>
    list.map((n) => {
      const Icon = kindIcon[n.kind];
      const has = !!n.children?.length;
      const isOpen = open.has(n.id);
      return (
        <li key={n.id} role="treeitem" aria-expanded={has ? isOpen : undefined} aria-selected={selected === n.id} aria-level={level + 1}>
          <div
            data-tree-row
            tabIndex={0}
            onClick={() => (n.href ? choose(n) : n.children?.length ? toggle(n.id) : setSelected(n.id))}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" && has && !isOpen) toggle(n.id);
              if (e.key === "ArrowLeft" && has && isOpen) toggle(n.id);
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (n.href) choose(n);
                else if (has) toggle(n.id);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const all = Array.from(e.currentTarget.closest("[role=tree]")!.querySelectorAll<HTMLElement>("[data-tree-row]"));
                const i = all.indexOf(e.currentTarget);
                all[e.key === "ArrowDown" ? Math.min(i + 1, all.length - 1) : Math.max(i - 1, 0)]?.focus();
              }
            }}
            style={{ paddingLeft: 8 + level * 16 }}
            className={cn(
              "flex h-8 cursor-pointer items-center gap-1.5 rounded-sm pr-2 text-base hover:bg-surface max-lg:h-11",
              selected === n.id && "bg-accent-soft font-medium text-accent hover:bg-accent-soft",
            )}
          >
            {has ? (
              <button
                tabIndex={-1}
                aria-hidden
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(n.id);
                }}
                className="flex size-5 items-center justify-center rounded-xs text-muted hover:bg-surface-sunken"
              >
                {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </button>
            ) : (
              <span className="size-5" />
            )}
            <Icon className={cn("size-4 shrink-0", selected === n.id ? "text-accent" : "text-muted")} aria-hidden />
            {n.code && <span className="shrink-0 whitespace-nowrap font-mono text-sm text-muted">{n.code}</span>}
            <span className="truncate">{n.label}</span>
            {n.stopped && <span className="ml-auto shrink-0 whitespace-nowrap rounded-pill bg-danger-soft px-1.5 text-xs font-medium text-danger">À l&apos;arrêt</span>}
          </div>
          {has && isOpen && <ul role="group">{render(n.children!, level + 1)}</ul>}
        </li>
      );
    });
  return (
    <ul role="tree" aria-label={label} className="flex flex-col">
      {render(nodes, 0)}
    </ul>
  );
}

/* ---------------- Stepper ---------------- */

export function Stepper({ steps, current, errorAt }: { steps: string[]; current: number; errorAt?: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => {
        const state = errorAt === i ? "error" : i < current ? "done" : i === current ? "active" : "todo";
        return (
          <li key={s} aria-current={state === "active" ? "step" : undefined} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className={cn("h-px w-6", i <= current ? "bg-accent" : "bg-border-strong")} />}
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-pill text-sm font-semibold tabular",
                state === "done" && "bg-success text-white",
                state === "active" && "bg-accent text-on-accent",
                state === "todo" && "bg-neutral-soft text-neutral",
                state === "error" && "bg-danger text-on-danger",
              )}
            >
              {state === "done" ? <Check className="size-4" strokeWidth={3} aria-label="terminée" /> : i + 1}
            </span>
            <span className={cn("text-base", state === "active" ? "font-semibold" : "text-muted", state === "error" && "text-danger")}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}
