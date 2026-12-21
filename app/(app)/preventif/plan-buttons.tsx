"use client";

import * as React from "react";
import { Pause, Play, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { generateNowAction, setPlanStatusAction } from "./actions";

export function GenerateButton() {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant="secondary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const r = await generateNowAction();
        setBusy(false);
        toast(
          r.created.length
            ? { kind: "success", title: `${r.created.length} bon(s) de travail créé(s)`, description: r.created.map((c) => `${c.number} — ${c.plan} (${c.equipment})`).join(" · ") }
            : { kind: "info", title: "Aucun bon à créer", description: "Aucun plan actif n'arrive à échéance pour l'instant." },
        );
      }}
    >
      <RefreshCw /> Générer les BT à échéance
    </Button>
  );
}

export function PlanStatusButton({ id, status }: { id: string; status: "draft" | "active" | "suspended" }) {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  const activate = status !== "active";
  return (
    <Button
      variant="secondary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const r = await setPlanStatusAction(id, activate ? "active" : "suspended");
        setBusy(false);
        if ("error" in r) toast({ kind: "error", title: "Action impossible", description: r.error });
        else
          toast({
            kind: "success",
            title: activate ? "Plan activé" : "Plan suspendu",
            description: activate ? (r.created.length ? `Bon de travail créé : ${r.created.join(", ")}.` : undefined) : "Aucun bon ne sera plus créé tant que le plan est suspendu.",
          });
      }}
    >
      {activate ? <Play /> : <Pause />} {activate ? "Activer" : "Suspendre"}
    </Button>
  );
}
