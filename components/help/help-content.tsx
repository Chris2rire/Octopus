import Link from "next/link";
import { AlertTriangle, Lightbulb } from "lucide-react";
import type { HelpBlock, HelpTopic } from "@/lib/help/types";
import { cn } from "@/lib/cn";

function Block({ b }: { b: HelpBlock }) {
  if ("p" in b) return <p className="leading-relaxed">{b.p}</p>;
  if ("list" in b)
    return (
      <ul className="flex list-disc flex-col gap-1 pl-5 leading-relaxed marker:text-muted">
        {b.list.map((x, i) => <li key={i}>{x}</li>)}
      </ul>
    );
  if ("steps" in b)
    return (
      <ol className="flex flex-col gap-1.5">
        {b.steps.map((x, i) => (
          <li key={i} className="flex gap-2.5 leading-relaxed">
            <span aria-hidden className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-pill bg-accent-soft text-xs font-semibold text-accent">{i + 1}</span>
            <span><span className="sr-only">Étape {i + 1} : </span>{x}</span>
          </li>
        ))}
      </ol>
    );
  if ("tip" in b || "warn" in b) {
    const warn = "warn" in b;
    const Icon = warn ? AlertTriangle : Lightbulb;
    return (
      <p className={cn("flex gap-2 rounded-md px-3 py-2 leading-relaxed", warn ? "bg-warning-soft" : "bg-accent-soft")}>
        <Icon className={cn("mt-0.5 size-4 shrink-0", warn ? "text-warning" : "text-accent")} aria-hidden />
        <span><span className="font-semibold">{warn ? "Attention : " : "Astuce : "}</span>{warn ? b.warn : b.tip}</span>
      </p>
    );
  }
  return (
    <dl className="flex flex-col gap-2">
      {b.defs.map(([t, d], i) => (
        <div key={i}>
          <dt className="font-semibold">{t}</dt>
          <dd className="leading-relaxed text-text/90">{d}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Le corps d'une rubrique d'aide : sections, puis « Voir aussi ». */
export function HelpBody({ topic, related, headingLevel = 2, onNavigate }: {
  topic: HelpTopic;
  related?: { id: string; title: string }[];
  headingLevel?: 2 | 3;
  onNavigate?: () => void;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col gap-5 text-base">
      {topic.sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-2.5">
          <H className="text-md font-semibold">{s.title}</H>
          {s.blocks.map((b, i) => <Block key={i} b={b} />)}
        </section>
      ))}
      {related && related.length > 0 && (
        <section className="flex flex-col gap-1.5 border-t border-border pt-4">
          <H className="text-sm font-semibold uppercase tracking-wide text-muted">Voir aussi</H>
          <ul className="flex flex-wrap gap-2">
            {related.map((r) => (
              <li key={r.id}>
                <Link href={`/aide/${r.id}`} onClick={onNavigate} className="inline-flex rounded-pill border border-border px-3 py-1 text-sm font-medium text-accent hover:bg-accent-soft">
                  {r.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
