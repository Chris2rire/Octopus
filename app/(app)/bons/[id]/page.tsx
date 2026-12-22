import Link from "next/link";
import { notFound } from "next/navigation";
import { Info, Printer } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listDocuments } from "@/lib/data/documents";
import { DocumentsPanel } from "@/components/documents-panel";
import { allowedTransitions, getWorkOrder, openTimer, techniciansFor } from "@/lib/data/workorders";
import { sql } from "@/lib/db";
import { Alert, Breadcrumb, Card, DescriptionList } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import { Badge, PriorityIndicator, StatusBadge } from "@/components/ui/badge";
import { fmtDateTime, fmtMinutes, fmtMoney, toLocalInput, woTypeLabel } from "@/lib/format";
import { EditWorkOrder, LaborPanel, ReportPanel, StatusActions, ReopenButton } from "./wo-panels";
import { WorkOrderPartsPanel } from "./parts-panel";
import { StepsPanel } from "./steps-panel";
import { planPartsForWorkOrder, workOrderSteps } from "@/lib/data/preventive";
import { equipmentParts, partsForPicker, storesFor, workOrderParts } from "@/lib/data/stock";

export const metadata = { title: "Bon de travail — Octopus" };

const typeTone = { corrective: "accent", preventive: "info", regulatory: "warning", improvement: "neutral" } as const;
const auditLabels: Record<string, string> = {
  create: "Bon de travail créé", update: "Bon de travail modifié", report: "Compte rendu enregistré",
  "labor:add": "Temps saisi", "labor:delete": "Temps supprimé", "preventive:generate": "Créé par le plan préventif",
  "document:add": "Document joint", "document:remove": "Document retiré",
};
const statusWord: Record<string, string> = {
  draft: "brouillon", planned: "planifié", in_progress: "en cours", waiting_parts: "en attente de pièces", done: "terminé", closed: "clôturé", cancelled: "annulé",
};

