import Link from "next/link";
import { ListChecks, Plus } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { listTaskLists } from "@/lib/data/preventive";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { fmtMinutes } from "@/lib/format";

export const metadata = { title: "Gammes opératoires — Octopus" };

export default async function TaskListsPage({ searchParams }: { searchParams: Promise<{ toutes?: string }> }) {
  const user = await requirePermission("preventive", "read");
  const sp = await searchParams;
  const rows = await listTaskLists({ all: sp.toutes === "1" });
  const canCreate = can(user, "preventive", "create");
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Plans préventifs", href: "/preventif" }, { label: "Gammes" }]} />
      <PageHeader
        title="Gammes opératoires"
        description="Des listes d'opérations réutilisables : elles sont recopiées dans chaque bon de travail préventif, à cocher par l'intervenant."
        actions={canCreate && <Button asChild><Link href="/gammes/nouvelle"><Plus /> Nouvelle gamme</Link></Button>}
      />
      <div><FilterLink param="toutes" value="1" label="Afficher les gammes désactivées" current={sp.toutes} /></div>
      {rows.length === 0 ? (
        <EmptyState icon={<ListChecks />} title="Aucune gamme" action={canCreate ? <Button asChild><Link href="/gammes/nouvelle"><Plus /> Créer une gamme</Link></Button> : undefined}>
          Décrivez une fois les opérations d&apos;un entretien type (graissage, vidange, contrôle…), puis réutilisez-les dans vos plans.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((t) => (
            <li key={t.id} className="flex flex-col gap-1 rounded-lg border border-border bg-bg p-4">
              <Link href={`/gammes/${t.id}`} className="font-medium text-accent hover:underline">{t.name}</Link>
              {t.description && <p className="text-sm text-muted">{t.description}</p>}
              <p className="mt-auto pt-2 text-sm text-muted">
                {t.stepCount} opération{t.stepCount > 1 ? "s" : ""}{t.totalMinutes ? ` · ${fmtMinutes(t.totalMinutes)}` : ""}
                {` · ${t.planCount ? `${t.planCount} plan${t.planCount > 1 ? "s" : ""}` : "aucun plan"}`}
                {t.familyName && ` · ${t.familyName}`}
              </p>
              {!t.active && <Badge tone="neutral" className="self-start">Désactivée</Badge>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
