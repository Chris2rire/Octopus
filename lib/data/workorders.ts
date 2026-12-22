import "server-only";
import { z } from "zod";
import type postgres from "postgres";
import { sql } from "../db";
import { onPreventiveCancelled, onPreventiveClosed } from "./preventive";
import { can, visibleSites, type CurrentUser } from "../auth";

export type WoStatus = "draft" | "planned" | "in_progress" | "waiting_parts" | "done" | "closed" | "cancelled";
export type WoType = "corrective" | "preventive" | "regulatory" | "improvement";

export type WorkOrderRow = {
  id: string; number: string; title: string; woType: WoType; priority: 1 | 2 | 3 | 4; status: WoStatus;
  dueAt: Date | null; plannedStart: Date | null; plannedMinutes: number; equipmentId: string | null; equipmentCode: string | null;
  equipmentName: string | null; technician: string | null; overdue: boolean; closedAt: Date | null;
};

export type WoFilter = { view?: "open" | "late" | "mine" | "closed" | "all"; q?: string; type?: string; equipmentId?: string };

export async function listWorkOrders(user: CurrentUser, f: WoFilter = {}) {
  const sites = visibleSites(user);
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  const view = f.view ?? "open";
  const mine = view === "mine" ? user.technicianId ?? "00000000-0000-0000-0000-000000000000" : null;
  return sql<WorkOrderRow[]>`
    select w.id, w.number, w.title, w.wo_type, w.priority, w.status, w.due_at, w.planned_start, w.planned_minutes, w.closed_at,
           w.equipment_id, e.code as equipment_code, e.name as equipment_name, t.full_name as technician,
           (w.due_at < now() and w.status not in ('done','closed','cancelled')) as overdue
    from work_orders w
    left join equipment e on e.id = w.equipment_id
    left join technicians t on t.id = w.assigned_technician_id
    where (${sites}::uuid[] is null or w.site_id = any(${sites}::uuid[]))
      and (${q}::text is null or w.number ilike ${q} or w.title ilike ${q} or e.code ilike ${q} or e.name ilike ${q})
      and (${f.type ?? null}::text is null or w.wo_type = ${f.type ?? null})
      and (${f.equipmentId ?? null}::uuid is null or w.equipment_id = ${f.equipmentId ?? null})
      and (${mine}::uuid is null or w.assigned_technician_id = ${mine})
      and case ${view}
            when 'open' then w.status not in ('closed','cancelled')
            when 'mine' then w.status not in ('closed','cancelled')
            when 'late' then w.due_at < now() and w.status not in ('done','closed','cancelled')
            when 'closed' then w.status in ('closed','cancelled')
            else true end
    order by case when ${view} = 'closed' then extract(epoch from w.closed_at) * -1 else 0 end,
             (w.due_at < now() and w.status not in ('done','closed','cancelled')) desc, w.priority, w.due_at nulls last, w.created_at desc
    limit 300`;
}

export type LaborLine = { id: string; technicianId: string; technician: string; kind: "work" | "travel"; startedAt: Date; endedAt: Date | null; minutes: number | null; hourlyCostCents: number; comment: string | null };

export type WorkOrderDetail = WorkOrderRow & {
  siteId: string; siteName: string; description: string | null; report: string | null; assignedTechnicianId: string | null;
  startedAt: Date | null; finishedAt: Date | null; closedBy: string | null; downtimeMinutes: number | null;
  laborCostCents: number; partsCostCents: number; subcontractCostCents: number; equipmentStatus: string | null;
  createdAt: Date; updatedAt: Date; createdBy: string | null; requestId: string | null; requestNumber: string | null; externalRef: string | null;
  preventivePlanId: string | null; planName: string | null;
  labor: LaborLine[];
};

export async function getWorkOrder(user: CurrentUser, id: string): Promise<WorkOrderDetail | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const sites = visibleSites(user);
  const [w] = await sql<Omit<WorkOrderDetail, "labor">[]>`
    select w.*, e.code as equipment_code, e.name as equipment_name, e.status as equipment_status, t.full_name as technician,
           s.name as site_name, cb.full_name as closed_by, cr.full_name as created_by,
           (w.due_at < now() and w.status not in ('done','closed','cancelled')) as overdue,
           r.id as request_id, r.number as request_number, pp.name as plan_name
    from work_orders w
    left join preventive_plans pp on pp.id = w.preventive_plan_id
    join sites s on s.id = w.site_id
    left join equipment e on e.id = w.equipment_id
    left join technicians t on t.id = w.assigned_technician_id
    left join users cb on cb.id = w.closed_by
    left join users cr on cr.id = w.created_by
    left join work_requests r on r.work_order_id = w.id
    where w.id = ${id} and (${sites}::uuid[] is null or w.site_id = any(${sites}::uuid[]))
    limit 1`;
  if (!w) return null;
  const labor = await sql<LaborLine[]>`
    select l.id, l.technician_id, t.full_name as technician, l.kind, l.started_at, l.ended_at, l.minutes, l.hourly_cost_cents, l.comment
    from work_order_labor l join technicians t on t.id = l.technician_id
    where l.work_order_id = ${id} order by l.started_at`;
  return { ...w, labor };
}

