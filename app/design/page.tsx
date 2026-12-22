"use client";

import * as React from "react";
import { Download, Filter, MoreHorizontal, Pencil, Plus, Search, SearchX, Trash2, Wrench, Factory, Printer } from "lucide-react";
import tokens from "@/replica/design/tokens.json";
import { AppShell } from "@/components/app-shell";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge, PriorityIndicator, StatusBadge, statusLabels } from "@/components/ui/badge";
import { Dialog, DialogClose, Menu, MenuItem, MenuSeparator, Tabs, Tooltip } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { Alert, Breadcrumb, Card, DescriptionList, EmptyState, KpiCard, Meter, PageHeader, Skeleton } from "@/components/ui/display";
import { DataTable, Stepper, Tree, type Column } from "@/components/ui/data";
import { FileUpload, LaborTimer, WorkOrderCard, type WorkOrderSummary } from "@/components/ui/gmao";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="flex flex-col gap-4 border-t border-border pt-8">
      <h2 id={`${id}-t`} className="text-xl font-[650]">{title}</h2>
      {children}
    </section>
  );
}
const Row = ({ label, children }: { label?: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-2">
    {label && <p className="text-sm font-medium text-muted">{label}</p>}
    <div className="flex flex-wrap items-center gap-3">{children}</div>
  </div>
);

type WoRow = { id: string; number: string; title: string; equipment: string; status: keyof typeof statusLabels.work_order; priority: 1 | 2 | 3 | 4; due: string; minutes: number; overdue?: boolean };
const woRows: WoRow[] = [
  { id: "1", number: "BT-000412", title: "Fuite au joint de la pompe de relevage", equipment: "PMP-012", status: "in_progress", priority: 1, due: "17/12/2026", minutes: 90, overdue: true },
  { id: "2", number: "BT-000415", title: "Graissage mensuel convoyeur ligne 2", equipment: "CNV-204", status: "planned", priority: 3, due: "18/12/2026", minutes: 45 },
  { id: "3", number: "BT-000418", title: "Remplacement courroie ventilateur", equipment: "VNT-031", status: "waiting_parts", priority: 2, due: "19/12/2026", minutes: 120 },
  { id: "4", number: "BT-000420", title: "Contrôle annuel extincteurs bâtiment B", equipment: "BAT-B", status: "done", priority: 3, due: "20/12/2026", minutes: 240 },
  { id: "5", number: "BT-000398", title: "Bruit anormal réducteur malaxeur", equipment: "MLX-002", status: "closed", priority: 2, due: "10/12/2026", minutes: 180 },
];
const woCols: Column<WoRow>[] = [
  { key: "number", header: "N°", mono: true, sortable: true },
  { key: "title", header: "Intitulé", sortable: true },
  { key: "equipment", header: "Équipement", mono: true },
  { key: "priority", header: "Priorité", render: (r) => <PriorityIndicator level={r.priority} /> },
  { key: "status", header: "Statut", render: (r) => <StatusBadge kind="work_order" status={r.status} /> },
  { key: "due", header: "Échéance", align: "right", sortable: true, render: (r) => <span className={r.overdue ? "font-semibold text-danger" : undefined}>{r.due}</span> },
  { key: "minutes", header: "Durée prévue", align: "right", render: (r) => `${Math.floor(r.minutes / 60)} h ${String(r.minutes % 60).padStart(2, "0")}` },
  { key: "actions", header: "", render: () => (
    <Menu trigger={<IconButton size="sm" label="Actions" icon={<MoreHorizontal />} />}>
      <MenuItem icon={<Pencil />}>Modifier</MenuItem>
      <MenuItem icon={<Printer />}>Imprimer</MenuItem>
      <MenuSeparator />
      <MenuItem icon={<Trash2 />} danger>Annuler le BT</MenuItem>
    </Menu>
  ) },
];

const wo: WorkOrderSummary = { number: "BT-000412", title: "Fuite au joint de la pompe de relevage", equipment: "PMP-012 Pompe de relevage", priority: 1, status: "in_progress", due: "17/12", technician: "Karim Benali", type: "corrective", overdue: true };

export default function DesignPage() {
  const toast = useToast();
  const [dlgOpen, setDlgOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [q, setQ] = React.useState("pompe");
  const colors = Object.entries(tokens.color).filter(([k]) => !k.startsWith("_"));

  return (
    <AppShell nav={[{ label: "Accueil", href: "/", icon: "home", group: "" }, { label: "Demandes", href: "/demandes", icon: "inbox", group: "Interventions", count: 4 }, { label: "Bons de travail", href: "/bons", icon: "wo", group: "Interventions" }, { label: "Équipements", href: "/equipements", icon: "factory", group: "Patrimoine" }, { label: "Système de design", href: "/design", icon: "settings", group: "Pilotage" }]} user={{ fullName: "Claire Martin", roleLabel: "Responsable maintenance" }}>
      <div className="flex flex-col gap-8 pb-24">
        <div className="flex flex-col gap-3">
          <Breadcrumb items={[{ label: "Accueil", href: "/" }, { label: "Système de design" }]} />
          <PageHeader
            title="Système de design Octopus"
            description="Chaque composant dans ses états. Les couleurs sont des rôles ; la couleur d'accent est provisoire jusqu'à l'étape de marque."
            actions={<Button variant="secondary"><Download /> Exporter les jetons</Button>}
          />
        </div>

        <Section id="couleurs" title="Couleurs (rôles)">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {colors.map(([k, v]) => (
              <div key={k} className="overflow-hidden rounded-md border border-border bg-bg">
                <div className="h-12 border-b border-border" style={{ background: v as string }} />
                <div className="px-2 py-1.5">
                  <p className="truncate text-sm font-medium">{k}</p>
                  <p className="font-mono text-xs text-muted">{v as string}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="typo" title="Typographie">
          <div className="flex flex-col gap-2">
            <p className="text-kpi font-bold tabular">98,4 %</p>
            <p className="text-2xl font-bold">Titre de page 28</p>
            <p className="text-xl font-[650]">Titre de section 22</p>
            <p className="text-lg font-semibold">Titre de carte 18</p>
            <p className="text-md">Texte de saisie tablette 16</p>
            <p className="text-base">Texte courant 14 — le corps de l&apos;application, dense mais lisible.</p>
            <p className="text-sm text-muted">Texte secondaire 13 — aides, métadonnées.</p>
            <p className="text-xs font-medium">Étiquette 12 — badges</p>
            <p className="font-mono text-sm">BT-000412 · REF-6204-2RS · 1 234,50 €</p>
          </div>
        </Section>

        <Section id="boutons" title="Boutons">
          <Row label="Variantes">
            <Button>Enregistrer</Button>
            <Button variant="secondary">Annuler</Button>
            <Button variant="ghost">Plus d&apos;options</Button>
            <Button variant="danger"><Trash2 /> Supprimer l&apos;équipement</Button>
            <Button variant="link">Voir l&apos;historique</Button>
          </Row>
          <Row label="Tailles">
            <Button size="sm">Petit 32</Button>
            <Button size="md">Moyen 36</Button>
            <Button size="lg">Grand 44 (tablette)</Button>
          </Row>
          <Row label="États">
            <Button disabled>Désactivé</Button>
            <Button loading>Enregistrement…</Button>
            <Button variant="secondary" loading>Export…</Button>
            <Tooltip content="Ajouter un équipement">
              <IconButton variant="secondary" label="Ajouter un équipement" icon={<Plus />} />
            </Tooltip>
            <IconButton label="Filtrer" icon={<Filter />} />
          </Row>
        </Section>

        <Section id="saisie" title="Champs de saisie">
          <div className="grid max-w-[var(--mm-layout-form-max)] grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Code équipement" required help="Unique sur le site. Ex. : PMP-012">
              <Input placeholder="PMP-012" />
            </Field>
            <Field label="Nom" required error="Le nom est obligatoire.">
              <Input />
            </Field>
            <Field label="Rechercher">
              <Input prefix={<Search />} value={q} onChange={(e) => setQ(e.target.value)} onClear={() => setQ("")} />
            </Field>
            <Field label="Durée prévue">
              <Input type="number" defaultValue={1.5} suffix="h" />
            </Field>
            <Field label="Famille">
              <Select options={[{ value: "pompe", label: "Pompes" }, { value: "conv", label: "Convoyeurs" }, { value: "comp", label: "Compresseurs" }]} />
            </Field>
            <Field label="Site">
              <Input disabled value="Usine de Lyon" />
            </Field>
            <Field label="Date de mise en service">
              <Input type="date" defaultValue="2021-03-15" />
            </Field>
            <Field label="N° de série">
              <Input readOnly value="SN-48213-B" />
            </Field>
            <Field label="Description du problème" required className="sm:col-span-2" help="Décrivez ce que vous constatez : bruit, fuite, arrêt…">
              <Textarea placeholder="Ex. : fuite d'huile sous le moteur depuis ce matin" />
            </Field>
            <Field label="Description (tablette)" className="sm:col-span-2">
              <Input size="lg" placeholder="Champ de 44 px, texte 16 px" />
            </Field>
          </div>
          <Row label="Cases à cocher">
            <Checkbox label="Opération réalisée" defaultChecked />
            <Checkbox label="Pièce critique" />
            <Checkbox label="Indéterminée" checked="indeterminate" />
            <Checkbox label="Désactivée" disabled />
          </Row>
          <div className="max-w-[var(--mm-layout-form-max)]">
            <p className="mb-2 text-sm font-medium text-muted">Pièces jointes (glisser, envoi, terminé, erreur)</p>
            <FileUpload
              items={[
                { name: "photo_fuite_pompe.jpg", size: "1,2 Mo" },
                { name: "notice_constructeur.pdf", size: "8,4 Mo", progress: 62 },
                { name: "video_bruit.mov", size: "48 Mo", error: "Fichier trop lourd (48 Mo). Maximum : 25 Mo." },
              ]}
            />
          </div>
        </Section>

        <Section id="statuts" title="Statuts et priorités">
          <Row label="Bons de travail">
            {(Object.keys(statusLabels.work_order) as (keyof typeof statusLabels.work_order)[]).map((s) => <StatusBadge key={s} kind="work_order" status={s} />)}
          </Row>
          <Row label="Demandes d'intervention">
            {(Object.keys(statusLabels.work_request) as (keyof typeof statusLabels.work_request)[]).map((s) => <StatusBadge key={s} kind="work_request" status={s} />)}
          </Row>
          <Row label="Stock et plans">
            <StatusBadge kind="stock" status="ok" /><StatusBadge kind="stock" status="below_min" /><StatusBadge kind="stock" status="out" />
            <StatusBadge kind="plan" status="active" /><StatusBadge kind="plan" status="suspended" /><StatusBadge kind="plan" status="overdue" />
          </Row>
          <Row label="Priorités">
            <PriorityIndicator level={1} /><PriorityIndicator level={2} /><PriorityIndicator level={3} /><PriorityIndicator level={4} />
          </Row>
          <Row label="Badges simples">
            <Badge tone="info">Préventif</Badge><Badge tone="accent">Correctif</Badge><Badge tone="warning">Réglementaire</Badge><Badge>Amélioration</Badge>
          </Row>
        </Section>

        <Section id="tableau" title="Tableau de données">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-72"><Input prefix={<Search />} placeholder="Filtrer les BT" aria-label="Filtrer les BT" /></div>
            <Button variant="secondary" size="sm" className="rounded-pill">Mes BT</Button>
            <Button variant="secondary" size="sm" className="rounded-pill border-danger/40 bg-danger-soft text-danger hover:bg-danger-soft">En retard · 1</Button>
            <Button variant="ghost" size="sm"><Filter /> Filtres avancés</Button>
            <Button variant="secondary" size="sm" className="ml-auto"><Download /> Exporter</Button>
          </div>
          <DataTable caption="Bons de travail" columns={woCols} rows={woRows} selectable />
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium text-muted">Chargement</p>
              <DataTable caption="Chargement" columns={woCols.slice(0, 4)} rows={[]} loading dense />
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-muted">Aucun résultat avec ces filtres</p>
              <DataTable
                caption="Aucun résultat"
                columns={woCols.slice(0, 4)}
                rows={[]}
                empty={<EmptyState icon={<SearchX />} title="Aucun bon de travail ne correspond" action={<Button variant="secondary">Effacer les filtres</Button>}>Essayez d&apos;élargir la période ou de retirer un filtre.</EmptyState>}
              />
            </div>
          </div>
        </Section>

        <Section id="fiche" title="Fiche, onglets, arborescence">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
            <Card title="Patrimoine">
              <Tree
                label="Arborescence du patrimoine"
                defaultExpanded={["s1", "b1", "l2"]}
                nodes={[
                  { id: "s1", kind: "site", label: "Usine de Lyon", children: [
                    { id: "b1", kind: "building", label: "Bâtiment A — Production", children: [
                      { id: "l1", kind: "line", label: "Ligne 1 — Conditionnement" },
                      { id: "l2", kind: "line", label: "Ligne 2 — Mélange", children: [
                        { id: "e1", kind: "equipment", code: "MLX-002", label: "Malaxeur" },
                        { id: "e2", kind: "equipment", code: "CNV-204", label: "Convoyeur à bande" },
                        { id: "e3", kind: "equipment", code: "PMP-012", label: "Pompe de relevage", stopped: true },
                      ] },
                    ] },
                    { id: "b2", kind: "building", label: "Bâtiment B — Stockage", children: [{ id: "z1", kind: "zone", label: "Quai d'expédition" }] },
                  ] },
                ]}
              />
            </Card>
            <Card>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm text-muted">PMP-012</p>
                  <h3 className="flex items-center gap-2 text-xl font-[650]">Pompe de relevage <Badge tone="danger" dot>À l&apos;arrêt</Badge></h3>
                  <p className="text-sm text-muted">Usine de Lyon › Bâtiment A › Ligne 2</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary"><Pencil /> Modifier</Button>
                  <Button><Plus /> Nouvelle demande</Button>
                </div>
              </div>
              <Tabs
                tabs={[
                  { value: "general", label: "Général", content: (
                    <DescriptionList items={[
                      { label: "Famille", value: "Pompes" }, { label: "Fabricant", value: "Fabricant exemple" }, { label: "Modèle", value: "PR-40" },
                      { label: "N° de série", value: <span className="font-mono">SN-48213-B</span> }, { label: "Mise en service", value: "15/03/2021" }, { label: "Criticité", value: "2 — Importante" },
                      { label: "Valeur d'achat", value: <span className="tabular">12 400,00 €</span> }, { label: "Contrat", value: undefined },
                    ]} />
                  ) },
                  { value: "historique", label: "Historique", count: 14, content: <p className="text-muted">Chronologie des interventions.</p> },
                  { value: "preventif", label: "Préventif", count: 2, content: <p className="text-muted">Plans actifs.</p> },
                  { value: "pieces", label: "Pièces", count: 3, content: <p className="text-muted">Nomenclature.</p> },
                  { value: "docs", label: "Documents", content: <p className="text-muted">Pièces jointes.</p> },
                  { value: "amort", label: "Amortissement", disabled: true, content: null },
                ]}
              />
            </Card>
          </div>
        </Section>

        <Section id="kpi" title="Indicateurs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Disponibilité" value="98,4" unit="%" delta={1.2} period="vs mois précédent" />
            <KpiCard label="MTTR" value="2 h 10" delta={-8} goodWhen="down" period="30 derniers jours" />
            <KpiCard label="MTBF — Malaxeur" insufficient />
            <KpiCard label="Coût de maintenance" loading />
          </div>
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Meter label="Charge de Karim B. — jeudi" value={510} max={420} />
            <Meter label="Charge de Julie R. — jeudi" value={300} max={420} />
            <Meter kind="stock" label="Roulement 6204-2RS" value={2} max={4} />
            <Meter kind="stock" label="Courroie SPZ 1250" value={0} max={2} />
          </div>
        </Section>

        <Section id="gmao" title="Composants de la GMAO">
          <div className="grid gap-4 lg:grid-cols-3">
            <WorkOrderCard wo={wo} />
            <WorkOrderCard wo={{ ...wo, number: "BT-000415", title: "Graissage mensuel convoyeur ligne 2", equipment: "CNV-204 Convoyeur", priority: 3, status: "planned", due: "18/12", type: "preventive", overdue: false, technician: undefined }} />
            <WorkOrderCard wo={{ ...wo, number: "BT-000420", title: "Contrôle annuel extincteurs", equipment: "BAT-B Bâtiment B", priority: 3, status: "done", due: "20/12", type: "regulatory", overdue: false, technician: "Julie Roux" }} />
          </div>
          <div className="grid max-w-3xl gap-3">
            <LaborTimer initialSeconds={2843} />
            <LaborTimer otherRunning="BT-000398" />
          </div>
          <Card title="Nouveau plan préventif">
            <Stepper steps={["Équipement", "Déclenchement", "Périodicité", "Gamme", "Ressources"]} current={2} />
          </Card>
        </Section>

        <Section id="retours" title="Messages, fenêtres et états vides">
          <div className="grid max-w-3xl gap-3">
            <Alert tone="info" title="Ce bon de travail est clôturé">Il est en lecture seule. Un administrateur peut le rouvrir.</Alert>
            <Alert tone="warning" title="Stock insuffisant" action={<Button size="sm" variant="secondary">Créer une demande d&apos;achat</Button>}>
              Il reste 1 courroie SPZ 1250 en stock ; 2 sont nécessaires.
            </Alert>
            <Alert tone="success" title="Plan préventif activé" onClose={() => {}}>Le prochain BT sera généré le 05/01/2027.</Alert>
            <Alert tone="danger" title="Impossible de charger les bons de travail" action={<Button size="sm" variant="secondary">Réessayer</Button>}>
              Le serveur ne répond pas. Vérifiez votre connexion au réseau de l&apos;usine.
            </Alert>
          </div>
          <Row label="Fenêtres et notifications">
            <Dialog
              open={dlgOpen}
              onOpenChange={setDlgOpen}
              busy={busy}
              title="Refuser la demande DI-000231"
              description="Le demandeur verra le motif."
              size="sm"
              trigger={<Button variant="secondary">Ouvrir une fenêtre</Button>}
              footer={
                <>
                  <DialogClose asChild><Button variant="secondary" disabled={busy}>Annuler</Button></DialogClose>
                  <Button
                    variant="danger"
                    loading={busy}
                    onClick={() => {
                      setBusy(true);
                      setTimeout(() => { setBusy(false); setDlgOpen(false); toast({ kind: "success", title: "Demande refusée", description: "DI-000231 · le demandeur est prévenu." }); }, 1200);
                    }}
                  >
                    Refuser la demande
                  </Button>
                </>
              }
            >
              <Field label="Motif du refus" required>
                <Textarea defaultValue="Doublon de la DI-000229, déjà prise en charge." />
              </Field>
            </Dialog>
            <Button variant="secondary" onClick={() => toast({ kind: "success", title: "Bon de travail enregistré", action: { label: "Voir le BT", onClick: () => {} } })}>Notification succès</Button>
            <Button variant="secondary" onClick={() => toast({ kind: "error", title: "Échec de l'enregistrement", description: "La fiche a été modifiée par quelqu'un d'autre. Rechargez-la." })}>Notification erreur</Button>
            <Menu align="start" trigger={<Button variant="secondary">Menu d&apos;actions</Button>}>
              <MenuItem icon={<Pencil />}>Modifier</MenuItem>
              <MenuItem icon={<Printer />}>Imprimer l&apos;étiquette</MenuItem>
              <MenuItem icon={<Download />} disabled>Exporter (aucune donnée)</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 />} danger>Supprimer</MenuItem>
            </Menu>
          </Row>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <EmptyState icon={<Factory />} title="Aucun équipement pour l'instant" action={<><Button variant="secondary">Importer un fichier Excel</Button><Button><Plus /> Créer un équipement</Button></>}>
                Ajoutez vos machines une par une, ou importez votre liste existante.
              </EmptyState>
            </Card>
            <Card>
              <EmptyState icon={<Wrench />} title="Accès réservé">
                Votre profil ne permet pas de voir les plans préventifs. Demandez l&apos;accès à un administrateur.
              </EmptyState>
            </Card>
          </div>
          <Row label="Squelettes de chargement">
            <div className="flex w-72 flex-col gap-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /></div>
          </Row>
        </Section>
      </div>
    </AppShell>
  );
}
