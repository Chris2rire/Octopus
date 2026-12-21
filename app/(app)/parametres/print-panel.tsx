"use client";

import * as React from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/display";
import { useToast } from "@/components/ui/toast";
import { removePrintLogoAction, uploadPrintLogoAction } from "./actions";

export function PrintPanel({ logo, canEdit }: { logo: { version: number; name: string } | null; canEdit: boolean }) {
  const toast = useToast();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState<null | "up" | "rm">(null);
  const [error, setError] = React.useState<string | null>(null);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setBusy("up");
    const fd = new FormData();
    fd.set("logo", f);
    try {
      const r = await uploadPrintLogoAction(fd);
      if (r.error) setError(r.error);
      else toast({ kind: "success", title: "Logo enregistré", description: "Il apparaît désormais en haut des éditions." });
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  };
  const remove = async () => {
    setBusy("rm");
    try {
      await removePrintLogoAction();
      toast({ kind: "success", title: "Logo retiré", description: "Les éditions reprennent le logo Octopus." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title="Logo des éditions">
      <div className="flex flex-col gap-4">
        <p className="text-muted">
          Imprimé en haut à gauche des documents (fiche BT…). Image PNG, JPEG ou WebP, 1 Mo au maximum ; un fond transparent ou blanc rend mieux.
        </p>
        <div className="flex min-h-24 items-center justify-center rounded-md border border-dashed border-border-strong bg-bg p-4">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- image servie par Octopus, taille libre
            <img src={`/api/logo-edition?v=${logo.version}`} alt={`Logo des éditions (${logo.name})`} className="max-h-20 max-w-full object-contain" />
          ) : (
            <p className="text-sm text-muted">Aucun logo : les éditions portent le logo Octopus.</p>
          )}
        </div>
        {error && <Alert tone="danger" title={error} />}
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id="print-logo" onChange={(e) => upload(e.target.files?.[0])} />
            <Button loading={busy === "up"} disabled={busy !== null} onClick={() => input.current?.click()}>
              <ImageUp /> {logo ? "Remplacer le logo" : "Choisir un logo"}
            </Button>
            {logo && (
              <Button variant="secondary" loading={busy === "rm"} disabled={busy !== null} onClick={remove}>
                <Trash2 /> Retirer
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
