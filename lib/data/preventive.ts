import "server-only";
import { z } from "zod";
import type postgres from "postgres";
import { sql } from "../db";
import { copyPlanDocuments } from "./documents";
import { can, visibleSites, type CurrentUser } from "../auth";
import {
  addPeriods, counterNewBase, isDay, measureOutOfRange, nextCalendarDue, previewDues, type IntervalUnit,
} from "../domain/preventive";

/*
 * Préventif : plans, gammes, compteurs, relevés, et le moteur qui crée les BT.
 *
 * Règles du moteur (generateDue) :
 *  - un plan n'a jamais plus d'un BT préventif ouvert : tant que le BT précédent n'est pas clôturé ou annulé,
 *    l'échéance suivante attend (le plan apparaît « en retard ») ;
 *  - calendrier : le BT est créé « lead_days » jours avant l'échéance ; en mode « date prévue », l'échéance
 *    suivante est calculée tout de suite (calée sur l'ancrage) ; en mode « date de clôture », elle l'est à la clôture ;
 *  - compteur : un BT quand le dernier relevé atteint base + pas ; la base avance d'un nombre entier de pas ;
 *  - mesure : un BT quand un relevé postérieur au dernier BT du plan sort des seuils du compteur ;
 *  - index unique (plan, échéance) en base : même lancé deux fois en même temps, aucun doublon ;
 *  - verrou consultatif : une seule génération à la fois sur le serveur.
 */

const TZ = "Europe/Paris";
type Tx = postgres.TransactionSql;

export function todayParis() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
// Échéance d'un jour = fin de journée de travail (18 h, heure de Paris) : un BT du jour n'est pas « en retard » le matin même.
const at8 = (day: string) => sql`(${day}::date + time '18:00') at time zone ${TZ}`;

/* ====================================================================== */
/*                                 Plans                                  */
/* ====================================================================== */

export type TriggerKind = "calendar" | "counter" | "measure";
export type PlanStatus = "draft" | "active" | "suspended";

export type PlanRow = {
  id: string; name: string; status: PlanStatus; triggerKind: TriggerKind; woType: "preventive" | "regulatory";
  equipmentId: string; equipmentCode: string; equipmentName: string; siteName: string;
  intervalValue: number | null; intervalUnit: IntervalUnit | null; nextDueDay: string | null; leadDays: number;
  meterId: string | null; meterName: string | null; meterUnit: string | null; counterStep: number | null; lastCounterValue: number | null;
  minThreshold: number | null; maxThreshold: number | null; currentValue: number | null; currentReadAt: Date | null;
  taskListName: string | null; estimatedMinutes: number; technician: string | null; lastDoneAt: Date | null;
  openWoId: string | null; openWoNumber: string | null; openWoDueDay: string | null; openWoStatus: string | null;
  late: boolean;
};

const planColumns = sql`
  p.id, p.name, p.status, p.trigger_kind, p.wo_type, p.equipment_id, e.code as equipment_code, e.name as equipment_name,
  s.name as site_name, p.interval_value, p.interval_unit,
  to_char(p.next_due_at at time zone ${TZ}, 'YYYY-MM-DD') as next_due_day, p.lead_days,
  p.meter_id, m.name as meter_name, m.unit as meter_unit, p.counter_step::float8 as counter_step,
  p.last_counter_value::float8 as last_counter_value, m.min_threshold::float8 as min_threshold, m.max_threshold::float8 as max_threshold,
  r.value::float8 as current_value, r.read_at as current_read_at,
  tl.name as task_list_name, p.estimated_minutes, t.full_name as technician, p.last_done_at,
  o.id as open_wo_id, o.number as open_wo_number, to_char(o.due_at at time zone ${TZ}, 'YYYY-MM-DD') as open_wo_due_day, o.status as open_wo_status,
  (p.status = 'active' and (
     (o.id is not null and o.due_at < (${todayParis()}::date::timestamp at time zone ${TZ}))
     or (o.id is null and p.trigger_kind = 'calendar' and p.next_due_at < (${todayParis()}::date::timestamp at time zone ${TZ}))
     or (o.id is null and p.trigger_kind = 'counter' and r.value >= p.last_counter_value + p.counter_step)
  )) as late`;

const planJoins = sql`
  from preventive_plans p
  join equipment e on e.id = p.equipment_id
  join sites s on s.id = e.site_id
  left join meters m on m.id = p.meter_id
  left join lateral (select value, read_at from meter_readings where meter_id = p.meter_id order by read_at desc limit 1) r on true
  left join task_lists tl on tl.id = p.task_list_id
  left join technicians t on t.id = p.default_technician_id
  left join lateral (
    select id, number, due_at, status from work_orders
    where preventive_plan_id = p.id and status not in ('closed','cancelled') order by due_at limit 1
  ) o on true`;

export async function listPlans(
  user: CurrentUser,
  f: { q?: string; status?: string; trigger?: string; late?: boolean; equipmentId?: string; type?: string } = {},
) {
  const sites = visibleSites(user);
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  const rows = await sql<PlanRow[]>`
    select ${planColumns} ${planJoins}
    where (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))
      and (${q}::text is null or p.name ilike ${q} or e.code ilike ${q} or e.name ilike ${q})
      and (${f.status ?? null}::text is null or p.status = ${f.status ?? null})
      and (${f.trigger ?? null}::text is null or p.trigger_kind = ${f.trigger ?? null})
      and (${f.type ?? null}::text is null or p.wo_type = ${f.type ?? null})
      and (${f.equipmentId ?? null}::uuid is null or p.equipment_id = ${f.equipmentId ?? null}::uuid)
    order by (p.status = 'active') desc, p.next_due_at nulls last, e.code, p.name
    limit 2000`;
  return f.late ? rows.filter((r) => r.late) : rows;
}

