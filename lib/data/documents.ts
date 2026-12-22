import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type postgres from "postgres";
import { sql } from "../db";
import { can, visibleSites, type CurrentUser } from "../auth";

/** Documents associés : équipements, plans préventifs, bons de travail. Contenu stocké en base. */

export const DOC_MAX_BYTES = 20 * 1024 * 1024;
export const DOC_MAX_FILES = 10;

export type DocTarget = "equipment" | "preventive_plan" | "work_order";
export const docTargets: DocTarget[] = ["equipment", "preventive_plan", "work_order"];

export type DocumentRow = {
  id: string;               // identifiant du lien (attachments.id) : c'est lui qu'on consulte
  title: string;            // titre saisi, ou nom du fichier
  fileName: string;
  ext: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  addedBy: string | null;
  /** Provenance, sur un BT : le bon lui-même, le plan préventif (repris à la création) ou l'équipement. */
  origin: "own" | "plan" | "equipment";
  canDelete: boolean;
  /** Le navigateur sait l'afficher (PDF, image, texte) : « Consulter » l'ouvre dans un onglet. */
  viewable: boolean;
};

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp",
  txt: "text/plain; charset=utf-8", csv: "text/csv",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text", ods: "application/vnd.oasis.opendocument.spreadsheet",
  dwg: "application/acad", dxf: "application/dxf", zip: "application/zip", msg: "application/vnd.ms-outlook", eml: "message/rfc822",
};
/** Types affichés directement dans le navigateur. Tout le reste est téléchargé (jamais de HTML ni de SVG exécuté). */
const INLINE = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "text/plain; charset=utf-8"]);
/** Programmes et scripts refusés. */
const BLOCKED = new Set(["exe", "com", "bat", "cmd", "ps1", "psm1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "msi", "msp", "scr", "dll", "lnk", "hta", "jar", "cpl", "reg", "pif", "sh"]);

export const extOf = (name: string) => (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] ?? "").toLowerCase();
export const mimeOf = (name: string) => MIME[extOf(name)] ?? "application/octet-stream";
export const isViewable = (mime: string) => INLINE.has(mime);

type Access = { siteId: string; locked: boolean };

/** Vérifie que l'utilisateur voit la fiche (lecture) ou peut y joindre des documents (écriture). */
async function access(tx: postgres.Sql | postgres.TransactionSql, user: CurrentUser, target: DocTarget, id: string, mode: "read" | "write"): Promise<Access | null> {
  if (!z.uuid().safeParse(id).success) return null;
  let row: { siteId: string; status?: string } | undefined;
  if (target === "equipment") {
    if (!can(user, "equipment", mode === "read" ? "read" : "update")) return null;
    [row] = await tx<{ siteId: string }[]>`select site_id from equipment where id = ${id}`;
  } else if (target === "preventive_plan") {
    if (!can(user, "preventive", mode === "read" ? "read" : "update")) return null;
    [row] = await tx<{ siteId: string }[]>`select e.site_id from preventive_plans p join equipment e on e.id = p.equipment_id where p.id = ${id}`;
  } else {
    if (mode === "read" ? !(can(user, "work_orders", "read") || can(user, "work_orders", "read_own")) : !can(user, "work_orders", "update")) return null;
    [row] = await tx<{ siteId: string; status: string }[]>`select site_id, status from work_orders where id = ${id}`;
  }
  if (!row) return null;
  const sites = visibleSites(user);
  if (sites && !sites.includes(row.siteId)) return null;
  const locked = row.status === "closed" || row.status === "cancelled";
  if (mode === "write" && locked) return null;
  return { siteId: row.siteId, locked };
}

type Raw = { id: string; title: string | null; fileName: string; mimeType: string; sizeBytes: number; createdAt: Date; addedBy: string | null; attachedBy: string | null; originType: string | null };

const listRaw = (target: DocTarget, id: string) => sql<Raw[]>`
  select a.id, a.title, d.file_name, d.mime_type, d.size_bytes, a.created_at, u.full_name as added_by, a.attached_by, a.origin_type
  from attachments a join documents d on d.id = a.document_id left join users u on u.id = a.attached_by
  where a.entity_type = ${target} and a.entity_id = ${id}
  order by a.created_at, d.file_name`;

const toRow = (r: Raw, origin: DocumentRow["origin"], canDelete: boolean): DocumentRow => ({
  id: r.id, title: r.title || r.fileName, fileName: r.fileName, ext: extOf(r.fileName).toUpperCase() || "—", mimeType: r.mimeType,
  sizeBytes: r.sizeBytes, createdAt: r.createdAt, addedBy: r.addedBy, origin, canDelete, viewable: isViewable(r.mimeType),
});

/** Documents d'une fiche. Sur un BT : ceux du bon (dont ceux repris du plan), puis ceux de l'équipement. */
export async function listDocuments(user: CurrentUser, target: DocTarget, id: string): Promise<{ rows: DocumentRow[]; canAdd: boolean }> {
  const read = await access(sql, user, target, id, "read");
  if (!read) return { rows: [], canAdd: false };
  const canWrite = !!(await access(sql, user, target, id, "write"));
  const manager = can(user, "work_orders", "create");
  const own = (await listRaw(target, id)).map((r) => {
    const fromPlan = r.originType === "preventive_plan";
    // Sur un BT, un intervenant ne retire que ce qu'il a joint ; le responsable retire tout.
    const del = canWrite && (target !== "work_order" || manager || (!fromPlan && r.attachedBy === user.id));
    return toRow(r, fromPlan ? "plan" : "own", del);
  });
  if (target !== "work_order" || !can(user, "equipment", "read")) return { rows: own, canAdd: canWrite };
  const [w] = await sql<{ equipmentId: string | null }[]>`select equipment_id from work_orders where id = ${id}`;
  const eq = w?.equipmentId ? (await listRaw("equipment", w.equipmentId)).map((r) => toRow(r, "equipment", false)) : [];
  return { rows: [...own, ...eq], canAdd: canWrite };
}

export const documentTitleSchema = z.string().trim().max(200, "200 caractères au maximum.").transform((v) => v || null);

type AddResult = { ok: true; count: number } | { error: string; field?: string };

export async function addDocuments(user: CurrentUser, target: DocTarget, id: string, files: { name: string; buf: Buffer }[], title: string | null): Promise<AddResult> {
  if (files.length === 0) return { error: "Choisissez au moins un fichier.", field: "files" };
  if (files.length > DOC_MAX_FILES) return { error: `${DOC_MAX_FILES} fichiers au maximum à la fois.`, field: "files" };
  for (const f of files) {
    const name = f.name.trim();
    if (!name || name.length > 255) return { error: "Nom de fichier invalide.", field: "files" };
    if (BLOCKED.has(extOf(name))) return { error: `« ${name} » : les programmes et scripts ne peuvent pas être joints.`, field: "files" };
    if (f.buf.length === 0) return { error: `« ${name} » est vide.`, field: "files" };
    if (f.buf.length > DOC_MAX_BYTES) return { error: `« ${name} » dépasse 20 Mo.`, field: "files" };
  }
  return sql.begin(async (tx) => {
    if (!(await access(tx, user, target, id, "write"))) return { error: "Vous ne pouvez pas joindre de document à cette fiche." };
    for (const f of files) {
      const hash = createHash("sha256").update(f.buf).digest("hex");
      const [dup] = await tx<{ fileName: string }[]>`
        select d.file_name from attachments a join documents d on d.id = a.document_id
        where a.entity_type = ${target} and a.entity_id = ${id} and d.sha256 = ${hash} limit 1`;
      if (dup) return { error: `« ${f.name} » est déjà joint (sous le nom « ${dup.fileName} »).`, field: "files" };
      const [d] = await tx<{ id: string }[]>`
        insert into documents (file_name, mime_type, size_bytes, sha256, content, uploaded_by)
        values (${f.name.trim()}, ${mimeOf(f.name)}, ${f.buf.length}, ${hash}, ${f.buf}, ${user.id}) returning id`;
      await tx`insert into attachments (document_id, entity_type, entity_id, title, attached_by)
               values (${d.id}, ${target}, ${id}, ${files.length === 1 ? title : null}, ${user.id})`;
      if (target === "work_order") {
        await tx`insert into audit_log (entity_type, entity_id, action, changes, user_id)
                 values ('work_order', ${id}, 'document:add', ${sql.json({ file: f.name })}, ${user.id})`;
      }
    }
    return { ok: true as const, count: files.length };
  });
}

/** Retire un document d'une fiche (le fichier est effacé s'il n'est plus lié à rien). */
export async function removeDocument(user: CurrentUser, attachmentId: string): Promise<{ ok: true; target: DocTarget; entityId: string } | { error: string }> {
  if (!z.uuid().safeParse(attachmentId).success) return { error: "Document introuvable." };
  return sql.begin(async (tx) => {
    const [a] = await tx<{ entityType: DocTarget; entityId: string; attachedBy: string | null; originType: string | null; fileName: string }[]>`
      select a.entity_type, a.entity_id, a.attached_by, a.origin_type, d.file_name
      from attachments a join documents d on d.id = a.document_id where a.id = ${attachmentId} for update of a`;
    if (!a) return { error: "Document introuvable." };
    if (!(await access(tx, user, a.entityType, a.entityId, "write"))) return { error: "Vous ne pouvez pas retirer ce document." };
    if (a.entityType === "work_order" && !can(user, "work_orders", "create") && (a.originType || a.attachedBy !== user.id)) {
      return { error: "Seul un responsable peut retirer un document joint par quelqu'un d'autre." };
    }
    await tx`delete from attachments where id = ${attachmentId}`;
    if (a.entityType === "work_order") {
      await tx`insert into audit_log (entity_type, entity_id, action, changes, user_id)
               values ('work_order', ${a.entityId}, 'document:remove', ${sql.json({ file: a.fileName })}, ${user.id})`;
    }
    return { ok: true as const, target: a.entityType, entityId: a.entityId };
  });
}

/** Contenu d'un document, si l'utilisateur voit la fiche à laquelle il est lié. */
export async function documentFile(user: CurrentUser, attachmentId: string) {
  if (!z.uuid().safeParse(attachmentId).success) return null;
  const [a] = await sql<{ entityType: DocTarget; entityId: string; fileName: string; mimeType: string; content: Buffer }[]>`
    select a.entity_type, a.entity_id, d.file_name, d.mime_type, d.content
    from attachments a join documents d on d.id = a.document_id where a.id = ${attachmentId}`;
  if (!a || !(await access(sql, user, a.entityType, a.entityId, "read"))) return null;
  return a;
}

/** À la création d'un BT préventif : les documents du plan sont liés au bon (sans copie du fichier). */
export async function copyPlanDocuments(tx: postgres.TransactionSql, planId: string, workOrderId: string) {
  await tx`
    insert into attachments (document_id, entity_type, entity_id, title, origin_type, origin_id, attached_by, created_at)
    select a.document_id, 'work_order', ${workOrderId}, a.title, 'preventive_plan', ${planId}, a.attached_by, now()
    from attachments a where a.entity_type = 'preventive_plan' and a.entity_id = ${planId}
    on conflict do nothing`;
}

/** Nombre de documents par fiche (pour les onglets). */
export async function documentCount(target: DocTarget, id: string) {
  const [r] = await sql<{ n: number }[]>`select count(*)::int as n from attachments where entity_type = ${target} and entity_id = ${id}`;
  return r?.n ?? 0;
}
