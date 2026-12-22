"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as D from "@radix-ui/react-dialog";
import { BookOpen, CircleHelp, X } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import type { HelpTopic } from "@/lib/help/types";
import { HelpBody } from "./help-content";

type Loaded = { topic: HelpTopic | null; related: { id: string; title: string }[] };

/**
 * Bouton « ? » de la barre du haut : ouvre l'aide de l'écran affiché dans un panneau latéral.
 * Raccourci : F1 (ou « ? » hors d'un champ de saisie). Le texte de l'aide n'est chargé qu'à l'ouverture.
 */
export function HelpPanel() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [data, setData] = React.useState<Loaded | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (e.key === "F1" || (e.key === "?" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    import("@/lib/help/content").then(({ topicForPath, topicById }) => {
      if (!alive) return;
      const topic = topicForPath(pathname);
      const related = (topic?.related ?? []).map((id) => topicById(id)).filter((t): t is HelpTopic => !!t).map((t) => ({ id: t.id, title: t.title }));
      setData({ topic, related });
    });
    return () => { alive = false; };
  }, [open, pathname]);

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger asChild>
        <IconButton label="Aide sur cet écran (F1)" icon={<CircleHelp />} className="max-lg:size-11" />
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[var(--mm-z-modal)] bg-overlay/30 animate-[mm-fade-in_var(--mm-motion-base)]" />
        <D.Content className="fixed inset-y-0 right-0 z-[var(--mm-z-modal)] flex w-[min(30rem,100vw)] flex-col bg-bg shadow-modal animate-[mm-fade-in_var(--mm-motion-base)]">
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-accent">Aide</p>
              <D.Title className="text-lg font-semibold">{data?.topic?.title ?? "Aide d'Octopus"}</D.Title>
              <D.Description className="mt-0.5 text-base text-muted">
                {data ? (data.topic?.summary ?? "Pas d'aide propre à cet écran : consultez le sommaire.") : "Chargement…"}
              </D.Description>
            </div>
            <D.Close asChild>
              <IconButton label="Fermer l'aide" icon={<X />} size="sm" />
            </D.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {data?.topic && <HelpBody topic={data.topic} related={data.related} headingLevel={3} onNavigate={() => setOpen(false)} />}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-5 py-3 text-sm">
            <Link href="/aide" onClick={() => setOpen(false)} className="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline">
              <BookOpen className="size-4" aria-hidden /> Sommaire de l&apos;aide
            </Link>
            {data?.topic && (
              <Link href={`/aide/${data.topic.id}`} onClick={() => setOpen(false)} className="font-medium text-accent hover:underline">
                Ouvrir en pleine page
              </Link>
            )}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
