import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/lib/auth";
import { getMeter } from "@/lib/data/preventive";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, Card } from "@/components/ui/display";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ReadingForm } from "../reading-entry";

export const metadata = { title: "Compteur — Octopus" };

const num = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });

/** Courbe simple des derniers relevés, avec les seuils en pointillés. */
function ReadingChart({ readings, min, max, unit }: { readings: { value: number; readAt: Date }[]; min: number | null; max: number | null; unit: string }) {
  const pts = [...readings].reverse().slice(-60);
  if (pts.length < 2) return <p className="text-base text-muted">La courbe s&apos;affiche à partir de deux relevés.</p>;
  const W = 640, H = 200, P = 36;
  const values = [...pts.map((p) => p.value), ...(min !== null ? [min] : []), ...(max !== null ? [max] : [])];
  let lo = Math.min(...values), hi = Math.max(...values);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.1;
  lo -= pad; hi += pad;
  const t0 = pts[0].readAt.getTime(), t1 = pts[pts.length - 1].readAt.getTime() || t0 + 1;
  const x = (t: number) => P + ((t - t0) / Math.max(t1 - t0, 1)) * (W - P - 8);
  const y = (v: number) => H - 22 - ((v - lo) / (hi - lo)) * (H - 34);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.readAt.getTime()).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const out = (v: number) => (min !== null && v < min) || (max !== null && v > max);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Évolution des ${pts.length} derniers relevés, de ${num(pts[0].value)} à ${num(pts[pts.length - 1].value)} ${unit}`}>
        <line x1={P} x2={W - 8} y1={H - 22} y2={H - 22} stroke="var(--mm-border)" />
        {[lo + pad, hi - pad].map((v) => (
          <text key={v} x={P - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--mm-text-muted)">{num(Math.round(v * 10) / 10)}</text>
        ))}
        {[min, max].map((t, i) => t !== null && (
          <g key={i}>
            <line x1={P} x2={W - 8} y1={y(t)} y2={y(t)} stroke="var(--mm-danger)" strokeDasharray="5 4" />
            <text x={W - 10} y={y(t) - 4} textAnchor="end" fontSize="11" fill="var(--mm-danger)">{i ? "maxi" : "mini"} {num(t)}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--mm-accent)" strokeWidth="2" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <circle key={i} cx={x(p.readAt.getTime())} cy={y(p.value)} r={out(p.value) ? 4 : 2.5} fill={out(p.value) ? "var(--mm-danger)" : "var(--mm-accent)"} />
        ))}
        <text x={P} y={H - 6} fontSize="11" fill="var(--mm-text-muted)">{pts[0].readAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}</text>
        <text x={W - 8} y={H - 6} textAnchor="end" fontSize="11" fill="var(--mm-text-muted)">{pts[pts.length - 1].readAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}</text>
      </svg>
    </figure>
  );
}

export default async function MeterPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("meters", "read");
  const { id } = await params;
  const m = await getMeter(user, id);
  if (!m) notFound();
  const out = (v: number) => (m.minThreshold !== null && v < m.minThreshold) || (m.maxThreshold !== null && v > m.maxThreshold);
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Relevés", href: "/releves" }, { label: `${m.equipmentCode} — ${m.name}` }]} />
      <div>
        <p className="text-sm text-muted">
          <Link href={`/equipements/${m.equipmentId}`} className="hover:underline"><span className="font-mono">{m.equipmentCode}</span> {m.equipmentName}</Link>
        </p>
        <h1 className="text-xl font-[650]">{m.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
          <Badge tone="neutral">{m.kind === "counter" ? "Compteur" : "Mesure"}</Badge>
          <span>Unité : {m.unit}</span>
          {m.kind === "measure" && (m.minThreshold !== null || m.maxThreshold !== null) && (
            <span>Seuils : {[m.minThreshold !== null ? `mini ${num(m.minThreshold)}` : null, m.maxThreshold !== null ? `maxi ${num(m.maxThreshold)}` : null].filter(Boolean).join(", ")} {m.unit}</span>
          )}
          {m.outOfRange && <Badge tone="danger" dot>Dernière valeur hors seuil</Badge>}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Évolution">
          <ReadingChart readings={m.readings} min={m.kind === "measure" ? m.minThreshold : null} max={m.kind === "measure" ? m.maxThreshold : null} unit={m.unit} />
        </Card>
        <div className="flex flex-col gap-5">
          {can(user, "meters", "create") && (
            <Card title="Nouveau relevé">
              <ReadingForm meter={{ id: m.id, name: m.name, unit: m.unit, kind: m.kind }} />
            </Card>
          )}
          <Card title="Plans préventifs liés">
            {m.plans.length === 0 ? (
              <p className="text-base text-muted">Aucun plan ne surveille ce {m.kind === "counter" ? "compteur" : "relevé"}.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {m.plans.map((p) => (
                  <li key={p.id}><Link href={`/preventif/${p.id}`} className="text-accent hover:underline">{p.name}</Link>{p.status !== "active" && <span className="text-sm text-muted"> (suspendu)</span>}</li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <Card title={`Historique (${m.readings.length} relevé${m.readings.length > 1 ? "s" : ""})`}>
        {m.readings.length === 0 ? (
          <p className="text-base text-muted">Aucun relevé.</p>
        ) : (
          <div className="relative -mx-1 overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-base">
              <caption className="sr-only">Historique des relevés</caption>
              <thead className="text-left text-sm text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="px-2 py-2 font-medium">Date</th>
                  <th scope="col" className="px-2 py-2 text-right font-medium">Valeur</th>
                  <th scope="col" className="px-2 py-2 font-medium">Par</th>
                </tr>
              </thead>
              <tbody>
                {m.readings.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-b-0">
                    <td className="px-2 py-2 tabular">{fmtDateTime(r.readAt)}</td>
                    <td className={cn("px-2 py-2 text-right font-medium tabular", m.kind === "measure" && out(r.value) && "text-danger")}>
                      {num(r.value)} {m.unit}
                      {r.isReset && <Badge tone="warning" className="ml-2">Remise à zéro</Badge>}
                    </td>
                    <td className="px-2 py-2 text-sm text-muted">{r.by ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