export type PlanDetail = PlanRow & {
  anchorOn: string | null; instructions: string | null; rescheduleFrom: "due_date" | "completion"; priority: number;
  taskListId: string | null; defaultTechnicianId: string | null; siteId: string; updatedAt: Date;
  steps: { position: number; label: string; durationMinutes: number }[];
  parts: { partId: string; reference: string; name: string; unit: string; quantity: number }[];
  history: { id: string; number: string; status: string; dueDay: string | null; closedAt: Date | null; minutes: number }[];
  upcoming: string[];
};

export async function getPlan(user: CurrentUser, id: string): Promise<PlanDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const sites = visibleSites(user);
  const [p] = await sql<(PlanRow & Omit<PlanDetail, keyof PlanRow | "steps" | "parts" | "history" | "upcoming">)[]>`
    select ${planColumns}, to_char(p.anchor_on, 'YYYY-MM-DD') as anchor_on, p.instructions, p.reschedule_from, p.priority,
           p.task_list_id, p.default_technician_id, e.site_id, p.updated_at
    ${planJoins}
    where p.id = ${id} and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))`;
  if (!p) return null;
  const [steps, parts, history] = await Promise.all([
    p.taskListId
      ? sql<PlanDetail["steps"]>`select position, label, duration_minutes from task_list_steps where task_list_id = ${p.taskListId} order by position`
      : Promise.resolve([] as PlanDetail["steps"]),
    sql<PlanDetail["parts"]>`
      select pp.part_id, x.reference, x.name, x.unit, pp.quantity::float8 as quantity
      from preventive_plan_parts pp join parts x on x.id = pp.part_id where pp.plan_id = ${id} order by x.reference`,
    sql<PlanDetail["history"]>`
      select w.id, w.number, w.status, to_char(w.due_at at time zone ${TZ}, 'YYYY-MM-DD') as due_day, w.closed_at,
             coalesce((select sum(minutes) from work_order_labor l where l.work_order_id = w.id), 0)::int as minutes
      from work_orders w where w.preventive_plan_id = ${id} order by w.due_at desc nulls last limit 50`,
  ]);
  let upcoming: string[] = [];
  if (p.triggerKind === "calendar" && p.intervalValue && p.intervalUnit && p.nextDueDay) {
    const start = p.openWoDueDay && p.openWoDueDay < p.nextDueDay ? p.openWoDueDay : p.nextDueDay;
    upcoming = p.rescheduleFrom === "completion"
      ? previewDues(start, p.intervalValue, p.intervalUnit, 4)
      : futureFromAnchor(p.anchorOn ?? start, start, p.intervalValue, p.intervalUnit, 6);
  }
  return { ...p, steps, parts, history, upcoming };
}

function futureFromAnchor(anchor: string, from: string, value: number, unit: IntervalUnit, count: number) {
  const out: string[] = [];
  for (let k = 0; out.length < count && k < 100000; k++) {
    const d = addPeriods(anchor, value, unit, k);
    if (d >= from) out.push(d);
  }
  return out;
}

const dayStr = z.string().refine(isDay, "Date invalide.");
const optUuid = z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid().nullable());
const positiveNum = (msg: string) => z.number({ message: msg }).positive(msg).max(1e9, msg);

export const planSchema = z
  .object({
    name: z.string().trim().min(3, "Indiquez le nom du plan (3 caractères au minimum).").max(160),
    equipmentId: z.uuid({ message: "Choisissez l'équipement." }),
    woType: z.enum(["preventive", "regulatory"]),
    triggerKind: z.enum(["calendar", "counter", "measure"]),
    intervalValue: z.number().int().min(1, "Périodicité invalide.").max(1000, "Périodicité invalide.").nullable(),
    intervalUnit: z.enum(["day", "week", "month", "year"]).nullable(),
    firstDue: dayStr.nullable(),
    rescheduleFrom: z.enum(["due_date", "completion"]),
    leadDays: z.number().int().min(0, "Délai invalide.").max(365, "365 jours au maximum."),
    meterId: optUuid,
    counterStep: positiveNum("Indiquez un pas positif.").nullable(),
    counterStart: z.number().min(0).max(1e12).nullable(),
    minThreshold: z.number().nullable(),
    maxThreshold: z.number().nullable(),
    taskListId: optUuid,
    estimatedMinutes: z.number().int().min(0).max(100000),
    technicianId: optUuid,
    priority: z.number().int().min(1).max(4),
    instructions: z.string().trim().max(4000).transform((v) => v || null),
    status: z.enum(["draft", "active", "suspended"]),
    parts: z.array(z.object({ partId: z.uuid(), quantity: positiveNum("Quantité invalide.") })).max(50),
  })
  .superRefine((p, ctx) => {
    if (p.triggerKind === "calendar") {
      if (!p.intervalValue) ctx.addIssue({ code: "custom", path: ["intervalValue"], message: "Indiquez la périodicité." });
      if (!p.intervalUnit) ctx.addIssue({ code: "custom", path: ["intervalUnit"], message: "Choisissez l'unité." });
      if (!p.firstDue) ctx.addIssue({ code: "custom", path: ["firstDue"], message: "Indiquez la date de la prochaine intervention." });
    } else if (!p.meterId) {
      ctx.addIssue({ code: "custom", path: ["meterId"], message: "Choisissez le compteur." });
    }
    if (p.triggerKind === "counter" && !p.counterStep) ctx.addIssue({ code: "custom", path: ["counterStep"], message: "Indiquez tous les combien." });
    if (p.triggerKind === "measure" && p.minThreshold === null && p.maxThreshold === null) {
      ctx.addIssue({ code: "custom", path: ["maxThreshold"], message: "Indiquez au moins un seuil (mini ou maxi)." });
    }
    if (p.minThreshold !== null && p.maxThreshold !== null && p.minThreshold >= p.maxThreshold) {
      ctx.addIssue({ code: "custom", path: ["maxThreshold"], message: "Le seuil maxi doit être supérieur au seuil mini." });
    }
    if (new Set(p.parts.map((x) => x.partId)).size !== p.parts.length) ctx.addIssue({ code: "custom", path: ["parts"], message: "Une pièce figure deux fois." });
  });

