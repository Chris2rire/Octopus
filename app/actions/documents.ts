"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { addDocuments, documentTitleSchema, docTargets, removeDocument, type DocTarget } from "@/lib/data/documents";

export type DocFormState = { ok?: boolean; error?: string; errors?: Record<string, string>; count?: number };

const pathOf = (t: DocTarget, id: string) =>
  t === "equipment" ? `/equipements/${id}` : t === "preventive_plan" ? `/preventif/${id}` : `/bons/${id}`;

export async function addDocumentsAction(target: DocTarget, id: string, _: DocFormState, form: FormData): Promise<DocFormState> {
  const user = await requireUser();
  if (!docTargets.includes(target)) return { error: "Fiche inconnue." };
  const title = documentTitleSchema.safeParse(String(form.get("title") ?? ""));
  if (!title.success) return { errors: { title: title.error.issues[0].message } };
  const files = await Promise.all(
    form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)
      .map(async (f) => ({ name: f.name, buf: Buffer.from(await f.arrayBuffer()) })),
  );
  const r = await addDocuments(user, target, id, files, title.data);
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error } } : { error: r.error };
  revalidatePath(pathOf(target, id));
  return { ok: true, count: r.count };
}

export async function removeDocumentAction(attachmentId: string): Promise<{ ok?: boolean; error?: string }> {
  const user = await requireUser();
  const r = await removeDocument(user, attachmentId);
  if ("error" in r) return { error: r.error };
  revalidatePath(pathOf(r.target, r.entityId));
  return { ok: true };
}
