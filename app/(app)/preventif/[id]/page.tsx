import Link from "next/link";
import { GridTable } from "@/components/ui/grid-table";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { getPlan, todayParis } from "@/lib/data/preventive";
import { listDocuments } from "@/lib/data/documents";
import { DocumentsPanel } from "@/components/documents-panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, Breadcrumb, Card, DescriptionList } from "@/components/ui/display";
import { fmtDateTime, fmtMinutes, fmtQty } from "@/lib/format";
import { StatusBadge, statusLabels } from "@/components/ui/badge";
import { PlanStatusButton } from "../plan-buttons";
import { NextDue, PlanStatusBadge, fmtDay, triggerLabel } from "../plan-ui";

export const metadata = { title: "Plan préventif — Octopus" };

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cree?: string }> }) {
  const user = await requirePermission("preventive", "read");
  const { id } = await params;
  const sp = await searchParams;
  const p = await getPlan(user, id);
  if (!p) notFound();
  const canEdit = can(user, "preventive", "update");
  const today = todayParis();
  const doneCount = p.history.filter((h) => h.status === "closed").length;
  const docs = await listDocuments(user, "preventive_plan", p.id);

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Plans préventifs", href: "/preventif" }, { label: p.name }]} />
      {sp.cree && (
        <Alert tone="success" title="Bon de travail créé">
          Le plan arrivait à échéance : {sp.cree.split(",").join(", ")} a été créé et attend d&apos;être réalisé.
        </Alert>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-xl font-[650]">{p.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <PlanStatusBadge p={p} />
            {p.woType === "regulatory" && <Badge tone="info">Réglementaire</Badge>}
            <span className="text-sm text-muted">{triggerLabel(p)}</span>
          </div>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <PlanStatusButton id={p.id} status={p.status} />
            <Button asChild variant="secondary">
              <Link href={`/preventif/${p.id}/modifier`}><Pencil /> Modifier</Link>
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Résumé">
          <DescriptionList
            cols={2}
            items={[
              { label: "Équipement", value: <Link href={`/equipements/${p.equipmentId}`} className="text-accent hover:underline"><span className="font-mono text-sm">{p.equipmentCode}</span> {p.equipmentName}</Link> },
              { label: "Déclenchement", value: triggerLabel(p) },
              { label: "Prochaine échéance", value: <NextDue p={p} today={today} /> },
              {
                label: "Bon en cours",
                value: p.openWoId ? (
                  <Link href={`/bons/${p.openWoId}`} className="font-mono text-accent hover:underline">{p.openWoNumber}</Link>
                ) : (
                  "Aucun"
                ),
              },
              { label: "Dernière réalisation", value: p.lastDoneAt ? fmtDateTime(p.lastDoneAt) : "—" },
              { label: "Durée estimée", value: p.estimatedMinutes ? fmtMinutes(p.estimatedMinutes) : "—" },
              { label: "Intervenant par défaut", value: p.technician ?? "À planifier" },
              { label: "Priorité", value: `P${p.priority}` },
              ...(p.triggerKind === "calendar"
                ? [
                    { label: "Création du bon", value: p.leadDays ? `${p.leadDays} jour(s) avant l'échéance` : "Le jour de l'échéance" },
                    { label: "Recalcul", value: p.rescheduleFrom === "completion" ? "Depuis la date de réalisation" : "Depuis la date prévue" },
                  ]
                : []),
              ...(p.meterId
                ? [{ label: p.triggerKind === "counter" ? "Compteur" : "Mesure", value: <Link href={`/releves/${p.meterId}`} className="text-accent hover:underline">{p.meterName} ({p.meterUnit})</Link> }]
                : []),
            ]}
          />
          {p.instructions && (
            <div className="mt-4 border-t border-border pt-3">
              <h4 className="text-sm font-semibold">Consignes</h4>
              <p className="mt-1 whitespace-pre-line text-base">{p.instructions}</p>
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-5">
          {p.triggerKind === "calendar" && p.upcoming.length > 0 && (
            <Card title="Prochaines échéances">
              <ol className="flex flex-col gap-1.5 text-base">
                {p.upcoming.map((d, i) => (
                  <li key={d} className="flex items-center justify-between gap-2 tabular">
                    <span className={i === 0 ? "font-medium" : undefined}>{fmtDay(d)}</span>
                    {i === 0 && p.openWoDueDay === d && <Badge tone="accent">BT créé</Badge>}
                  </li>
                ))}
              </ol>
              {p.rescheduleFrom === "completion" && <p className="mt-2 text-sm text-muted">Indicatif : chaque date dépendra de la clôture du bon précédent.</p>}
            </Card>
          )}
          <Card title={p.taskListName ? `Opérations — ${p.taskListName}` : "Opérations"}>
            {p.steps.length === 0 ? (
              <p className="text-base text-muted">Pas de gamme : les bons n&apos;auront pas de liste d&apos;opérations à cocher.</p>
            ) : (
              <ol className="flex list-decimal flex-col gap-1 pl-5 text-base">
                {p.steps.map((s) => (
                  <li key={s.position}>
                    {s.label}
                    {s.durationMinutes > 0 && <span className="text-sm text-muted"> · {fmtMinutes(s.durationMinutes)}</span>}
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title="Pièces à prévoir">
            {p.parts.length === 0 ? (
              <p className="text-base text-muted">Aucune.</p>
            ) : (
              <ul className="divide-y divide-border">
                {p.parts.map((x) => (
                  <li key={x.partId} className="flex justify-between gap-2 py-1.5">
                    <Link href={`/pieces/${x.partId}`} className="min-w-0 hover:underline"><span className="font-mono text-sm">{x.reference}</span> {x.name}</Link>
                    <span className="tabular text-muted">{fmtQty(x.quantity)} {x.unit}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <DocumentsPanel
        target="preventive_plan"
        id={p.id}
        rows={docs.rows}
        canAdd={docs.canAdd}
        intro="Ces documents sont repris automatiquement sur chaque BT généré par ce plan (mode opératoire, check-list, consignes…)."
        removeNote="Le document ne sera plus repris sur les prochains bons. Les bons déjà créés le gardent."
      />

      <Card title={`Historique des interventions${doneCount ? ` (${doneCount} réalisée${doneCount > 1 ? "s" : ""})` : ""}`}>
        {p.history.length === 0 ? (
          <p className="text-base text-muted">Aucun bon de travail créé par ce plan pour l&apos;instant.</p>
        ) : (
          <div className="-m-4">
            <GridTable
              caption="Bons de travail créés par ce plan"
              bare
              minWidth="520px"
              columns={[
                { key: "number", label: "Bon", className: "whitespace-nowrap font-mono" },
                { key: "due", label: "Échéance", type: "date", className: "whitespace-nowrap tabular" },
                { key: "status", label: "Statut", choice: true },
                { key: "closed", label: "Clôturé le", type: "date", className: "whitespace-nowrap tabular" },
                { key: "minutes", label: "Temps passé", align: "right", type: "number" },
              ]}
              rows={p.history.map((h) => ({
                key: h.id,
                cells: {
                  number: <Link href={`/bons/${h.id}`} className="text-accent hover:underline">{h.number}</Link>,
                  due: h.dueDay ? fmtDay(h.dueDay) : undefined,
                  status: <StatusBadge kind="work_order" status={h.status as never} />,
                  closed: h.closedAt ? fmtDateTime(h.closedAt) : undefined,
                  minutes: h.minutes ? fmtMinutes(h.minutes) : undefined,
                },
                sort: { number: h.number, due: h.dueDay, status: (statusLabels.work_order as Record<string, string>)[h.status] ?? h.status, closed: h.closedAt ? new Date(h.closedAt).toISOString() : null, minutes: h.minutes ? h.minutes / 60 : null },
                text: { due: h.dueDay ? fmtDay(h.dueDay) : "", closed: h.closedAt ? fmtDateTime(h.closedAt) : "", minutes: h.minutes ? fmtMinutes(h.minutes) : "" },
              }))}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