export async function techniciansFor(user: CurrentUser, siteId?: string) {
  const sites = visibleSites(user);
  return sql<{ id: string; fullName: string; siteId: string }[]>`
    select id, full_name, site_id from technicians
    where active and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))
      and (${siteId ?? null}::uuid is null or site_id = ${siteId ?? null})
    order by full_name`;
}

/** Chronomètre ouvert de l'utilisateur (un seul à la fois, garanti par un index unique). */
export async function openTimer(user: CurrentUser) {
  if (!user.technicianId) return null;
  const [t] = await sql<{ id: string; workOrderId: string; number: string; startedAt: Date; kind: string }[]>`
    select l.id, l.work_order_id, w.number, l.started_at, l.kind from work_order_labor l join work_orders w on w.id = l.work_order_id
    where l.technician_id = ${user.technicianId} and l.ended_at is null`;
  return t ?? null;
}

/* ---------------- Machine à états ---------------- */

const transitions: Record<WoStatus, WoStatus[]> = {
  draft: ["planned", "in_progress", "cancelled"],
  planned: ["in_progress", "draft", "cancelled"],
  in_progress: ["waiting_parts", "done", "cancelled"],
  waiting_parts: ["in_progress", "cancelled"],
  done: ["in_progress", "closed"],
  closed: [],
  cancelled: [],
};
export const allowedTransitions = (s: WoStatus) => transitions[s];

async function lockWo(tx: postgres.TransactionSql, user: CurrentUser, id: string) {
  const sites = visibleSites(user);
  const [w] = await tx<{ status: WoStatus; siteId: string; equipmentId: string | null; assignedTechnicianId: string | null; updatedAt: Date }[]>`
    select status, site_id, equipment_id, assigned_technician_id, updated_at from work_orders where id = ${id} for update`;
  if (!w || (sites && !sites.includes(w.siteId))) throw new Error("Bon de travail introuvable.");
  return w;
}
const audit = (tx: postgres.TransactionSql, id: string, user: CurrentUser, action: string, changes?: Record<string, unknown>) =>
  tx`insert into audit_log (entity_type, entity_id, action, changes, user_id) values ('work_order', ${id}, ${action}, ${changes ? sql.json(changes as never) : null}, ${user.id})`;

/** Arrête tous les chronomètres ouverts d'un BT (à la fin du travail). */
const stopOpenTimers = (tx: postgres.TransactionSql, id: string) =>
  tx`update work_order_labor set ended_at = now(), minutes = greatest(1, round(extract(epoch from now() - started_at) / 60))::int
     where work_order_id = ${id} and ended_at is null`;

export async function changeStatus(user: CurrentUser, id: string, to: WoStatus) {
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (to === "closed") return { error: "Utilisez « Clôturer » pour fermer le bon de travail." };
    if (!transitions[w.status].includes(to)) return { error: "Ce changement de statut n'est pas possible." };
    if (to === "cancelled" && !can(user, "work_orders", "create")) return { error: "Seul un responsable peut annuler un bon de travail." };
    await tx`
      update work_orders set status = ${to},
        started_at = case when ${to} = 'in_progress' and started_at is null then now() else started_at end,
        finished_at = case when ${to} = 'done' then now() when ${to} = 'in_progress' then null else finished_at end
      where id = ${id}`;
    if (to === "done" || to === "cancelled" || to === "waiting_parts") await stopOpenTimers(tx, id);
    if (to === "cancelled") await onPreventiveCancelled(tx, id);
    await audit(tx, id, user, `status:${w.status}->${to}`);
    return { ok: true };
  });
}

/* ---------------- Création et modification ---------------- */

export const woSchema = z.object({
  equipmentId: z.uuid({ error: "Choisissez l'équipement." }),
  title: z.string().trim().min(3, "L'intitulé est obligatoire (3 caractères au minimum).").max(160),
  woType: z.enum(["corrective", "preventive", "regulatory", "improvement"]),
  priority: z.coerce.number().int().min(1).max(4),
  description: z.string().trim().max(8000).transform((v) => v || null),
  technicianId: z.uuid().nullable(),
  dueAt: z.date().nullable(),
  plannedMinutes: z.coerce.number().int().min(0, "Durée invalide.").max(100000),
});

