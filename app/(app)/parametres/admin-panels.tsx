"use client";

import * as React from "react";
import { useFormAction } from "@/lib/use-form-action";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, NativeSelect } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/display";
import { Badge } from "@/components/ui/badge";
import { GridTable } from "@/components/ui/grid-table";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { fmtDateTime } from "@/lib/format";
import { saveFamilyAction, saveLocationAction, saveSiteAction, saveUserAction, type FormState } from "./actions";

const roleLabels: Record<string, string> = {
  admin: "Administrateur", responsable: "Responsable maintenance", technicien: "Technicien", magasinier: "Magasinier", demandeur: "Demandeur",
};

export function DialogFooter({ pending, label }: { pending: boolean; label: string }) {
  return (
    <div className="-mx-5 -mb-4 mt-2 flex justify-end gap-2 border-t border-border bg-surface px-5 py-3">
      <DialogClose asChild>
        <Button variant="secondary" disabled={pending}>Annuler</Button>
      </DialogClose>
      <Button type="submit" loading={pending}>{label}</Button>
    </div>
  );
}

/** Formulaire dans une fenêtre : se ferme et rafraîchit la page quand l'action réussit. */
export function useDialogForm(action: (s: FormState, f: FormData) => Promise<FormState>, okMessage: string) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const toast = useToast();
  const [state, formAction, pending] = useFormAction<FormState>(async (s, f) => {
    const r = await action(s, f);
    if (r.ok) {
      setOpen(false);
      toast({ kind: "success", title: okMessage });
      router.refresh();
      return {};
    }
    return r;
  }, {});
  return { open, setOpen, state, formAction, pending };
}

/* ---------------- Utilisateurs ---------------- */

type User = { id: string; login: string; fullName: string; email: string | null; roleId: string; role: string; active: boolean; allSites: boolean; siteIds: string[]; lastLoginAt: Date | null; technicianId: string | null; hourlyCostCents: number | null };
type Opt = { value: string; label: string };

