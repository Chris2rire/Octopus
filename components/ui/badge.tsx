import * as React from "react";
import { ArrowDown, ArrowUp, ChevronsUp, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import statusTokens from "@/lib/status-tokens.json";

export type Tone = "accent" | "info" | "success" | "warning" | "danger" | "neutral";

const tones: Record<Tone, string> = {
  accent: "bg-accent-soft text-accent",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-neutral-soft text-neutral",
};

export function Badge({
  tone = "neutral",
  dot,
  className,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-pill px-2 text-xs font-medium",
        tones[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className="size-1.5 rounded-pill bg-current" />}
      {children}
    </span>
  );
}

export const statusLabels = {
  work_order: {
    draft: "Brouillon", planned: "Planifié", in_progress: "En cours", waiting_parts: "En attente pièces",
    done: "Terminé", closed: "Clôturé", cancelled: "Annulé",
  },
  work_request: {
    new: "Nouvelle", info_requested: "Complément demandé", accepted: "Acceptée", rejected: "Refusée",
    converted: "Transformée en BT", cancelled: "Annulée",
  },
  stock: { ok: "En stock", below_min: "Sous le seuil", out: "Rupture" },
  plan: { draft: "Brouillon", active: "Actif", suspended: "Suspendu", overdue: "En retard" },
} as const;

type Kind = keyof typeof statusLabels;

/** Badge de statut : couleur ET libellé (jamais la couleur seule). */
export function StatusBadge<K extends Kind>({ kind, status }: { kind: K; status: keyof (typeof statusLabels)[K] & string }) {
  const map = statusTokens[kind] as Record<string, Tone>;
  const labels = statusLabels[kind] as Record<string, string>;
  return (
    <Badge tone={map[status] ?? "neutral"} dot className={status === "cancelled" ? "line-through decoration-1" : undefined}>
      {labels[status] ?? status}
    </Badge>
  );
}

/** Libellé d'une priorité ou d'une urgence (1 = la plus forte). */
export const priorityLabel: Record<number, string> = { 1: "Urgente", 2: "Haute", 3: "Normale", 4: "Basse" };

const priorities = {
  1: { label: "Urgente", icon: ChevronsUp, cls: "text-danger" },
  2: { label: "Haute", icon: ArrowUp, cls: "text-warning" },
  3: { label: "Normale", icon: Minus, cls: "text-neutral" },
  4: { label: "Basse", icon: ArrowDown, cls: "text-muted" },
} as const;

export function PriorityIndicator({ level }: { level: 1 | 2 | 3 | 4 }) {
  const p = priorities[level];
  const Icon = p.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm font-medium", p.cls)}>
      <Icon className="size-4" aria-hidden strokeWidth={2.25} />
      <span>
        <span className="sr-only">Priorité </span>P{level} {p.label}
      </span>
    </span>
  );
}
