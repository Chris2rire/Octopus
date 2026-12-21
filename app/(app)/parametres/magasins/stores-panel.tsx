"use client";

import * as React from "react";
import { Pencil, Plus } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert } from "@/components/ui/display";
import { Field, Input, NativeSelect } from "@/components/ui/field";
import { Dialog } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { saveStoreAction } from "../../articles/actions";

type StoreValues = { id: string; siteId: string; code: string; name: string; active: boolean };

export function StoreDialogButton({ sites, store }: { sites: { id: string; name: string }[]; store?: StoreValues }) {
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const input = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
    setBusy(true);
    const r = await saveStoreAction(store?.id ?? null, input);
    setBusy(false);
    if (r.ok) {
      toast({ kind: "success", title: store ? "Magasin modifié" : "Magasin créé" });
      setOpen(false);
    } else {
      setErrors(r.errors ?? {});
      setError(r.error ?? null);
    }
  };

  return (
    <>
      {store ? (
        <IconButton label={`Modifier le magasin ${store.code}`} icon={<Pencil />} size="sm" onClick={() => { setErrors({}); setError(null); setOpen(true); }} />
      ) : (
        <Button onClick={() => { setErrors({}); setError(null); setOpen(true); }}><Plus /> Nouveau magasin</Button>
      )}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        busy={busy}
        size="sm"
        title={store ? `Modifier ${store.code}` : "Nouveau magasin"}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" form="store-form" aria-busy={busy || undefined} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</Button>
          </>
        }
      >
        <form id="store-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
          {error && <Alert tone="danger" title="Enregistrement impossible">{error}</Alert>}
          <Field label="Code" required error={errors.code} help="Court et unique sur le site : MAG, ATL, RES2…">
            <Input name="code" defaultValue={store?.code} maxLength={20} className="uppercase" autoComplete="off" />
          </Field>
          <Field label="Nom" required error={errors.name}>
            <Input name="name" defaultValue={store?.name} maxLength={80} />
          </Field>
          <Field label="Site" required error={errors.siteId}>
            <NativeSelect name="siteId" defaultValue={store?.siteId ?? (sites.length === 1 ? sites[0].id : "")} placeholder="Choisir…" options={sites.map((s) => ({ value: s.id, label: s.name }))} />
          </Field>
          {store && (
            <div>
              <Checkbox name="active" defaultChecked={store.active} label="Magasin actif" />
              {errors.active && <p role="alert" className="mt-1 text-sm text-danger">{errors.active}</p>}
            </div>
          )}
        </form>
      </Dialog>
    </>
  );
}
