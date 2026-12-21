import Link from "next/link";
import { CalendarDays, Plus, Users } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listTechnicians, type TechnicianRow } from "@/lib/data/technicians";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { fmtMinutes, fmtMoney } from "@/lib/format";

export const metadata = { title: "Intervenants — Octopus" };

const fr = (d: string) => d.split("-").reverse().join("/");

function Availability({ t }: { t: TechnicianRow }) {
  if (!t.active) return <Badge tone="neutral">Inactif</Badge>;
  if (t.currentAbsence)
    return (
      <span className="flex flex-col items-start gap-0.5">
        <Badge tone="warning" dot>Absent jusqu&apos;au {fr(t.currentAbsence.endsOn)}</Badge>
        {t.currentAbsence.reason && <span className="text-xs text-muted">{t.currentAbsence.reason}</span>}
      </span>
    );
  return (
    <span className="flex flex-col items-start gap-0.5">
      <Badge tone="success" dot>Disponible</Badge>
      {t.nextAbsence && (
        <span className="text-xs text-muted">
          Absent du {fr(t.nextAbsence.startsOn)} au {fr(t.nextAbsence.endsOn)}
        </span>
      )}
    </span>
  );
}

export default async function TechniciansPage({ searchParams }: { searchParams: Promise<{ inactifs?: string }> }) {
  const user = await requirePermission("technicians", "read");
  const sp = await searchParams;
  const rows = await listTechnicians(user, { inactive: sp.inactifs === "1" });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Intervenants"
        description="Techniciens internes et externes : équipe, capacité de travail et absences."
        actions={
          <>
            {can(user, "planning", "read") && (
              <Button asChild variant="secondary">
                <Link href="/planning"><CalendarDays /> Planning</Link>
              </Button>
            )}
            {can(user, "technicians", "create") && (
              <Button asChild>
                <Link href="/intervenants/nouveau"><Plus /> Nouvel intervenant</Link>
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap gap-2">
        <FilterLink param="inactifs" value="1" label="Afficher les inactifs" current={sp.inactifs} />
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<Users />} title="Aucun intervenant">
          Les comptes de profil Technicien apparaissent ici automatiquement. Vous pouvez aussi ajouter un intervenant sans compte, par exemple un intérimaire.
        </EmptyState>
      ) : (
        <>
          <div className="relative overflow-x-auto rounded-lg border border-border bg-bg max-md:hidden">
            <table className="w-full border-collapse text-base">
              <caption className="sr-only">Liste des intervenants</caption>
              <thead className="bg-surface text-left text-sm text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="px-3 py-2 font-medium">Nom</th>
                  <th scope="col" className="px-3 py-2 font-medium">Site</th>
                  <th scope="col" className="px-3 py-2 font-medium">Équipe</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Capacité / jour</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Coût horaire</th>
                  <th scope="col" className="px-3 py-2 font-medium">Disponibilité</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className="border-b border-border last:border-b-0 hover:bg-surface">
                    <td className="px-3 py-2.5">
                      <Link href={`/intervenants/${t.id}`} className="font-medium text-accent hover:underline">{t.fullName}</Link>
                      <span className="block text-xs text-muted">
                        {t.login ? `Compte : ${t.login}` : t.imported ? "Créé par l'import de l'historique" : "Sans compte"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">{t.siteName}</td>
                    <td className="px-3 py-2.5">{t.team ?? <span className="text-muted">—</span>}</td>
                    <td className="px-3 py-2.5 text-right tabular">{fmtMinutes(t.capacityMinutes)}</td>
                    <td className="px-3 py-2.5 text-right tabular">{t.hourlyCostCents ? fmtMoney(t.hourlyCostCents) : <span className="text-muted">—</span>}</td>
                    <td className="px-3 py-2.5"><Availability t={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((t) => (
              <li key={t.id} className="rounded-lg border border-border bg-bg p-3">
                <Link href={`/intervenants/${t.id}`} className="font-medium text-accent hover:underline">{t.fullName}</Link>
                <p className="text-sm text-muted">
                  {[t.siteName, t.team, `${fmtMinutes(t.capacityMinutes)} / jour`].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-2"><Availability t={t} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
