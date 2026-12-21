import Link from "next/link";
import { redirect } from "next/navigation";
import { can, requireUser } from "@/lib/auth";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { cn } from "@/lib/cn";
import type { ImportKind } from "@/lib/import/columns";
import { ImportPanel } from "./import-panel";

export const metadata = { title: "Importer — Octopus" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const user = await requireUser();
  const allowed: ImportKind[] = [];
  if (can(user, "equipment", "create")) allowed.push("equipements");
  if (can(user, "work_orders", "create")) allowed.push("historique");
  if (can(user, "stock", "update")) allowed.push("pieces");
  if (can(user, "preventive", "create")) allowed.push("plans");
  if (allowed.length === 0) redirect("/acces-refuse");
  const { type } = await searchParams;
  const kind: ImportKind = allowed.includes(type as ImportKind) ? (type as ImportKind) : allowed[0];

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb
        items={[
          kind === "equipements"
            ? { label: "Équipements", href: "/equipements" }
            : kind === "pieces"
              ? { label: "Pièces", href: "/pieces" }
              : kind === "plans"
                ? { label: "Préventif", href: "/preventif" }
                : { label: "Bons de travail", href: "/bons" },
          { label: "Importer" },
        ]}
      />
      <PageHeader
        title="Importer des données"
        description="Reprenez vos équipements, vos pièces, vos plans préventifs et l'historique des interventions depuis un fichier Excel ou CSV."
      />
      <nav aria-label="Type d'import" className="flex gap-1 border-b border-border">
        {(
          [
            { k: "equipements", l: "Équipements" },
            { k: "pieces", l: "Pièces et stock" },
            { k: "plans", l: "Plans préventifs" },
            { k: "historique", l: "Historique des bons de travail" },
          ] as const
        )
          .filter((t) => allowed.includes(t.k))
          .map((t) => (
            <Link
              key={t.k}
              href={`/import?type=${t.k}`}
              aria-current={kind === t.k ? "page" : undefined}
              className={cn(
                "-mb-px flex h-10 items-center border-b-2 px-3 text-base font-medium max-lg:h-11",
                kind === t.k ? "border-accent text-accent" : "border-transparent text-muted hover:text-text",
              )}
            >
              {t.l}
            </Link>
          ))}
      </nav>
      <ImportPanel key={kind} kind={kind} />
    </div>
  );
}
