"use client";

import * as React from "react";
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, ClipboardCheck, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmtQty } from "@/lib/format";
import { movementAction } from "@/app/(app)/pieces/actions";
import { PartPicker, type PickerPart } from "./part-picker";
import { Button } from "./ui/button";
import { Alert } from "./ui/display";
import { Field, Input, NativeSelect, Textarea } from "./ui/field";
import { Dialog } from "./ui/overlays";
import { useToast } from "./ui/toast";

export type MovementKindInput = "in" | "out" | "return" | "transfer" | "adjustment";
export type DialogStore = { id: string; code: string; name: string; siteId: string; siteName: string };
export type DialogWorkOrder = { id: string; number: string; title: string; siteId: string };

const kindMeta: Record<MovementKindInput, { label: string; icon: React.ReactNode; verb: string }> = {
  out: { label: "Sortie", icon: <ArrowUpFromLine />, verb: "Sortie enregistrée" },
  return: { label: "Retour", icon: <Undo2 />, verb: "Retour enregistré" },
  in: { label: "Entrée", icon: <ArrowDownToLine />, verb: "Entrée enregistrée" },
  transfer: { label: "Transfert", icon: <ArrowLeftRight />, verb: "Transfert enregistré" },
  adjustment: { label: "Correction", icon: <ClipboardCheck />, verb: "Stock corrigé" },
};

// Sur un bon de travail, on parle de consommation et de remise en stock.
const woKindMeta: Partial<Record<MovementKindInput, { label: string; verb: string; submit: string }>> = {
  out: { label: "Consommation", verb: "Pièce consommée", submit: "Enregistrer la consommation" },
  return: { label: "Remise en stock", verb: "Pièce remise en stock", submit: "Remettre en stock" },
};

const submitLabel: Record<MovementKindInput, string> = {
  out: "Enregistrer la sortie", return: "Enregistrer le retour", in: "Enregistrer l'entrée",
  transfer: "Enregistrer le transfert", adjustment: "Enregistrer la correction",
};