export async function createWorkOrder(user: CurrentUser, input: z.infer<typeof woSchema>) {
  const sites = visibleSites(user);
  return sql.begin(async (tx) => {
    const [e] = await tx<{ siteId: string }[]>`select site_id from equipment where id = ${input.equipmentId}`;
    if (!e || (sites && !sites.includes(e.siteId))) throw new Error("Équipement non autorisé.");
    const [w] = await tx<{ id: string }[]>`
      insert into work_orders (site_id, equipment_id, wo_type, title, description, priority, status, due_at, planned_minutes, assigned_technician_id, created_by)
      values (${e.siteId}, ${input.equipmentId}, ${input.woType}, ${input.title}, ${input.description}, ${input.priority},
              ${input.technicianId ? "planned" : "draft"}, ${input.dueAt}, ${input.plannedMinutes}, ${input.technicianId}, ${user.id})
      returning id`;
    await audit(tx, w.id, user, "create");
    return { id: w.id };
  });
}

export const woEditSchema = woSchema.omit({ equipmentId: true }).extend({ updatedAt: z.string() });

export async function updateWorkOrder(user: CurrentUser, id: string, input: z.infer<typeof woEditSchema>) {
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (w.status === "closed" || w.status === "cancelled") return { error: "Ce bon de travail est fermé : il ne peut plus être modifié." };
    // Verrouillage optimiste : quelqu'un d'autre a modifié la fiche entre-temps.
    if (new Date(w.updatedAt).toISOString() !== input.updatedAt) return { error: "Ce bon de travail a été modifié par quelqu'un d'autre. Rechargez la page." };
    const status = w.status === "draft" && input.technicianId ? "planned" : w.status;
    await tx`
      update work_orders set title = ${input.title}, wo_type = ${input.woType}, priority = ${input.priority}, description = ${input.description},
        assigned_technician_id = ${input.technicianId}, due_at = ${input.dueAt}, planned_minutes = ${input.plannedMinutes}, status = ${status}
      where id = ${id}`;
    await audit(tx, id, user, "update");
    return { ok: true };
  });
}

export async function saveReport(user: CurrentUser, id: string, report: string, downtime: number | null) {
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (w.status === "closed" || w.status === "cancelled") return { error: "Ce bon de travail est fermé." };
    await tx`update work_orders set report = ${report || null}, downtime_minutes = ${downtime} where id = ${id}`;
    await audit(tx, id, user, "report");
    return { ok: true };
  });
}

/* ---------------- Temps passés ---------------- */

async function costOf(tx: postgres.TransactionSql, technicianId: string) {
  const [t] = await tx<{ hourlyCostCents: number; siteId: string }[]>`select hourly_cost_cents, site_id from technicians where id = ${technicianId} and active`;
  if (!t) throw new Error("Intervenant introuvable.");
  return t;
}

export async function startTimer(user: CurrentUser, id: string, kind: "work" | "travel") {
  if (!user.technicianId) return { error: "Votre compte n'est pas relié à une fiche intervenant." };
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (["done", "closed", "cancelled"].includes(w.status)) return { error: "Ce bon de travail est terminé." };
    const [open] = await tx<{ number: string }[]>`
      select w.number from work_order_labor l join work_orders w on w.id = l.work_order_id where l.technician_id = ${user.technicianId} and l.ended_at is null`;
    if (open) return { error: `Vous avez déjà un chronomètre ouvert sur ${open.number}. Arrêtez-le d'abord.` };
    const t = await costOf(tx, user.technicianId!);
    await tx`insert into work_order_labor (work_order_id, technician_id, kind, started_at, hourly_cost_cents) values (${id}, ${user.technicianId}, ${kind}, now(), ${t.hourlyCostCents})`;
    // Démarrer le chronomètre démarre l'intervention.
    if (w.status === "draft" || w.status === "planned" || w.status === "waiting_parts") {
      await tx`update work_orders set status = 'in_progress', started_at = coalesce(started_at, now()),
                 assigned_technician_id = coalesce(assigned_technician_id, ${user.technicianId}) where id = ${id}`;
      await audit(tx, id, user, `status:${w.status}->in_progress`);
    }
    return { ok: true };
  });
}

export async function stopTimer(user: CurrentUser, id: string) {
  if (!user.technicianId) return { error: "Votre compte n'est pas relié à une fiche intervenant." };
  await sql`
    update work_order_labor set ended_at = now(), minutes = greatest(1, round(extract(epoch from now() - started_at) / 60))::int
    where work_order_id = ${id} and technician_id = ${user.technicianId} and ended_at is null`;
  return { ok: true };
}

export const laborSchema = z.object({
  technicianId: z.uuid({ error: "Choisissez l'intervenant." }),
  kind: z.enum(["work", "travel"]),
  startedAt: z.date({ error: "Date de début invalide." }),
  minutes: z.coerce.number({ error: "Durée invalide." }).int().min(1, "La durée doit être d'au moins 1 minute.").max(24 * 60, "24 h au maximum par ligne."),
  comment: z.string().trim().max(500).transform((v) => v || null),
});

