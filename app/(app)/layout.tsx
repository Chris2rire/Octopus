import { AppShell, type NavEntry } from "@/components/app-shell";
import { can, requireUser, visibleSites, type Module } from "@/lib/auth";
import { sql } from "@/lib/db";
import { stockAlertCount } from "@/lib/data/stock";
import { logoutAction } from "../(auth)/login/actions";

export const dynamic = "force-dynamic";

const roleLabels: Record<string, string> = {
  admin: "Administrateur", responsable: "Responsable maintenance", technicien: "Technicien",
  magasinier: "Magasinier", demandeur: "Demandeur",
};

const NAV: (Omit<NavEntry, "count"> & { module: Module | null })[] = [
  { label: "Accueil", href: "/", icon: "home", group: "", module: null },
  { label: "Demandes", href: "/demandes", icon: "inbox", group: "Interventions", module: "work_requests" },
  { label: "Bons de travail", href: "/bons", icon: "wo", group: "Interventions", module: "work_orders" },
  { label: "Planning", href: "/planning", icon: "planning", group: "Interventions", module: "planning" },
  { label: "Équipements", href: "/equipements", icon: "factory", group: "Patrimoine", module: "equipment" },
  { label: "Plans préventifs", href: "/preventif", icon: "wrench", group: "Préventif", module: "preventive" },
  { label: "Gammes", href: "/gammes", icon: "list", group: "Préventif", module: "preventive" },
  { label: "Relevés", href: "/releves", icon: "gauge", group: "Préventif", module: "meters" },
  { label: "Pièces", href: "/pieces", icon: "package", group: "Stock et achats", module: "stock" },
  { label: "Mouvements", href: "/mouvements", icon: "boxes", group: "Stock et achats", module: "stock" },
  { label: "Achats", href: "/achats", icon: "cart", group: "Stock et achats", module: "purchasing" },
  { label: "Indicateurs", href: "/indicateurs", icon: "chart", group: "Pilotage", module: "analytics" },
  { label: "Intervenants", href: "/intervenants", icon: "users", group: "Pilotage", module: "technicians" },
  { label: "Tâches planifiées", href: "/taches", icon: "clock", group: "Pilotage", module: "admin" },
  { label: "Paramétrage", href: "/parametres", icon: "settings", group: "Pilotage", module: "admin" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const sites = visibleSites(user);
  const canValidate = can(user, "work_requests", "update");
  const [{ pending }] = canValidate
    ? await sql<{ pending: number }[]>`
        select count(*)::int as pending from work_requests
        where status = 'new' and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`
    : [{ pending: 0 }];

  const stockAlerts = can(user, "stock", "read") ? await stockAlertCount(user) : 0;

  const nav: NavEntry[] = NAV.filter((n) => {
    if (!n.module) return true;
    if (n.module === "work_requests") return can(user, n.module, "read") || can(user, n.module, "read_own");
    return can(user, n.module, "read");
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  }).map(({ module: _module, ...n }) => ({
    ...n,
    count: n.href === "/demandes" && canValidate ? pending : n.href === "/pieces" && stockAlerts ? stockAlerts : undefined,
  }));

  return (
    <AppShell
      nav={nav}
      user={{ fullName: user.fullName, roleLabel: roleLabels[user.role] ?? user.role }}
      canRequest={can(user, "work_requests", "create")}
      logoutAction={logoutAction}
    >
      {children}
    </AppShell>
  );
}
