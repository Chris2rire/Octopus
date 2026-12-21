import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { EDITIONS } from "../editions";

export const TEMPLATE_MAX_BYTES = 20 * 1024 * 1024;

/** Un .rpt est un fichier « composé » Microsoft (signature D0 CF 11 E0…). */
export const isRptFile = (name: string, buf: Buffer) =>
  /\.rpt$/i.test(name) && buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));

export type ReportTemplate = {
  id: string; name: string; description: string | null; edition: string | null; updatedAt: Date;
  versions: { id: string; version: number; fileName: string; sizeBytes: number; comment: string | null; uploadedAt: Date; uploadedBy: string | null }[];
};

export async function listTemplates(): Promise<ReportTemplate[]> {
  const rows = await sql<(Omit<ReportTemplate, "versions"> & { versions: ReportTemplate["versions"] })[]>`
    select t.id, t.name, t.description, t.edition, t.updated_at,
      coalesce((select json_agg(json_build_object('id', v.id, 'version', v.version, 'fileName', v.file_name, 'sizeBytes', v.size_bytes,
                 'comment', v.comment, 'uploadedAt', v.uploaded_at, 'uploadedBy', u.full_name) order by v.version desc)
                from report_template_versions v left join users u on u.id = v.uploaded_by where v.template_id = t.id), '[]') as versions
    from report_templates t order by t.name`;
  return rows.map((r) => ({ ...r, versions: r.versions.map((v) => ({ ...v, uploadedAt: new Date(v.uploadedAt) })) }));
}

export const templateSchema = z.object({
  name: z.string().trim().min(2, "Indiquez un nom (2 caractères au minimum).").max(120, "120 caractères au maximum."),
  description: z.string().trim().max(1000, "1 000 caractères au maximum.").transform((v) => v || null),
  edition: z.union([z.enum(EDITIONS.map((e) => e.code) as [string, ...string[]]), z.literal("")]).transform((v) => v || null),
});

type Result = { ok: true; id: string } | { error: string; field?: string };

async function editionTaken(edition: string | null, exceptId: string | null) {
  if (!edition) return null;
  const [t] = await sql<{ name: string }[]>`select name from report_templates where edition = ${edition} and id is distinct from ${exceptId}`;
  return t?.name ?? null;
}

/** Nouveau modèle avec sa première version. */
export async function createTemplate(userId: string, input: z.infer<typeof templateSchema>, file: { name: string; buf: Buffer }, comment: string | null): Promise<Result> {
  if (!isRptFile(file.name, file.buf)) return { error: "Ce fichier n'est pas un état Crystal Reports (.rpt).", field: "file" };
  if (file.buf.length > TEMPLATE_MAX_BYTES) return { error: "Fichier trop lourd (20 Mo au maximum).", field: "file" };
  const taken = await editionTaken(input.edition, null);
  if (taken) return { error: `Cette édition est déjà liée au modèle « ${taken} ».`, field: "edition" };
  return sql.begin(async (tx) => {
    const [t] = await tx<{ id: string }[]>`
      insert into report_templates (name, description, edition) values (${input.name}, ${input.description}, ${input.edition}) returning id`;
    await tx`insert into report_template_versions (template_id, version, file_name, size_bytes, content, comment, uploaded_by)
             values (${t.id}, 1, ${file.name.slice(0, 200)}, ${file.buf.length}, ${file.buf}, ${comment}, ${userId})`;
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('report_template', ${t.id}, 'create', ${userId})`;
    return { ok: true as const, id: t.id };
  });
}

/** Nouvelle version d'un modèle : les précédentes restent téléchargeables. */
export async function addTemplateVersion(userId: string, id: string, file: { name: string; buf: Buffer }, comment: string | null): Promise<Result> {
  if (!isRptFile(file.name, file.buf)) return { error: "Ce fichier n'est pas un état Crystal Reports (.rpt).", field: "file" };
  if (file.buf.length > TEMPLATE_MAX_BYTES) return { error: "Fichier trop lourd (20 Mo au maximum).", field: "file" };
  return sql.begin(async (tx) => {
    const [t] = await tx<{ id: string }[]>`select id from report_templates where id = ${id} for update`;
    if (!t) return { error: "Modèle introuvable." };
    const [{ next }] = await tx<{ next: number }[]>`select coalesce(max(version), 0) + 1 as next from report_template_versions where template_id = ${id}`;
    await tx`insert into report_template_versions (template_id, version, file_name, size_bytes, content, comment, uploaded_by)
             values (${id}, ${next}, ${file.name.slice(0, 200)}, ${file.buf.length}, ${file.buf}, ${comment}, ${userId})`;
    await tx`update report_templates set updated_at = now() where id = ${id}`;
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('report_template', ${id}, ${`version:${next}`}, ${userId})`;
    return { ok: true as const, id };
  });
}

export async function updateTemplate(userId: string, id: string, input: z.infer<typeof templateSchema>): Promise<Result> {
  const taken = await editionTaken(input.edition, id);
  if (taken) return { error: `Cette édition est déjà liée au modèle « ${taken} ».`, field: "edition" };
  const r = await sql`update report_templates set name = ${input.name}, description = ${input.description}, edition = ${input.edition}, updated_at = now() where id = ${id}`;
  if (r.count === 0) return { error: "Modèle introuvable." };
  await sql`insert into audit_log (entity_type, entity_id, action, user_id) values ('report_template', ${id}, 'update', ${userId})`;
  return { ok: true, id };
}

export async function deleteTemplate(userId: string, id: string) {
  await sql.begin(async (tx) => {
    await tx`delete from report_templates where id = ${id}`;
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('report_template', ${id}, 'delete', ${userId})`;
  });
}

export async function templateFile(versionId: string) {
  if (!z.string().uuid().safeParse(versionId).success) return null;
  const [v] = await sql<{ fileName: string; content: Buffer }[]>`select file_name, content from report_template_versions where id = ${versionId}`;
  return v ?? null;
}

/** Modèle lié à une édition : son nom et sa dernière version, imprimés en pied de page. */
export async function templateForEdition(edition: string) {
  const [r] = await sql<{ name: string; fileName: string; version: number }[]>`
    select t.name, v.file_name, v.version from report_templates t
    join lateral (select file_name, version from report_template_versions where template_id = t.id order by version desc limit 1) v on true
    where t.edition = ${edition}`;
  return r ?? null;
}
