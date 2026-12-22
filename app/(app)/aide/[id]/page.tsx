import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Breadcrumb, PageHeader } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import { HelpBody } from "@/components/help/help-content";
import { topicById } from "@/lib/help/content";
import { visibleTopics } from "@/lib/help/visible";
import { cn } from "@/lib/cn";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const t = topicById((await params).id);
  return { title: `${t?.title ?? "Aide"} — Aide Octopus` };
}

const kindLabel = { guide: "Comprendre Octopus", parametrage: "Paramétrage et administration", ecran: "Aide écran par écran" } as const;

export default async function HelpTopicPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const visible = visibleTopics(user);
  const topic = visible.find((t) => t.id === id);
  if (!topic) notFound();
  const related = (topic.related ?? []).map((r) => visible.find((t) => t.id === r)).filter((t) => !!t).map((t) => ({ id: t.id, title: t.title }));
  // Lien vers l'écran décrit, quand son adresse est fixe.
  const screen = topic.kind === "ecran" ? topic.routes?.find((r) => !r.includes("*") && r !== "/recherche") : undefined;
  const siblings = visible.filter((t) => t.kind === topic.kind);

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Aide", href: "/aide" }, { label: kindLabel[topic.kind] }, { label: topic.title }]} />
      <PageHeader
        title={topic.title}
        description={topic.summary}
        actions={screen ? <Button asChild variant="secondary"><Link href={screen}>Aller à l&apos;écran <ArrowRight /></Link></Button> : undefined}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <article className="min-w-0 max-w-3xl rounded-lg border border-border bg-bg p-6 max-md:p-4">
          <HelpBody topic={topic} related={related} />
        </article>
        <nav aria-label={kindLabel[topic.kind]} className="max-lg:hidden">
          <p className="mb-2 px-2 text-sm font-semibold uppercase tracking-wide text-muted">{kindLabel[topic.kind]}</p>
          <ul className="flex flex-col gap-0.5">
            {siblings.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/aide/${t.id}`}
                  aria-current={t.id === topic.id ? "page" : undefined}
                  className={cn("block rounded-md px-2 py-1.5 text-sm hover:bg-bg", t.id === topic.id ? "bg-accent-soft font-semibold text-accent" : "text-text")}
                >
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/aide" className="mt-3 block px-2 text-sm font-medium text-accent hover:underline">← Sommaire de l&apos;aide</Link>
        </nav>
      </div>
    </div>
  );
}
