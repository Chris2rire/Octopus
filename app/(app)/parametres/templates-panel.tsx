"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, FilePlus2, History, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/display";
import { Badge } from "@/components/ui/badge";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/field";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { EDITIONS, editionLabel } from "@/lib/editions";
import { fmtDateTime } from "@/lib/format";
import type { ReportTemplate } from "@/lib/data/report-templates";
import { addTemplateVersionAction, deleteTemplateAction, saveTemplateAction } from "./actions";
import { DialogFooter, useDialogForm } from "./admin-panels";

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} Ko` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`);
const editionOptions = [{ value: "", label: "Aucune" }, ...EDITIONS.map((e) => ({ value: e.code, label: e.label }))];

function FileField({ error }: { error?: string }) {
  return (
    <Field label="Fichier Crystal Reports (.rpt)" required error={error} help="20 Mo au maximum.">
      <input name="file" type="file" accept=".rpt" className="text-base file:mr-3 file:rounded-md file:border file:border-border-input file:bg-bg file:px-3 file:py-1.5 file:text-base file:font-medium" />
    </Field>
  );
}

function TemplateDialog({ template, trigger }: { template?: ReportTemplate; trigger: React.ReactNode }) {
  const d = useDialogForm(saveTemplateAction.bind(null, template?.id), template ? "Modèle modifié" : "Modèle ajouté");
  const v = d.state.values;
  const e = d.state.errors ?? {};
  return (
    <Dialog open={d.open} onOpenChange={d.setOpen} busy={d.pending} size="md" title={template ? `Modifier ${template.name}` : "Ajouter un modèle Crystal"} trigger={trigger}>
      <form onSubmit={d.formAction} className="flex flex-col gap-4" noValidate>
        {d.state.error && <Alert tone="danger" title={d.state.error} />}
        <Field label="Nom du modèle" required error={e.name} help="Ex. : Fiche BT">
          <Input name="name" defaultValue={(v?.name as string) ?? template?.name ?? ""} maxLength={120} />
        </Field>
        <Field label="Édition d'Octopus correspondante" error={e.edition} help="Le nom du modèle sera imprimé en pied de page de cette édition.">
          <NativeSelect name="edition" defaultValue={(v?.edition as string) ?? template?.edition ?? ""} options={editionOptions} />
        </Field>
        <Field label="Description" error={e.description}>
          <Textarea name="description" rows={3} defaultValue={(v?.description as string) ?? template?.description ?? ""} maxLength={1000} />
        </Field>
        {!template && (
          <>
            <FileField error={e.file} />
            <Field label="Commentaire de version" help="Facultatif. Ex. : version reprise de MicroMaint.">
              <Input name="comment" maxLength={500} />
            </Field>
          </>
        )}
        <DialogFooter pending={d.pending} label={template ? "Enregistrer" : "Ajouter le modèle"} />
      </form>
    </Dialog>
  );
}

function VersionDialog({ template }: { template: ReportTemplate }) {
  const d = useDialogForm(addTemplateVersionAction.bind(null, template.id), "Nouvelle version enregistrée");
  const e = d.state.errors ?? {};
  return (
    <Dialog
      open={d.open}
      onOpenChange={d.setOpen}
      busy={d.pending}
      size="md"
      title={`Nouvelle version de ${template.name}`}
      description="La version actuelle reste disponible dans l'historique."
      trigger={<IconButton size="sm" label={`Déposer une nouvelle version de ${template.name}`} icon={<Upload />} />}
    >
      <form onSubmit={d.formAction} className="flex flex-col gap-4" noValidate>
        {d.state.error && <Alert tone="danger" title={d.state.error} />}
        <FileField error={e.file} />
        <Field label="Ce qui a changé" help="Facultatif.">
          <Input name="comment" maxLength={500} />
        </Field>
        <DialogFooter pending={d.pending} label={`Enregistrer la version ${(template.versions[0]?.version ?? 0) + 1}`} />
      </form>
    </Dialog>
  );
}

