"use client";

import * as React from "react";
import { fmtMinutes } from "@/lib/format";
import { Card } from "@/components/ui/display";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { toggleStepAction } from "../../preventif/actions";

type Step = { id: string; position: number; label: string; durationMinutes: number; done: boolean; doneBy: string | null };

/** Opérations de la gamme, à cocher au fur et à mesure. */
export function StepsPanel({ woId, steps, editable }: { woId: string; steps: Step[]; editable: boolean }) {
  const toast = useToast();
  const [optimistic, setOptimistic] = React.useOptimistic(steps, (cur: Step[], u: { id: string; done: boolean }) =>
    cur.map((s) => (s.id === u.id ? { ...s, done: u.done } : s)),
  );
  const [, start] = React.useTransition();
  const done = optimistic.filter((s) => s.done).length;
  return (
    <Card
      title="Opérations"
      actions={
        <span className={cn("text-sm tabular", done === optimistic.length ? "font-medium text-success" : "text-muted")} aria-live="polite">
          {done} / {optimistic.length} faite{done > 1 ? "s" : ""}
        </span>
      }
    >
      <div className="mb-3 h-1.5 overflow-hidden rounded-pill bg-surface-sunken" aria-hidden>
        <div className="h-full rounded-pill bg-success transition-all" style={{ width: `${(done / Math.max(optimistic.length, 1)) * 100}%` }} />
      </div>
      <ol className="flex flex-col divide-y divide-border">
        {optimistic.map((s) => (
          <li key={s.id}>
            <label className={cn("flex items-start gap-3 py-2.5", editable && "cursor-pointer")}>
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-[var(--mm-success)]"
                checked={s.done}
                disabled={!editable}
                onChange={(e) => {
                  const v = e.target.checked;
                  start(async () => {
                    setOptimistic({ id: s.id, done: v });
                    const r = await toggleStepAction(woId, s.id, v);
                    if ("error" in r) toast({ kind: "error", title: "Opération non enregistrée", description: r.error });
                  });
                }}
              />
              <span className="min-w-0 flex-1">
                <span className={cn("block", s.done && "text-muted line-through")}>
                  <span className="mr-1 tabular text-muted">{s.position}.</span>
                  {s.label}
                </span>
                {(s.durationMinutes > 0 || (s.done && s.doneBy)) && (
                  <span className="block text-xs text-muted">
                    {s.durationMinutes > 0 && fmtMinutes(s.durationMinutes)}
                    {s.durationMinutes > 0 && s.done && s.doneBy && " · "}
                    {s.done && s.doneBy && `fait par ${s.doneBy}`}
                  </span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ol>
    </Card>
  );
}
