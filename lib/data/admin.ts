import "server-only";
import { z } from "zod";
import { hash, verify } from "@node-rs/argon2";
import { sql } from "../db";
import { siteStoreId } from "./stock";
import type { CurrentUser } from "../auth";

/* ---------------- Utilisateurs ---------------- */

export type UserRow = {
  id: string; login: string; fullName: string; email: string | null; roleId: string; role: string; active: boolean;
  allSites: boolean; siteIds: string[]; lastLoginAt: Date | null; technicianId: string | null; hourlyCostCents: number | null;
};

export async function listUsers() {
  const rows = await sql<(Omit<UserRow, "siteIds"> & { siteIds: string[] | null })[]>`
    select u.id, u.login, u.full_name, u.email, u.role_id, r.name as role, u.active, u.all_sites, u.last_login_at,
           (select array_agg(site_id) from user_sites s where s.user_id = u.id) as site_ids,
           t.id as technician_id, t.hourly_cost_cents
    from users u join roles r on r.id = u.role_id left join technicians t on t.user_id = u.id and t.active
    order by u.active desc, u.full_name`;
  return rows.map((r) => ({ ...r, siteIds: r.siteIds ?? [] }));
}

export const listRoles = () => sql<{ id: string; name: string }[]>`select id, name from roles order by case name when 'admin' then 1 when 'responsable' then 2 when 'technicien' then 3 when 'magasinier' then 4 else 5 end`;

export const userSchema = z.object({
  login: z.string().trim().min(2, "2 caractères au minimum.").max(60).regex(/^[a-zA-Z0-9._-]+$/, "Lettres sans accents, chiffres, . _ - uniquement."),
  fullName: z.string().trim().min(2, "Le nom est obligatoire.").max(120),
  email: z.string().trim().max(200).transform((v) => v || null).refine((v) => !v || /^[^@\s]+@[^@\s]+$/.test(v), "Adresse e-mail invalide."),
  roleId: z.uuid({ error: "Choisissez un profil." }),
  allSites: z.boolean(),
  siteIds: z.array(z.uuid()),
  active: z.boolean(),
  password: z.string().max(200),
  isTechnician: z.boolean(),
  hourlyCost: z.string().trim().transform((v) => (v ? Number(v.replace(",", ".")) : 0)).refine((v) => !Number.isNaN(v) && v >= 0, "Coût invalide."),
});

