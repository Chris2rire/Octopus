import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { can, visibleSites, type CurrentUser } from "../auth";
import type { PickerPart } from "@/components/part-picker";

/*
 * Stock : magasins, articles, stock par magasin, mouvements.
 * Règles :
 *  - le stock d'un magasin ne devient jamais négatif (contrôle ici + contrainte en base) ;
 *  - chaque mouvement verrouille l'article puis la ligne de stock (select … for update) ;
 *  - valorisation au coût moyen unitaire pondéré (CMUP), recalculé à chaque entrée ;
 *  - entrées, transferts et corrections : droit stock « update » (magasinier, admin) ;
 *    sorties et retours : droit stock « create » (techniciens compris).
 * Les quantités sont des numeric(14,3) en base, lues en float8.
 */

/* ---------------- Magasins ---------------- */

export type Store = {
  id: string; siteId: string; siteName: string; code: string; name: string; active: boolean;
  partCount: number; valueCents: number; alertCount: number;
};

export async function listStores(user: CurrentUser, opts: { all?: boolean } = {}) {
  const sites = visibleSites(user);
  return sql<Store[]>`
    select st.id, st.site_id, s.name as site_name, st.code, st.name, st.active,
           (select count(*)::int from part_stock ps where ps.store_id = st.id and ps.quantity > 0) as part_count,
           (select coalesce(sum(ps.quantity * p.avg_cost_cents), 0)::float8 from part_stock ps join parts p on p.id = ps.part_id where ps.store_id = st.id) as value_cents,
           (select count(*)::int from part_stock ps join parts p on p.id = ps.part_id
             where ps.store_id = st.id and p.active and p.is_stocked and ps.min_quantity > 0 and ps.quantity <= ps.min_quantity) as alert_count
    from stores st join sites s on s.id = st.site_id
    where (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[])) and (${opts.all ?? false} or st.active)
    order by st.active desc, s.name, st.code`;
}

export const storeSchema = z.object({
  siteId: z.string().uuid("Choisissez un site."),
  code: z.string().trim().min(1, "Le code est obligatoire.").max(20, "20 caractères au maximum.").regex(/^[A-Za-z0-9._\-/]+$/, "Lettres, chiffres et . _ - / uniquement."),
  name: z.string().trim().min(2, "Indiquez le nom.").max(80),
  active: z.boolean().default(true),
});

export async function saveStore(user: CurrentUser, id: string | null, input: z.infer<typeof storeSchema>): Promise<{ id: string } | { error: string; field?: string }> {
  const sites = visibleSites(user);
  if (sites && !sites.includes(input.siteId)) return { error: "Vous n'avez pas accès à ce site.", field: "siteId" };
  const code = input.code.toUpperCase();
  const [dup] = await sql`select 1 from stores where site_id = ${input.siteId} and upper(code) = ${code} and id is distinct from ${id}::uuid`;
  if (dup) return { error: "Ce code est déjà utilisé sur ce site.", field: "code" };
  if (!id) {
    const [s] = await sql<{ id: string }[]>`insert into stores (site_id, code, name, active) values (${input.siteId}, ${code}, ${input.name}, true) returning id`;
    return { id: s.id };
  }
  const [cur] = await sql<{ siteId: string }[]>`select site_id from stores where id = ${id} and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`;
  if (!cur) return { error: "Magasin introuvable." };
  if (cur.siteId !== input.siteId) {
    const [used] = await sql`select 1 from stock_movements where store_id = ${id} limit 1`;
    if (used) return { error: "Ce magasin a déjà des mouvements : il ne peut plus changer de site.", field: "siteId" };
  }
  if (!input.active) {
    const [left] = await sql<{ n: number }[]>`select count(*)::int as n from part_stock where store_id = ${id} and quantity > 0`;
    if (left.n > 0) return { error: `Ce magasin contient encore ${left.n} pièce(s) en stock : transférez-les avant de le désactiver.`, field: "active" };
  }
  await sql`update stores set site_id = ${input.siteId}, code = ${code}, name = ${input.name}, active = ${input.active}, updated_at = now() where id = ${id}`;
  return { id };
}

