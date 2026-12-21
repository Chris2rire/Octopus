import { Gauge, Search } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listMeters } from "@/lib/data/preventive";
import { requestFormRefs } from "@/lib/data/requests";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { MeterTable } from "./reading-entry";

export const metadata = { title: "Relevés — Octopus" };

export default async function MetersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePermission("meters", "read");
  const sp = await searchParams;
  const canManage = can(user, "meters", "update");
  const [meters, equipment] = await Promise.all([listMeters(user, { q: sp.q }), canManage ? requestFormRefs(user) : Promise.resolve([])]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Relevés de compteurs et de mesures"
        description="Saisissez les heures de fonctionnement, cycles, températures… Un plan sur compteur ou sur mesure crée son bon de travail dès que le seuil est atteint."
      />
      <form role="search" className="relative w-full sm:w-80">
        <label htmlFor="meter-q" className="sr-only">Rechercher un compteur</label>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input id="meter-q" name="q" defaultValue={sp.q} placeholder="Équipement ou compteur" className="h-9 w-full rounded-md border border-border-input bg-bg pl-9 pr-3 text-base max-lg:h-11" />
      </form>
      {meters.length === 0 && !sp.q ? (
        <>
          <EmptyState icon={<Gauge />} title="Aucun compteur">
            Créez un compteur (heures, cycles, km) ou une mesure (température, pression) sur un équipement, puis saisissez ses relevés ici.
          </EmptyState>
          {canManage && <MeterTable meters={[]} canEnter={false} canManage equipment={equipment} />}
        </>
      ) : (
        <MeterTable meters={meters} canEnter={can(user, "meters", "create")} canManage={canManage} equipment={equipment} />
      )}
    </div>
  );
}
