"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { runJob, setJobEnabled, updateJob } from "@/lib/jobs/engine";
import type { Schedule } from "@/lib/domain/schedule";

export type JobFormState = { error?: string; ok?: boolean };

export async function runJobAction(key: string) {
  const user = await requirePermission("admin", "update");
  const r = await runJob(key, { source: "manuel", userId: user.id });
  revalidatePath("/taches");
  revalidatePath("/preventif");
  return { ok: r.ok, summary: r.summary, busy: r.skipped === "busy" };
}

export async function toggleJobAction(key: string, enabled: boolean) {
  const user = await requirePermission("admin", "update");
  const r = await setJobEnabled(user.id, key, enabled);
  revalidatePath("/taches");
  return "error" in r ? { error: r.error } : { ok: true };
}

export async function saveJobAction(key: string, _: JobFormState, form: FormData): Promise<JobFormState> {
  const user = await requirePermission("admin", "update");
  const kind = String(form.get("kind"));
  const time = String(form.get("time") ?? "").slice(0, 5);
  let schedule: Schedule;
  if (kind === "interval") schedule = { kind, minutes: Number(form.get("minutes")) };
  else if (kind === "monthly") schedule = { kind, day: Number(form.get("day")), time };
  else schedule = { kind: "daily", time, days: form.getAll("days").map(Number) };
  const r = await updateJob(user.id, key, { enabled: form.get("enabled") === "on", schedule });
  if ("error" in r) return { error: r.error };
  revalidatePath("/taches");
  return { ok: true };
}