/* ---------------- Articles ---------------- */

export type StockLevel = "ok" | "low" | "out" | "none";

export type PartRow = {
  id: string; reference: string; name: string; family: string | null; unit: string; isCritical: boolean; isStocked: boolean; active: boolean;
  avgCostCents: number; totalQty: number; level: StockLevel; stores: { code: string; qty: number; bin: string | null }[];
};

const levelSql = sql`
  case
    when not p.is_stocked then 'none'
    when bool_or(ps.min_quantity > 0 and ps.quantity = 0) or (coalesce(sum(ps.quantity), 0) = 0 and bool_or(ps.min_quantity > 0)) then 'out'
    when bool_or(ps.min_quantity > 0 and ps.quantity <= ps.min_quantity) then 'low'
    else 'ok' end`;

export async function listParts(
  user: CurrentUser,
  f: { q?: string; store?: string; family?: string; alert?: "seuil" | "rupture"; critical?: boolean; inactive?: boolean } = {},
) {
  const sites = visibleSites(user);
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  const rows = await sql<PartRow[]>`
    select p.id, p.reference, p.name, p.family, p.unit, p.is_critical, p.is_stocked, p.active, p.avg_cost_cents::float8 as avg_cost_cents,
           coalesce(sum(ps.quantity), 0)::float8 as total_qty,
           ${levelSql} as level,
           coalesce(json_agg(json_build_object('code', st.code, 'qty', ps.quantity::float8, 'bin', ps.bin) order by st.code)
                    filter (where ps.store_id is not null), '[]') as stores
    from parts p
    left join part_stock ps on ps.part_id = p.id
      and ps.store_id in (select id from stores where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])))
      and (${f.store ?? null}::uuid is null or ps.store_id = ${f.store ?? null}::uuid)
    left join stores st on st.id = ps.store_id
    where (${f.inactive ?? false} or p.active)
      and (${q}::text is null or p.reference ilike ${q} or p.name ilike ${q} or p.barcode = ${f.q?.trim() ?? ""}
           or exists (select 1 from part_suppliers x where x.part_id = p.id and x.supplier_ref ilike ${q}))
      and (${f.critical ?? false} = false or p.is_critical)
      and (${f.family?.trim() || null}::text is null or lower(p.family) = lower(${f.family?.trim() || null}))
      and (${f.store ?? null}::uuid is null or ps.store_id is not null)
    group by p.id
    order by p.reference
    limit 1000`;
  if (f.alert === "rupture") return rows.filter((r) => r.level === "out");
  if (f.alert === "seuil") return rows.filter((r) => r.level === "out" || r.level === "low");
  return rows;
}

export async function stockAlertCount(user: CurrentUser) {
  const sites = visibleSites(user);
  const [r] = await sql<{ n: number }[]>`
    select count(distinct p.id)::int as n from part_stock ps join parts p on p.id = ps.part_id join stores st on st.id = ps.store_id
    where p.active and p.is_stocked and st.active and ps.min_quantity > 0 and ps.quantity <= ps.min_quantity
      and (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[]))`;
  return r.n;
}

export type PartStockLine = {
  storeId: string; storeCode: string; storeName: string; siteName: string; storeActive: boolean;
  quantity: number; bin: string | null; minQuantity: number; reorderQuantity: number; tracked: boolean;
};
export type Movement = {
  id: string; kind: MovementKind; quantity: number; unitCostCents: number; movedAt: Date; comment: string | null;
  storeCode: string; partId: string; partReference: string; partName: string; unit: string;
  workOrderId: string | null; workOrderNumber: string | null; user: string | null; transferGroup: string | null;
};
export type MovementKind = "in" | "out" | "transfer_in" | "transfer_out" | "adjustment" | "return";

export type PartDetail = {
  id: string; reference: string; name: string; family: string | null; unit: string; barcode: string | null; isCritical: boolean; isStocked: boolean;
  active: boolean; avgCostCents: number; updatedAt: Date;
  stock: PartStockLine[]; movements: Movement[];
  equipment: { id: string; code: string; name: string; quantity: number }[];
  suppliers: { name: string; ref: string | null; priceCents: number | null; leadTimeDays: number | null; preferred: boolean }[];
  consumption12m: number;
};

