"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, ExternalLink, Eye, FileText, Paperclip, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Alert, Card, EmptyState } from "@/components/ui/display";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data";
import { Field, Input } from "@/components/ui/field";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { useFormAction } from "@/lib/use-form-action";
import { fmtDate, fmtDateTime } from "@/lib/format";
import type { DocTarget, DocumentRow } from "@/lib/data/documents";
import { addDocumentsAction, removeDocumentAction, type DocFormState } from "@/app/actions/documents";

export const fmtBytes = (b: number) =>
  b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} Ko` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;

const originLabel: Record<DocumentRow["origin"], string> = { own: "Bon de travail", plan: "Plan préventif", equipment: "Équipement" };
const originTone = { own: "neutral", plan: "info", equipment: "accent" } as const;

const fileHref = (id: string, download = false) => `/api/documents/${id}${download ? "?telecharger=1" : ""}`;

function AddDialog({ target, id }: { target: DocTarget; id: string }) {
  const [open, setOpen] = React.useState(false);
  const [count, setCount] = React.useState(0);
  const router = useRouter();
  const toast = useToast();
  const [state, onSubmit, pending] = useFormAction<DocFormState>(async (s, f) => {
    const r = await addDocumentsAction(target, id, s, f);
    if (r.ok) {
      setOpen(false);
      setCount(0);
      toast({ kind: "success", title: r.count && r.count > 1 ? `${r.count} documents ajoutés` : "Document ajouté" });
      router.refresh();
      return {};
    }
    return r;
  }, {});
  const e = state.errors ?? {};
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { setOpen(o); if (!o) setCount(0); }}
      busy={pending}
      size="md"
      title="Joindre des documents"
      description="PDF, photos, plans, notices, fichiers Office… 20 Mo au maximum par fichier."
      trigger={<Button size="sm" variant="secondary"><Paperclip /> Joindre</Button>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {state.error && <Alert tone="danger" title={state.error} />}
        <Field label="Fichiers" required error={e.files} help="Vous pouvez en choisir plusieurs (10 au maximum).">
          <input
            name="files"
            type="file"
            multiple
            onChange={(ev) => setCount(ev.currentTarget.files?.length ?? 0)}
            className="text-base file:mr-3 file:rounded-md file:border file:border-border-input file:bg-bg file:px-3 file:py-1.5 file:text-base file:font-medium"
          />
        </Field>
        {count <= 1 && (
          <Field label="Titre" error={e.title} help="Facultatif. Par défaut, le nom du fichier. Ex. : Notice constructeur, Schéma électrique.">
            <Input name="title" maxLength={200} />
          </Field>
        )}
        <div className="-mx-5 -mb-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-5 py-3">
          <DialogClose asChild>
            <Button variant="secondary" disabled={pending}>Annuler</Button>
          </DialogClose>
          <Button type="submit" loading={pending}>{count > 1 ? `Joindre les ${count} fichiers` : "Joindre"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function RemoveButton({ doc, note }: { doc: DocumentRow; note?: string }) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const router = useRouter();
  const toast = useToast();
  const run = async () => {
    setBusy(true);
    try {
      const r = await removeDocumentAction(doc.id);
      if (r.error) toast({ kind: "error", title: r.error });
      else {
        setOpen(false);
        toast({ kind: "success", title: "Document retiré" });
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      busy={busy}
      size="sm"
      title={`Retirer « ${doc.title} » ?`}
      description={note ?? "Le document ne sera plus associé à cette fiche."}
      trigger={<IconButton size="sm" label={`Retirer ${doc.title}`} icon={<Trash2 />} />}
      footer={
        <>
          <DialogClose asChild><Button variant="secondary" disabled={busy}>Annuler</Button></DialogClose>
          <Button variant="danger" loading={busy} onClick={run}>Retirer</Button>
        </>
      }
    />
  );
}

/**
 * Documents associés à une fiche, en tableau (tri et filtre par colonne).
 * « Consulter » ouvre le document dans un nouvel onglet (PDF, image, texte) ; les autres types se téléchargent.
 */
export function DocumentsPanel({
  target,
  id,
  rows,
  canAdd,
  title = "Documents",
  intro,
  showOrigin,
  removeNote,
  bare,
}: {
  target: DocTarget;
  id: string;
  rows: DocumentRow[];
  canAdd: boolean;
  title?: string;
  intro?: string;
  showOrigin?: boolean;
  removeNote?: string;
  /** Sans carte autour (dans un onglet). */
  bare?: boolean;
}) {
  const columns: Column<DocumentRow>[] = [
    {
      key: "title",
      header: "Document",
      render: (d) => (
        <a
          href={fileHref(d.id, !d.viewable)}
          target={d.viewable ? "_blank" : undefined}
          rel="noopener"
          className="flex min-w-0 max-w-[15rem] items-center gap-2 text-accent hover:underline" title={d.fileName}
        >
          <FileText className="size-4 shrink-0" aria-hidden />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{d.title}</span>
            {d.title !== d.fileName && <span className="truncate text-sm text-muted">{d.fileName}</span>}
          </span>
        </a>
      ),
      text: (d) => `${d.title} ${d.fileName}`,
    },
    { key: "ext", header: "Type", choice: true },
    { key: "sizeBytes", header: "Taille", align: "right", type: "number", render: (d) => <span className="tabular">{fmtBytes(d.sizeBytes)}</span>, text: (d) => fmtBytes(d.sizeBytes) },
    ...(showOrigin
      ? [{
          key: "origin", header: "Provenance", choice: true,
          render: (d: DocumentRow) => <Badge tone={originTone[d.origin]}>{originLabel[d.origin]}</Badge>,
          value: (d: DocumentRow) => originLabel[d.origin], text: (d: DocumentRow) => originLabel[d.origin],
        }]
      : []),
    {
      key: "createdAt", header: "Ajouté", type: "date",
      render: (d) => (
        <span className="flex flex-col">
          <span className="tabular" title={fmtDateTime(d.createdAt)}>{fmtDate(d.createdAt)}</span>
          {d.addedBy && <span className="text-sm text-muted">{d.addedBy}</span>}
        </span>
      ),
      text: (d) => `${fmtDateTime(d.createdAt)} ${d.addedBy ?? ""}`,
    },
    {
      key: "actions",
      header: "",
      sortable: false,
      filterable: false,
      align: "right",
      render: (d) => (
        <div className="flex justify-end gap-0.5">
          <Button asChild size="sm" variant="ghost" className="size-8 px-0">
            {d.viewable ? (
              <a href={fileHref(d.id)} target="_blank" rel="noopener" aria-label={`Consulter ${d.title}`} title="Consulter"><Eye /></a>
            ) : (
              <a href={fileHref(d.id, true)} aria-label={`Ouvrir ${d.title}`} title="Ouvrir (téléchargement)"><ExternalLink /></a>
            )}
          </Button>
          <Button asChild size="sm" variant="ghost" className="size-8 px-0">
            <a href={fileHref(d.id, true)} aria-label={`Télécharger ${d.title}`} title="Télécharger"><Download /></a>
          </Button>
          {d.canDelete && <RemoveButton doc={d} note={removeNote} />}
        </div>
      ),
    },
  ];
  const body = (
    <div className="flex flex-col gap-3">
      {intro && <p className="text-sm text-muted">{intro}</p>}
      {bare && canAdd && <div className="flex justify-end"><AddDialog target={target} id={id} /></div>}
      <DataTable
        caption={title}
        columns={columns}
        rows={rows}
        dense
        storageKey={`documents-${target}`}
        empty={
          <EmptyState icon={<Paperclip />} title="Aucun document">
            {canAdd ? "Joignez une notice, un plan, une photo, un mode opératoire…" : "Aucun document n'est associé à cette fiche."}
          </EmptyState>
        }
      />
    </div>
  );
  if (bare) return body;
  return (
    <Card title={rows.length ? `${title} (${rows.length})` : title} actions={canAdd && <AddDialog target={target} id={id} />}>
      {body}
    </Card>
  );
}