export async function saveUser(admin: CurrentUser, input: z.infer<typeof userSchema>, id?: string): Promise<{ error: Record<string, string> } | { id: string }> {
  if (!id && input.password.length < 8) return { error: { password: "8 caractères au minimum." } };
  if (id && input.password && input.password.length < 8) return { error: { password: "8 caractères au minimum." } };
  if (!input.allSites && input.siteIds.length === 0) return { error: { siteIds: "Choisissez au moins un site, ou « Tous les sites »." } };
  if (id === admin.id && !input.active) return { error: { active: "Vous ne pouvez pas désactiver votre propre compte." } };
  return sql.begin(async (tx) => {
    const [dup] = await tx`select id from users where lower(login) = lower(${input.login}) and id is distinct from ${id ?? null}`;
    if (dup) return { error: { login: "Cet identifiant est déjà utilisé." } };
    const pw = input.password ? await hash(input.password) : null;
    let uid = id;
    if (!uid) {
      const [r] = await tx<{ id: string }[]>`
        insert into users (login, full_name, email, password_hash, role_id, all_sites, active)
        values (${input.login}, ${input.fullName}, ${input.email}, ${pw}, ${input.roleId}, ${input.allSites}, ${input.active}) returning id`;
      uid = r.id;
    } else {
      await tx`update users set login = ${input.login}, full_name = ${input.fullName}, email = ${input.email}, role_id = ${input.roleId},
                 all_sites = ${input.allSites}, active = ${input.active}, password_hash = coalesce(${pw}, password_hash) where id = ${uid}`;
      if (pw || !input.active) await tx`delete from sessions where user_id = ${uid} and ${uid} <> ${admin.id}`;
    }
    await tx`delete from user_sites where user_id = ${uid}`;
    if (!input.allSites) for (const s of input.siteIds) await tx`insert into user_sites (user_id, site_id) values (${uid}, ${s})`;

    // Fiche intervenant liée au compte
    const [tech] = await tx<{ id: string }[]>`select id from technicians where user_id = ${uid}`;
    const cents = Math.round(input.hourlyCost * 100);
    if (input.isTechnician) {
      const [site] = input.allSites ? await tx<{ id: string }[]>`select id from sites where active order by name limit 1` : [{ id: input.siteIds[0] }];
      if (tech) await tx`update technicians set active = true, full_name = ${input.fullName}, hourly_cost_cents = ${cents} where id = ${tech.id}`;
      else await tx`insert into technicians (user_id, site_id, full_name, hourly_cost_cents) values (${uid}, ${site.id}, ${input.fullName}, ${cents})`;
    } else if (tech) {
      await tx`update technicians set active = false where id = ${tech.id}`;
    }
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('user', ${uid}, ${id ? "update" : "create"}, ${admin.id})`;
    return { id: uid };
  });
}

export async function changeOwnPassword(user: CurrentUser, current: string, next: string) {
  if (next.length < 8) return { error: "Le nouveau mot de passe doit faire au moins 8 caractères." };
  const [u] = await sql<{ passwordHash: string | null }[]>`select password_hash from users where id = ${user.id}`;
  if (!u?.passwordHash || !(await verify(u.passwordHash, current).catch(() => false))) return { error: "Mot de passe actuel incorrect." };
  await sql`update users set password_hash = ${await hash(next)} where id = ${user.id}`;
  return { ok: true };
}

/* ---------------- Sites, emplacements, familles ---------------- */

export const listSites = () => sql<{ id: string; code: string; name: string; active: boolean; equipmentCount: number }[]>`
  select s.id, s.code, s.name, s.active, (select count(*)::int from equipment e where e.site_id = s.id) as equipment_count from sites s order by s.name`;

export async function listLocations() {
  const rows = await sql<{ id: string; siteId: string; parentId: string | null; code: string; name: string; kind: string; equipmentCount: number }[]>`
    select l.id, l.site_id, l.parent_id, l.code, l.name, l.kind, (select count(*)::int from equipment e where e.location_id = l.id) as equipment_count
    from locations l order by l.code`;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const path = (id: string): string => {
    const l = byId.get(id)!;
    return l.parentId ? `${path(l.parentId)} › ${l.name}` : l.name;
  };
  const depth = (id: string): number => (byId.get(id)!.parentId ? 1 + depth(byId.get(id)!.parentId!) : 0);
  return rows.map((r) => ({ ...r, path: path(r.id), depth: depth(r.id) })).sort((a, b) => a.path.localeCompare(b.path, "fr"));
}

export const listFamilies = () => sql<{ id: string; code: string; name: string; equipmentCount: number }[]>`
  select f.id, f.code, f.name, (select count(*)::int from equipment e where e.family_id = f.id) as equipment_count from equipment_families f order by f.name`;

const code = z.string().trim().min(1, "Le code est obligatoire.").max(30).regex(/^[A-Za-z0-9._\-]+$/, "Lettres, chiffres, . _ - uniquement.");
const name = z.string().trim().min(1, "Le nom est obligatoire.").max(120);
export const siteSchema = z.object({ code, name });
export const locationSchema = z.object({ siteId: z.uuid({ error: "Choisissez un site." }), parentId: z.uuid().nullable(), code, name, kind: z.enum(["building", "floor", "zone", "line", "other"]) });
export const familySchema = z.object({ code, name });

type Res = { error: Record<string, string> } | { ok: true };

export async function saveSite(input: z.infer<typeof siteSchema>, id?: string): Promise<Res> {
  const [dup] = await sql`select id from sites where lower(code) = lower(${input.code}) and id is distinct from ${id ?? null}`;
  if (dup) return { error: { code: "Ce code existe déjà." } };
  if (id) await sql`update sites set code = ${input.code}, name = ${input.name} where id = ${id}`;
  else {
    const [s] = await sql<{ id: string }[]>`insert into sites (code, name) values (${input.code}, ${input.name}) returning id`;
    await siteStoreId(sql, s.id); // chaque site a son stock de pièces
  }
  return { ok: true };
}

export async function saveLocation(input: z.infer<typeof locationSchema>, id?: string): Promise<Res> {
  const [dup] = await sql`select id from locations where site_id = ${input.siteId} and lower(code) = lower(${input.code}) and id is distinct from ${id ?? null}`;
  if (dup) return { error: { code: "Ce code existe déjà sur ce site." } };
  if (input.parentId) {
    const [p] = await sql<{ siteId: string }[]>`select site_id from locations where id = ${input.parentId}`;
    if (!p || p.siteId !== input.siteId) return { error: { parentId: "L'emplacement parent doit être sur le même site." } };
    if (id && input.parentId === id) return { error: { parentId: "Un emplacement ne peut pas être son propre parent." } };
  }
  if (id) await sql`update locations set site_id = ${input.siteId}, parent_id = ${input.parentId}, code = ${input.code}, name = ${input.name}, kind = ${input.kind} where id = ${id}`;
  else await sql`insert into locations (site_id, parent_id, code, name, kind) values (${input.siteId}, ${input.parentId}, ${input.code}, ${input.name}, ${input.kind})`;
  return { ok: true };
}

export async function saveFamily(input: z.infer<typeof familySchema>, id?: string): Promise<Res> {
  const [dup] = await sql`select id from equipment_families where lower(code) = lower(${input.code}) and id is distinct from ${id ?? null}`;
  if (dup) return { error: { code: "Ce code existe déjà." } };
  if (id) await sql`update equipment_families set code = ${input.code}, name = ${input.name} where id = ${id}`;
  else await sql`insert into equipment_families (code, name) values (${input.code}, ${input.name})`;
  return { ok: true };
}
