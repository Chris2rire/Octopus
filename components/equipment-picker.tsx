"use client";

import * as React from "react";
import { Cog, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { controlBase, useField } from "./ui/field";

export type PickerEquipment = { id: string; code: string; name: string; siteName: string; locationName: string | null };

/**
 * Sélecteur d'équipement avec recherche (code, nom, emplacement).
 * Motif « combobox » : flèches haut/bas, Entrée pour choisir, Échap pour fermer.
 * Le scan de QR code s'ajoutera ici (onglet « Scanner ») avec les étiquettes.
 */
export function EquipmentPicker({
  name,
  items,
  defaultValue,
  size = "md",
  onChange,
}: {
  name: string;
  items: PickerEquipment[];
  defaultValue?: string;
  size?: "md" | "lg";
  /** Prévenu à chaque choix (ou retrait) d'équipement. */
  onChange?: (id: string) => void;
}) {
  const f = useField();
  const listId = React.useId();
  const [value, setValueState] = React.useState(defaultValue ?? "");
  const setValue = (v: string) => {
    setValueState(v);
    onChange?.(v);
  };
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const selected = items.find((i) => i.id === value);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const results = React.useMemo(() => {
    const q = norm(query.trim());
    const list = q ? items.filter((i) => norm(`${i.code} ${i.name} ${i.locationName ?? ""} ${i.siteName}`).includes(q)) : items;
    return list.slice(0, 50);
  }, [items, query]);

  const choose = (i: PickerEquipment) => {
    setValue(i.id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <input type="hidden" name={name} value={value} />
      {selected && !open ? (
        <div className={cn(controlBase, "flex items-center gap-2", size === "lg" ? "h-11" : "h-9 max-lg:h-11")} aria-invalid={f?.invalid || undefined}>
          <Cog className="size-4 shrink-0 text-muted" aria-hidden />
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
            <span className="font-mono text-sm">{selected.code}</span> <span>{selected.name}</span>
            <span className="text-sm text-muted"> · {selected.locationName ?? selected.siteName}</span>
            <span className="sr-only"> (cliquer pour changer)</span>
          </button>
          <button type="button" aria-label="Retirer l'équipement" onClick={() => setValue("")} className="rounded-sm p-0.5 text-muted hover:bg-surface-sunken">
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
            placeholder="Rechercher par code, nom ou emplacement"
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
              } else if (e.key === "Enter" && open && results[active]) {
                e.preventDefault();
                choose(results[active]);
              } else if (e.key === "Escape") setOpen(false);
            }}
            className={cn(controlBase, "pl-9", size === "lg" ? "h-11 text-md" : "h-9 max-lg:h-11 max-lg:text-md")}
          />
        </div>
      )}
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Équipements"
          className="absolute z-[var(--mm-z-dropdown)] mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-bg p-1 shadow-pop"
        >
          {results.length === 0 && <li className="px-2 py-2 text-base text-muted">Aucun équipement pour « {query} »</li>}
          {results.map((i, idx) => (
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
              className={cn("flex cursor-pointer flex-col rounded-sm px-2 py-1.5 max-lg:py-2.5", idx === active && "bg-accent-soft")}
            >
              <span>
                <span className="font-mono text-sm">{i.code}</span> {i.name}
              </span>
              <span className="text-sm text-muted">
                {i.siteName}
                {i.locationName && ` › ${i.locationName}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
