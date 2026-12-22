import { notFound } from "next/navigation";
import { GridTable } from "@/components/ui/grid-table";
import { History } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { Breadcrumb, EmptyState, PageHeader } from "@/components/ui/display";
import { Badge } from "@/components/ui/badge";
import { EXTERNAL_JOBS, jobDef } from "@/lib/jobs/catalog";
import { jobHistory } from "@/lib/jobs/engine";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Historique d'une tâche — Octopus" };
export const dynamic = "force-dynamic";

const duration = (a: Date, b: Date | null) => {
  if (!b) return "—";
  const s = Math.max(0, Math.round((b.getTime() - a.getTime()) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
};

/** Résumé lisible d'une exécution, quelle que soit la tâche. */
function summaryOf(d: Record<string, unknown> | null) {
  if (!d) return null;
  if (typeof d.summary === "string") return d.summary;
  const created = Array.isArray(d.created) ? (d.created as string[]) : null;
  const errors = Array.isArray(d.errors) ? (d.errors as string[]) : [];
  if (created) {
    const base = created.length ? `${created.length} BT créé(s) : ${created.slice(0, 10).join(", ")}${created.length > 10 ? "…" : ""}` : "Aucun BT à créer.";
    return errors.length ? `${base} ${errors.length} erreur(s) : ${errors[0]}` : base;
  }
  return null;
}

export default async function JobHistoryPage({ params }: { params: Promise<{ key: string }> }) {
  await requirePermission("admin", "read");
  const { key } = await params;
  const label = jobDef(key)?.label ?? EXTERNAL_JOBS.find((e) => e.key === key)?.label;
  if (!label) notFound();
  const runs = await jobHistory(key);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Tâches planifiées", href: "/taches" }, { label }]} />
      <PageHeader title={label} description="Les 100 dernières exécutions. Les traces de plus de 6 mois sont effacées automatiquement." />
      {runs.length === 0 ? (
        <EmptyState icon={<History className="size-6" />} title="Aucune exécution pour le moment">Les exécutions apparaîtront ici dès le prochain lancement.</EmptyState>
      ) : (
        <GridTable
          caption={`Exécutions de la tâche ${label}`}
          columns={[
            { key: "start", label: "Début", type: "date", className: "whitespace-nowrap tabular" },
            { key: "duration", label: "Durée", type: "number", className: "whitespace-nowrap tabular" },
            { key: "result", label: "Résultat", choice: true },
            { key: "source", label: "Origine", choice: true, className: "text-muted" },
            { key: "detail", label: "Détail", className: "min-w-64" },
          ]}
          rows={runs.map((r) => {
            const secs = r.finishedAt ? Math.max(0, Math.round((r.finishedAt.getTime() - r.startedAt.getTime()) / 1000)) : null;
            const result = r.ok === null ? "En cours" : r.ok ? "OK" : "Échec";
            return {
              key: String(r.id),
              cells: {
                start: fmtDateTime(r.startedAt),
                duration: duration(r.startedAt, r.finishedAt),
                result: r.ok === null ? <Badge tone="info">En cours</Badge> : r.ok ? <Badge tone="success">OK</Badge> : <Badge tone="danger">Échec</Badge>,
                source: (r.details?.source as string | undefined) ?? undefined,
                detail: summaryOf(r.details) ?? undefined,
              },
              sort: { start: r.startedAt.toISOString(), duration: secs, result, source: (r.details?.source as string | undefined) ?? null, detail: summaryOf(r.details) },
              text: { start: fmtDateTime(r.startedAt), duration: duration(r.startedAt, r.finishedAt) },
            };
          })}
        />
      )}
    </div>
  );
}
