"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, requireUser } from "@/lib/auth";
import {
  changeOwnPassword, familySchema, locationSchema, saveFamily, saveLocation, saveSite, saveUser, siteSchema, userSchema,
} from "@/lib/data/admin";
import { clearPrintLogo, LOGO_MAX_BYTES, savePrintLogo } from "@/lib/data/print-logo";
import { addTemplateVersion, createTemplate, deleteTemplate, templateSchema, updateTemplate } from "@/lib/data/report-templates";

export type FormState = { errors?: Record<string, string>; values?: Record<string, string | string[]>; error?: string; ok?: boolean };

const flatten = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[String(i.path[0])] ??= i.message;
  return e;
};
const vals = (form: FormData) => Object.fromEntries([...form.entries()].filter(([k]) => k !== "siteIds").map(([k, v]) => [k, String(v)]));

export async function saveUserAction(id: string | undefined, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requirePermission("admin", "update");
  const values = vals(form);
  const siteIds = form.getAll("siteIds").map(String);
  const parsed = userSchema.safeParse({
    ...values,
    email: values.email ?? "",
    password: values.password ?? "",
    hourlyCost: values.hourlyCost ?? "",
    allSites: values.allSites === "on",
    active: values.active === "on",
    isTechnician: values.isTechnician === "on",
    siteIds,
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values: { ...values, siteIds } };
  const r = await saveUser(admin, parsed.data, id);
  if ("error" in r) return { errors: r.error, values: { ...values, siteIds } };
  revalidatePath("/parametres");
  return { ok: true };
}

async function refSave<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }, save: (d: T, id?: string) => Promise<{ error: Record<string, string> } | { ok: true }>, id: string | undefined, form: FormData, extra: (v: Record<string, string>) => Record<string, unknown> = () => ({})): Promise<FormState> {
  await requirePermission("admin", "update");
  const values = vals(form);
  const parsed = schema.safeParse({ ...values, ...extra(values) });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await save(parsed.data, id);
  if ("error" in r) return { errors: r.error, values };
  revalidatePath("/parametres");
  revalidatePath("/equipements");
  return { ok: true };
}

export async function saveSiteAction(id: string | undefined, _: FormState, form: FormData) {
  return refSave(siteSchema, saveSite, id, form);
}
export async function saveLocationAction(id: string | undefined, _: FormState, form: FormData) {
  return refSave(locationSchema, saveLocation, id, form, (v) => ({ parentId: v.parentId || null }));
}
export async function saveFamilyAction(id: string | undefined, _: FormState, form: FormData) {
  return refSave(familySchema, saveFamily, id, form);
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (next !== confirm) return { errors: { confirm: "Les deux mots de passe ne sont pas identiques." } };
  const r = await changeOwnPassword(user, current, next);
  if ("error" in r) return { error: r.error };
  return { ok: true };
}

export async function uploadPrintLogoAction(form: FormData): Promise<{ ok?: boolean; error?: string }> {
  const admin = await requirePermission("admin", "update");
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choisissez une image." };
  if (file.size > LOGO_MAX_BYTES) return { error: "Image trop lourde (1 Mo au maximum)." };
  const r = await savePrintLogo(admin.id, file.name, Buffer.from(await file.arrayBuffer()));
  if ("error" in r) return { error: r.error };
  revalidatePath("/parametres");
  return { ok: true };
}

export async function removePrintLogoAction(): Promise<{ ok: boolean }> {
  const admin = await requirePermission("admin", "update");
  await clearPrintLogo(admin.id);
  revalidatePath("/parametres");
  return { ok: true };
}

/* ---------------- Modèles Crystal Reports ---------------- */

const fileOf = async (form: FormData) => {
  const f = form.get("file");
  return f instanceof File && f.size > 0 ? { name: f.name, buf: Buffer.from(await f.arrayBuffer()) } : null;
};
const commentOf = (form: FormData) => String(form.get("comment") ?? "").trim().slice(0, 500) || null;

export async function saveTemplateAction(id: string | undefined, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requirePermission("admin", "update");
  const values = vals(form);
  delete values.file;
  const p = templateSchema.safeParse(values);
  if (!p.success) return { errors: flatten(p.error.issues), values };
  let r;
  if (id) r = await updateTemplate(admin.id, id, p.data);
  else {
    const file = await fileOf(form);
    if (!file) return { errors: { file: "Choisissez le fichier .rpt." }, values };
    r = await createTemplate(admin.id, p.data, file, commentOf(form));
  }
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error }, values } : { error: r.error, values };
  revalidatePath("/parametres");
  return { ok: true };
}

export async function addTemplateVersionAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requirePermission("admin", "update");
  const file = await fileOf(form);
  if (!file) return { errors: { file: "Choisissez le fichier .rpt." } };
  const r = await addTemplateVersion(admin.id, id, file, commentOf(form));
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error } } : { error: r.error };
  revalidatePath("/parametres");
  return { ok: true };
}

export async function deleteTemplateAction(id: string) {
  const admin = await requirePermission("admin", "delete");
  await deleteTemplate(admin.id, id);
  revalidatePath("/parametres");
  return { ok: true };
}