export function MovementDialog({
  open,
  onOpenChange,
  kinds,
  defaultKind,
  parts,
  defaultPartId,
  stores,
  defaultStoreId,
  workOrders,
  fixedWorkOrder,
  returnStores,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  kinds: MovementKindInput[];
  defaultKind?: MovementKindInput;
  parts: PickerPart[];
  defaultPartId?: string;
  stores: DialogStore[];
  defaultStoreId?: string;
  workOrders?: DialogWorkOrder[];
  fixedWorkOrder?: DialogWorkOrder;
  /** Retour sur un BT : magasin d'où chaque article avait été sorti. */
  returnStores?: Record<string, string>;
}) {
  const toast = useToast();
  const siteStores = fixedWorkOrder ? stores.filter((s) => s.siteId === fixedWorkOrder.siteId) : stores;
  const [kind, setKind] = React.useState<MovementKindInput>(defaultKind && kinds.includes(defaultKind) ? defaultKind : kinds[0]);
  const [partId, setPartId] = React.useState(defaultPartId ?? "");
  const part = parts.find((p) => p.id === partId);
  const inSite = (id: string) => siteStores.some((x) => x.id === id);
  const firstStoreWithStock = part?.stock
    .filter((s) => s.qty > 0 && inSite(s.storeId))
    .sort((a, b) => b.qty - a.qty)[0]?.storeId; // le magasin le mieux fourni
  // Magasin où l'article est suivi (même à zéro) : son rangement habituel.
  const usualStore = firstStoreWithStock ?? part?.stock.find((s) => inSite(s.storeId))?.storeId;
  const [storeId, setStoreId] = React.useState(defaultStoreId ?? "");
  const [toStoreId, setToStoreId] = React.useState("");
  const [woId, setWoId] = React.useState(fixedWorkOrder?.id ?? "");
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  // Magasin proposé : celui où l'article est en stock, sinon son rangement habituel, sinon l'unique magasin.
  const returnStore = kind === "return" && part ? returnStores?.[part.id] : undefined;
  const effectiveStore = storeId || returnStore || usualStore || (siteStores.length === 1 ? siteStores[0].id : "");
  const available = part?.stock.find((s) => s.storeId === effectiveStore)?.qty ?? 0;
  const bin = part?.stock.find((s) => s.storeId === effectiveStore)?.bin;
  const storeLabel = (s: DialogStore) => {
    const q = part?.stock.find((x) => x.storeId === s.id)?.qty;
    const site = new Set(siteStores.map((x) => x.siteId)).size > 1 ? ` (${s.siteName})` : "";
    return `${s.code} — ${s.name}${site}${part ? ` · ${fmtQty(q ?? 0)} ${part.unit}` : ""}`;
  };
  const woList = workOrders?.filter((w) => !effectiveStore || w.siteId === stores.find((s) => s.id === effectiveStore)?.siteId);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await movementAction({
      kind,
      partId,
      storeId: effectiveStore,
      toStoreId,
      workOrderId: kind === "out" || kind === "return" ? woId : "",
      quantity: values.quantity ?? "",
      countedQuantity: values.countedQuantity ?? "",
      unitCost: values.unitCost ?? "",
      comment: values.comment ?? "",
    });
    setBusy(false);
    if ("ok" in r) {
      const q = `${fmtQty(r.newQuantity)} ${r.unit}`;
      toast({
        kind: r.belowMin ? "info" : "success",
        title: `${(fixedWorkOrder && woKindMeta[kind]?.verb) || kindMeta[kind].verb} : ${r.reference}`,
        description: r.belowMin ? `Stock ${r.storeCode} : ${q}, sous le seuil minimum. Pensez à réapprovisionner.` : `Stock ${r.storeCode} : ${q}.`,
      });
      onOpenChange(false);
    } else {
      setErrors(r.errors ?? {});
      setError(r.errors && Object.keys(r.errors).length ? null : r.error);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      busy={busy}
      title={fixedWorkOrder ? `Pièces du bon ${fixedWorkOrder.number}` : "Mouvement de stock"}
      description={
        fixedWorkOrder
          ? kind === "return"
            ? "Pièce rapportée non utilisée : elle revient dans le stock du magasin choisi."
            : "La quantité consommée est retirée du stock du magasin choisi."
          : undefined
      }
      size="md"
      footer={
        <>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button type="submit" form="movement-form" aria-busy={busy || undefined} disabled={busy}>
            {busy ? "Enregistrement…" : (fixedWorkOrder && woKindMeta[kind]?.submit) || submitLabel[kind]}
          </Button>
        </>
      }
    >
      <form id="movement-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {kinds.length > 1 && (
          <div role="radiogroup" aria-label="Type de mouvement" className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {kinds.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => {
                  setKind(k);
                  setErrors({});
                  setError(null);
                }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-sm font-medium [&_svg]:size-4",
                  kind === k ? "border-accent bg-accent-soft text-accent" : "border-border-strong bg-bg text-muted hover:text-text",
                )}
              >
                {kindMeta[k].icon}
                {(fixedWorkOrder && woKindMeta[k]?.label) || kindMeta[k].label}
              </button>
            ))}
          </div>
        )}
        {error && <Alert tone="danger" title="Mouvement non enregistré">{error}</Alert>}

        <Field label="Pièce" required error={errors.partId}>
          <PartPicker name="partId" items={parts} value={partId} onChange={(id) => { setPartId(id); setStoreId(""); }} />
        </Field>

        <div className={cn("grid grid-cols-1 gap-3", kind === "transfer" && "sm:grid-cols-2")}>
          <Field
            label={kind === "transfer" ? "Magasin de départ" : "Magasin"}
            required
            error={errors.storeId}
            help={part && effectiveStore && bin ? `Emplacement : ${bin}` : undefined}
          >
            <NativeSelect
              value={effectiveStore}
              onChange={(e) => setStoreId(e.target.value)}
              placeholder="Choisir…"
              options={siteStores.map((s) => ({ value: s.id, label: storeLabel(s) }))}
            />
          </Field>
          {kind === "transfer" && (
            <Field label="Magasin d'arrivée" required error={errors.toStoreId}>
              <NativeSelect
                value={toStoreId}
                onChange={(e) => setToStoreId(e.target.value)}
                placeholder="Choisir…"
                options={stores.filter((s) => s.id !== effectiveStore).map((s) => ({ value: s.id, label: storeLabel(s) }))}
              />
            </Field>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {kind === "adjustment" ? (
            <Field
              label="Stock compté"
              required
              error={errors.countedQuantity}
              help={part && effectiveStore ? `Stock enregistré : ${fmtQty(available)} ${part.unit}` : "Quantité réellement présente dans le magasin."}
            >
              <Input inputMode="decimal" value={values.countedQuantity ?? ""} onChange={set("countedQuantity")} suffix={part?.unit} />
            </Field>
          ) : (
            <Field
              label="Quantité"
              required
              error={errors.quantity}
              help={part && effectiveStore && (kind === "out" || kind === "transfer") ? `Disponible : ${fmtQty(available)} ${part.unit}` : undefined}
            >
              <Input inputMode="decimal" value={values.quantity ?? ""} onChange={set("quantity")} suffix={part?.unit} autoFocus={!!defaultPartId} />
            </Field>
          )}
          {kind === "in" && (
            <Field label="Prix unitaire HT" error={errors.unitCost} help="Vide : coût moyen actuel.">
              <Input inputMode="decimal" value={values.unitCost ?? ""} onChange={set("unitCost")} suffix="€" />
            </Field>
          )}
          {(kind === "out" || kind === "return") && !fixedWorkOrder && woList && (
            <Field
              label="Bon de travail"
              error={errors.workOrderId}
              help={kind === "return" ? "Bon sur lequel la pièce avait été consommée." : "Si la pièce est consommée sur un bon. Sinon : sortie libre."}
            >
              <NativeSelect
                value={woId}
                onChange={(e) => setWoId(e.target.value)}
                placeholder="Aucun"
                options={woList.map((w) => ({ value: w.id, label: `${w.number} — ${w.title}` }))}
              />
            </Field>
          )}
        </div>

        <Field label="Commentaire" required={kind === "adjustment"} error={errors.comment}>
          <Textarea
            rows={2}
            value={values.comment ?? ""}
            onChange={set("comment")}
            maxLength={300}
            placeholder={kind === "adjustment" ? "Raison de la correction (casse, erreur de saisie, comptage…)" : kind === "in" ? "N° de bon de livraison, fournisseur…" : undefined}
          />
        </Field>
      </form>
    </Dialog>
  );
}

/** Bouton + dialogue, pour les pages serveur. */
export function MovementButton({
  label,
  icon,
  variant = "primary",
  size,
  ...props
}: Omit<React.ComponentProps<typeof MovementDialog>, "open" | "onOpenChange"> & {
  label: string;
  icon?: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  const [open, setOpen] = React.useState(false);
  const [n, setN] = React.useState(0);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => { setN((x) => x + 1); setOpen(true); }}>
        {icon}
        {label}
      </Button>
      {open && <MovementDialog key={n} open={open} onOpenChange={setOpen} {...props} />}
    </>
  );
}