export type PlanInput = z.infer<typeof planSchema>;

export async function savePlan(user: CurrentUser, id: string | null, input: PlanInput): Promise<{ id: string; created: string[] } | { error: string; field?: string }> {
  const sites = visibleSites(user);
  const res = await sql.begin(async (tx) => {
    const [e] = await tx<{ siteId: string }[]>`select site_id from equipment where id = ${input.equipmentId}`;
    if (!e || (sites && !sites.includes(e.siteId))) return { error: "Équipement introuvable.", field: "equipmentId" };
    if (input.meterId) {
      const [m] = await tx<{ equipmentId: string; kind: string }[]>`select equipment_id, kind from meters where id = ${input.meterId}`;
      if (!m || m.equipmentId !== input.equipmentId) return { error: "Ce compteur n'appartient pas à l'équipement choisi.", field: "meterId" };
      if (input.triggerKind === "counter" && m.kind !== "counter") return { error: "Choisissez un compteur cumulé (heures, cycles, km…), pas une mesure.", field: "meterId" };
      if (input.triggerKind === "measure" && m.kind !== "measure") return { error: "Choisissez une mesure (température, pression…), pas un compteur cumulé.", field: "meterId" };
    }
    if (input.technicianId) {
      const [t] = await tx`select 1 from technicians where id = ${input.technicianId} and site_id = ${e.siteId} and active`;
      if (!t) return { error: "Cet intervenant n'est pas actif sur le site de l'équipement.", field: "technicianId" };
    }
    const cal = input.triggerKind === "calendar";
    let lastCounter: number | null = null;
    if (input.triggerKind === "counter" && input.meterId) {
      if (input.counterStart !== null) lastCounter = input.counterStart;
      else {
        const [r] = await tx<{ v: number }[]>`select value::float8 as v from meter_readings where meter_id = ${input.meterId} order by read_at desc limit 1`;
        lastCounter = r?.v ?? 0;
      }
    }
    if (input.triggerKind === "measure" && input.meterId) {
      await tx`update meters set min_threshold = ${input.minThreshold}, max_threshold = ${input.maxThreshold}, updated_at = now() where id = ${input.meterId}`;
    }
    const common = {
      name: input.name, equipment_id: input.equipmentId, wo_type: input.woType, trigger_kind: input.triggerKind,
      interval_value: cal ? input.intervalValue : null, interval_unit: cal ? input.intervalUnit : null,
      reschedule_from: input.rescheduleFrom, lead_days: input.leadDays,
      meter_id: cal ? null : input.meterId, counter_step: input.triggerKind === "counter" ? input.counterStep : null,
      task_list_id: input.taskListId, estimated_minutes: input.estimatedMinutes, default_technician_id: input.technicianId,
      priority: input.priority, instructions: input.instructions, status: input.status,
    };
    let planId: string;
    if (!id) {
      planId = await insertPlan(tx, { ...common, created_by: user.id, anchor_on: cal ? input.firstDue : null, last_counter_value: lastCounter }, cal ? input.firstDue : null);
    } else {
      const [cur] = await tx<{ anchorOn: string | null; nextDue: string | null; triggerKind: string; meterId: string | null; counterStep: number | null }[]>`
        select to_char(p.anchor_on, 'YYYY-MM-DD') as anchor_on, to_char(p.next_due_at at time zone ${TZ}, 'YYYY-MM-DD') as next_due,
               p.trigger_kind, p.meter_id, p.counter_step::float8 as counter_step
        from preventive_plans p join equipment e on e.id = p.equipment_id
        where p.id = ${id} and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[])) for update of p`;
      if (!cur) return { error: "Plan introuvable." };
      // Nouvelle date de prochaine intervention : elle devient le nouvel ancrage.
      const dueChanged = cal && input.firstDue !== cur.nextDue;
      const counterReset = input.triggerKind === "counter" && (cur.triggerKind !== "counter" || cur.meterId !== input.meterId || input.counterStart !== null);
      await tx`
        update preventive_plans set ${tx(common)},
          anchor_on = case when ${cal} then (case when ${dueChanged} then ${input.firstDue}::date else coalesce(anchor_on, ${input.firstDue}::date) end) else null end,
          next_due_at = case when ${cal} then (case when ${dueChanged} then ${at8(input.firstDue ?? "1970-01-01")} else next_due_at end) else null end,
          last_counter_value = case when ${counterReset} then ${lastCounter} when ${input.triggerKind === "counter"} then last_counter_value else null end,
          updated_at = now()
        where id = ${id}`;
      planId = id;
    }
    await tx`delete from preventive_plan_parts where plan_id = ${planId}`;
    for (const part of input.parts) {
      await tx`insert into preventive_plan_parts (plan_id, part_id, quantity) values (${planId}, ${part.partId}, ${part.quantity})`;
    }
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('preventive_plan', ${planId}, ${id ? "update" : "create"}, ${user.id})`;
    return { id: planId };
  });
  if (res.error !== undefined || !res.id) return { error: res.error ?? "Enregistrement impossible.", field: res.field };
  // Un plan actif déjà à échéance crée son BT tout de suite.
  const gen = input.status === "active" ? await generateDue({ planId: res.id, userId: user.id }) : { created: [] };
  return { id: res.id, created: gen.created.map((c) => c.number) };
}

async function insertPlan(tx: Tx, cols: Record<string, unknown>, firstDue: string | null) {
  const [p] = await tx<{ id: string }[]>`
    insert into preventive_plans ${tx(cols as Record<string, postgres.ParameterOrJSON<never>>)} returning id`;
  if (firstDue) await tx`update preventive_plans set next_due_at = ${at8(firstDue)} where id = ${p.id}`;
  return p.id;
}

export async function setPlanStatus(user: CurrentUser, id: string, status: PlanStatus) {
  const sites = visibleSites(user);
  const r = await sql`
    update preventive_plans p set status = ${status}, updated_at = now() from equipment e
    where p.id = ${id} and e.id = p.equipment_id and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))
    returning p.id`;
  if (!r.length) return { error: "Plan introuvable." };
  await sql`insert into audit_log (entity_type, entity_id, action, user_id) values ('preventive_plan', ${id}, ${"status:" + status}, ${user.id})`;
  const gen = status === "active" ? await generateDue({ planId: id, userId: user.id }) : { created: [] };
  return { ok: true as const, created: gen.created.map((c) => c.number) };
}

/* ====================================================================== */
/*                            Moteur de génération                        */
/* ====================================================================== */

export type GenerationResult = { created: { number: string; plan: string; equipment: string }[]; errors: string[] };

const LOCK_KEY = 815_520_301; // verrou consultatif « génération du préventif »

export async function generateDue(opts: { planId?: string; userId?: string; source?: string } = {}): Promise<GenerationResult> {
  const result: GenerationResult = { created: [], errors: [] };
  const reserved = await sql.reserve();
  try {
    const [{ locked }] = await reserved<{ locked: boolean }[]>`select pg_try_advisory_lock(${LOCK_KEY}) as locked`;
    if (!locked) return result; // une génération est déjà en cours
    try {
      const [run] = await sql<{ id: number }[]>`insert into job_runs (job) values ('preventive') returning id`;
      const today = todayParis();
      const candidates = await sql<{ id: string }[]>`
        select p.id from preventive_plans p
        where p.status = 'active' and (${opts.planId ?? null}::uuid is null or p.id = ${opts.planId ?? null}::uuid)
          and not exists (select 1 from work_orders w where w.preventive_plan_id = p.id and w.status not in ('closed','cancelled'))
          and (
            (p.trigger_kind = 'calendar' and p.next_due_at is not null
               and (p.next_due_at at time zone ${TZ})::date - p.lead_days <= ${today}::date)
            or p.trigger_kind in ('counter','measure')
          )
        order by p.next_due_at nulls last`;
      for (const c of candidates) {
        try {
          const made = await sql.begin((tx) => generateOne(tx, c.id, today, opts.userId ?? null));
          if (made) result.created.push(made);
        } catch (e) {
          result.errors.push(e instanceof Error ? e.message : String(e));
        }
      }
      await sql`update job_runs set finished_at = now(), ok = ${result.errors.length === 0},
                details = ${sql.json({ source: opts.source ?? (opts.userId ? "manuel" : "automatique"), created: result.created.map((x) => x.number), errors: result.errors.slice(0, 20) })}
                where id = ${run.id}`;
    } finally {
      await reserved`select pg_advisory_unlock(${LOCK_KEY})`;
    }
  } finally {
    reserved.release();
  }
  return result;
}

type LockedPlan = {
  id: string; name: string; status: string; triggerKind: TriggerKind; equipmentId: string; siteId: string; equipmentCode: string;
  intervalValue: number | null; intervalUnit: IntervalUnit | null; nextDue: string | null; anchorOn: string | null; leadDays: number;
  rescheduleFrom: "due_date" | "completion"; meterId: string | null; counterStep: number | null; lastCounterValue: number | null;
  taskListId: string | null; estimatedMinutes: number; defaultTechnicianId: string | null; priority: number; woType: string;
  instructions: string | null;
};

async function generateOne(tx: Tx, planId: string, today: string, userId: string | null) {
  const [p] = await tx<LockedPlan[]>`
    select p.id, p.name, p.status, p.trigger_kind, p.equipment_id, e.site_id, e.code as equipment_code,
           p.interval_value, p.interval_unit, to_char(p.next_due_at at time zone ${TZ}, 'YYYY-MM-DD') as next_due,
           to_char(p.anchor_on, 'YYYY-MM-DD') as anchor_on, p.lead_days, p.reschedule_from, p.meter_id,
           p.counter_step::float8 as counter_step, p.last_counter_value::float8 as last_counter_value, p.task_list_id,
           p.estimated_minutes, p.default_technician_id, p.priority, p.wo_type, p.instructions
    from preventive_plans p join equipment e on e.id = p.equipment_id
    where p.id = ${planId} for update of p skip locked`;
  if (!p || p.status !== "active") return null;
  const [open] = await tx`select 1 from work_orders where preventive_plan_id = ${planId} and status not in ('closed','cancelled') limit 1`;
  if (open) return null;

  let dueSql: postgres.PendingQuery<postgres.Row[]> | null = null;
  let title = p.name;
  let note: string | null = null;
  let after: () => Promise<unknown> = async () => {};

  if (p.triggerKind === "calendar") {
    if (!p.nextDue || !p.intervalValue || !p.intervalUnit) return null;
    const lead = addPeriods(p.nextDue, -p.leadDays, "day");
    if (lead > today) return null;
    dueSql = at8(p.nextDue) as unknown as postgres.PendingQuery<postgres.Row[]>;
    const next = p.rescheduleFrom === "due_date"
      ? nextCalendarDue({ anchor: p.anchorOn ?? p.nextDue, current: p.nextDue, value: p.intervalValue, unit: p.intervalUnit, mode: "due_date" })
      : null;
    after = () => tx`update preventive_plans set next_due_at = ${next ? at8(next) : null}, updated_at = now() where id = ${p.id}`;
  } else {
    if (!p.meterId) return null;
    const [r] = await tx<{ value: number; readAt: Date }[]>`
      select value::float8 as value, read_at from meter_readings where meter_id = ${p.meterId} order by read_at desc limit 1`;
    if (!r) return null;
    const [m] = await tx<{ name: string; unit: string; min: number | null; max: number | null }[]>`
      select name, unit, min_threshold::float8 as min, max_threshold::float8 as max from meters where id = ${p.meterId}`;
    const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
    if (p.triggerKind === "counter") {
      const base = p.lastCounterValue ?? 0;
      if (!p.counterStep || r.value < base + p.counterStep) return null;
      const newBase = counterNewBase(base, p.counterStep, r.value);
      note = `Déclenché par le compteur « ${m.name} » : ${fmt(r.value)} ${m.unit} (échéance à ${fmt(base + p.counterStep)} ${m.unit}).`;
      after = () => tx`update preventive_plans set last_counter_value = ${newBase}, updated_at = now() where id = ${p.id}`;
    } else {
      const [last] = await tx<{ createdAt: Date }[]>`select max(created_at) as created_at from work_orders where preventive_plan_id = ${p.id}`;
      if (last?.createdAt && r.readAt <= last.createdAt) return null; // déjà traité
      if (!measureOutOfRange(r.value, m.min, m.max)) return null;
      const limit = m.max !== null && r.value > m.max ? `maxi ${fmt(m.max)}` : `mini ${fmt(m.min ?? 0)}`;
      title = `${p.name} — mesure hors seuil`;
      note = `Déclenché par la mesure « ${m.name} » : ${fmt(r.value)} ${m.unit} (${limit} ${m.unit}), relevée le ${r.readAt.toLocaleDateString("fr-FR", { timeZone: TZ })}.`;
    }
    dueSql = sql`date_trunc('minute', now())` as unknown as postgres.PendingQuery<postgres.Row[]>;
  }

  const steps = p.taskListId
    ? await tx<{ position: number; label: string; durationMinutes: number }[]>`
        select position, label, duration_minutes from task_list_steps where task_list_id = ${p.taskListId} order by position`
    : [];
  const [safety] = p.taskListId ? await tx<{ s: string | null }[]>`select safety_notes as s from task_lists where id = ${p.taskListId}` : [];
  const minutes = p.estimatedMinutes || steps.reduce((t, s) => t + s.durationMinutes, 0);
  const description = [note, p.instructions, safety?.s ? `Consignes de sécurité : ${safety.s}` : null].filter(Boolean).join("\n\n") || null;
  let techId = p.defaultTechnicianId;
  if (techId) {
    const [t] = await tx`select 1 from technicians where id = ${techId} and active`;
    if (!t) techId = null;
  }
  const [w] = await tx<{ id: string; number: string }[]>`
    insert into work_orders (site_id, equipment_id, wo_type, title, description, priority, status, due_at, planned_minutes,
                             assigned_technician_id, preventive_plan_id, created_by)
    values (${p.siteId}, ${p.equipmentId}, ${p.woType}, ${title.slice(0, 160)}, ${description}, ${p.priority},
            ${techId ? "planned" : "draft"}, ${dueSql}, ${minutes}, ${techId}, ${p.id}, ${userId})
    on conflict do nothing
    returning id, number`;
  if (!w) return null; // même échéance déjà générée (lancement simultané)
  for (const s of steps) {
    await tx`insert into work_order_steps (work_order_id, position, label, duration_minutes) values (${w.id}, ${s.position}, ${s.label}, ${s.durationMinutes})`;
  }
  await copyPlanDocuments(tx, p.id, w.id);  // documents du plan repris sur le bon
  await tx`insert into audit_log (entity_type, entity_id, action, changes, user_id)
           values ('work_order', ${w.id}, 'preventive:generate', ${sql.json({ planId: p.id })}, ${userId})`;
  await after();
  return { number: w.number, plan: p.name, equipment: p.equipmentCode };
}

/** À la clôture d'un BT préventif : dernière réalisation, et prochaine échéance en mode « date de clôture ». */
export async function onPreventiveClosed(tx: Tx, woId: string) {
  const [w] = await tx<{ planId: string | null; closedDay: string }[]>`
    select preventive_plan_id as plan_id, to_char(coalesce(closed_at, now()) at time zone ${TZ}, 'YYYY-MM-DD') as closed_day
    from work_orders where id = ${woId}`;
  if (!w?.planId) return;
  const [p] = await tx<{ triggerKind: string; mode: string; value: number | null; unit: IntervalUnit | null }[]>`
    select trigger_kind, reschedule_from as mode, interval_value as value, interval_unit as unit
    from preventive_plans where id = ${w.planId} for update`;
  if (!p) return;
  // BT rouvert puis clôturé à nouveau alors que le plan a déjà créé un BT plus récent : l'échéance ne bouge plus.
  const [newer] = await tx`select 1 from work_orders where preventive_plan_id = ${w.planId} and id <> ${woId}
                           and created_at > (select created_at from work_orders where id = ${woId}) limit 1`;
  if (newer) return;
  if (p.triggerKind === "calendar" && p.mode === "completion" && p.value && p.unit) {
    const next = addPeriods(w.closedDay, p.value, p.unit);
    await tx`update preventive_plans set next_due_at = ${at8(next)}, anchor_on = ${next}::date, last_done_at = now(), updated_at = now() where id = ${w.planId}`;
  } else {
    await tx`update preventive_plans set last_done_at = now(), updated_at = now() where id = ${w.planId}`;
  }
}

/** À l'annulation d'un BT préventif : en mode « date de clôture », l'échéance suivante repart de l'échéance annulée. */
export async function onPreventiveCancelled(tx: Tx, woId: string) {
  const [w] = await tx<{ planId: string | null; dueDay: string | null }[]>`
    select preventive_plan_id as plan_id, to_char(due_at at time zone ${TZ}, 'YYYY-MM-DD') as due_day from work_orders where id = ${woId}`;
  if (!w?.planId || !w.dueDay) return;
  const [p] = await tx<{ triggerKind: string; mode: string; value: number | null; unit: IntervalUnit | null; nextDue: Date | null }[]>`
    select trigger_kind, reschedule_from as mode, interval_value as value, interval_unit as unit, next_due_at as next_due
    from preventive_plans where id = ${w.planId} for update`;
  if (p?.triggerKind === "calendar" && p.mode === "completion" && !p.nextDue && p.value && p.unit) {
    const next = addPeriods(w.dueDay, p.value, p.unit);
    await tx`update preventive_plans set next_due_at = ${at8(next)}, anchor_on = ${next}::date, updated_at = now() where id = ${w.planId}`;
  }
}

/* ====================================================================== */
/*                                 Gammes                                 */
/* ====================================================================== */

export type TaskListRow = {
  id: string; name: string; description: string | null; familyName: string | null; active: boolean;
  stepCount: number; totalMinutes: number; planCount: number;
};

export async function listTaskLists(opts: { all?: boolean } = {}) {
  return sql<TaskListRow[]>`
    select tl.id, tl.name, tl.description, f.name as family_name, tl.active,
           (select count(*)::int from task_list_steps s where s.task_list_id = tl.id) as step_count,
           (select coalesce(sum(duration_minutes), 0)::int from task_list_steps s where s.task_list_id = tl.id) as total_minutes,
           (select count(*)::int from preventive_plans p where p.task_list_id = tl.id) as plan_count
    from task_lists tl left join equipment_families f on f.id = tl.family_id
    where ${opts.all ?? false} or tl.active
    order by tl.active desc, tl.name`;
}

export type TaskListDetail = {
  id: string; name: string; description: string | null; safetyNotes: string | null; familyId: string | null; active: boolean;
  steps: { label: string; durationMinutes: number }[];
  plans: { id: string; name: string; equipmentCode: string }[];
};

export async function getTaskList(id: string): Promise<TaskListDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [t] = await sql<Omit<TaskListDetail, "steps" | "plans">[]>`
    select id, name, description, safety_notes, family_id, active from task_lists where id = ${id}`;
  if (!t) return null;
  const [steps, plans] = await Promise.all([
    sql<TaskListDetail["steps"]>`select label, duration_minutes from task_list_steps where task_list_id = ${id} order by position`,
    sql<TaskListDetail["plans"]>`
      select p.id, p.name, e.code as equipment_code from preventive_plans p join equipment e on e.id = p.equipment_id
      where p.task_list_id = ${id} order by e.code, p.name`,
  ]);
  return { ...t, steps, plans };
}

export const taskListSchema = z.object({
  name: z.string().trim().min(3, "Indiquez le nom de la gamme (3 caractères au minimum).").max(160),
  description: z.string().trim().max(2000).transform((v) => v || null),
  safetyNotes: z.string().trim().max(4000).transform((v) => v || null),
  familyId: optUuid,
  active: z.boolean(),
  steps: z
    .array(z.object({ label: z.string().trim().min(2, "Décrivez l'opération.").max(500), durationMinutes: z.number().int().min(0).max(100000) }))
    .min(1, "Ajoutez au moins une opération.")
    .max(200),
});

export async function saveTaskList(user: CurrentUser, id: string | null, input: z.infer<typeof taskListSchema>) {
  return sql.begin(async (tx) => {
    let tid = id;
    const cols = { name: input.name, description: input.description, safety_notes: input.safetyNotes, family_id: input.familyId, active: input.active };
    if (tid) {
      const r = await tx`update task_lists set ${tx(cols)}, updated_at = now() where id = ${tid} returning id`;
      if (!r.length) return { error: "Gamme introuvable." };
      await tx`delete from task_list_steps where task_list_id = ${tid}`;
    } else {
      const [t] = await tx<{ id: string }[]>`insert into task_lists ${tx(cols)} returning id`;
      tid = t.id;
    }
    let pos = 1;
    for (const s of input.steps) {
      await tx`insert into task_list_steps (task_list_id, position, label, duration_minutes) values (${tid}, ${pos++}, ${s.label}, ${s.durationMinutes})`;
    }
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('task_list', ${tid}, ${id ? "update" : "create"}, ${user.id})`;
    return { id: tid! };
  });
}

