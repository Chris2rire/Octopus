"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  addLabor, changeStatus, closeSchema, closeWorkOrder, createWorkOrder, deleteLabor, laborSchema, reopenSchema, reopenWorkOrder, saveReport,
  startTimer, stopTimer, updateWorkOrder, woEditSchema, woSchema, type WoStatus,
} from "@/lib/data/workorders";
import { fromLocalInput } from "@/lib/format";

export type FormState = { errors?: Record<string, string>; values?: Record<string, string>; error?: string; ok?: boolean };
type R = { ok?: boolean; error?: string };

const flatten = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[String(i.path[0])] ??= i.message;
  return e;
};
const vals = (form: FormData) => Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
const hoursToMinutes = (h?: string) => Math.round(Number((h || "0").replace(",", ".")) * 60);
const refresh = (id?: string) => {
  revalidatePath("/bons");
  revalidatePath("/");
  if (id) revalidatePath(`/bons/${id}`);
};

export async function createWorkOrderAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("work_orders", "create");
  const values = vals(form);
  const minutes = hoursToMinutes(values.plannedHours);
  const parsed = woSchema.safeParse({
    ...values,
    equipmentId: values.equipmentId || undefined,
    technicianId: values.technicianId || null,
    dueAt: values.dueAt ? fromLocalInput(values.dueAt) : null,
    plannedMinutes: Number.isNaN(minutes) ? -1 : minutes,
    description: values.description ?? "",
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await createWorkOrder(user, parsed.data);
  refresh();
  redirect(`/bons/${r.id}`);
}

export async function updateWorkOrderAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("work_orders", "create");
  const values = vals(form);
  const minutes = hoursToMinutes(values.plannedHours);
  const parsed = woEditSchema.safeParse({
    ...values,
    technicianId: values.technicianId || null,
    dueAt: values.dueAt ? fromLocalInput(values.dueAt) : null,
    plannedMinutes: Number.isNaN(minutes) ? -1 : minutes,
    description: values.description ?? "",
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await updateWorkOrder(user, id, parsed.data);
  if ("error" in r) return { error: r.error, values };
  refresh(id);
  return { ok: true };
}

export async function statusAction(id: string, to: WoStatus): Promise<R> {
  const user = await requirePermission("work_orders", "update");
  const r = await changeStatus(user, id, to);
  refresh(id);
  return r;
}

export async function timerAction(id: string, op: "start" | "stop", kind: "work" | "travel" = "work"): Promise<R> {
  const user = await requirePermission("work_orders", "update");
  // Pas de revalidatePath ici : la page appelante se rafraîchit elle-même (router.refresh),
  // ce qui évite un blocage intermittent de la transition React quand l'action répond très vite.
  return op === "start" ? await startTimer(user, id, kind) : await stopTimer(user, id);
}

export async function addLaborAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("work_orders", "update");
  const values = vals(form);
  const minutes = hoursToMinutes(values.hours);
  const parsed = laborSchema.safeParse({
    ...values,
    startedAt: values.startedAt ? fromLocalInput(values.startedAt) : undefined,
    minutes: Number.isNaN(minutes) ? -1 : minutes,
    comment: values.comment ?? "",
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await addLabor(user, id, parsed.data);
  if ("error" in r) return { error: r.error, values };
  refresh(id);
  return { ok: true };
}

export async function deleteLaborAction(id: string, laborId: string): Promise<R> {
  const user = await requirePermission("work_orders", "update");
  const r = await deleteLabor(user, id, laborId);
  refresh(id);
  return r;
}

export async function saveReportAction(id: string, report: string, downtime: string): Promise<R> {
  const user = await requirePermission("work_orders", "update");
  const d = downtime.trim() === "" ? null : Math.round(Number(downtime.replace(",", ".")));
  if (d !== null && (Number.isNaN(d) || d < 0)) return { error: "Durée d'arrêt invalide." };
  const r = await saveReport(user, id, report.trim(), d);
  refresh(id);
  return r;
}

export async function reopenAction(id: string, reason: string): Promise<{ ok?: boolean; error?: string; errors?: Record<string, string> }> {
  // Réservé à ceux qui pilotent les BT (création), comme l'annulation.
  const user = await requirePermission("work_orders", "create");
  const parsed = reopenSchema.safeParse({ reason });
  if (!parsed.success) return { errors: flatten(parsed.error.issues) };
  const r = await reopenWorkOrder(user, id, parsed.data);
  if ("error" in r) return { error: r.error };
  refresh(id);
  return { ok: true };
}

export async function closeAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("work_orders", "update");
  const values = vals(form);
  const parsed = closeSchema.safeParse({
    report: values.report ?? "",
    downtimeMinutes: values.downtimeMinutes ? Number(values.downtimeMinutes.replace(",", ".")) : null,
    equipmentBackInService: values.equipmentBackInService === "on",
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await closeWorkOrder(user, id, parsed.data);
  if ("error" in r) return { error: r.error, values };
  refresh(id);
  return { ok: true };
}