const movementColumns = sql`
  m.id, m.kind, m.quantity::float8 as quantity, m.unit_cost_cents::float8 as unit_cost_cents, m.moved_at, m.comment,
  st.code as store_code, p.id as part_id, p.reference as part_reference, p.name as part_name, p.unit,
  m.work_order_id, w.number as work_order_number, u.full_name as user, m.transfer_group`;

export async function getPart(user: CurrentUser, id: string): Promise<PartDetail | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const sites = visibleSites(user);
  const [p] = await sql<Omit<PartDetail, "stock" | "movements" | "equipment" | "suppliers" | "consumption12m">[]>`
    select id, reference, name, family, unit, barcode, is_critical, is_stocked, active, avg_cost_cents::float8 as avg_cost_cents, updated_at
    from parts where id = ${id}`;
  if (!p) return null;
  const [stock, movements, equipment, suppliers, [cons]] = await Promise.all([
    sql<PartStockLine[]>`
      select st.id as store_id, st.code as store_code, st.name as store_name, s.name as site_name, st.active as store_active,
             coalesce(ps.quantity, 0)::float8 as quantity, ps.bin, coalesce(ps.min_quantity, 0)::float8 as min_quantity,
             coalesce(ps.reorder_quantity, 0)::float8 as reorder_quantity, ps.part_id is not null as tracked
      from stores st join sites s on s.id = st.site_id
      left join part_stock ps on ps.store_id = st.id and ps.part_id = ${id}
      where (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[])) and (st.active or ps.quantity > 0)
      order by s.name, st.code`,
    sql<Movement[]>`
      select ${movementColumns}
      from stock_movements m join stores st on st.id = m.store_id join parts p on p.id = m.part_id
      left join work_orders w on w.id = m.work_order_id left join users u on u.id = m.moved_by
      where m.part_id = ${id} and (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[]))
      order by m.moved_at desc limit 100`,
    sql<{ id: string; code: string; name: string; quantity: number }[]>`
      select e.id, e.code, e.name, ep.quantity::float8 as quantity
      from equipment_parts ep join equipment e on e.id = ep.equipment_id
      where ep.part_id = ${id} and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))
      order by e.code`,
    sql<PartDetail["suppliers"]>`
      select s.name, ps.supplier_ref as ref, ps.price_cents::float8 as price_cents, ps.lead_time_days, ps.is_preferred as preferred
      from part_suppliers ps join suppliers s on s.id = ps.supplier_id where ps.part_id = ${id}
      order by ps.is_preferred desc, s.name`,
    sql<{ n: number }[]>`
      select coalesce(-sum(m.quantity), 0)::float8 as n from stock_movements m join stores st on st.id = m.store_id
      where m.part_id = ${id} and m.kind in ('out','return') and m.moved_at > now() - interval '12 months'
        and (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[]))`,
  ]);
  return { ...p, stock, movements, equipment, suppliers, consumption12m: cons.n };
}