export async function addLabor(user: CurrentUser, id: string, input: z.infer<typeof laborSchema>) {
  // Un technicien ne saisit que ses propres temps ; un responsable saisit pour tout le monde.
  if (!can(user, "work_orders", "create") && input.technicianId !== user.technicianId) return { error: "Vous ne pouvez saisir que vos propres temps." };
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (w.status === "closed" || w.status === "cancelled") return { error: "Ce bon de travail est fermé." };
    const t = await costOf(tx, input.technicianId);
    const end = new Date(input.startedAt.getTime() + input.minutes * 60000);
    await tx`insert into work_order_labor (work_order_id, technician_id, kind, started_at, ended_at, minutes, hourly_cost_cents, comment)
             values (${id}, ${input.technicianId}, ${input.kind}, ${input.startedAt}, ${end}, ${input.minutes}, ${t.hourlyCostCents}, ${input.comment})`;
    await audit(tx, id, user, "labor:add", { minutes: input.minutes });
    return { ok: true };
  });
}

export async function deleteLabor(user: CurrentUser, id: string, laborId: string) {
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (w.status === "closed") return { error: "Ce bon de travail est clôturé." };
    const [l] = await tx<{ technicianId: string }[]>`select technician_id from work_order_labor where id = ${laborId} and work_order_id = ${id}`;
    if (!l) return { error: "Ligne introuvable." };
    if (!can(user, "work_orders", "create") && l.technicianId !== user.technicianId) return { error: "Vous ne pouvez supprimer que vos propres temps." };
    await tx`delete from work_order_labor where id = ${laborId}`;
    await audit(tx, id, user, "labor:delete");
    return { ok: true };
  });
}

/* ---------------- Clôture ---------------- */

export const closeSchema = z.object({
  report: z.string().trim().min(5, "Le compte rendu est obligatoire pour clôturer (5 caractères au minimum).").max(8000),
  downtimeMinutes: z.coerce.number().int().min(0).max(100000).nullable(),
  equipmentBackInService: z.boolean(),
});

export const reopenSchema = z.object({
  reason: z.string().trim().min(3, "Indiquez pourquoi le bon est rouvert.").max(500, "500 caractères au maximum."),
});

/**
 * Rouvre (déclôture) un BT clôturé : il repasse « Terminé », redevient modifiable (temps, pièces, compte rendu)
 * et devra être clôturé à nouveau. Les coûts seront recalculés à la nouvelle clôture. Motif obligatoire, tracé au journal.
 */
export async function reopenWorkOrder(user: CurrentUser, id: string, input: z.infer<typeof reopenSchema>) {
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (w.status !== "closed") return { error: "Seul un bon de travail clôturé peut être rouvert." };
    await tx`update work_orders set status = 'done', closed_at = null, closed_by = null, updated_at = now() where id = ${id}`;
    await audit(tx, id, user, "status:closed->done", { reopen: true, reason: input.reason });
    return { ok: true };
  });
}

export async function closeWorkOrder(user: CurrentUser, id: string, input: z.infer<typeof closeSchema>) {
  return sql.begin(async (tx) => {
    const w = await lockWo(tx, user, id);
    if (!["in_progress", "done", "waiting_parts"].includes(w.status)) return { error: "Seul un bon de travail commencé peut être clôturé." };
    await stopOpenTimers(tx, id);
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from work_order_labor where work_order_id = ${id}`;
    if (n === 0) return { error: "Saisissez au moins un temps passé avant de clôturer." };
    // Coûts figés à la clôture
    await tx`
      update work_orders set
        status = 'closed', report = ${input.report}, downtime_minutes = ${input.downtimeMinutes},
        finished_at = coalesce(finished_at, now()), closed_at = now(), closed_by = ${user.id},
        labor_cost_cents = (select coalesce(sum(round(minutes * hourly_cost_cents / 60.0)), 0)::bigint from work_order_labor where work_order_id = ${id}),
        parts_cost_cents = (select coalesce(sum(-quantity * unit_cost_cents), 0)::bigint from stock_movements where work_order_id = ${id}),
        subcontract_cost_cents = (select coalesce(sum(amount_cents), 0)::bigint from work_order_subcontracts where work_order_id = ${id})
      where id = ${id}`;
    await onPreventiveClosed(tx, id);
    if (input.equipmentBackInService && w.equipmentId) {
      await tx`update equipment set status = 'active' where id = ${w.equipmentId} and status = 'stopped'`;
    }
    await audit(tx, id, user, `status:${w.status}->closed`);
    return { ok: true };
  });
}
