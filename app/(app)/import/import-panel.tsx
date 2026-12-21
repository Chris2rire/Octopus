"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Download, FileSpreadsheet, ShieldCheck, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, Card } from "@/components/ui/display";
import { Badge, type Tone } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { ImportKind } from "@/lib/import/columns";
import type { RowStatus } from "@/lib/import/run";
import { importAction, type ImportResult } from "./actions";

const statusUi: Record<RowStatus, { label: string; tone: Tone }> = {
  create: { label: "Création", tone: "success" },
  update: { label: "Mise à jour", tone: "info" },
  skip: { label: "Ignorée", tone: "neutral" },
  error: { label: "Erreur", tone: "danger" },
};

export function ImportPanel({ kind }: { kind: ImportKind }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [over, setOver] = React.useState(false);
  const [updateExisting, setUpdateExisting] = React.useState(true);
  const [result, setResult] = React.useState<ImportResult | null>(null);
  const [done, setDone] = React.useState<ImportResult | null>(null);
  const [busy, setBusy] = React.useState<null | "check" | "import">(null);
  const [onlyErrors, setOnlyErrors] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const what = kind === "equipements" ? "équipement" : kind === "pieces" ? "pièce" : kind === "plans" ? "plan" : "bon de travail";
  const done_ = kind === "pieces" ? { created: "créée(s)", updated: "mise(s) à jour" } : { created: "créé(s)", updated: "mis à jour" };
  const target =
    kind === "equipements"
      ? { href: "/equipements", label: "Voir les équipements" }
      : kind === "pieces"
        ? { href: "/pieces", label: "Voir les pièces" }
        : kind === "plans"
          ? { href: "/preventif", label: "Voir les plans préventifs" }
          : { href: "/bons?vue=closed", label: "Voir les bons clôturés" };

  const choose = (f: File | null) => {
    setFile(f);
    setResult(null);
    setDone(null);
  };

  const run = async (mode: "check" | "import") => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    if (updateExisting) fd.set("updateExisting", "on");
    setBusy(mode);
    try {
      const r = await importAction(kind, mode, fd);
      if (mode === "import" && r.report) {
        setDone(r);
        setResult(null);
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
      } else setResult(r);
    } catch {
      setResult({ error: "Le serveur n'a pas répondu. Si le fichier est très gros, découpez-le puis réessayez." });
    } finally {
      setBusy(null);
    }
  };

  const report = result?.report;
  const importable = report ? report.counts.create + report.counts.update : 0;
  const rows = report ? (onlyErrors ? report.rows.filter((r) => r.status === "error") : report.rows) : [];

  return (
    <div className="flex flex-col gap-5">
      {done?.report && (
        <Alert
          tone="success"
          title={`Import terminé : ${done.report.counts.create} ${what}(s) ${done_.created}${done.report.counts.update ? `, ${done.report.counts.update} ${done_.updated}` : ""}`}
          action={
            <Button asChild size="sm" variant="secondary">
              <Link href={target.href}>{target.label}</Link>
            </Button>
          }
        >
          {done.report.counts.error + done.report.counts.skip > 0 && `${done.report.counts.error} ligne(s) en erreur et ${done.report.counts.skip} ignorée(s) n'ont pas été importées. `}
          {done.report.notes.join(" ")}
        </Alert>
      )}

      <Card title="1. Préparer le fichier">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-base">
            Téléchargez le modèle Excel, puis remplissez la <strong>première feuille</strong>, une ligne par {what}. La feuille « Exemple » montre des lignes types, et
            la feuille « Mode d&apos;emploi » décrit chaque colonne.
            {kind === "historique" && " Importez d'abord les équipements : chaque bon doit désigner un équipement existant."}
            {kind === "plans" && " Importez d'abord les équipements : chaque plan désigne un équipement existant. Les plans actifs déjà échus créent leur bon de travail dès l'import."}
            {kind === "pieces" && " Créez d'abord vos magasins (Pièces › Magasins) : la quantité en stock est enregistrée dans le magasin indiqué."}
          </p>
          <Button asChild variant="secondary" className="shrink-0">
            <a href={`/api/import/modele?type=${kind}`} download>
              <Download /> Télécharger le modèle
            </a>
          </Button>
        </div>
      </Card>

      <Card title="2. Déposer et vérifier">
        <div className="flex flex-col gap-4">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              choose(e.dataTransfer.files[0] ?? null);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-1 rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors",
              over ? "border-accent bg-accent-soft" : "border-border-strong bg-surface hover:border-muted",
            )}
          >
            {file ? <FileSpreadsheet className="size-7 text-accent" aria-hidden /> : <Upload className="size-7 text-muted" aria-hidden />}
            <span className="font-medium">{file ? file.name : "Déposez le fichier ici, ou cliquez pour le choisir"}</span>
            <span className="text-sm text-muted">{file ? `${Math.max(1, Math.round(file.size / 1024))} Ko` : "Excel (.xlsx) ou CSV · 15 Mo au maximum"}</span>
            <input ref={inputRef} type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={(e) => choose(e.target.files?.[0] ?? null)} />
          </label>
          {file && (
            <button type="button" onClick={() => (choose(null), inputRef.current && (inputRef.current.value = ""))} className="inline-flex items-center gap-1 self-start text-sm text-muted hover:text-text">
              <X className="size-4" /> Retirer le fichier
            </button>
          )}
          {(kind === "equipements" || kind === "pieces" || kind === "plans") && (
            <Checkbox
              checked={updateExisting}
              onCheckedChange={(c) => (setUpdateExisting(c === true), setResult(null))}
              label={
                kind === "pieces"
                  ? "Mettre à jour les pièces déjà présentes (même référence) ; un écart de quantité devient une correction de stock"
                  : kind === "plans"
                    ? "Mettre à jour les plans déjà importés (même ancien n°) : périodicité, échéance, consignes"
                    : "Mettre à jour les équipements déjà présents (même code sur le même site)"
              }
            />
          )}
          <Button className="self-start" disabled={!file} loading={busy === "check"} onClick={() => run("check")}>
            <ShieldCheck /> Vérifier le fichier
          </Button>
          <p className="text-sm text-muted">La vérification n&apos;enregistre rien : elle montre ligne par ligne ce qui sera fait.</p>
        </div>
      </Card>

      {result?.error && <Alert tone="danger" title={result.error} />}

      {report && (
        <Card title="3. Résultat de la vérification">
          <div className="flex flex-col gap-4">
            {report.missing.length > 0 ? (
              <Alert tone="danger" title="Colonnes obligatoires introuvables">
                Il manque : {report.missing.join(", ")}. Vérifiez la première ligne du fichier, ou repartez du modèle.
              </Alert>
            ) : (
              <>
                <div className="flex flex-wrap gap-2" aria-live="polite">
                  <Badge tone="neutral">{report.total} ligne(s) lue(s)</Badge>
                  {report.counts.create > 0 && <Badge tone="success">{report.counts.create} à créer</Badge>}
                  {report.counts.update > 0 && <Badge tone="info">{report.counts.update} à mettre à jour</Badge>}
                  {report.counts.skip > 0 && <Badge tone="neutral">{report.counts.skip} ignorée(s)</Badge>}
                  {report.counts.error > 0 && <Badge tone="danger">{report.counts.error} en erreur</Badge>}
                </div>
                {report.notes.length > 0 && (
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-base text-muted">
                    {report.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                )}
                <p className="text-sm text-muted">Rien n&apos;est encore enregistré : cliquez sur « Importer » pour valider.</p>
                {report.ignored.length > 0 && (
                  <p className="text-sm text-muted">Colonnes non reconnues, ignorées : {report.ignored.join(", ")}.</p>
                )}
                {report.counts.error > 0 && (
                  <Alert tone="warning" title={`${report.counts.error} ligne(s) ne seront pas importées`}>
                    Corrigez-les dans le fichier puis vérifiez à nouveau, ou importez seulement les lignes valides.
                  </Alert>
                )}

                <div className="flex items-center justify-between gap-2">
                  <Checkbox checked={onlyErrors} onCheckedChange={(c) => setOnlyErrors(c === true)} label="Afficher seulement les erreurs" />
                  {report.rows.length < report.total && <span className="text-sm text-muted">{report.rows.length} premières lignes affichées</span>}
                </div>
                <div className="relative max-h-[480px] overflow-auto rounded-md border border-border">
                  <table className="w-full text-base">
                    <caption className="sr-only">Détail ligne par ligne</caption>
                    <thead className="sticky top-0 bg-surface">
                      <tr className="border-b border-border text-left text-sm text-muted">
                        <th scope="col" className="px-3 py-2 font-semibold">Ligne</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Action</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Élément</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Détail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.line} className={cn("border-b border-border last:border-0", r.status === "error" && "bg-danger-soft/60")}>
                          <td className="px-3 py-1.5 tabular text-muted">{r.line}</td>
                          <td className="px-3 py-1.5"><Badge tone={statusUi[r.status].tone}>{statusUi[r.status].label}</Badge></td>
                          <td className="max-w-[360px] truncate px-3 py-1.5" title={r.label}>{r.label}</td>
                          <td className={cn("px-3 py-1.5", r.status === "error" ? "font-medium text-danger" : "text-muted")}>{r.message ?? ""}</td>
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-3 py-4 text-center text-muted">Aucune erreur.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                  <Button size="lg" disabled={importable === 0} loading={busy === "import"} onClick={() => run("import")}>
                    <CheckCircle2 /> Importer {importable} ligne{importable > 1 ? "s" : ""}
                  </Button>
                  {importable === 0 && <span className="text-muted">Rien à importer : corrigez les erreurs du fichier.</span>}
                </div>
              </>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