export async function equipmentFamilies() {
  return sql<{ id: string; name: string }[]>`select id, name from equipment_families order by name`;
}

/* ====================================================================== */
/*                          Compteurs et relevés                          */
/* ====================================================================== */

export type MeterRow = {
  id: string; name: string; unit: string; kind: "counter" | "measure"; equipmentId: string; equipmentCode: string; equipmentName: string;
  minThreshold: number | null; maxThreshold: number | null; lastValue: number | null; lastReadAt: Date | null; lastBy: string | null;
  planCount: number; outOfRange: boolean;
};

export async function listMeters(user: CurrentUser, f: { q?: string; equipmentId?: string } = {}) {
  const sites = visibleSites(user);
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  return sql<MeterRow[]>`
    select m.id, m.name, m.unit, m.kind, m.equipment_id, e.code as equipment_code, e.name as equipment_name,
           m.min_threshold::float8 as min_threshold, m.max_threshold::float8 as max_threshold,
           r.value::float8 as last_value, r.read_at as last_read_at, u.full_name as last_by,
           (select count(*)::int from preventive_plans p where p.meter_id = m.id) as plan_count,
           coalesce(m.kind = 'measure' and ((m.min_threshold is not null and r.value < m.min_threshold) or (m.max_threshold is not null and r.value > m.max_threshold)), false) as out_of_range
    from meters m join equipment e on e.id = m.equipment_id
    left join lateral (select value, read_at, read_by from meter_readings where meter_id = m.id order by read_at desc limit 1) r on true
    left join users u on u.id = r.read_by
    where (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))
      and (${q}::text is null or e.code ilike ${q} or e.name ilike ${q} or m.name ilike ${q})
      and (${f.equipmentId ?? null}::uuid is null or m.equipment_id = ${f.equipmentId ?? null}::uuid)
    order by e.code, m.name`;
}

