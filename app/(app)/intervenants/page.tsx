import Link from "next/link";
import { GridTable } from "@/components/ui/grid-table";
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
          <div className="max-md:hidden">
            <GridTable
              caption="Liste des intervenants"
              storageKey="intervenants"
              defaultSort={{ key: "name", dir: "asc" }}
              columns={[
                { key: "name", label: "Nom", className: "" },
                { key: "site", label: "Site", choice: true },
                { key: "team", label: "Équipe", choice: true },
                { key: "capacity", label: "Capacité / jour", align: "right", type: "number" },
                { key: "cost", label: "Coût horaire", align: "right", type: "number" },
                { key: "availability", label: "Disponibilité", className: "" },
              ]}
              rows={rows.map((t) => {
                const account = t.login ? `Compte : ${t.login}` : t.imported ? "Créé par l'import de l'historique" : "Sans compte";
                const availability = !t.active ? "Inactif" : t.currentAbsence ? `Absent jusqu'au ${fr(t.currentAbsence.endsOn)} ${t.currentAbsence.reason ?? ""}` : "Disponible";
                return {
                  key: t.id,
                  cells: {
                    name: (
                      <>
                        <Link href={`/intervenants/${t.id}`} className="font-medium text-accent hover:underline">{t.fullName}</Link>
                        <span className="block text-xs text-muted">{account}</span>
                      </>
                    ),
                    site: t.siteName,
                    team: t.team ?? undefined,
                    capacity: fmtMinutes(t.capacityMinutes),
                    cost: t.hourlyCostCents ? fmtMoney(t.hourlyCostCents) : undefined,
                    availability: <Availability t={t} />,
                  },
                  sort: { name: t.fullName, site: t.siteName, team: t.team, capacity: t.capacityMinutes / 60, cost: t.hourlyCostCents ? t.hourlyCostCents / 100 : null, availability },
                  text: { name: `${t.fullName} ${account}`, capacity: fmtMinutes(t.capacityMinutes) },
                };
              })}
            />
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
