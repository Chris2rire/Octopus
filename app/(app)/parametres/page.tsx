import { can, requirePermission } from "@/lib/auth";
import { printLogoInfo } from "@/lib/data/print-logo";
import { PrintPanel } from "./print-panel";
import { listFamilies, listLocations, listRoles, listSites, listUsers } from "@/lib/data/admin";
import { PageHeader } from "@/components/ui/display";
import { Tabs } from "@/components/ui/overlays";
import { FamiliesPanel, SitesPanel, UsersPanel } from "./admin-panels";

export const metadata = { title: "Paramétrage — Octopus" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const user = await requirePermission("admin", "read");
  const { onglet } = await searchParams;
  const [users, roles, sites, locations, families, logo] = await Promise.all([listUsers(), listRoles(), listSites(), listLocations(), listFamilies(), printLogoInfo()]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Paramétrage" description="Comptes, sites, emplacements, listes de référence et éditions." />
      <Tabs
        defaultValue={onglet ?? "utilisateurs"}
        tabs={[
          { value: "utilisateurs", label: "Utilisateurs", count: users.length, content: <UsersPanel users={users} roles={roles} sites={sites.map((s) => ({ id: s.id, name: s.name }))} /> },
          { value: "sites", label: "Sites et emplacements", content: <SitesPanel sites={sites} locations={locations} /> },
          { value: "familles", label: "Familles", count: families.length, content: <FamiliesPanel families={families} /> },
          { value: "editions", label: "Éditions", content: <PrintPanel logo={logo} canEdit={can(user, "admin", "update")} /> },
          { value: "profils", label: "Profils et droits", disabled: true, content: null },
        ]}
      />
    </div>
  );
}
