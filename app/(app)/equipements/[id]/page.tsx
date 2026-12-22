import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardList, Inbox, MoveRight, Pencil, Plus } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { equipmentHistory, getEquipment } from "@/lib/data/equipment";
import { equipmentParts } from "@/lib/data/stock";
import { listDocuments } from "@/lib/data/documents";
import { DocumentsPanel } from "@/components/documents-panel";
import { listMeters, listPlans, todayParis } from "@/lib/data/preventive";
import { NextDue, PlanStatusBadge, triggerLabel } from "../../preventif/plan-ui";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Breadcrumb, Card, DescriptionList, EmptyState } from "@/components/ui/display";
import { Tabs } from "@/components/ui/overlays";
import { criticalityLabel, equipmentStatusLabel, fmtDate, fmtDateTime, fmtMinutes, fmtMoney, fmtQty, woTypeLabel } from "@/lib/format";
import { cn } from "@/lib/cn";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Équipement — Octopus`, other: { id: (await params).id } };
}

const statusTone = { active: "success", stopped: "danger", scrapped: "neutral" } as const;

export default async function EquipmentDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ onglet?: string }> }) {
  const user = await requirePermission("equipment", "read");
  const { id } = await params;
  const { onglet } = await searchParams;
  const e = await getEquipment(user, id);
  if (!e) notFound();
  const history = await equipmentHistory(e.id);
  const closed = history.filter((h) => h.kind === "wo_closed");
  const canEdit = can(user, "equipment", "update");
  const canSeeParts = can(user, "stock", "read");
  const parts = canSeeParts ? await equipmentParts(user, id) : [];
  const canSeePrev = can(user, "preventive", "read");
  const [plans, meters, docs] = await Promise.all([
    canSeePrev ? listPlans(user, { equipmentId: id }) : Promise.resolve([]),
    can(user, "meters", "read") ? listMeters(user, { equipmentId: id }) : Promise.resolve([]),
    listDocuments(user, "equipment", id),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Équipements", href: "/equipements" }, { label: e.code }]} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm text-muted">{e.code}</p>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-[650]">
            <span className="break-words">{e.name}</span>
            <Badge tone={statusTone[e.status]} dot>{equipmentStatusLabel[e.status]}</Badge>
          </h1>
          <p className="text-sm text-muted">
            {e.siteName}
            {e.locationPath && ` › ${e.locationPath}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Button asChild variant="secondary">
              <Link href={`/equipements/${e.id}/modifier`}><Pencil /> Modifier</Link>
            </Button>
          )}
          {can(user, "work_requests", "create") && (
            <Button asChild>
              <Link href={`/demandes/nouvelle?equipement=${e.id}`}><Plus /> Signaler un problème</Link>
            </Button>
          )}
        </div>
      </div>

      <Card>
        <Tabs
          defaultValue={onglet === "historique" || onglet === "documents" ? onglet : "general"}
          tabs={[
            {
              value: "general",
              label: "Général",
              content: (
                <div className="flex flex-col gap-6">
                  <DescriptionList
                    items={[
                      { label: "Famille", value: e.familyName },
                      { label: "Criticité", value: criticalityLabel[e.criticality] },
                      { label: "Équipement parent", value: e.parentId ? <Link className="text-accent hover:underline" href={`/equipements/${e.parentId}`}><span className="font-mono">{e.parentCode}</span> {e.parentName}</Link> : null },
                      { label: "Fabricant", value: e.manufacturer },
                      { label: "Modèle", value: e.model },
                      { label: "N° de série", value: e.serialNumber && <span className="font-mono">{e.serialNumber}</span> },
                      { label: "Mise en service", value: e.commissionedOn ? fmtDate(e.commissionedOn) : null },
                      { label: "Valeur d'achat", value: e.purchaseValueCents != null ? <span className="tabular">{fmtMoney(e.purchaseValueCents)}</span> : null },
                      { label: "Interventions clôturées", value: <span className="tabular">{closed.length}</span> },
                    ]}
                  />
                  {e.notes && (
                    <div>
                      <p className="text-sm text-muted">Notes</p>
                      <p className="mt-0.5 whitespace-pre-line">{e.notes}</p>
                    </div>
                  )}
                  {e.children.length > 0 && (
                    <div>
                      <p className="mb-2 text-sm text-muted">Sous-équipements</p>
                      <ul className="flex flex-col gap-1">
                        {e.children.map((c) => (
                          <li key={c.id}>
                            <Link href={`/equipements/${c.id}`} className="text-accent hover:underline">
                              <span className="font-mono">{c.code}</span> {c.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-sm text-muted">Fiche créée le {fmtDate(e.createdAt)} · modifiée le {fmtDateTime(e.updatedAt)}</p>
                </div>
              ),
            },
            {
              value: "historique",
              label: "Historique",
              count: history.length,
              content:
                history.length === 0 ? (
                  <EmptyState icon={<ClipboardList />} title="Aucun événement pour l'instant">
                    Les demandes, les bons de travail et les déplacements de cet équipement apparaîtront ici.
                  </EmptyState>
                ) : (
                  <ol className="relative flex flex-col gap-4 border-l border-border pl-6">
                    {history.map((h, i) => (
                      <li key={i} className="relative">
                        <span
                          aria-hidden
                          className={cn(
                            "absolute -left-[31px] top-1 flex size-[18px] items-center justify-center rounded-pill border-2 border-bg",
                            h.kind === "wo_closed" ? "bg-success" : h.kind === "wo_open" ? "bg-accent" : h.kind === "request" ? "bg-warning-strong" : "bg-neutral",
                          )}
                        />
                        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                          <time dateTime={new Date(h.at).toISOString()}>{fmtDateTime(h.at)}</time>
                          {h.ref && <span className="font-mono">{h.ref}</span>}
                          {h.woType && <Badge tone={h.woType === "preventive" ? "info" : h.woType === "regulatory" ? "warning" : "accent"}>{woTypeLabel[h.woType]}</Badge>}
                          {h.kind === "request" && h.status && <StatusBadge kind="work_request" status={h.status as "new"} />}
                          {h.kind === "wo_open" && h.status && <StatusBadge kind="work_order" status={h.status as "draft"} />}
                          {h.kind === "move" && <MoveRight className="size-4" aria-hidden />}
                          {h.kind === "request" && <Inbox className="size-4" aria-hidden />}
                        </div>
                        <p className="mt-0.5 font-medium">
                          {h.href ? <Link href={h.href} className="hover:text-accent hover:underline">{h.title}</Link> : h.title}
                        </p>
                        {h.detail && <p className="text-base text-muted">{h.detail}</p>}
                        {h.minutes ? <p className="text-sm text-muted">Temps passé : {fmtMinutes(h.minutes)}</p> : null}
                      </li>
                    ))}
                  </ol>
                ),
            },
            {
              value: "preventif",
              label: "Préventif",
              count: plans.length || undefined,
              disabled: !canSeePrev,
              content: (
                <div className="flex flex-col gap-4 py-2">
                  {plans.length === 0 ? (
                    <p className="text-base text-muted">Aucun plan préventif sur cet équipement.</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {plans.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                          <span className="min-w-0">
                            <Link href={`/preventif/${p.id}`} className="font-medium text-accent hover:underline">{p.name}</Link>
                            <span className="block text-sm text-muted">{triggerLabel(p)}</span>
                          </span>
                          <span className="flex items-start gap-3 text-sm">
                            <NextDue p={p} today={todayParis()} />
                            <PlanStatusBadge p={p} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {meters.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold">Compteurs et mesures</h4>
                      <ul className="mt-1 flex flex-wrap gap-2">
                        {meters.map((m) => (
                          <li key={m.id}>
                            <Link href={`/releves/${m.id}`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-sm hover:bg-surface">
                              {m.name} : <strong className="tabular">{m.lastValue !== null ? `${m.lastValue.toLocaleString("fr-FR")} ${m.unit}` : "—"}</strong>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {can(user, "preventive", "create") && (
                    <Link href={`/preventif/nouveau?equipement=${id}`} className="self-start text-sm font-medium text-accent hover:underline">Créer un plan pour cet équipement</Link>
                  )}
                </div>
              ),
            },
            {
              value: "pieces",
              label: "Pièces",
              count: parts.length || undefined,
              disabled: !canSeeParts,
              content: parts.length === 0 ? (
                <p className="py-4 text-base text-muted">
                  Aucune pièce associée. Associez des pièces depuis la fiche d&apos;une pièce (section « Équipements qui utilisent cette pièce »).
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {parts.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <Link href={`/pieces/${p.id}`} className="min-w-0 hover:underline">
                        <span className="font-mono text-sm">{p.reference}</span> {p.name}
                      </Link>
                      <span className="text-sm text-muted tabular">
                        {fmtQty(p.quantity)} {p.unit} sur l&apos;équipement ·{" "}
                        <span className={p.stock > 0 ? undefined : "font-medium text-danger"}>{p.stock > 0 ? `${fmtQty(p.stock)} ${p.unit} en stock` : "en rupture"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ),
            },
            {
              value: "documents",
              label: "Documents",
              count: docs.rows.length,
              content: (
                <DocumentsPanel
                  bare
                  target="equipment"
                  id={e.id}
                  rows={docs.rows}
                  canAdd={docs.canAdd}
                  title={`Documents de ${e.code}`}
                  intro="Notices, schémas, plans, certificats… Ils sont aussi visibles depuis chaque bon de travail de l'équipement."
                />
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
