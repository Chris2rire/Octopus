import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { listMeters, listTaskLists, planFormRefs } from "@/lib/data/preventive";
import { requestFormRefs } from "@/lib/data/requests";
import { partsForPicker } from "@/lib/data/stock";
import { can } from "@/lib/auth";

export async function loadPlanFormData(user: CurrentUser) {
  const [equipment, meters, taskLists, refs, parts] = await Promise.all([
    requestFormRefs(user),
    listMeters(user),
    listTaskLists(),
    planFormRefs(user),
    can(user, "stock", "read") ? partsForPicker(user) : Promise.resolve([]),
  ]);
  return {
    equipment,
    meters: meters.map((m) => ({ id: m.id, equipmentId: m.equipmentId, name: m.name, unit: m.unit, kind: m.kind, lastValue: m.lastValue, minThreshold: m.minThreshold, maxThreshold: m.maxThreshold })),
    taskLists: taskLists.map((t) => ({ id: t.id, name: t.name, totalMinutes: t.totalMinutes, stepCount: t.stepCount })),
    technicians: refs.technicians,
    equipmentSites: refs.equipmentSites,
    parts,
  };
}
