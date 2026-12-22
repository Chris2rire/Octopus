"use client";

import Link from "next/link";
import { DataTable, type Column } from "@/components/ui/data";
import { Badge } from "@/components/ui/badge";
import type { EquipmentRow } from "@/lib/data/equipment";

const statusTone = { active: "success", stopped: "danger", scrapped: "neutral" } as const;
const statusLabel = { active: "En service", stopped: "À l'arrêt", scrapped: "Réformé" };

const columns: Column<EquipmentRow>[] = [
  { key: "code", header: "Code", mono: true, render: (r) => <Link href={`/equipements/${r.id}`} className="font-semibold text-accent hover:underline">{r.code}</Link> },
  { key: "name", header: "Nom", render: (r) => <span className="block max-w-[340px] truncate" title={r.name}>{r.name}</span> },
  { key: "familyName", header: "Famille", choice: true },
  { key: "locationName", header: "Emplacement", render: (r) => <span className="block max-w-[240px] truncate">{r.locationName ?? "—"}</span> },
  { key: "siteName", header: "Site", choice: true },
  { key: "criticality", header: "Criticité", choice: true, align: "right", type: "number" },
  { key: "openWorkOrders", header: "BT ouverts", align: "right", type: "number", render: (r) => (r.openWorkOrders ? <span className="font-semibold">{r.openWorkOrders}</span> : <span className="text-disabled">0</span>) },
  { key: "status", header: "État", choice: true, value: (r) => statusLabel[r.status], render: (r) => <Badge tone={statusTone[r.status]} dot>{statusLabel[r.status]}</Badge> },
];

export function EquipmentTable({ rows, empty }: { rows: EquipmentRow[]; empty: React.ReactNode }) {
  return <DataTable caption="Équipements" columns={columns} rows={rows} empty={empty} storageKey="equipements" />;
}