export async function getMeter(user: CurrentUser, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [m] = (await listMeters(user)).filter((x) => x.id === id);
  if (!m) return null;
  const readings = await sql<{ id: string; value: number; readAt: Date; isReset: boolean; by: string | null }[]>`
    select r.id, r.value::float8 as value, r.read_at, r.is_reset, u.full_name as by
    from meter_readings r left join users u on u.id = r.read_by where r.meter_id = ${id} order by r.read_at desc limit 500`;
  const plans = await sql<{ id: string; name: string; status: string }[]>`select id, name, status from preventive_plans where meter_id = ${id} order by name`;
  return { ...m, readings, plans };
}

export const meterSchema = z
  .object({
    equipmentId: z.uuid({ message: "Choisissez l'équipement." }),
    name: z.string().trim().min(2, "Indiquez le nom (ex. : Heures de fonctionnement).").max(80),
    unit: z.string().trim().min(1, "Indiquez l'unité (h, km, cycles, °C, bar…).").max(12),
    kind: z.enum(["counter", "measure"]),
    minThreshold: z.number().nullable(),
    maxThreshold: z.number().nullable(),
  })
  .refine((m) => m.minThreshold === null || m.maxThreshold === null || m.minThreshold < m.maxThreshold, {
    path: ["maxThreshold"], message: "Le seuil maxi doit être supérieur au seuil mini.",
  });

