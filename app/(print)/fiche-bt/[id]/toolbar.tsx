"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintToolbar({ backHref, label }: { backHref: string; label: string }) {
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg px-4 py-2 print:hidden">
      <Button asChild variant="ghost">
        <Link href={backHref}><ArrowLeft /> Retour au bon {label}</Link>
      </Button>
      <div className="flex items-center gap-3">
        <p className="hidden text-sm text-muted sm:block">Pour un PDF, choisissez « Enregistrer au format PDF » comme imprimante.</p>
        <Button onClick={() => window.print()} autoFocus>
          <Printer /> Imprimer
        </Button>
      </div>
    </div>
  );
}
