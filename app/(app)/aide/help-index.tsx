"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, Search, Settings2, SquareMousePointer } from "lucide-react";
import { Card } from "@/components/ui/display";

export type IndexTopic = { id: string; title: string; summary: string; kind: "guide" | "ecran" | "parametrage"; area?: string; text: string };

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function TopicLink({ t }: { t: IndexTopic }) {
  return (
    <li>
      <Link href={`/aide/${t.id}`} className="group block rounded-md px-2 py-1.5 hover:bg-surface focus-visible:bg-surface">
        <span className="font-semibold text-accent group-hover:underline">{t.title}</span>
        <span className="block text-sm text-muted">{t.summary}</span>
      </Link>
    </li>
  );
}

export function HelpIndex({ topics }: { topics: IndexTopic[] }) {
  const [q, setQ] = React.useState("");
  const words = fold(q).split(/\s+/).filter((w) => w.length > 1);
  const hits = words.length ? topics.filter((t) => words.every((w) => fold(t.text).includes(w))) : null;
  const guide = topics.filter((t) => t.kind === "guide");
  const setup = topics.filter((t) => t.kind === "parametrage");
  const screens = topics.filter((t) => t.kind === "ecran");
  const areas = [...new Set(screens.map((t) => t.area ?? "Autres"))];

  return (
    <div className="flex flex-col gap-5">
      <label className="relative block max-w-xl">
        <span className="sr-only">Chercher dans l&apos;aide</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Chercher dans l'aide : clôturer, compteur, import…"
          className="h-11 w-full rounded-md border border-border-input bg-bg pl-9 pr-3 text-base"
          autoFocus
        />
      </label>
      {hits ? (
        <Card title={hits.length ? `${hits.length} rubrique${hits.length > 1 ? "s" : ""} trouvée${hits.length > 1 ? "s" : ""}` : "Aucune rubrique ne correspond"}>
          {hits.length ? <ul className="flex flex-col gap-1">{hits.map((t) => <TopicLink key={t.id} t={t} />)}</ul> : <p className="text-muted">Essayez un autre mot, ou parcourez le sommaire.</p>}
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <Card title="Comprendre Octopus">
              <p className="mb-2 flex items-center gap-2 text-sm text-muted"><BookOpen className="size-4" aria-hidden /> Le guide général, à lire pour démarrer.</p>
              <ul className="flex flex-col gap-1">{guide.map((t) => <TopicLink key={t.id} t={t} />)}</ul>
            </Card>
            {setup.length > 0 && (
              <Card title="Paramétrage et administration">
                <p className="mb-2 flex items-center gap-2 text-sm text-muted"><Settings2 className="size-4" aria-hidden /> Pour l&apos;administrateur.</p>
                <ul className="flex flex-col gap-1">{setup.map((t) => <TopicLink key={t.id} t={t} />)}</ul>
              </Card>
            )}
          </div>
          <Card title="Aide écran par écran">
            <p className="mb-2 flex items-center gap-2 text-sm text-muted">
              <SquareMousePointer className="size-4" aria-hidden /> Sur chaque écran, le bouton « ? » en haut (ou la touche F1) ouvre directement sa rubrique.
            </p>
            <div className="flex flex-col gap-4">
              {areas.map((a) => (
                <section key={a}>
                  <h3 className="px-2 text-sm font-semibold uppercase tracking-wide text-muted">{a}</h3>
                  <ul className="flex flex-col gap-0.5">{screens.filter((t) => (t.area ?? "Autres") === a).map((t) => <TopicLink key={t.id} t={t} />)}</ul>
                </section>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