export async function saveMeter(user: CurrentUser, id: string | null, input: z.infer<typeof meterSchema>) {
  const sites = visibleSites(user);
  const [e] = await sql<{ siteId: string }[]>`select site_id from equipment where id = ${input.equipmentId}`;
  if (!e || (sites && !sites.includes(e.siteId))) return { error: "Équipement introuvable.", field: "equipmentId" };
  if (id) {
    const [cur] = await sql<{ kind: string; equipmentId: string }[]>`select kind, equipment_id from meters where id = ${id}`;
    if (!cur) return { error: "Compteur introuvable." };
    const [used] = await sql`select 1 from meter_readings where meter_id = ${id} limit 1`;
    if (used && (cur.kind !== input.kind || cur.equipmentId !== input.equipmentId)) {
      return { error: "Ce compteur a déjà des relevés : son type et son équipement ne peuvent plus changer.", field: "kind" };
    }
    await sql`update meters set equipment_id = ${input.equipmentId}, name = ${input.name}, unit = ${input.unit}, kind = ${input.kind},
              min_threshold = ${input.minThreshold}, max_threshold = ${input.maxThreshold}, updated_at = now() where id = ${id}`;
    return { id };
  }
  const [m] = await sql<{ id: string }[]>`
    insert into meters (equipment_id, name, unit, kind, min_threshold, max_threshold)
    values (${input.equipmentId}, ${input.name}, ${input.unit}, ${input.kind}, ${input.minThreshold}, ${input.maxThreshold}) returning id`;
  return { id: m.id };
}