export default async function WorkOrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ depuis?: string }> }) {
  const user = await requirePermission("work_orders", "read");
  const { id } = await params;
  const { depuis } = await searchParams;
  const w = await getWorkOrder(user, id);
  if (!w) notFound();
  const manager = can(user, "work_orders", "create");
  const canUpdate = can(user, "work_orders", "update");
  const locked = w.status === "closed" || w.status === "cancelled";
  const [techs, timer, history] = await Promise.all([
    techniciansFor(user, w.siteId),
    openTimer(user),
    sql<{ at: Date; action: string; user: string | null; reason: string | null; file: string | null }[]>`
      select a.at, a.action, u.full_name as user, a.changes->>'reason' as reason, a.changes->>'file' as file from audit_log a left join users u on u.id = a.user_id
      where a.entity_type = 'work_order' and a.entity_id = ${w.id} order by a.at desc limit 30`,
  ]);
  const techOptions = techs.map((t) => ({ value: t.id, label: t.fullName }));
  const canSeeParts = can(user, "stock", "read");
  const canMoveParts = can(user, "stock", "create") || can(user, "stock", "update");
  const [partMoves, pickerParts, siteStores, eqSuggested, planSuggested, steps, docs] = await Promise.all([
    canSeeParts || w.partsCostCents ? workOrderParts(w.id) : Promise.resolve([]),
    canMoveParts && !locked ? partsForPicker(user, { siteId: w.siteId }) : Promise.resolve([]),
    canMoveParts && !locked ? storesFor(user, { siteId: w.siteId }) : Promise.resolve([]),
    canMoveParts && !locked && w.equipmentId ? equipmentParts(user, w.equipmentId) : Promise.resolve([]),
    canMoveParts && !locked && w.preventivePlanId ? planPartsForWorkOrder(w.id) : Promise.resolve([]),
    workOrderSteps(w.id),
    listDocuments(user, "work_order", w.id),
  ]);
  // Pièces prévues par le plan préventif d'abord, puis la nomenclature de l'équipement.
  const suggested = [...planSuggested, ...eqSuggested.filter((e) => !planSuggested.some((p) => p.id === e.id))];
  const totalCost = w.laborCostCents + w.partsCostCents + w.subcontractCostCents;

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Bons de travail", href: "/bons" }, { label: w.number }]} />
      {depuis === "demande" && <Alert tone="success" title={`Bon de travail ${w.number} créé à partir de la demande ${w.requestNumber ?? ""}`} />}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm text-muted">{w.number}</p>
          <h1 className="break-words text-xl font-[650]">{w.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StatusBadge kind="work_order" status={w.status} />
            <Badge tone={typeTone[w.woType]}>{woTypeLabel[w.woType]}</Badge>
            <PriorityIndicator level={w.priority} />
            {w.overdue && <Badge tone="danger" dot>En retard</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="secondary">
            <Link href={`/fiche-bt/${w.id}`} target="_blank" rel="noopener">
              <Printer /> Imprimer le BT
            </Link>
          </Button>
        {!locked && manager && (
          <EditWorkOrder
            id={w.id}
            technicians={techOptions}
            initial={{
              title: w.title, woType: w.woType, priority: String(w.priority), technicianId: w.assignedTechnicianId ?? "",
              plannedHours: w.plannedMinutes ? String(w.plannedMinutes / 60).replace(".", ",") : "",
              dueAt: w.dueAt ? toLocalInput(w.dueAt) : "", description: w.description ?? "", updatedAt: new Date(w.updatedAt).toISOString(),
            }}
          />
        )}
        </div>
      </div>

      {locked ? (
        <Alert tone="info" title={w.status === "closed" ? `Bon de travail clôturé le ${fmtDateTime(w.closedAt)} par ${w.closedBy ?? "—"}` : "Bon de travail annulé"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Il est en lecture seule.
              {w.status === "closed" && manager && " Pour corriger un temps, une pièce ou le compte rendu, rouvrez-le."}
            </span>
            {w.status === "closed" && manager && <ReopenButton id={w.id} number={w.number} />}
          </div>
        </Alert>
      ) : (
        canUpdate && <StatusActions id={w.id} status={w.status} allowed={allowedTransitions(w.status)} canCancel={manager} />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title="Travail demandé">
            {w.description ? <p className="whitespace-pre-line break-words">{w.description}</p> : <p className="text-muted">Pas de description.</p>}
          </Card>
          {steps.length > 0 && <StepsPanel woId={w.id} steps={steps} editable={canUpdate && !locked} />}
          <LaborPanel
            id={w.id}
            locked={locked}
            labor={w.labor}
            isTechnician={!!user.technicianId && canUpdate}
            myTechnicianId={user.technicianId}
            myTimer={timer ? { workOrderId: timer.workOrderId, number: timer.number, startedAt: new Date(timer.startedAt).toISOString(), kind: timer.kind } : null}
            canManageAll={manager}
            technicians={techOptions}
          />
          {(canSeeParts || partMoves.length > 0) && (
            <WorkOrderPartsPanel
              movements={partMoves}
              canMove={canMoveParts && siteStores.length > 0}
              locked={locked}
              parts={pickerParts}
              stores={siteStores}
              workOrder={{ id: w.id, number: w.number, title: w.title, siteId: w.siteId }}
              suggested={suggested}
            />
          )}
          <DocumentsPanel
            target="work_order"
            id={w.id}
            rows={docs.rows}
            canAdd={docs.canAdd}
            showOrigin
            intro={w.preventivePlanId ? "Les documents du plan préventif ont été repris à la création du bon ; ceux de l'équipement sont toujours visibles ici." : w.equipmentId ? "Les documents de l'équipement sont aussi listés ici." : undefined}
          />
          {locked ? (
            <Card title="Compte rendu">
              {w.report ? <p className="whitespace-pre-line break-words">{w.report}</p> : <p className="text-muted">Pas de compte rendu.</p>}
              {w.downtimeMinutes ? <p className="mt-3 text-sm text-muted">Arrêt de production : {fmtMinutes(w.downtimeMinutes)}</p> : null}
            </Card>
          ) : (
            canUpdate && (
              <ReportPanel
                id={w.id}
                status={w.status}
                report={w.report ?? ""}
                downtime={w.downtimeMinutes != null ? String(w.downtimeMinutes) : ""}
                equipmentStopped={w.equipmentStatus === "stopped"}
                canClose={canUpdate}
              />
            )
          )}
        </div>

        <div className="flex flex-col gap-5">
          <Card title="Détails">
            <DescriptionList
              cols={2}
              items={[
                {
                  label: "Équipement",
                  value: w.equipmentId ? (
                    <Link href={`/equipements/${w.equipmentId}`} className="text-accent hover:underline">
                      <span className="font-mono">{w.equipmentCode}</span> {w.equipmentName}
                    </Link>
                  ) : null,
                },
                { label: "Site", value: w.siteName },
                { label: "Intervenant", value: w.technician ?? <span className="text-muted">Non affecté</span> },
                { label: "Échéance", value: w.dueAt ? <span className={w.overdue ? "font-semibold text-danger" : undefined}>{fmtDateTime(w.dueAt)}</span> : null },
                { label: "Durée prévue", value: w.plannedMinutes ? fmtMinutes(w.plannedMinutes) : null },
                { label: "Commencé le", value: w.startedAt ? fmtDateTime(w.startedAt) : null },
                { label: "Terminé le", value: w.finishedAt ? fmtDateTime(w.finishedAt) : null },
                ...(w.externalRef ? [{ label: "Ancien n° (import)", value: <span className="font-mono">{w.externalRef}</span> }] : []),
                ...(w.preventivePlanId
                  ? [{ label: "Plan préventif", value: <Link className="text-accent hover:underline" href={`/preventif/${w.preventivePlanId}`}>{w.planName}</Link> }]
                  : []),
                { label: "Demande d'origine", value: w.requestId ? <Link className="font-mono text-accent hover:underline" href={`/demandes/${w.requestId}`}>{w.requestNumber}</Link> : null },
                { label: "Créé par", value: w.createdBy ? `${w.createdBy}, le ${fmtDateTime(w.createdAt)}` : fmtDateTime(w.createdAt) },
              ]}
            />
          </Card>
          {w.status === "closed" && manager && (
            <Card title="Coûts">
              <DescriptionList
                cols={2}
                items={[
                  { label: "Main-d'œuvre", value: <span className="tabular">{fmtMoney(w.laborCostCents)}</span> },
                  { label: "Pièces", value: <span className="tabular">{fmtMoney(w.partsCostCents)}</span> },
                  { label: "Sous-traitance", value: <span className="tabular">{fmtMoney(w.subcontractCostCents)}</span> },
                  { label: "Total", value: <strong className="tabular">{fmtMoney(totalCost)}</strong> },
                ]}
              />
            </Card>
          )}
          <Card title="Journal">
            <ol className="flex flex-col gap-2.5">
              {history.map((h, i) => {
                const st = h.action.startsWith("status:") ? h.action.slice(7).split("->") : null;
                return (
                  <li key={i} className="text-base">
                    <span className="block text-sm text-muted">{fmtDateTime(h.at)} · {h.user ?? "—"}</span>
                    {st && st[0] === "closed" ? (
                      <>
                        <span className="font-medium">Bon rouvert</span> (clôturé → terminé)
                        {h.reason && <span className="block text-sm text-muted">Motif : {h.reason}</span>}
                      </>
                    ) : st ? `Statut : ${statusWord[st[0]] ?? st[0]} → ${statusWord[st[1]] ?? st[1]}` : (
                      <>
                        {auditLabels[h.action] ?? h.action}
                        {h.file && <span className="block break-all text-sm text-muted">{h.file}</span>}
                      </>
                    )}
                  </li>
                );
              })}
              {history.length === 0 && <li className="text-muted">Aucun événement.</li>}
            </ol>
          </Card>
          <p className="flex items-start gap-1.5 text-sm text-muted">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> Sous-traitance et diagnostic arrivent avec les prochains écrans.
          </p>
        </div>
      </div>
    </div>
  );
}
