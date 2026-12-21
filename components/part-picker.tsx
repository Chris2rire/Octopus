"use client";

import * as React from "react";
import { Package, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmtQty } from "@/lib/format";
import { controlBase, useField } from "./ui/field";

export type PickerPart = { id: string; reference: string; name: string; unit: string; stock: { storeId: string; code: string; qty: number; bin: string | null }[] };

/**
 * Sélecteur d'article avec recherche (référence, désignation), même comportement que le sélecteur d'équipement :
 * flèches haut/bas, Entrée pour choisir, Échap pour fermer. Un code-barres scanné (douchette en mode clavier)
 * suivi de Entrée choisit directement l'article si la référence correspond exactement.
 */
export function PartPicker({
  name,
  items,
  value,
  onChange,
  storeId,
}: {
  name: string;
  items: PickerPart[];
  value: string;
  onChange: (id: string) => void;
  storeId?: string;
}) {
  const f = useField();
  const listId = React.useId();
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const selected = items.find((i) => i.id === value);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const results = React.useMemo(() => {
    const q = norm(query.trim());
    const list = q ? items.filter((i) => norm(`${i.reference} ${i.name}`).includes(q)) : items;
    return list.slice(0, 50);
  }, [items, query]);
  const qtyIn = (p: PickerPart) => {
    const rows = storeId ? p.stock.filter((s) => s.storeId === storeId) : p.stock;
    return rows.reduce((t, s) => t + s.qty, 0);
  };

  const choose = (i: PickerPart) => {
    onChange(i.id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <input type="hidden" name={name} value={value} />
      {selected && !open ? (
        <div className={cn(controlBase, "flex h-9 items-center gap-2 max-lg:h-11")} aria-invalid={f?.invalid || undefined}>
          <Package className="size-4 shrink-0 text-muted" aria-hidden />
          <button
            type="button"
            id={f?.id}
            aria-describedby={f?.describedBy}
            className="min-w-0 flex-1 truncate text-left"
            onClick={() => {
              setOpen(true);
              setTimeout(() => inputRef.current?.focus());
            }}
          >
            <span className="font-mono text-sm">{selected.reference}</span> <span>{selected.name}</span>
            <span className="sr-only"> (cliquer pour changer)</span>
          </button>
          <button type="button" aria-label="Retirer l'article" onClick={() => onChange("")} className="rounded-sm p-0.5 text-muted hover:bg-surface-sunken">
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            ref={inputRef}
            id={selected ? undefined : f?.id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
            aria-describedby={f?.describedBy}
            aria-invalid={f?.invalid || undefined}
            autoComplete="off"
            placeholder="Référence ou désignation"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActive((a) => Math.min(a + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter") {
                const exact = items.find((i) => norm(i.reference) === norm(query.trim()));
                if (exact || (open && results[active])) {
                  e.preventDefault();
                  choose(exact ?? results[active]);
                }
              } else if (e.key === "Escape") setOpen(false);
            }}
            className={cn(controlBase, "h-9 pl-9 max-lg:h-11 max-lg:text-md")}
          />
        </div>
      )}
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Articles"
          className="absolute z-[var(--mm-z-dropdown)] mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-bg p-1 shadow-pop"
        >
          {results.length === 0 && <li className="px-2 py-2 text-base text-muted">Aucun article pour « {query} »</li>}
          {results.map((i, idx) => {
            const q = qtyIn(i);
            return (
              <li
                key={i.id}
                id={`${listId}-${idx}`}
                role="option"
                aria-selected={i.id === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(i);
                }}
                onMouseEnter={() => setActive(idx)}
                className={cn("flex cursor-pointer items-baseline justify-between gap-3 rounded-sm px-2 py-1.5 max-lg:py-2.5", idx === active && "bg-accent-soft")}
              >
                <span className="min-w-0">
                  <span className="font-mono text-sm">{i.reference}</span> {i.name}
                </span>
                <span className={cn("shrink-0 text-sm tabular", q > 0 ? "text-muted" : "text-danger")}>
                  {fmtQty(q)} {i.unit}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