export type ReadingResult =
  | { ok: true; warning?: string; created: string[] }
  | { error: string; field?: string };

export async function addReading(
  user: CurrentUser,
  input: { meterId: string; value: number; readAt: Date; isReset: boolean },
): Promise<ReadingResult> {
  if (!can(user, "meters", "create")) return { error: "Votre profil ne permet pas de saisir des relevés." };
  if (!Number.isFinite(input.value) || Math.abs(input.value) > 1e12) return { error: "Valeur invalide.", field: "value" };
  if (input.readAt.getTime() > Date.now() + 5 * 60_000) return { error: "La date du relevé est dans le futur.", field: "readAt" };
  const sites = visibleSites(user);
  const res = await sql.begin(async (tx) => {
    const [m] = await tx<{ kind: string; unit: string; min: number | null; max: number | null }[]>`
      select m.kind, m.unit, m.min_threshold::float8 as min, m.max_threshold::float8 as max
      from meters m join equipment e on e.id = m.equipment_id
      where m.id = ${input.meterId} and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[])) for update of m`;
    if (!m) return { error: "Compteur introuvable." };
    const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
    if (m.kind === "counter") {
      if (input.value < 0) return { error: "Un compteur ne peut pas être négatif.", field: "value" };
      const [prev] = await tx<{ value: number; readAt: Date }[]>`
        select value::float8 as value, read_at from meter_readings where meter_id = ${input.meterId} and read_at <= ${input.readAt}
        order by read_at desc limit 1`;
      if (prev && input.value < prev.value && !input.isReset) {
        return {
          error: `Valeur inférieure au relevé précédent (${fmt(prev.value)} ${m.unit} le ${prev.readAt.toLocaleDateString("fr-FR", { timeZone: TZ })}). Si le compteur a été remplacé ou remis à zéro, cochez « Compteur remis à zéro ».`,
          field: "value",
        };
      }
      const [next] = await tx<{ value: number }[]>`
        select value::float8 as value from meter_readings where meter_id = ${input.meterId} and read_at > ${input.readAt} and not is_reset
        order by read_at limit 1`;
      if (next && input.value > next.value && !input.isReset) {
        return { error: `Valeur supérieure à un relevé plus récent (${fmt(next.value)} ${m.unit}) : vérifiez la date.`, field: "value" };
      }
    }
    await tx`insert into meter_readings (meter_id, value, read_at, is_reset, read_by)
             values (${input.meterId}, ${input.value}, ${input.readAt}, ${input.isReset}, ${user.id})`;
    if (input.isReset) {
      // Remise à zéro : les plans sur ce compteur repartent de la nouvelle valeur.
      await tx`update preventive_plans set last_counter_value = ${input.value}, updated_at = now() where meter_id = ${input.meterId} and trigger_kind = 'counter'`;
    }
    let warning: string | undefined;
    if (m.kind === "measure" && measureOutOfRange(input.value, m.min, m.max)) {
      warning = `Valeur hors seuil (${m.min !== null ? `mini ${fmt(m.min)}` : ""}${m.min !== null && m.max !== null ? ", " : ""}${m.max !== null ? `maxi ${fmt(m.max)}` : ""} ${m.unit}).`;
    }
    return { ok: true as const, warning };
  });
  if (res.error !== undefined) return { error: res.error, field: res.field };
  // Les plans sur ce compteur peuvent créer leur BT tout de suite.
  const plans = await sql<{ id: string }[]>`select id from preventive_plans where meter_id = ${input.meterId} and status = 'active'`;
  const created: string[] = [];
  for (const p of plans) created.push(...(await generateDue({ planId: p.id, userId: user.id, source: "relevé" })).created.map((c) => c.number));
  return { ok: true, warning: res.warning, created };
}

