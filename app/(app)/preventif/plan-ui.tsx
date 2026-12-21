import { Badge } from "@/components/ui/badge";
import { intervalLabel } from "@/lib/domain/preventive";
import type { PlanRow } from "@/lib/data/preventive";
import { cn } from "@/lib/cn";

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDay = (d: string) => dayFmt.format(new Date(`${d}T12:00:00Z`));
const num = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

export function triggerLabel(p: Pick<PlanRow, "triggerKind" | "intervalValue" | "intervalUnit" | "counterStep" | "meterUnit" | "meterName" | "minThreshold" | "maxThreshold">) {
  if (p.triggerKind === "calendar" && p.intervalValue && p.intervalUnit) return intervalLabel(p.intervalValue, p.intervalUnit);
  if (p.triggerKind === "counter" && p.counterStep) return `Toutes les ${num(p.counterStep)} ${p.meterUnit ?? ""}`.trim();
  if (p.triggerKind === "measure") {
    const parts = [p.minThreshold !== null ? `< ${num(p.minThreshold)}` : null, p.maxThreshold !== null ? `> ${num(p.maxThreshold)}` : null].filter(Boolean);
    return `${p.meterName ?? "Mesure"} ${parts.join(" ou ")} ${p.meterUnit ?? ""}`.trim();
  }
  return "—";
}

export function PlanStatusBadge({ p }: { p: Pick<PlanRow, "status" | "late"> }) {
  if (p.status === "suspended") return <Badge tone="neutral">Suspendu</Badge>;
  if (p.status === "draft") return <Badge tone="neutral">Brouillon</Badge>;
  if (p.late) return <Badge tone="danger" dot>En retard</Badge>;
  return <Badge tone="success" dot>Actif</Badge>;
}

/** Prochaine échéance, lisible : date (calendrier), valeur à atteindre (compteur), seuil (mesure). */
export function NextDue({ p, today }: { p: PlanRow; today: string }) {
  if (p.status !== "active") return <span className="text-muted">—</span>;
  if (p.triggerKind === "calendar") {
    // Un BT est ouvert : c'est son échéance qui compte (la suivante attend sa clôture).
    const day = p.openWoDueDay ?? p.nextDueDay;
    if (!day) return <span className="text-muted">—</span>;
    const d = daysBetween(today, day);
    return (
      <span>
        <span className="tabular">{fmtDay(day)}</span>
        <span className={cn("block text-xs", d < 0 ? "font-medium text-danger" : "text-muted")}>
          {d < 0 ? `en retard de ${-d} j` : d === 0 ? "aujourd'hui" : `dans ${d} j`}
          {p.openWoNumber && ` · ${p.openWoNumber}`}
        </span>
      </span>
    );
  }
  if (p.triggerKind === "counter" && p.counterStep !== null) {
    const target = (p.lastCounterValue ?? 0) + p.counterStep;
    const cur = p.currentValue ?? p.lastCounterValue ?? 0;
    const pct = Math.max(0, Math.min(100, ((cur - (p.lastCounterValue ?? 0)) / p.counterStep) * 100));
    const left = target - cur;
    return (
      <span className="block min-w-36">
        <span className="tabular">à {num(target)} {p.meterUnit}</span>
        <span className={cn("block text-xs tabular", left <= 0 ? "font-medium text-danger" : "text-muted")}>
          {p.currentValue === null ? "aucun relevé" : left <= 0 ? `atteint (${num(cur)} ${p.meterUnit})` : `reste ${num(left)} ${p.meterUnit} (relevé ${num(cur)})`}
        </span>
        <span className="mt-1 block h-1 overflow-hidden rounded-pill bg-surface-sunken" aria-hidden>
          <span className={cn("block h-full rounded-pill", pct >= 100 ? "bg-danger" : pct >= 85 ? "bg-warning-strong" : "bg-accent")} style={{ width: `${pct}%` }} />
        </span>
      </span>
    );
  }
  if (p.triggerKind === "measure") {
    return (
      <span className="text-sm">
        Sur relevé hors seuil
        <span className="block text-xs text-muted tabular">
          {p.currentValue === null ? "aucun relevé" : `dernier : ${num(p.currentValue)} ${p.meterUnit}`}
        </span>
      </span>
    );
  }
  return <span className="text-muted">—</span>;
}
