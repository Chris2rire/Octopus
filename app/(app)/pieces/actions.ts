"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { parseDecimal } from "@/lib/format";
import {
  linkEquipment, movementPermission, movementSchema, partSchema, recordMovement, savePart, saveStockSettings, saveStore,
  stockSettingsSchema, storeSchema, unlinkEquipment, type MovementResult,
} from "@/lib/data/stock";

export type FormState = { errors?: Record<string, string>; values?: Record<string, string>; error?: string; ok?: boolean };

const vals = (form: FormData) => Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
const flatten = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[String(i.path[i.path.length - 1] ?? "form")] ??= i.message;
  return e;
};
const opt = (v?: string) => (v?.trim() ? parseDecimal(v) : undefined);
const refresh = (partId?: string, woId?: string) => {
  revalidatePath("/pieces");
  revalidatePath("/mouvements");
  revalidatePath("/");
  if (partId) revalidatePath(`/pieces/${partId}`);
  if (woId) revalidatePath(`/bons/${woId}`);
};

/* ---------- Mouvements ---------- */

export async function movementAction(input: Record<string, string>): Promise<MovementResult & { errors?: Record<string, string> }> {
  const kind = input.kind as "in" | "out" | "return" | "transfer" | "adjustment";
  if (!["in", "out", "return", "transfer", "adjustment"].includes(kind)) return { error: "Type de mouvement inconnu." };
  const user = await requirePermission("stock", movementPermission(kind));
  const cost = opt(input.unitCost);
  const parsed = movementSchema.safeParse({
    kind,
    partId: input.partId,
    storeId: input.storeId,
    toStoreId: input.toStoreId || undefined,
    quantity: parseDecimal(input.quantity),
    countedQuantity: parseDecimal(input.countedQuantity),
    unitCostCents: cost === undefined ? undefined : Math.round(cost * 100),
    workOrderId: input.workOrderId || undefined,
    comment: input.comment?.trim() ?? "",
  });
  if (!parsed.success) {
    const errors = flatten(parsed.error.issues);
    if (errors.unitCostCents) errors.unitCost = errors.unitCostCents;
    return { error: "Vérifiez les champs signalés.", errors };
  }
  const r = await recordMovement(user, parsed.data);
  if ("ok" in r) refresh(parsed.data.partId, "workOrderId" in parsed.data ? parsed.data.workOrderId : undefined);
  return "ok" in r ? r : { ...r, errors: r.field ? { [r.field]: r.error } : undefined };
}

/* ---------- Articles ---------- */

export async function savePartAction(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("stock", "update");
  const v = vals(form);
  const stocked = v.isStocked === "on";
  const parsed = partSchema.safeParse({
    reference: v.reference,
    name: v.name,
    family: v.family,
    unit: v.unit,
    barcode: v.barcode,
    isCritical: v.isCritical === "on",
    isStocked: stocked,
    active: id ? v.active === "on" : true,
    initial:
      !id && stocked && v.storeId
        ? {
            storeId: v.storeId,
            quantity: v.quantity?.trim() ? parseDecimal(v.quantity) : 0,
            unitCostCents: v.unitCost?.trim() ? Math.round(parseDecimal(v.unitCost) * 100) : 0,
            minQuantity: v.minQuantity?.trim() ? parseDecimal(v.minQuantity) : 0,
            reorderQuantity: v.reorderQuantity?.trim() ? parseDecimal(v.reorderQuantity) : 0,
            bin: v.bin,
          }
        : undefined,
  });
  if (!parsed.success) {
    const errors = flatten(parsed.error.issues);
    if (errors.unitCostCents) errors.unitCost = errors.unitCostCents;
    return { errors, values: v };
  }
  const r = await savePart(user, id, parsed.data);
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error }, values: v } : { error: r.error, values: v };
  refresh(r.id);
  redirect(`/pieces/${r.id}`);
}

export async function stockSettingsAction(partId: string, input: Record<string, string>): Promise<FormState> {
  const user = await requirePermission("stock", "update");
  const parsed = stockSettingsSchema.safeParse({
    storeId: input.storeId,
    bin: input.bin,
    minQuantity: input.minQuantity?.trim() ? parseDecimal(input.minQuantity) : 0,
    reorderQuantity: input.reorderQuantity?.trim() ? parseDecimal(input.reorderQuantity) : 0,
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues) };
  const r = await saveStockSettings(user, partId, parsed.data);
  if ("error" in r) return { error: r.error };
  refresh(partId);
  return { ok: true };
}

export async function linkEquipmentAction(partId: string, equipmentId: string, quantity: string): Promise<FormState> {
  const user = await requirePermission("stock", "update");
  const q = quantity?.trim() ? parseDecimal(quantity) : 1;
  if (!equipmentId) return { errors: { equipmentId: "Choisissez un équipement." } };
  if (!(q > 0) || q > 1e6) return { errors: { quantity: "Quantité invalide." } };
  const r = await linkEquipment(user, partId, equipmentId, q);
  if ("error" in r) return { error: r.error };
  refresh(partId);
  revalidatePath(`/equipements/${equipmentId}`);
  return { ok: true };
}

export async function unlinkEquipmentAction(partId: string, equipmentId: string) {
  const user = await requirePermission("stock", "update");
  await unlinkEquipment(user, partId, equipmentId);
  refresh(partId);
  revalidatePath(`/equipements/${equipmentId}`);
  return { ok: true };
}

/* ---------- Magasins ---------- */

export async function saveStoreAction(id: string | null, input: Record<string, string>): Promise<FormState> {
  const user = await requirePermission("stock", "update");
  const parsed = storeSchema.safeParse({ siteId: input.siteId, code: input.code, name: input.name, active: id ? input.active === "on" : true });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values: input };
  const r = await saveStore(user, id, parsed.data);
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error }, values: input } : { error: r.error, values: input };
  revalidatePath("/parametres/magasins");
  refresh();
  return { ok: true };
}
