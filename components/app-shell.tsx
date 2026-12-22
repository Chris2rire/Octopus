"use client";

import { OctopusLogo } from "@/components/logo";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { HelpPanel } from "@/components/help/help-panel";
import {
  BarChart3, Boxes, CalendarDays, ClipboardList, Factory, Inbox, LayoutDashboard, Menu as MenuIcon,
  Package, Plus, Search, Settings, ShoppingCart, Users, Wrench, Gauge, ChevronsLeft, ChevronsRight, LogOut, X, UserRound, ListChecks, CalendarClock, BookOpen } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "./ui/button";
import { Menu, MenuItem, MenuSeparator } from "./ui/overlays";

export type NavEntry = { label: string; href: string; icon: keyof typeof icons; group: string; count?: number };

const icons = {
  home: LayoutDashboard, inbox: Inbox, wo: ClipboardList, planning: CalendarDays, factory: Factory,
  wrench: Wrench, gauge: Gauge, package: Package, boxes: Boxes, cart: ShoppingCart, chart: BarChart3,
  users: Users, settings: Settings, list: ListChecks, clock: CalendarClock,
};

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function Sidebar({ nav, collapsed, onToggle, onNavigate }: { nav: NavEntry[]; collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  const pathname = usePathname();
  const groups = nav.reduce<Record<string, NavEntry[]>>((acc, n) => ((acc[n.group] ??= []).push(n), acc), {});
  return (
    <div className={cn("flex h-full flex-col bg-sidebar text-sidebar-text", collapsed ? "w-16" : "w-60")}>
      <div className="flex h-14 items-center gap-2 border-b border-white/10 px-4">
        <OctopusLogo tone="inverse" className="size-8" title={collapsed ? "Octopus" : undefined} />
        {!collapsed && <span className="text-md font-semibold tracking-tight">Octopus</span>}
      </div>
      <nav aria-label="Navigation principale" className="flex-1 overflow-y-auto px-2 py-3">
        {Object.entries(groups).map(([group, items]) => (
          <div key={group || "home"} className="mb-3">
            {group && !collapsed && <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-sidebar-muted">{group}</p>}
            <ul className="flex flex-col gap-0.5">
              {items.map((it) => {
                const active = isActive(pathname, it.href);
                const Icon = icons[it.icon];
                return (
                  <li key={it.href}>
                    <Link
                      href={it.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? it.label : undefined}
                      className={cn(
                        "relative flex h-10 items-center gap-3 rounded-md px-3 text-base max-lg:h-11",
                        active ? "bg-sidebar-active font-semibold" : "hover:bg-sidebar-hover",
                        collapsed && "justify-center px-0",
                      )}
                    >
                      {active && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-pill bg-warning-strong" />}
                      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                      {!collapsed && <span className="flex-1 truncate">{it.label}</span>}
                      {!!it.count && !collapsed && (
                        <span className="rounded-pill bg-warning-strong px-1.5 text-xs font-semibold text-[var(--mm-sidebar-bg)] tabular">
                          {it.count}
                          <span className="sr-only">{it.href === "/pieces" ? " pièce(s) sous le seuil" : " à traiter"}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {onToggle && (
        <button
          onClick={onToggle}
          className="flex h-10 items-center gap-2 border-t border-white/10 px-4 text-sm text-sidebar-muted hover:text-sidebar-text max-lg:hidden"
          aria-label={collapsed ? "Déplier le menu" : "Réduire le menu"}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Réduire</>}
        </button>
      )}
    </div>
  );
}

export function AppShell({
  nav,
  user,
  canRequest = true,
  logoutAction,
  children,
}: {
  nav: NavEntry[];
  user: { fullName: string; roleLabel: string };
  canRequest?: boolean;
  logoutAction?: () => Promise<void>;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [drawer, setDrawer] = React.useState(false);
  const pathname = usePathname();
  const router = useRouter();
  // Ferme le tiroir de navigation quand la page change.
  const [lastPath, setLastPath] = React.useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setDrawer(false);
  }
  const initials = user.fullName.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="flex min-h-screen bg-surface">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded-md focus:bg-bg focus:px-3 focus:py-2">
        Aller au contenu
      </a>
      <aside className="sticky top-0 hidden h-screen shrink-0 lg:block">
        <Sidebar nav={nav} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-[var(--mm-z-drawer)] lg:hidden" role="dialog" aria-modal aria-label="Menu">
          <div className="absolute inset-0 bg-overlay/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex">
            <Sidebar nav={nav} collapsed={false} onNavigate={() => setDrawer(false)} />
            <IconButton className="m-2 bg-bg" label="Fermer le menu" icon={<X />} onClick={() => setDrawer(false)} />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-[var(--mm-z-header)] flex h-14 items-center gap-2 border-b border-border bg-bg px-4 max-md:px-2">
          <IconButton className="lg:hidden" label="Ouvrir le menu" icon={<MenuIcon />} onClick={() => setDrawer(true)} />
          <form action="/recherche" role="search" className="w-full max-w-md">
            <label className="relative block">
              <span className="sr-only">Rechercher</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                name="q"
                type="search"
                placeholder="Rechercher un équipement, un BT, une demande…"
                className="h-9 w-full rounded-md border border-border bg-surface pl-9 pr-3 text-base placeholder:text-muted hover:border-border-strong focus-visible:bg-bg max-lg:h-11"
              />
            </label>
          </form>
          <div className="ml-auto flex items-center gap-1">
            <HelpPanel />
            {canRequest && (
              <Button asChild className="max-sm:hidden">
                <Link href="/demandes/nouvelle">
                  <Plus /> Nouvelle demande
                </Link>
              </Button>
            )}
            {canRequest && (
              <IconButton asChild className="sm:hidden" label="Nouvelle demande" icon={<Link href="/demandes/nouvelle"><Plus /></Link>} />
            )}
            <Menu
              trigger={
                <button aria-label={`Compte : ${user.fullName}`} className="ml-1 flex size-9 items-center justify-center rounded-pill bg-accent-soft text-sm font-semibold text-accent hover:ring-2 hover:ring-accent-soft max-lg:size-11">
                  {initials}
                </button>
              }
            >
              <div className="px-2 py-1.5">
                <p className="font-semibold">{user.fullName}</p>
                <p className="text-sm text-muted">{user.roleLabel}</p>
              </div>
              <MenuSeparator />
              <MenuItem icon={<UserRound />} onSelect={() => router.push("/mon-compte")}>
                Mon compte
              </MenuItem>
              <MenuItem icon={<BookOpen />} onSelect={() => router.push("/aide")}>
                Aide et guide d&apos;utilisation
              </MenuItem>
              <MenuItem icon={<LogOut />} onSelect={() => logoutAction?.()}>
                Se déconnecter
              </MenuItem>
            </Menu>
          </div>
        </header>
        <main id="contenu" className="mx-auto w-full max-w-[var(--mm-layout-content-max)] flex-1 p-6 max-md:p-4">
          {children}
        </main>
      </div>
    </div>
  );
}
