import "server-only";
import { sql } from "../db";
import type { CurrentUser } from "../auth";
import { getWorkOrder } from "./workorders";
import { workOrderSteps } from "./preventive";

/** Tout ce que la fiche imprimée d'un bon de travail affiche. */
export async function workOrderSheet(user: CurrentUser, id: string) {
  const w = await getWorkOrder(user, id);
  if (!w) return null;
  const [path, requester, files, parts, steps] = await Promise.all([
    // Arborescence : le site, puis les équipements parents, du plus haut au plus bas.
    w.equipmentId
      ? sql<{ code: string; name: string; depth: number }[]>`
          with recursive up as (
            select id, parent_id, code, name, 0 as depth from equipment where id = ${w.equipmentId}
            union all
            select e.id, e.parent_id, e.code, e.name, up.depth + 1 from equipment e join up on e.id = up.parent_id where up.depth < 20
          )
          select code, name, depth from up order by depth desc`
      : Promise.resolve([]),
    sql<{ name: string; number: string; at: Date; urgency: number }[]>`
      select u.full_name as name, r.number, r.created_at as at, r.urgency
      from work_requests r join users u on u.id = r.requested_by where r.work_order_id = ${w.id} limit 1`,
    sql<{ fileName: string; sizeBytes: number }[]>`
      select coalesce(a.title, d.file_name) as file_name, d.size_bytes::float8 as size_bytes
      from attachments a join documents d on d.id = a.document_id
      where a.entity_type = 'work_order' and a.entity_id = ${w.id} order by a.created_at`,
    // Pièces : consommations moins remises en stock, par pièce.
    sql<{ reference: string; name: string; unit: string; quantity: number; amountCents: number }[]>`
      select p.reference, p.name, p.unit,
             sum(case when m.kind = 'out' then m.quantity else -m.quantity end)::float8 as quantity,
             sum(case when m.kind = 'out' then 1 else -1 end * m.quantity * m.unit_cost_cents)::float8 as amount_cents
      from stock_movements m join parts p on p.id = m.part_id
      where m.work_order_id = ${w.id} and m.kind in ('out', 'return')
      group by p.reference, p.name, p.unit
      having sum(case when m.kind = 'out' then m.quantity else -m.quantity end) <> 0
      order by p.reference`,
    workOrderSteps(w.id),
  ]);
  const labor = w.labor.filter((l) => (l.minutes ?? 0) > 0);
  const laborMinutes = labor.reduce((s, l) => s + (l.minutes ?? 0), 0);
  return { w, path, requester: requester[0] ?? null, files, parts, steps, labor, laborMinutes };
}

export type WorkOrderSheet = NonNullable<Awaited<ReturnType<typeof workOrderSheet>>>;
