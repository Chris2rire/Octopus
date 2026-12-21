import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { workOrderSheet } from "@/lib/data/wo-print";
import { printLogoInfo } from "@/lib/data/print-logo";
import { templateForEdition } from "@/lib/data/report-templates";
import { statusLabels } from "@/components/ui/badge";
import { OctopusLogo } from "@/components/logo";
import { cn } from "@/lib/cn";
import { fmtDate, fmtDateTime, fmtMinutes, fmtMoney, fmtQty, woTypeLabel } from "@/lib/format";
import { PrintToolbar } from "./toolbar";

export const metadata = { title: "Fiche bon de travail — Octopus" };

const priorityLabel: Record<number, string> = { 1: "Urgente", 2: "Haute", 3: "Normale", 4: "Basse" };
const hours = (min: number) => (min / 60).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("break-inside-avoid border border-text/70", className)}>
      <h2 className="border-b border-text/70 bg-surface px-2 py-0.5 text-xs font-[650] uppercase tracking-wide print:bg-transparent">{title}</h2>
      <div className="px-2 py-1.5">{children}</div>
    </section>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 text-muted">{label} :</dt>
      <dd className="min-w-0 font-medium">{value || "—"}</dd>
    </div>
  );
}

function Box({ checked }: { checked?: boolean }) {
  return (
    <span aria-hidden className="inline-flex size-3.5 shrink-0 items-center justify-center border border-text text-[10px] leading-none">
      {checked ? "✓" : ""}
    </span>
  );
}

function Lines({ count }: { count: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-6 border-b border-dotted border-text/50" />
      ))}
    </div>
  );
}