function HistoryDialog({ template }: { template: ReportTemplate }) {
  return (
    <Dialog
      size="md"
      title={`Versions de ${template.name}`}
      trigger={<IconButton size="sm" label={`Historique des versions de ${template.name}`} icon={<History />} />}
    >
      <ul className="divide-y divide-border">
        {template.versions.map((v) => (
          <li key={v.id} className="flex items-start gap-3 py-2">
            <Badge tone={v === template.versions[0] ? "info" : "neutral"}>v{v.version}</Badge>
            <div className="min-w-0 flex-1">
              <p className="break-all font-medium">{v.fileName}</p>
              <p className="text-sm text-muted">{fmtDateTime(v.uploadedAt)}{v.uploadedBy ? ` · ${v.uploadedBy}` : ""} · {size(v.sizeBytes)}</p>
              {v.comment && <p className="text-sm">{v.comment}</p>}
            </div>
            <Button asChild size="sm" variant="secondary">
              <a href={`/api/modeles-crystal/${v.id}`} download><Download /> Télécharger</a>
            </Button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function DeleteDialog({ template }: { template: ReportTemplate }) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const toast = useToast();
  const router = useRouter();
  const run = async () => {
    setBusy(true);
    try {
      await deleteTemplateAction(template.id);
      setOpen(false);
      toast({ kind: "success", title: "Modèle supprimé" });
      router.refresh();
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
      title={`Supprimer ${template.name} ?`}
      description={`Le modèle et ses ${template.versions.length} version(s) seront effacés d'Octopus. Téléchargez-les avant si vous voulez les garder.`}
      trigger={<IconButton size="sm" label={`Supprimer ${template.name}`} icon={<Trash2 />} />}
      footer={
        <>
          <DialogClose asChild><Button variant="secondary" disabled={busy}>Annuler</Button></DialogClose>
          <Button variant="danger" loading={busy} onClick={run}>Supprimer</Button>
        </>
      }
    />
  );
}

export function TemplatesPanel({ templates, canEdit, canDelete }: { templates: ReportTemplate[]; canEdit: boolean; canDelete: boolean }) {
  return (
    <Card
      title="Modèles Crystal Reports"
      actions={canEdit && <TemplateDialog trigger={<Button size="sm"><Plus /> Ajouter un modèle</Button>} />}
    >
      <p className="mb-3 text-muted">
        Vos états Crystal (.rpt) conservés avec leurs versions. Octopus ne les exécute pas : l&apos;édition liée imprime le nom du modèle en pied de page, pour savoir lequel reprendre en cas de modification.
      </p>
      {templates.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border-strong p-6 text-center">
          <FilePlus2 className="size-6 text-muted" aria-hidden />
          <p className="text-muted">Aucun modèle pour le moment.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {templates.map((t) => {
            const last = t.versions[0];
            return (
              <li key={t.id} className="flex flex-wrap items-start gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {t.name}
                    {t.edition && <Badge tone="info">{editionLabel(t.edition)}</Badge>}
                  </p>
                  {last && (
                    <p className="break-all text-sm text-muted">
                      {last.fileName} · v{last.version} du {fmtDateTime(last.uploadedAt)} · {size(last.sizeBytes)}
                    </p>
                  )}
                  {t.description && <p className="mt-0.5 whitespace-pre-line text-sm">{t.description}</p>}
                </div>
                <div className="flex items-center gap-1">
                  {last && (
                    <Button asChild size="sm" variant="secondary">
                      <a href={`/api/modeles-crystal/${last.id}`} download><Download /> Télécharger</a>
                    </Button>
                  )}
                  <HistoryDialog template={t} />
                  {canEdit && <VersionDialog template={t} />}
                  {canEdit && <TemplateDialog template={t} trigger={<IconButton size="sm" label={`Modifier ${t.name}`} icon={<Pencil />} />} />}
                  {canDelete && <DeleteDialog template={t} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