const money = z.number({ message: "Montant invalide." }).min(0, "Montant invalide.").max(10_000_000, "Montant trop élevé.");
const qty = z.number({ message: "Quantité invalide." }).min(0, "Quantité invalide.").max(1e9, "Quantité trop grande.")
  .refine((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, "3 décimales au maximum.");

export const partSchema = z.object({
  reference: z.string().trim().min(1, "La référence est obligatoire.").max(60, "60 caractères au maximum."),
  name: z.string().trim().min(2, "Indiquez la désignation.").max(160),
  family: z.string().trim().max(60, "60 caractères au maximum.").optional().transform((v) => v || null),
  unit: z.string().trim().min(1, "Indiquez l'unité.").max(12),
  barcode: z.string().trim().max(60).optional().transform((v) => v || null),
  isCritical: z.boolean(),
  isStocked: z.boolean(),
  active: z.boolean(),
  /** Création uniquement : premier magasin, seuil et stock initial. */
  initial: z
    .object({ storeId: z.string().uuid(), quantity: qty, unitCostCents: money, minQuantity: qty, reorderQuantity: qty, bin: z.string().trim().max(40).optional() })
    .optional(),
});

export async function savePart(user: CurrentUser, id: string | null, input: z.infer<typeof partSchema>): Promise<{ id: string } | { error: string; field?: string }> {
  const [dupRef] = await sql`select 1 from parts where upper(reference) = upper(${input.reference}) and id is distinct from ${id}::uuid`;
  if (dupRef) return { error: "Cette référence existe déjà.", field: "reference" };
  if (input.barcode) {
    const [dupBc] = await sql`select reference from parts where barcode = ${input.barcode} and id is distinct from ${id}::uuid`;
    if (dupBc) return { error: `Ce code-barres est déjà utilisé par la pièce ${dupBc.reference}.`, field: "barcode" };
  }
  if (id) {
    const [cur] = await sql<{ id: string }[]>`select id from parts where id = ${id}`;
    if (!cur) return { error: "Pièce introuvable." };
    if (!input.isStocked) {
      const [left] = await sql<{ n: number }[]>`select coalesce(sum(quantity), 0)::float8 as n from part_stock where part_id = ${id}`;
      if (left.n > 0) return { error: "Cette pièce a encore du stock : sortez-la ou corrigez le stock avant de la passer en « non stockée ».", field: "isStocked" };
    }
    await sql`
      update parts set reference = ${input.reference}, name = ${input.name}, family = ${input.family}, unit = ${input.unit}, barcode = ${input.barcode},
        is_critical = ${input.isCritical}, is_stocked = ${input.isStocked}, active = ${input.active}, updated_at = now()
      where id = ${id}`;
    await sql`insert into audit_log (entity_type, entity_id, action, user_id) values ('part', ${id}, 'update', ${user.id})`;
    return { id };
  }
  const init = input.isStocked ? input.initial : undefined;
  if (init && !(await storeVisible(user, init.storeId))) return { error: "Magasin introuvable.", field: "storeId" };
  return sql.begin(async (tx) => {
    const [p] = await tx<{ id: string }[]>`
      insert into parts (reference, name, family, unit, barcode, is_critical, is_stocked, active, avg_cost_cents)
      values (${input.reference}, ${input.name}, ${input.family}, ${input.unit}, ${input.barcode}, ${input.isCritical}, ${input.isStocked}, true,
              ${init ? Math.round(init.unitCostCents) : 0})
      returning id`;
    if (init) {
      await tx`insert into part_stock (part_id, store_id, quantity, bin, min_quantity, reorder_quantity)
               values (${p.id}, ${init.storeId}, ${init.quantity}, ${init.bin || null}, ${init.minQuantity}, ${init.reorderQuantity})`;
      if (init.quantity > 0) {
        await tx`insert into stock_movements (part_id, store_id, kind, quantity, unit_cost_cents, comment, moved_by)
                 values (${p.id}, ${init.storeId}, 'in', ${init.quantity}, ${Math.round(init.unitCostCents)}, 'Stock initial', ${user.id})`;
      }
    }
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('part', ${p.id}, 'create', ${user.id})`;
    return { id: p.id };
  });
}

export const stockSettingsSchema = z.object({
  storeId: z.string().uuid(),
  bin: z.string().trim().max(40, "40 caractères au maximum.").optional().transform((v) => v || null),
  minQuantity: qty,
  reorderQuantity: qty,
});

export async function saveStockSettings(user: CurrentUser, partId: string, input: z.infer<typeof stockSettingsSchema>) {
  if (!(await storeVisible(user, input.storeId))) return { error: "Magasin introuvable." };
  const [p] = await sql`select is_stocked from parts where id = ${partId}`;
  if (!p) return { error: "Pièce introuvable." };
  await sql`
    insert into part_stock (part_id, store_id, bin, min_quantity, reorder_quantity)
    values (${partId}, ${input.storeId}, ${input.bin}, ${input.minQuantity}, ${input.reorderQuantity})
    on conflict (part_id, store_id) do update set bin = excluded.bin, min_quantity = excluded.min_quantity,
      reorder_quantity = excluded.reorder_quantity, updated_at = now()`;
  return { ok: true as const };
}

export async function partFamilies() {
  const rows = await sql<{ family: string }[]>`
    select min(family) as family from parts where family is not null and family <> '' group by lower(family) order by 1`;
  return rows.map((r) => r.family);
}

/* ---------------- Nomenclature (pièces d'un équipement) ---------------- */

export async function linkEquipment(user: CurrentUser, partId: string, equipmentId: string, quantity: number) {
  const sites = visibleSites(user);
  const [e] = await sql`select 1 from equipment where id = ${equipmentId} and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`;
  if (!e) return { error: "Équipement introuvable." };
  await sql`insert into equipment_parts (equipment_id, part_id, quantity) values (${equipmentId}, ${partId}, ${quantity})
            on conflict (equipment_id, part_id) do update set quantity = excluded.quantity`;
  return { ok: true as const };
}
export async function unlinkEquipment(user: CurrentUser, partId: string, equipmentId: string) {
  const sites = visibleSites(user);
  await sql`delete from equipment_parts ep using equipment e
            where ep.equipment_id = e.id and ep.part_id = ${partId} and ep.equipment_id = ${equipmentId}
              and (${sites}::uuid[] is null or e.site_id = any(${sites}::uuid[]))`;
  return { ok: true as const };
}

export async function equipmentParts(user: CurrentUser, equipmentId: string) {
  const sites = visibleSites(user);
  return sql<{ id: string; reference: string; name: string; unit: string; quantity: number; stock: number }[]>`
    select p.id, p.reference, p.name, p.unit, ep.quantity::float8 as quantity,
           coalesce((select sum(ps.quantity) from part_stock ps join stores st on st.id = ps.store_id
                     where ps.part_id = p.id and (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[]))), 0)::float8 as stock
    from equipment_parts ep join parts p on p.id = ep.part_id
    where ep.equipment_id = ${equipmentId} order by p.reference`;
}

/* ---------------- Mouvements ---------------- */

export const movementSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("in"), partId: z.string().uuid("Choisissez une pièce."), storeId: z.string().uuid("Choisissez un magasin."), quantity: qty, unitCostCents: money.optional(), comment: z.string().trim().max(300).optional() }),
  z.object({ kind: z.literal("out"), partId: z.string().uuid("Choisissez une pièce."), storeId: z.string().uuid("Choisissez un magasin."), quantity: qty, workOrderId: z.string().uuid().optional(), comment: z.string().trim().max(300).optional() }),
  z.object({ kind: z.literal("return"), partId: z.string().uuid("Choisissez une pièce."), storeId: z.string().uuid("Choisissez un magasin."), quantity: qty, workOrderId: z.string().uuid().optional(), comment: z.string().trim().max(300).optional() }),
  z.object({ kind: z.literal("transfer"), partId: z.string().uuid("Choisissez une pièce."), storeId: z.string().uuid("Choisissez le magasin de départ."), toStoreId: z.string().uuid("Choisissez le magasin d'arrivée."), quantity: qty, comment: z.string().trim().max(300).optional() }),
  z.object({ kind: z.literal("adjustment"), partId: z.string().uuid("Choisissez une pièce."), storeId: z.string().uuid("Choisissez un magasin."), countedQuantity: qty, comment: z.string().trim().min(3, "Indiquez la raison de la correction.").max(300) }),
]);
export type MovementInput = z.infer<typeof movementSchema>;
export type MovementResult =
  | { ok: true; newQuantity: number; unit: string; storeCode: string; belowMin: boolean; reference: string }
  | { error: string; field?: string };

export function movementPermission(kind: MovementInput["kind"]): "create" | "update" {
  return kind === "out" || kind === "return" ? "create" : "update";
}

export async function recordMovement(user: CurrentUser, input: MovementInput): Promise<MovementResult> {
  if (!can(user, "stock", movementPermission(input.kind))) return { error: "Vous n'avez pas le droit d'enregistrer ce type de mouvement." };
  if ("quantity" in input && input.quantity <= 0) return { error: "La quantité doit être supérieure à zéro.", field: "quantity" };
  const sites = visibleSites(user);

  return sql.begin(async (tx) => {
    const [part] = await tx<{ reference: string; unit: string; avgCostCents: number; isStocked: boolean; active: boolean }[]>`
      select reference, unit, avg_cost_cents::float8 as avg_cost_cents, is_stocked, active from parts where id = ${input.partId} for update`;
    if (!part) return { error: "Pièce introuvable.", field: "partId" };
    if (!part.active) return { error: "Cette pièce est désactivée.", field: "partId" };
    if (!part.isStocked) return { error: "Cette pièce n'est pas gérée en stock : aucun mouvement n'est possible.", field: "partId" };

    const storeOf = async (storeId: string) => {
      const [s] = await tx<{ id: string; siteId: string; code: string; active: boolean }[]>`
        select id, site_id, code, active from stores where id = ${storeId} and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`;
      return s;
    };
    const store = await storeOf(input.storeId);
    if (!store) return { error: "Magasin introuvable.", field: "storeId" };
    if (!store.active && input.kind !== "out" && input.kind !== "transfer" && input.kind !== "adjustment") {
      return { error: "Ce magasin est désactivé.", field: "storeId" };
    }
    const lock = async (storeId: string) => {
      await tx`insert into part_stock (part_id, store_id) values (${input.partId}, ${storeId}) on conflict do nothing`;
      const [row] = await tx<{ quantity: number; minQuantity: number }[]>`
        select quantity::float8 as quantity, min_quantity::float8 as min_quantity from part_stock
        where part_id = ${input.partId} and store_id = ${storeId} for update`;
      return row;
    };
    const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
    const done = async (storeId: string, storeCode: string) => {
      const [r] = await tx<{ quantity: number; minQuantity: number }[]>`
        select quantity::float8 as quantity, min_quantity::float8 as min_quantity from part_stock where part_id = ${input.partId} and store_id = ${storeId}`;
      return { ok: true as const, newQuantity: r.quantity, unit: part.unit, storeCode, reference: part.reference, belowMin: r.minQuantity > 0 && r.quantity <= r.minQuantity };
    };

    const wo = "workOrderId" in input && input.workOrderId
      ? (await tx<{ id: string; siteId: string; status: string; number: string }[]>`
          select id, site_id, status, number from work_orders where id = ${input.workOrderId}
            and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[])) for update`)[0]
      : undefined;
    if ("workOrderId" in input && input.workOrderId) {
      if (!wo) return { error: "Bon de travail introuvable.", field: "workOrderId" };
      if (wo.status === "closed" || wo.status === "cancelled") return { error: `Le bon de travail ${wo.number} est clôturé ou annulé : il ne peut plus recevoir de pièces.`, field: "workOrderId" };
      if (wo.siteId !== store.siteId) return { error: "Le magasin choisi n'est pas sur le site du bon de travail.", field: "storeId" };
    }

    const insert = (kind: MovementKind, storeId: string, q: number, cost: number, extra: { group?: string } = {}) => tx`
      insert into stock_movements (part_id, store_id, kind, quantity, unit_cost_cents, work_order_id, transfer_group, comment, moved_by)
      values (${input.partId}, ${storeId}, ${kind}, ${q}, ${Math.round(cost)}, ${wo?.id ?? null}, ${extra.group ?? null},
              ${input.comment || null}, ${user.id})`;
    // Coût des pièces du BT, recalculé à chaque sortie ou retour (figé à la clôture).
    const refreshWoCost = (_: unknown, woId: string) => tx`
      update work_orders set parts_cost_cents =
        (select coalesce(sum(-quantity * unit_cost_cents), 0)::bigint from stock_movements where work_order_id = ${woId}),
        updated_at = now()
      where id = ${woId} and status not in ('closed','cancelled')`;
    const setQty = (storeId: string, delta: number) =>
      tx`update part_stock set quantity = quantity + ${delta}, updated_at = now() where part_id = ${input.partId} and store_id = ${storeId}`;

    switch (input.kind) {
      case "in": {
        await lock(store.id);
        const cost = input.unitCostCents ?? part.avgCostCents;
        const [{ total }] = await tx<{ total: number }[]>`select coalesce(sum(quantity), 0)::float8 as total from part_stock where part_id = ${input.partId}`;
        const avg = total + input.quantity > 0 ? (total * part.avgCostCents + input.quantity * cost) / (total + input.quantity) : cost;
        await insert("in", store.id, input.quantity, cost);
        await setQty(store.id, input.quantity);
        await tx`update parts set avg_cost_cents = ${Math.round(avg)}, updated_at = now() where id = ${input.partId}`;
        return done(store.id, store.code);
      }
      case "out": {
        const row = await lock(store.id);
        if (row.quantity < input.quantity) {
          return { error: `Stock insuffisant : ${fmt(row.quantity)} ${part.unit} disponible(s) dans le magasin ${store.code}.`, field: "quantity" };
        }
        await insert("out", store.id, -input.quantity, part.avgCostCents);
        await setQty(store.id, -input.quantity);
        if (wo) await refreshWoCost(tx, wo.id);
        return done(store.id, store.code);
      }
      case "return": {
        await lock(store.id);
        let cost = part.avgCostCents;
        if (wo) {
          const [taken] = await tx<{ net: number; cost: number }[]>`
            select coalesce(-sum(quantity), 0)::float8 as net,
                   coalesce(sum(case when kind = 'out' then -quantity * unit_cost_cents end) / nullif(sum(case when kind = 'out' then -quantity end), 0), 0)::float8 as cost
            from stock_movements where work_order_id = ${wo.id} and part_id = ${input.partId}`;
          if (taken.net < input.quantity) {
            return { error: `Seulement ${fmt(Math.max(taken.net, 0))} ${part.unit} de cette pièce ont été consommés sur le bon ${wo.number} : vous ne pouvez pas en retourner davantage.`, field: "quantity" };
          }
          cost = taken.cost;
        }
        await insert("return", store.id, input.quantity, cost);
        await setQty(store.id, input.quantity);
        if (wo) await refreshWoCost(tx, wo.id);
        return done(store.id, store.code);
      }
      case "transfer": {
        if (input.toStoreId === input.storeId) return { error: "Choisissez deux magasins différents.", field: "toStoreId" };
        const to = await storeOf(input.toStoreId);
        if (!to || !to.active) return { error: "Magasin d'arrivée introuvable ou désactivé.", field: "toStoreId" };
        // Verrous toujours dans le même ordre pour éviter les interblocages.
        const [first, second] = [store.id, to.id].sort();
        const rows: Record<string, { quantity: number }> = {};
        rows[first] = await lock(first);
        rows[second] = await lock(second);
        if (rows[store.id].quantity < input.quantity) {
          return { error: `Stock insuffisant : ${fmt(rows[store.id].quantity)} ${part.unit} disponible(s) dans le magasin ${store.code}.`, field: "quantity" };
        }
        const [{ g }] = await tx<{ g: string }[]>`select gen_random_uuid() as g`;
        await insert("transfer_out", store.id, -input.quantity, part.avgCostCents, { group: g });
        await insert("transfer_in", to.id, input.quantity, part.avgCostCents, { group: g });
        await setQty(store.id, -input.quantity);
        await setQty(to.id, input.quantity);
        return done(to.id, to.code);
      }
      case "adjustment": {
        const row = await lock(store.id);
        const delta = Math.round((input.countedQuantity - row.quantity) * 1000) / 1000;
        if (delta === 0) return { error: `Le stock enregistré est déjà de ${fmt(row.quantity)} ${part.unit} : aucune correction à faire.`, field: "countedQuantity" };
        await insert("adjustment", store.id, delta, part.avgCostCents);
        await setQty(store.id, delta);
        return done(store.id, store.code);
      }
    }
  });
}


export async function listMovements(
  user: CurrentUser,
  f: { kind?: string; store?: string; part?: string; q?: string; from?: string; to?: string; limit?: number } = {},
) {
  const sites = visibleSites(user);
  const kinds: Record<string, MovementKind[]> = {
    entree: ["in"], sortie: ["out"], retour: ["return"], transfert: ["transfer_in", "transfer_out"], correction: ["adjustment"],
  };
  const k = f.kind && kinds[f.kind] ? kinds[f.kind] : null;
  const q = f.q?.trim() ? `%${f.q.trim()}%` : null;
  const day = /^\d{4}-\d{2}-\d{2}$/;
  return sql<Movement[]>`
    select ${movementColumns}
    from stock_movements m join stores st on st.id = m.store_id join parts p on p.id = m.part_id
    left join work_orders w on w.id = m.work_order_id left join users u on u.id = m.moved_by
    where (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[]))
      and (${k}::text[] is null or m.kind = any(${k}::text[]))
      and (${f.store ?? null}::uuid is null or m.store_id = ${f.store ?? null}::uuid)
      and (${f.part ?? null}::uuid is null or m.part_id = ${f.part ?? null}::uuid)
      and (${q}::text is null or p.reference ilike ${q} or p.name ilike ${q} or w.number ilike ${q})
      and (${f.from && day.test(f.from) ? f.from : null}::date is null or m.moved_at >= (${f.from && day.test(f.from) ? f.from : null}::date::timestamp at time zone 'Europe/Paris'))
      and (${f.to && day.test(f.to) ? f.to : null}::date is null or m.moved_at < ((${f.to && day.test(f.to) ? f.to : null}::date + 1)::timestamp at time zone 'Europe/Paris'))
    order by m.moved_at desc
    limit ${Math.min(f.limit ?? 300, 1000)}`;
}

/* ---------------- Pièces d'un BT ---------------- */

export async function workOrderParts(woId: string) {
  return sql<Movement[]>`
    select ${movementColumns}
    from stock_movements m join stores st on st.id = m.store_id join parts p on p.id = m.part_id
    left join work_orders w on w.id = m.work_order_id left join users u on u.id = m.moved_by
    where m.work_order_id = ${woId} order by m.moved_at`;
}

/* ---------------- Listes pour les formulaires ---------------- */

export type { PickerPart };

export async function partsForPicker(user: CurrentUser, opts: { siteId?: string } = {}) {
  const sites = visibleSites(user);
  return sql<PickerPart[]>`
    select p.id, p.reference, p.name, p.unit,
           coalesce(json_agg(json_build_object('storeId', st.id, 'code', st.code, 'qty', ps.quantity::float8, 'bin', ps.bin) order by st.code)
                    filter (where st.id is not null), '[]') as stock
    from parts p
    left join part_stock ps on ps.part_id = p.id
    left join stores st on st.id = ps.store_id and st.active
      and (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[]))
      and (${opts.siteId ?? null}::uuid is null or st.site_id = ${opts.siteId ?? null}::uuid)
    where p.active and p.is_stocked
    group by p.id order by p.reference limit 5000`;
}

export async function storesFor(user: CurrentUser, opts: { siteId?: string } = {}) {
  const sites = visibleSites(user);
  return sql<{ id: string; code: string; name: string; siteId: string; siteName: string }[]>`
    select st.id, st.code, st.name, st.site_id, s.name as site_name from stores st join sites s on s.id = st.site_id
    where st.active and (${sites}::uuid[] is null or st.site_id = any(${sites}::uuid[]))
      and (${opts.siteId ?? null}::uuid is null or st.site_id = ${opts.siteId ?? null}::uuid)
    order by s.name, st.code`;
}

export async function openWorkOrdersFor(user: CurrentUser) {
  const sites = visibleSites(user);
  return sql<{ id: string; number: string; title: string; siteId: string }[]>`
    select id, number, title, site_id from work_orders
    where status not in ('closed','cancelled') and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))
    order by created_at desc limit 500`;
}

async function storeVisible(user: CurrentUser, storeId: string) {
  const sites = visibleSites(user);
  const [s] = await sql`select 1 from stores where id = ${storeId} and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`;
  return !!s;
}
