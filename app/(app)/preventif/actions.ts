"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { fromLocalInput, parseDecimal } from "@/lib/format";
import {
  addReading, generateDue, meterSchema, planSchema, saveMeter, savePlan, saveTaskList, setPlanStatus, taskListSchema, toggleStep,
  type PlanStatus,
} from "@/lib/data/preventive";

export type FormState = { errors?: Record<string, string>; error?: string; ok?: boolean; info?: string };

const flatten = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[String(i.path[0] ?? "form")] ??= i.message;
  return e;
};
const numOrNull = (v: unknown) => (v === "" || v == null ? null : parseDecimal(String(v)));
const intOr = (v: unknown, d: number) => (v === "" || v == null ? d : Math.round(parseDecimal(String(v))));
const refresh = () => {
  for (const p of ["/preventif", "/bons", "/planning", "/releves", "/gammes", "/"]) revalidatePath(p);
};

/* ---------- Plans ---------- */

export type PlanFormInput = Record<string, string> & { parts?: { partId: string; quantity: string }[] };

export async function savePlanAction(id: string | null, input: PlanFormInput): Promise<FormState & { id?: string }> {
  const user = await requirePermission("preventive", id ? "update" : "create");
  const parsed = planSchema.safeParse({
    name: input.name,
    equipmentId: input.equipmentId,
    woType: input.woType,
    triggerKind: input.triggerKind,
    intervalValue: input.intervalValue ? intOr(input.intervalValue, NaN) : null,
    intervalUnit: input.intervalUnit || null,
    firstDue: input.firstDue || null,
    rescheduleFrom: input.rescheduleFrom,
    leadDays: intOr(input.leadDays, 0),
    meterId: input.meterId,
    counterStep: numOrNull(input.counterStep),
    counterStart: numOrNull(input.counterStart),
    minThreshold: numOrNull(input.minThreshold),
    maxThreshold: numOrNull(input.maxThreshold),
    taskListId: input.taskListId,
    estimatedMinutes: Math.round(parseDecimal(input.estimatedHours || "0") * 60),
    technicianId: input.technicianId,
    priority: intOr(input.priority, 3),
    instructions: input.instructions ?? "",
    status: input.status,
    parts: (input.parts ?? []).map((p) => ({ partId: p.partId, quantity: parseDecimal(p.quantity) })),
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), error: "Vérifiez les champs signalés." };
  const r = await savePlan(user, id, parsed.data);
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error }, error: r.error } : { error: r.error };
  refresh();
  revalidatePath(`/preventif/${r.id}`);
  redirect(`/preventif/${r.id}${r.created.length ? `?cree=${encodeURIComponent(r.created.join(","))}` : ""}`);
}

export async function setPlanStatusAction(id: string, status: PlanStatus) {
  const user = await requirePermission("preventive", "update");
  const r = await setPlanStatus(user, id, status);
  refresh();
  revalidatePath(`/preventif/${id}`);
  return r;
}

export async function generateNowAction() {
  const user = await requirePermission("preventive", "create");
  const r = await generateDue({ userId: user.id, source: "manuel" });
  refresh();
  return { created: r.created, errors: r.errors.length };
}

/* ---------- Gammes ---------- */

export async function saveTaskListAction(id: string | null, input: { name: string; description: string; safetyNotes: string; familyId: string; active: boolean; steps: { label: string; duration: string }[] }): Promise<FormState & { id?: string }> {
  const user = await requirePermission("preventive", id ? "update" : "create");
  const parsed = taskListSchema.safeParse({
    ...input,
    steps: input.steps.filter((s) => s.label.trim() || s.duration.trim()).map((s) => ({ label: s.label, durationMinutes: intOr(s.duration, 0) })),
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = i.path[0] === "steps" && typeof i.path[1] === "number" ? `steps.${i.path[1]}` : String(i.path[0] ?? "form");
      errors[k] ??= i.message;
    }
    return { errors, error: "Vérifiez les champs signalés." };
  }
  const r = await saveTaskList(user, id, parsed.data);
  if ("error" in r) return { error: r.error };
  refresh();
  revalidatePath(`/gammes/${r.id}`);
  redirect(`/gammes/${r.id}?enregistre=1`);
}

/* ---------- Compteurs et relevés ---------- */

export async function saveMeterAction(id: string | null, input: Record<string, string>): Promise<FormState & { id?: string }> {
  const user = await requirePermission("meters", id ? "update" : "create");
  const parsed = meterSchema.safeParse({
    equipmentId: input.equipmentId,
    name: input.name,
    unit: input.unit,
    kind: input.kind,
    minThreshold: numOrNull(input.minThreshold),
    maxThreshold: numOrNull(input.maxThreshold),
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues) };
  const r = await saveMeter(user, id, parsed.data);
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error } } : { error: r.error };
  refresh();
  revalidatePath(`/releves/${r.id}`);
  return { ok: true, id: r.id };
}

export async function addReadingAction(input: { meterId: string; value: string; readAt: string; isReset: boolean }) {
  const user = await requirePermission("meters", "create");
  const value = parseDecimal(input.value);
  if (Number.isNaN(value)) return { error: "Indiquez une valeur.", field: "value" };
  // Saisie « 2026-12-21T13:19 » : heure de l'usine (Paris), quel que soit le fuseau du navigateur.
  const readAt = !input.readAt ? new Date() : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.readAt) ? fromLocalInput(input.readAt) : new Date(input.readAt);
  if (Number.isNaN(readAt.getTime())) return { error: "Date invalide.", field: "readAt" };
  const r = await addReading(user, { meterId: input.meterId, value, readAt, isReset: input.isReset });
  if ("ok" in r) {
    refresh();
    revalidatePath(`/releves/${input.meterId}`);
  }
  return r;
}

/* ---------- Opérations d'un BT ---------- */

export async function toggleStepAction(woId: string, stepId: string, done: boolean) {
  const user = await requirePermission("work_orders", "update");
  const r = await toggleStep(user, woId, stepId, done);
  revalidatePath(`/bons/${woId}`);
  return r;
}