export async function lastJobRun() {
  const [r] = await sql<{ startedAt: Date; finishedAt: Date | null; ok: boolean | null; details: { created?: string[]; source?: string } | null }[]>`
    select started_at, finished_at, ok, details from job_runs where job = 'preventive' order by started_at desc limit 1`;
  return r ?? null;
}

/* ====================================================================== */
/*                         Opérations et pièces d'un BT                   */
/* ====================================================================== */

export async function workOrderSteps(woId: string) {
  return sql<{ id: string; position: number; label: string; durationMinutes: number; done: boolean; doneAt: Date | null; doneBy: string | null; comment: string | null }[]>`
    select s.id, s.position, s.label, s.duration_minutes, s.done, s.done_at, u.full_name as done_by, s.comment
    from work_order_steps s left join users u on u.id = s.done_by where s.work_order_id = ${woId} order by s.position`;
}

export async function toggleStep(user: CurrentUser, woId: string, stepId: string, done: boolean) {
  const sites = visibleSites(user);
  const [w] = await sql<{ status: string }[]>`
    select status from work_orders where id = ${woId} and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`;
  if (!w) return { error: "Bon de travail introuvable." };
  if (w.status === "closed" || w.status === "cancelled") return { error: "Ce bon de travail est clôturé." };
  const r = await sql`
    update work_order_steps set done = ${done}, done_by = ${done ? user.id : null}, done_at = ${done ? sql`now()` : null}
    where id = ${stepId} and work_order_id = ${woId} returning id`;
  if (!r.length) return { error: "Opération introuvable." };
  return { ok: true as const };
}

export async function planPartsForWorkOrder(woId: string) {
  return sql<{ id: string; reference: string; name: string; unit: string; quantity: number; stock: number }[]>`
    select x.id, x.reference, x.name, x.unit, pp.quantity::float8 as quantity,
           coalesce((select sum(ps.quantity) from part_stock ps join stores st on st.id = ps.store_id
                     where ps.part_id = x.id and st.site_id = w.site_id), 0)::float8 as stock
    from work_orders w join preventive_plan_parts pp on pp.plan_id = w.preventive_plan_id join parts x on x.id = pp.part_id
    where w.id = ${woId} order by x.reference`;
}

/** Listes nécessaires au formulaire d'un plan. */
export async function planFormRefs(user: CurrentUser) {
  const sites = visibleSites(user);
  const [technicians, eqSites] = await Promise.all([
    sql<{ id: string; fullName: string; siteId: string; team: string | null }[]>`
      select id, full_name, site_id, team from technicians where active and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) order by full_name`,
    sql<{ id: string; siteId: string }[]>`select id, site_id from equipment where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`,
  ]);
  return { technicians, equipmentSites: Object.fromEntries(eqSites.map((e) => [e.id, e.siteId])) as Record<string, string> };
}