function UserDialog({ user, roles, sites, trigger }: { user?: User; roles: Opt[]; sites: Opt[]; trigger: React.ReactNode }) {
  const d = useDialogForm(saveUserAction.bind(null, user?.id), user ? "Utilisateur modifié" : "Utilisateur créé");
  const v = d.state.values;
  const e = d.state.errors ?? {};
  const init = {
    login: user?.login ?? "", fullName: user?.fullName ?? "", email: user?.email ?? "", roleId: user?.roleId ?? roles.find((r) => r.label === roleLabels.demandeur)?.value ?? "",
    allSites: user?.allSites ?? false, siteIds: user?.siteIds ?? (sites.length === 1 ? [sites[0].value] : []), active: user?.active ?? true,
    isTechnician: !!user?.technicianId, hourlyCost: user?.hourlyCostCents != null ? String(user.hourlyCostCents / 100).replace(".", ",") : "",
  };
  const [allSites, setAllSites] = React.useState(init.allSites);
  const [isTech, setIsTech] = React.useState(init.isTechnician);
  const selSites = (v?.siteIds as string[] | undefined) ?? init.siteIds;
  return (
    <Dialog open={d.open} onOpenChange={d.setOpen} busy={d.pending} size="md" title={user ? `Modifier ${user.fullName}` : "Nouvel utilisateur"} trigger={trigger}>
      <form onSubmit={d.formAction} className="flex flex-col gap-4" noValidate>
        {d.state.error && <Alert tone="danger" title={d.state.error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom complet" required error={e.fullName}>
            <Input name="fullName" defaultValue={(v?.fullName as string) ?? init.fullName} maxLength={120} />
          </Field>
          <Field label="Identifiant de connexion" required help="Ex. : jdupont" error={e.login}>
            <Input name="login" defaultValue={(v?.login as string) ?? init.login} maxLength={60} autoCapitalize="none" />
          </Field>
          <Field label="E-mail" error={e.email}>
            <Input name="email" type="email" defaultValue={(v?.email as string) ?? init.email ?? ""} maxLength={200} />
          </Field>
          <Field label="Profil" required error={e.roleId}>
            <NativeSelect name="roleId" defaultValue={(v?.roleId as string) ?? init.roleId} options={roles} />
          </Field>
          <Field label={user ? "Nouveau mot de passe" : "Mot de passe"} required={!user} help={user ? "Laisser vide pour ne pas le changer." : "8 caractères au minimum. À communiquer à la personne."} error={e.password} className="sm:col-span-2">
            <Input name="password" type="password" autoComplete="new-password" maxLength={200} />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-base font-medium">Sites accessibles</legend>
          <Checkbox name="allSites" checked={allSites} onCheckedChange={(c) => setAllSites(c === true)} label="Tous les sites" />
          {!allSites &&
            sites.map((s) => (
              <label key={s.value} className="flex min-h-9 items-center gap-2 text-base max-lg:min-h-11">
                <input type="checkbox" name="siteIds" value={s.value} defaultChecked={selSites.includes(s.value)} className="size-4 accent-[var(--mm-accent)]" />
                {s.label}
              </label>
            ))}
          {e.siteIds && <p className="text-sm font-medium text-danger">{e.siteIds}</p>}
        </fieldset>
        <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3">
          <Checkbox name="isTechnician" checked={isTech} onCheckedChange={(c) => setIsTech(c === true)} label="Cette personne intervient sur les équipements (intervenant)" />
          {isTech && (
            <Field label="Coût horaire" help="Sert au calcul du coût des interventions." error={e.hourlyCost}>
              <Input name="hourlyCost" inputMode="decimal" defaultValue={(v?.hourlyCost as string) ?? init.hourlyCost} suffix="€/h" className="max-w-40 tabular text-right" />
            </Field>
          )}
        </div>
        <Checkbox name="active" defaultChecked={v ? v.active === "on" : init.active} label="Compte actif" />
        {e.active && <p className="text-sm font-medium text-danger">{e.active}</p>}
        <DialogFooter pending={d.pending} label={user ? "Enregistrer" : "Créer l'utilisateur"} />
      </form>
    </Dialog>
  );
}

export function UsersPanel({ users, roles, sites }: { users: User[]; roles: { id: string; name: string }[]; sites: { id: string; name: string }[] }) {
  const roleOpts = roles.map((r) => ({ value: r.id, label: roleLabels[r.name] ?? r.name }));
  const siteOpts = sites.map((s) => ({ value: s.id, label: s.name }));
  const siteName = new Map(sites.map((s) => [s.id, s.name]));
  return (
    <Card title="Utilisateurs" actions={<UserDialog roles={roleOpts} sites={siteOpts} trigger={<Button size="sm"><Plus /> Nouvel utilisateur</Button>} />}>
      <div className="-m-4">
        <GridTable
          caption="Utilisateurs"
          storageKey="utilisateurs"
          bare
          defaultSort={{ key: "name", dir: "asc" }}
          columns={[
            { key: "name", label: "Nom" },
            { key: "login", label: "Identifiant", className: "whitespace-nowrap font-mono text-sm" },
            { key: "role", label: "Profil", choice: true },
            { key: "sites", label: "Sites" },
            { key: "last", label: "Dernière connexion", type: "date", className: "whitespace-nowrap text-muted tabular" },
            { key: "state", label: "État", choice: true },
            { key: "actions", label: "Actions", sortable: false, filterable: false },
          ]}
          rows={users.map((u) => {
            const sitesText = u.allSites ? "Tous" : u.siteIds.map((x) => siteName.get(x)).join(", ");
            return {
              key: u.id,
              cells: {
                name: <>{u.fullName}{u.technicianId && <Badge tone="info" className="ml-2">Intervenant</Badge>}</>,
                login: u.login,
                role: roleLabels[u.role] ?? u.role,
                sites: sitesText || undefined,
                last: u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "Jamais",
                state: u.active ? <Badge tone="success" dot>Actif</Badge> : <Badge dot>Désactivé</Badge>,
                actions: <UserDialog user={u} roles={roleOpts} sites={siteOpts} trigger={<IconButton size="sm" label={`Modifier ${u.fullName}`} icon={<Pencil />} />} />,
              },
              sort: {
                name: u.fullName, login: u.login, role: roleLabels[u.role] ?? u.role, sites: sitesText,
                last: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : null, state: u.active ? "Actif" : "Désactivé",
              },
              text: { name: `${u.fullName}${u.technicianId ? " intervenant" : ""}`, last: u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "Jamais" },
            };
          })}
        />
      </div>
    </Card>
  );
}

/* ---------------- Sites, emplacements, familles ---------------- */

function SimpleRefDialog({
  title, action, okMessage, initial, trigger,
}: {
  title: string; action: (s: FormState, f: FormData) => Promise<FormState>; okMessage: string; initial: { code: string; name: string }; trigger: React.ReactNode;
}) {
  const d = useDialogForm(action, okMessage);
  const v = d.state.values ?? initial;
  const e = d.state.errors ?? {};
  return (
    <Dialog open={d.open} onOpenChange={d.setOpen} busy={d.pending} size="sm" title={title} trigger={trigger}>
      <form onSubmit={d.formAction} className="flex flex-col gap-4" noValidate>
        <Field label="Code" required error={e.code}>
          <Input name="code" defaultValue={v.code as string} maxLength={30} className="font-mono" />
        </Field>
        <Field label="Nom" required error={e.name}>
          <Input name="name" defaultValue={v.name as string} maxLength={120} />
        </Field>
        <DialogFooter pending={d.pending} label="Enregistrer" />
      </form>
    </Dialog>
  );
}

type Loc = { id: string; siteId: string; parentId: string | null; code: string; name: string; kind: string; path: string; depth: number; equipmentCount: number };
const kindLabels: Record<string, string> = { building: "Bâtiment", floor: "Étage", zone: "Zone", line: "Ligne", other: "Autre" };

function LocationDialog({ loc, sites, locations, trigger, defaultSite }: { loc?: Loc; sites: Opt[]; locations: Loc[]; trigger: React.ReactNode; defaultSite?: string }) {
  const d = useDialogForm(saveLocationAction.bind(null, loc?.id), loc ? "Emplacement modifié" : "Emplacement créé");
  const v = d.state.values ?? { siteId: loc?.siteId ?? defaultSite ?? sites[0]?.value, parentId: loc?.parentId ?? "", code: loc?.code ?? "", name: loc?.name ?? "", kind: loc?.kind ?? "zone" };
  const e = d.state.errors ?? {};
  const [siteId, setSiteId] = React.useState(v.siteId as string);
  return (
    <Dialog open={d.open} onOpenChange={d.setOpen} busy={d.pending} size="sm" title={loc ? `Modifier ${loc.name}` : "Nouvel emplacement"} trigger={trigger}>
      <form onSubmit={d.formAction} className="flex flex-col gap-4" noValidate>
        <Field label="Site" required error={e.siteId}>
          <NativeSelect name="siteId" value={siteId} onChange={(ev) => setSiteId(ev.target.value)} options={sites} />
        </Field>
        <Field label="Dans" help="Laisser vide pour un emplacement de premier niveau (ex. : un bâtiment)." error={e.parentId}>
          <NativeSelect key={siteId} name="parentId" defaultValue={v.parentId as string} placeholder="— Premier niveau —" options={locations.filter((l) => l.siteId === siteId && l.id !== loc?.id).map((l) => ({ value: l.id, label: l.path }))} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" required error={e.code}>
            <Input name="code" defaultValue={v.code as string} maxLength={30} className="font-mono" />
          </Field>
          <Field label="Type" required error={e.kind}>
            <NativeSelect name="kind" defaultValue={v.kind as string} options={Object.entries(kindLabels).map(([value, label]) => ({ value, label }))} />
          </Field>
        </div>
        <Field label="Nom" required error={e.name}>
          <Input name="name" defaultValue={v.name as string} maxLength={120} />
        </Field>
        <DialogFooter pending={d.pending} label="Enregistrer" />
      </form>
    </Dialog>
  );
}

export function SitesPanel({ sites, locations }: { sites: { id: string; code: string; name: string; equipmentCount: number }[]; locations: Loc[] }) {
  const siteOpts = sites.map((s) => ({ value: s.id, label: s.name }));
  return (
    <div className="flex flex-col gap-5">
      <Card title="Sites" actions={<SimpleRefDialog title="Nouveau site" action={saveSiteAction.bind(null, undefined)} okMessage="Site créé" initial={{ code: "", name: "" }} trigger={<Button size="sm"><Plus /> Nouveau site</Button>} />}>
        <ul className="divide-y divide-border">
          {sites.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2">
              <span className="w-24 font-mono text-sm text-muted">{s.code}</span>
              <span className="flex-1">{s.name}</span>
              <span className="text-sm text-muted tabular">{s.equipmentCount} équipement{s.equipmentCount > 1 ? "s" : ""}</span>
              <SimpleRefDialog title={`Modifier ${s.name}`} action={saveSiteAction.bind(null, s.id)} okMessage="Site modifié" initial={{ code: s.code, name: s.name }} trigger={<IconButton size="sm" label={`Modifier ${s.name}`} icon={<Pencil />} />} />
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Emplacements" actions={sites.length > 0 && <LocationDialog sites={siteOpts} locations={locations} trigger={<Button size="sm"><Plus /> Nouvel emplacement</Button>} />}>
        {sites.map((s) => {
          const locs = locations.filter((l) => l.siteId === s.id);
          return (
            <div key={s.id} className="mb-4 last:mb-0">
              <p className="mb-1 font-semibold">{s.name}</p>
              {locs.length === 0 ? (
                <p className="text-muted">Aucun emplacement. Créez par exemple vos bâtiments, puis les zones ou lignes à l&apos;intérieur.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {locs.map((l) => (
                    <li key={l.id} className="flex items-center gap-3 py-1.5" style={{ paddingLeft: l.depth * 20 }}>
                      <span className="w-20 shrink-0 font-mono text-sm text-muted">{l.code}</span>
                      <span className="min-w-0 flex-1 truncate">{l.name}</span>
                      <Badge>{kindLabels[l.kind] ?? l.kind}</Badge>
                      <span className="w-28 text-right text-sm text-muted tabular max-sm:hidden">{l.equipmentCount} équip.</span>
                      <LocationDialog loc={l} sites={siteOpts} locations={locations} trigger={<IconButton size="sm" label={`Modifier ${l.name}`} icon={<Pencil />} />} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </Card>
    </div>
  );
}

export function FamiliesPanel({ families }: { families: { id: string; code: string; name: string; equipmentCount: number }[] }) {
  return (
    <Card title="Familles d'équipements" actions={<SimpleRefDialog title="Nouvelle famille" action={saveFamilyAction.bind(null, undefined)} okMessage="Famille créée" initial={{ code: "", name: "" }} trigger={<Button size="sm"><Plus /> Nouvelle famille</Button>} />}>
      {families.length === 0 ? (
        <p className="text-muted">Aucune famille. Exemples : Pompes, Convoyeurs, Compresseurs, Électricité.</p>
      ) : (
        <ul className="divide-y divide-border">
          {families.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2">
              <span className="w-24 font-mono text-sm text-muted">{f.code}</span>
              <span className="flex-1">{f.name}</span>
              <span className="text-sm text-muted tabular">{f.equipmentCount} équip.</span>
              <SimpleRefDialog title={`Modifier ${f.name}`} action={saveFamilyAction.bind(null, f.id)} okMessage="Famille modifiée" initial={{ code: f.code, name: f.name }} trigger={<IconButton size="sm" label={`Modifier ${f.name}`} icon={<Pencil />} />} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