export default async function WorkOrderSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("work_orders", "read");
  const { id } = await params;
  const [sheet, logo, model] = await Promise.all([workOrderSheet(user, id), printLogoInfo(), templateForEdition("fiche-bt")]);
  if (!sheet) notFound();
  const { w, path, requester, files, parts, steps, labor, laborMinutes } = sheet;
  const open = w.status !== "closed" && w.status !== "cancelled";
  const partsCents = parts.reduce((s, p) => s + p.amountCents, 0);
  const total = w.laborCostCents + w.partsCostCents + w.subcontractCostCents;
  const printedAt = fmtDateTime(new Date());

  return (
    <>
      <style>{`@page { size: A4; margin: 10mm 10mm 12mm; } @media print { html { font-size: 12px; } }`}</style>
      <PrintToolbar backHref={`/bons/${w.id}`} label={w.number} />
      <main className="mx-auto my-4 flex w-full max-w-[210mm] flex-col gap-2 bg-bg p-6 text-sm text-text shadow-md print:my-0 print:max-w-none print:p-0 print:shadow-none">
        {/* En-tête */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-text pb-2">
          <div className="flex items-center gap-3">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- logo de l'entreprise servi par Octopus
              <img src={`/api/logo-edition?v=${logo.version}`} alt="Logo de l'entreprise" className="h-16 w-auto max-w-[60mm] object-contain print:h-[17mm]" />
            ) : (
              <OctopusLogo className="size-9" />
            )}
            <div>
              <p className="text-xs text-muted">{w.siteName}</p>
              <p className="text-base font-[650]">Fiche bon de travail</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-[650]">{w.number}</p>
            {w.externalRef && <p className="text-xs text-muted">Ancien n° {w.externalRef}</p>}
            <p className="text-xs">
              <span className="font-medium">{statusLabels.work_order[w.status]}</span> · {woTypeLabel[w.woType]}
            </p>
          </div>
        </header>

        <h1 className="text-lg font-[650] leading-snug">{w.title}</h1>

        <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1 print:grid-cols-2">
          <Section title="Équipement">
            {w.equipmentCode ? (
              <>
                <p className="font-medium">{w.equipmentCode} — {w.equipmentName}</p>
                {path.length > 1 && <ol className="mt-1 text-xs text-muted" aria-label="Arborescence">
                  <li>{w.siteName}</li>
                  {path.map((e, i) => (
                    <li key={e.code} style={{ paddingLeft: `${(i + 1) * 0.75}rem` }} className={cn(i === path.length - 1 && "font-medium text-text")}>
                      {e.code} — {e.name}
                    </li>
                  ))}
                </ol>}
              </>
            ) : (
              <p className="text-muted">Aucun équipement</p>
            )}
          </Section>
          <Section title="Informations">
            <dl className="grid gap-0.5 text-xs">
              <Field label="Créé le" value={fmtDateTime(w.createdAt)} />
              {w.dueAt && <Field label="Échéance" value={fmtDate(w.dueAt)} />}
              <Field label="Début" value={w.startedAt ? fmtDateTime(w.startedAt) : null} />
              <Field label="Fin réelle" value={w.finishedAt ? fmtDateTime(w.finishedAt) : null} />
              <Field label="Clôturé le" value={w.closedAt ? fmtDateTime(w.closedAt) : null} />
              <Field label="Priorité" value={priorityLabel[w.priority]} />
              <Field label="Demandeur" value={requester ? `${requester.name} (${requester.number})` : null} />
              <Field label="Intervenant prévu" value={w.technician} />
              {w.plannedMinutes > 0 && open && <Field label="Temps prévu" value={fmtMinutes(w.plannedMinutes)} />}
              {w.planName && <Field label="Plan préventif" value={w.planName} />}
            </dl>
          </Section>
        </div>

        {files.length > 0 && (
          <Section title="Fichiers associés">
            <ul className="text-xs">{files.map((f) => <li key={f.fileName}>{f.fileName}</li>)}</ul>
          </Section>
        )}

        <Section title="Travaux demandés">
          {w.description ? <p className="whitespace-pre-line text-xs leading-relaxed">{w.description}</p> : <p className="text-xs text-muted">Pas de description.</p>}
        </Section>

        {steps.length > 0 && (
          <Section title="Opérations">
            <ul className="grid gap-1 text-xs">
              {steps.map((s) => (
                <li key={s.id} className="flex items-start gap-2">
                  <Box checked={s.done} />
                  <span className="flex-1">{s.position}. {s.label}</span>
                  {s.durationMinutes > 0 && <span className="text-muted">{fmtMinutes(s.durationMinutes)}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {open && <Section title="Fin d'intervention">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5"><Box /> Ligne propre</span>
            <span className="inline-flex items-center gap-1.5"><Box /> Inventaire des outils fait</span>
          </div>
        </Section>}

        <Section title="Main-d'œuvre">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-text/50 text-left">
                <th className="py-0.5 font-[650]">Intervenant</th>
                <th className="py-0.5 font-[650]">Date</th>
                <th className="py-0.5 text-right font-[650]">Heures</th>
                <th className="py-0.5 text-right font-[650]">Coût horaire</th>
                <th className="py-0.5 text-right font-[650]">Coût</th>
              </tr>
            </thead>
            <tbody>
              {labor.map((l) => (
                <tr key={l.id} className="border-b border-text/20">
                  <td className="py-0.5">{l.technician}{l.kind === "travel" ? " (déplacement)" : ""}</td>
                  <td className="py-0.5">{fmtDate(l.startedAt)}</td>
                  <td className="py-0.5 text-right tabular-nums">{hours(l.minutes ?? 0)}</td>
                  <td className="py-0.5 text-right tabular-nums">{fmtMoney(l.hourlyCostCents)}</td>
                  <td className="py-0.5 text-right tabular-nums">{fmtMoney(Math.round(((l.minutes ?? 0) * l.hourlyCostCents) / 60))}</td>
                </tr>
              ))}
              {open && Array.from({ length: Math.max(2, 4 - labor.length) }, (_, i) => (
                <tr key={`v${i}`} className="h-6 border-b border-dotted border-text/40" aria-hidden><td colSpan={5} /></tr>
              ))}
              {!open && labor.length === 0 && <tr><td colSpan={5} className="py-1 text-muted">Aucun temps saisi.</td></tr>}
            </tbody>
            {labor.length > 0 && (
              <tfoot>
                <tr className="font-[650]">
                  <td className="pt-1" colSpan={2}>Total</td>
                  <td className="pt-1 text-right tabular-nums">{hours(laborMinutes)}</td>
                  <td />
                  <td className="pt-1 text-right tabular-nums">{fmtMoney(w.laborCostCents)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </Section>

        <Section title="Pièces">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-text/50 text-left">
                <th className="py-0.5 font-[650]">Référence</th>
                <th className="py-0.5 font-[650]">Désignation</th>
                <th className="py-0.5 text-right font-[650]">Quantité</th>
                <th className="py-0.5 text-right font-[650]">Montant</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.reference} className="border-b border-text/20">
                  <td className="py-0.5 font-mono">{p.reference}</td>
                  <td className="py-0.5">{p.name}</td>
                  <td className="py-0.5 text-right tabular-nums">{fmtQty(p.quantity)} {p.unit}</td>
                  <td className="py-0.5 text-right tabular-nums">{fmtMoney(Math.round(p.amountCents))}</td>
                </tr>
              ))}
              {open && Array.from({ length: Math.max(2, 3 - parts.length) }, (_, i) => (
                <tr key={`v${i}`} className="h-6 border-b border-dotted border-text/40" aria-hidden><td colSpan={4} /></tr>
              ))}
              {!open && parts.length === 0 && <tr><td colSpan={4} className="py-1 text-muted">Aucune pièce consommée.</td></tr>}
            </tbody>
            {parts.length > 0 && (
              <tfoot>
                <tr className="font-[650]">
                  <td className="pt-1" colSpan={3}>Total</td>
                  <td className="pt-1 text-right tabular-nums">{fmtMoney(Math.round(partsCents))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </Section>

        <Section title="Totaux">
          <dl className="grid grid-cols-3 gap-x-4 gap-y-0.5 text-xs max-sm:grid-cols-1 print:grid-cols-3">
            <Field label="Temps total" value={laborMinutes ? `${hours(laborMinutes)} h` : open ? " " : "0,00 h"} />
            <Field label="Arrêt de production" value={w.downtimeMinutes != null ? fmtMinutes(w.downtimeMinutes) : open ? " " : "aucun"} />
            <Field label="Sous-traitance" value={w.subcontractCostCents ? fmtMoney(w.subcontractCostCents) : "—"} />
            <Field label="Main-d'œuvre" value={fmtMoney(w.laborCostCents)} />
            <Field label="Pièces" value={fmtMoney(w.partsCostCents)} />
            <Field label="Coût total" value={<strong>{fmtMoney(total)}</strong>} />
          </dl>
        </Section>

        <Section title="Compte rendu">
          {w.report ? <p className="whitespace-pre-line text-xs leading-relaxed">{w.report}</p> : null}
          {open && <Lines count={w.report ? 3 : 6} />}
          {!open && !w.report && <p className="text-xs text-muted">Pas de compte rendu.</p>}
        </Section>

        <div className="grid grid-cols-2 gap-2 print:grid-cols-2">
          <Section title="Visa intervenant"><div className="h-14" /></Section>
          <Section title="Visa responsable"><div className="h-14" /></Section>
        </div>

        <footer className="mt-1 flex justify-between text-[10px] text-muted">
          <span>Octopus — {w.number}{model ? ` · Modèle : ${model.fileName} (v${model.version})` : ""}</span>
          <span>Édité le {printedAt} par {user.fullName}</span>
        </footer>
      </main>
    </>
  );
}
