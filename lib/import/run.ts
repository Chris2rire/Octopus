import "server-only";
import type postgres from "postgres";
import { sql } from "../db";
import { can, visibleSites, type CurrentUser } from "../auth";
import { toLocalInput } from "../format";
import type { ImportKind } from "./columns";
import { date, fold, num, slugCode, text, type ParsedFile } from "./parse";
import { parsePeriod, type Period } from "./period";
import { siteStoreId } from "../data/stock";

export type RowStatus = "create" | "update" | "skip" | "error";
export type RowOutcome = { line: number; status: RowStatus; label: string; message?: string };
export type ImportReport = {
  kind: ImportKind;
  committed: boolean;
  total: number;
  counts: Record<RowStatus, number>;
  rows: RowOutcome[]; // 1 000 lignes au maximum pour l'affichage
  notes: string[];
  missing: string[];
  ignored: string[];
};

const MAX_SHOWN = 1000;

/** Sert à annuler la transaction après une vérification « à blanc » tout en gardant le rapport. */
class DryRun extends Error {
  constructor(public report: ImportReport) {
    super("dry-run");
  }
}

function newReport(kind: ImportKind, parsed: ParsedFile, commit: boolean): ImportReport {
  return {
    kind, committed: commit, total: parsed.rows.length,
    counts: { create: 0, update: 0, skip: 0, error: 0 },
    rows: [], notes: [], missing: parsed.missing, ignored: parsed.ignored,
  };
}

function push(r: ImportReport, o: RowOutcome) {
  r.counts[o.status]++;
  if (r.rows.length < MAX_SHOWN) r.rows.push(o);
}

/** Une ligne en erreur : message lisible, sans détail technique. */
class RowError extends Error {}

function friendly(e: unknown) {
  if (e instanceof RowError) return e.message;
  const m = e instanceof Error ? e.message : String(e);
  if (/unique|duplicate/i.test(m)) return "Doublon : cet élément existe déjà.";
  return "Ligne impossible à enregistrer (donnée refusée par la base).";
}

async function finish<T extends ImportReport>(commit: boolean, run: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  try {
    return (await sql.begin(async (tx) => {
      const r = await run(tx);
      if (!commit) throw new DryRun(r); // vérification : on annule tout
      return r;
    })) as T;
  } catch (e) {
    if (e instanceof DryRun) return e.report as T;
    throw e;
  }
}

type Site = { id: string; code: string; name: string };

async function loadSites(tx: postgres.TransactionSql, user: CurrentUser) {
  const sites = visibleSites(user);
  return tx<Site[]>`select id, code, name from sites where active and (${sites}::uuid[] is null or id = any(${sites}::uuid[])) order by name`;
}

function resolveSite(sites: Site[], v: string | null): Site {
  if (!v) {
    if (sites.length === 1) return sites[0];
    throw new RowError(`Site non renseigné : précisez-le (${sites.map((s) => s.code).join(", ")}).`);
  }
  const f = fold(v);
  const s = sites.find((x) => fold(x.code) === f || fold(x.name) === f);
  if (!s) throw new RowError(`Site « ${v} » inconnu ou non autorisé. Créez-le dans Paramétrage > Sites.`);
  return s;
}

/* ====================================================================== */
/*                               Équipements                              */
/* ====================================================================== */

const statusOf = (v: string | null) => {
  if (!v) return null;
  const f = fold(v);
  if (/^(en service|actif|active|service|ok|marche|en marche|fonctionnel)$/.test(f)) return "active";
  if (/^(a l arret|arret|arrete|en panne|panne|stopped|hs temporaire)$/.test(f)) return "stopped";
  if (/^(reforme|rebut|hors service|hs|demonte|scrapped|cede|vendu)$/.test(f)) return "scrapped";
  throw new RowError(`État « ${v} » non reconnu : En service, À l'arrêt ou Réformé.`);
};

const criticalityOf = (v: string | null) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  if (Number.isInteger(n) && n >= 1 && n <= 4) return n;
  const f = fold(v);
  if (/critique|vitale|tres haute/.test(f)) return 1;
  if (/importante|haute|elevee/.test(f)) return 2;
  if (/moyenne|normale/.test(f)) return 3;
  if (/faible|basse/.test(f)) return 4;
  throw new RowError(`Criticité « ${v} » non reconnue : 1, 2, 3 ou 4.`);
};

export async function importEquipment(user: CurrentUser, parsed: ParsedFile, opts: { commit: boolean; updateExisting: boolean }) {
  const report = newReport("equipements", parsed, opts.commit);
  if (parsed.missing.length) return report;
  const canUpdate = can(user, "equipment", "update");

  return finish(opts.commit, async (tx) => {
    const sites = await loadSites(tx, user);
    if (sites.length === 0) throw new Error("Aucun site accessible : créez d'abord un site dans Paramétrage.");

    // Caches
    const families = new Map<string, string>(); // code ou nom replié → id
    for (const f of await tx<{ id: string; code: string; name: string }[]>`select id, code, name from equipment_families`) {
      families.set(fold(f.code), f.id);
      families.set(fold(f.name), f.id);
    }
    const locs = await tx<{ id: string; siteId: string; parentId: string | null; code: string; name: string }[]>`
      select id, site_id, parent_id, code, name from locations where site_id = any(${sites.map((s) => s.id)}::uuid[])`;
    const locCodes = new Map<string, Set<string>>(); // site → codes utilisés
    for (const l of locs) (locCodes.get(l.siteId) ?? locCodes.set(l.siteId, new Set()).get(l.siteId)!).add(l.code.toUpperCase());
    const existing = new Map<string, { id: string; locationId: string | null }>(); // site|CODE → équipement
    for (const e of await tx<{ id: string; siteId: string; code: string; locationId: string | null }[]>`
      select id, site_id, code, location_id from equipment where site_id = any(${sites.map((s) => s.id)}::uuid[])`) {
      existing.set(`${e.siteId}|${e.code.toUpperCase()}`, { id: e.id, locationId: e.locationId });
    }
    const seenInFile = new Map<string, number>();
    const createdFamilies: string[] = [];
    const createdLocations: string[] = [];
    const parentsToSet: { line: number; id: string; siteId: string; parent: string; outcome: RowOutcome }[] = [];

    const familyId = async (v: string | null) => {
      if (!v) return null;
      const hit = families.get(fold(v));
      if (hit) return hit;
      let code = slugCode(v);
      while ((await tx`select 1 from equipment_families where code = ${code}`).length) code = `${code.slice(0, 26)}-${Math.floor(Math.random() * 900 + 100)}`;
      const [f] = await tx<{ id: string }[]>`insert into equipment_families (code, name) values (${code}, ${v.trim()}) returning id`;
      families.set(fold(v), f.id);
      families.set(fold(code), f.id);
      createdFamilies.push(v.trim());
      return f.id;
    };

    const locationId = async (site: Site, v: string | null) => {
      if (!v) return null;
      const parts = v.split(/\s*(?:>|›|»|\/|\\)\s*/).map((p) => p.trim()).filter(Boolean);
      let parent: string | null = null;
      for (let depth = 0; depth < parts.length; depth++) {
        const name = parts[depth];
        const f = fold(name);
        const hit = locs.find((l) => l.siteId === site.id && l.parentId === parent && (fold(l.name) === f || fold(l.code) === f));
        if (hit) {
          parent = hit.id;
          continue;
        }
        const used = locCodes.get(site.id) ?? locCodes.set(site.id, new Set()).get(site.id)!;
        let code = slugCode(name);
        for (let i = 2; used.has(code); i++) code = `${slugCode(name).slice(0, 26)}-${i}`;
        used.add(code);
        const kind = depth === 0 ? "building" : "zone";
        const [l]: { id: string }[] = await tx<{ id: string }[]>`
          insert into locations (site_id, parent_id, code, name, kind) values (${site.id}, ${parent}, ${code}, ${name}, ${kind}) returning id`;
        locs.push({ id: l.id, siteId: site.id, parentId: parent, code, name });
        createdLocations.push(`${site.name} › ${parts.slice(0, depth + 1).join(" › ")}`);
        parent = l.id;
      }
      return parent;
    };

    for (const row of parsed.rows) {
      const v = row.values;
      const code = text(v.code);
      const name = text(v.name);
      const label = [code, name].filter(Boolean).join(" — ") || "(ligne vide)";
      try {
        await tx.savepoint(async (sp) => {
          if (!code) throw new RowError("Code obligatoire.");
          if (code.length > 40 || !/^[A-Za-z0-9._\-/]+$/.test(code)) throw new RowError(`Code « ${code} » invalide : 40 caractères au plus, lettres, chiffres et . _ - / uniquement (pas d'espace).`);
          const site = resolveSite(sites, text(v.site));
          const key = `${site.id}|${code.toUpperCase()}`;
          if (seenInFile.has(key)) throw new RowError(`Code en double dans le fichier (déjà ligne ${seenInFile.get(key)}).`);
          seenInFile.set(key, row.line);
          const status = statusOf(text(v.status));
          const criticality = criticalityOf(text(v.criticality));
          const value = num(v.value);
          if (value !== null && (Number.isNaN(value) || value < 0)) throw new RowError(`Valeur d'achat « ${text(v.value)} » illisible.`);
          const comm = date(v.commissioned);
          if (comm === "invalid") throw new RowError(`Date de mise en service « ${text(v.commissioned)} » illisible (format attendu : 15/03/2021).`);
          const commissioned = comm ? toLocalInput(comm.at).slice(0, 10) : null;
          const cents = value === null ? null : Math.round(value * 100);
          const ex = existing.get(key);
          if (ex && !opts.updateExisting) {
            push(report, { line: row.line, status: "skip", label, message: "Existe déjà : ignoré (mise à jour désactivée)." });
            return;
          }
          if (ex && !canUpdate) throw new RowError("Existe déjà, et votre profil ne permet pas de modifier les équipements.");
          if (!ex && !name) throw new RowError("Nom obligatoire pour un nouvel équipement.");
          if (name && name.length > 120) throw new RowError("Nom trop long (120 caractères au maximum).");

          const fam = await familyId(text(v.family));
          const loc = await locationId(site, text(v.location));
          const t = (k: string, max = 200) => {
            const s = text(v[k]);
            return s ? s.slice(0, max) : null;
          };
          let id: string;
          let outcome: RowOutcome;
          if (ex) {
            await sp`
              update equipment set
                name = coalesce(${name}, name), location_id = coalesce(${loc}, location_id), family_id = coalesce(${fam}, family_id),
                criticality = coalesce(${criticality}, criticality), status = coalesce(${status}, status),
                manufacturer = coalesce(${t("manufacturer")}, manufacturer), model = coalesce(${t("model")}, model),
                serial_number = coalesce(${t("serial")}, serial_number), commissioned_on = coalesce(${commissioned}::date, commissioned_on),
                purchase_value_cents = coalesce(${cents}, purchase_value_cents), notes = coalesce(${t("notes", 4000)}, notes)
              where id = ${ex.id}`;
            if (loc && loc !== ex.locationId) {
              await sp`insert into equipment_moves (equipment_id, from_location_id, to_location_id, moved_by, comment) values (${ex.id}, ${ex.locationId}, ${loc}, ${user.id}, 'Import')`;
            }
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('equipment', ${ex.id}, 'import:update', ${user.id})`;
            id = ex.id;
            outcome = { line: row.line, status: "update", label };
          } else {
            const [e] = await sp<{ id: string }[]>`
              insert into equipment (site_id, code, name, location_id, family_id, criticality, status, manufacturer, model,
                                     serial_number, commissioned_on, purchase_value_cents, notes, created_by)
              values (${site.id}, ${code}, ${name}, ${loc}, ${fam}, ${criticality ?? 2}, ${status ?? "active"}, ${t("manufacturer")}, ${t("model")},
                      ${t("serial")}, ${commissioned}, ${cents}, ${t("notes", 4000)}, ${user.id})
              returning id`;
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('equipment', ${e.id}, 'import:create', ${user.id})`;
            existing.set(key, { id: e.id, locationId: loc });
            id = e.id;
            outcome = { line: row.line, status: "create", label };
          }
          const parent = text(v.parent);
          if (parent) parentsToSet.push({ line: row.line, id, siteId: site.id, parent, outcome });
          push(report, outcome);
        });
      } catch (e) {
        push(report, { line: row.line, status: "error", label, message: friendly(e) });
      }
    }

    // Deuxième passe : les parents peuvent être plus bas dans le fichier.
    for (const p of parentsToSet) {
      const parent = existing.get(`${p.siteId}|${p.parent.toUpperCase()}`);
      if (!parent) p.outcome.message = `Équipement parent « ${p.parent} » introuvable sur ce site : lien non créé.`;
      else if (parent.id === p.id) p.outcome.message = "Un équipement ne peut pas être son propre parent : lien non créé.";
      else await tx`update equipment set parent_id = ${parent.id} where id = ${p.id}`;
    }

    if (createdFamilies.length) report.notes.push(`${createdFamilies.length} famille(s) créée(s) : ${createdFamilies.slice(0, 15).join(", ")}${createdFamilies.length > 15 ? "…" : ""}`);
    if (createdLocations.length) report.notes.push(`${createdLocations.length} emplacement(s) créé(s) : ${createdLocations.slice(0, 10).join(" ; ")}${createdLocations.length > 10 ? "…" : ""}`);
    return report;
  });
}

/* ====================================================================== */
/*                     Historique des bons de travail                     */
/* ====================================================================== */

const typeOf = (v: string | null) => {
  if (!v) throw new RowError("Type obligatoire : Correctif, Préventif, Réglementaire ou Amélioration.");
  const f = fold(v);
  if (/^(correctif|corrective|curatif|depannage|panne|reparation|cor|c)$/.test(f)) return "corrective";
  if (/^(preventif|preventive|systematique|conditionnel|prev|p|entretien)$/.test(f)) return "preventive";
  if (/^(reglementaire|controle reglementaire|legal|obligatoire|verification|reg|r)$/.test(f)) return "regulatory";
  if (/^(amelioration|travaux neufs|travaux|modification|ameliorative|amel|a)$/.test(f)) return "improvement";
  throw new RowError(`Type « ${v} » non reconnu : Correctif, Préventif, Réglementaire ou Amélioration.`);
};

const woStatusOf = (v: string) => {
  const f = fold(v);
  if (/^(clos|close|cloture|cloturee|termine|terminee|fait|realise)$/.test(f)) return "closed" as const;
  if (/^(a faire|afaire|ouvert|nouveau|a planifier|en attente)$/.test(f)) return "draft" as const;
  if (/^(planifie|planifiee)$/.test(f)) return "planned" as const;
  if (/^(en cours)$/.test(f)) return "in_progress" as const;
  if (/piece/.test(f)) return "waiting_parts" as const;
  if (/^(annule|annulee|abandonne)$/.test(f)) return "cancelled" as const;
  throw new RowError(`Statut « ${v} » non reconnu : Clos, À faire, En cours, Attente de pièces ou Annulé.`);
};

/** « DUPONT Jean (2 h) ; MARTIN Paul (1,5) » → noms et heures. */
export function splitTechnicians(v: string | null): { name: string; hours: number | null }[] {
  if (!v) return [];
  return v.split(/\s*[;+\n]\s*|\s+\/\s+/).map((part) => part.trim()).filter(Boolean).map((part) => {
    const m = part.match(/^(.*?)\s*[(:]\s*(\d+(?:[.,]\d+)?)\s*h?\s*\)?$/i);
    if (!m) return { name: part, hours: null };
    const h = Number(m[2].replace(",", "."));
    if (!Number.isFinite(h) || h < 0 || h > 2000) throw new RowError(`Heures illisibles pour « ${m[1]} ».`);
    return { name: m[1].trim(), hours: h };
  });
}

export async function importHistory(user: CurrentUser, parsed: ParsedFile, opts: { commit: boolean }) {
  const report = newReport("historique", parsed, opts.commit);
  if (parsed.missing.length) return report;

  return finish(opts.commit, async (tx) => {
    const sites = await loadSites(tx, user);
    if (sites.length === 0) throw new Error("Aucun site accessible.");
    const siteIds = sites.map((s) => s.id);
    const equipment = new Map<string, { id: string; siteId: string }[]>();
    for (const e of await tx<{ id: string; siteId: string; code: string }[]>`select id, site_id, code from equipment where site_id = any(${siteIds}::uuid[])`) {
      const k = e.code.toUpperCase();
      (equipment.get(k) ?? equipment.set(k, []).get(k)!).push({ id: e.id, siteId: e.siteId });
    }
    const techs = new Map<string, { id: string; cost: number }>(); // site|nom replié
    for (const t of await tx<{ id: string; siteId: string; fullName: string; hourlyCostCents: number }[]>`
      select id, site_id, full_name, hourly_cost_cents from technicians where site_id = any(${siteIds}::uuid[]) order by active desc`) {
      const k = `${t.siteId}|${fold(t.fullName)}`;
      if (!techs.has(k)) techs.set(k, { id: t.id, cost: t.hourlyCostCents });
    }
    const refs = new Set(
      (await tx<{ siteId: string; externalRef: string }[]>`select site_id, external_ref from work_orders where external_ref is not null and site_id = any(${siteIds}::uuid[])`)
        .map((r) => `${r.siteId}|${r.externalRef.toUpperCase()}`),
    );
    const refLines = new Map<string, number>();
    const createdTechs: string[] = [];

    const technician = async (siteId: string, name: string) => {
      const k = `${siteId}|${fold(name)}`;
      const hit = techs.get(k);
      if (hit) return hit;
      const [t] = await tx<{ id: string }[]>`
        insert into technicians (site_id, full_name, hourly_cost_cents, active, imported) values (${siteId}, ${name}, 0, false, true) returning id`;
      const r = { id: t.id, cost: 0 };
      techs.set(k, r);
      createdTechs.push(name);
      return r;
    };

    for (const row of parsed.rows) {
      const v = row.values;
      const ref = text(v.ref);
      const eqCode = text(v.equipment);
      const title = text(v.title);
      const label = [ref ? `n° ${ref}` : null, eqCode, title].filter(Boolean).join(" — ") || "(ligne vide)";
      try {
        await tx.savepoint(async (sp) => {
          if (!eqCode) throw new RowError("Code équipement obligatoire.");
          let candidates = equipment.get(eqCode.toUpperCase()) ?? [];
          if (candidates.length === 0) throw new RowError(`Équipement « ${eqCode} » introuvable : importez d'abord les équipements.`);
          const siteText = text(v.site);
          if (siteText) {
            const site = resolveSite(sites, siteText);
            candidates = candidates.filter((c) => c.siteId === site.id);
            if (candidates.length === 0) throw new RowError(`Équipement « ${eqCode} » introuvable sur le site « ${siteText} ».`);
          }
          if (candidates.length > 1) throw new RowError(`Le code « ${eqCode} » existe sur plusieurs sites : renseignez la colonne Site.`);
          const eq = candidates[0];

          if (ref) {
            const k = `${eq.siteId}|${ref.toUpperCase()}`;
            if (refLines.has(k)) throw new RowError(`Ancien n° en double dans le fichier (déjà ligne ${refLines.get(k)}).`);
            if (refs.has(k)) {
              push(report, { line: row.line, status: "skip", label, message: "Déjà dans Octopus (même ancien n°) : ignoré." });
              return;
            }
            refLines.set(k, row.line);
          }
          const woType = typeOf(text(v.type));
          if (!title) throw new RowError("Intitulé obligatoire.");
          const start = date(v.start);
          if (start === null) throw new RowError("Date de début obligatoire.");
          if (start === "invalid") throw new RowError(`Date de début « ${text(v.start)} » illisible (format attendu : 15/03/2024 ou 15/03/2024 08:30).`);
          const statusRaw = text(v.status);
          const st = statusRaw === null ? "closed" : woStatusOf(statusRaw);
          const isClosed = st === "closed";
          if (isClosed && start.at.getTime() > Date.now() + 86400000) throw new RowError("Date de début dans le futur pour un bon clos : indiquez son statut (À faire…) ou corrigez la date.");
          const hours = num(v.hours);
          if (hours !== null && (Number.isNaN(hours) || hours < 0 || hours > 2000)) throw new RowError(`Temps passé « ${text(v.hours)} » illisible.`);
          const minutes = hours ? Math.round(hours * 60) : 0;
          const endRaw = date(v.end);
          if (endRaw === "invalid") throw new RowError(`Date de fin « ${text(v.end)} » illisible.`);
          let end = endRaw ? endRaw.at : new Date(start.at.getTime() + minutes * 60000);
          // Fin sans heure le même jour que le début : on ajoute le temps passé.
          if (endRaw && !endRaw.hasTime && toLocalInput(endRaw.at).slice(0, 10) === toLocalInput(start.at).slice(0, 10)) end = new Date(start.at.getTime() + minutes * 60000);
          if (end < start.at) throw new RowError("La date de fin est avant la date de début.");
          const money = (k: string, labelName: string) => {
            const n = num(v[k]);
            if (n === null) return null;
            if (Number.isNaN(n) || n < 0) throw new RowError(`${labelName} « ${text(v[k])} » illisible.`);
            return Math.round(n * 100);
          };
          const laborGiven = money("laborCost", "Coût main-d'œuvre");
          const parts = money("partsCost", "Coût pièces") ?? 0;
          const sub = money("subcontractCost", "Coût sous-traitance") ?? 0;
          const downtime = num(v.downtime);
          if (downtime !== null && (Number.isNaN(downtime) || downtime < 0)) throw new RowError(`Arrêt de production « ${text(v.downtime)} » illisible.`);
          const prioRaw = num(v.priority);
          if (prioRaw !== null && !(Number.isInteger(prioRaw) && prioRaw >= 1 && prioRaw <= 4)) throw new RowError("Priorité : 1, 2, 3 ou 4.");

          // Un ou plusieurs intervenants : « DUPONT Jean (2 h) ; MARTIN Paul (1,5) ». Sans heures : le temps total va au premier.
          const people = splitTechnicians(text(v.technician));
          const given = people.reduce((s, p) => s + (p.hours ?? 0), 0);
          if (people.length > 1 && people.some((p) => p.hours === null)) throw new RowError("Plusieurs intervenants : indiquez les heures de chacun, ex. « DUPONT Jean (2 h) ; MARTIN Paul (1,5 h) ».");
          const totalMin = minutes || Math.round(given * 60);
          const shares = people.length === 0
            ? (totalMin > 0 ? [{ name: "Intervenant non renseigné", minutes: totalMin }] : [])
            : people.length === 1 && people[0].hours === null
              ? [{ name: people[0].name, minutes: totalMin }]
              : people.map((p) => ({ name: p.name, minutes: Math.round((p.hours ?? 0) * 60) }));
          const crew: { id: string; cost: number; minutes: number }[] = [];
          for (const s of shares) crew.push({ ...(await technician(eq.siteId, s.name.slice(0, 120))), minutes: s.minutes });
          const computed = crew.reduce((s, c) => s + Math.round((c.minutes * c.cost) / 60), 0);
          const labor = laborGiven ?? computed;
          const crewMin = crew.reduce((s, c) => s + c.minutes, 0);
          if (!endRaw && crewMin > minutes) end = new Date(start.at.getTime() + crewMin * 60000);

          const [wo] = await sp<{ id: string }[]>`
            insert into work_orders (site_id, equipment_id, wo_type, title, description, priority, status, started_at, finished_at, closed_at, closed_by,
                                     due_at, report, downtime_minutes, labor_cost_cents, parts_cost_cents, subcontract_cost_cents,
                                     planned_minutes, external_ref, created_by, created_at)
            values (${eq.siteId}, ${eq.id}, ${woType}, ${title.slice(0, 160)}, ${text(v.description)}, ${prioRaw ?? 3}, ${st},
                    ${isClosed || st === "in_progress" || crewMin > 0 ? start.at : null}, ${isClosed ? end : null}, ${isClosed ? end : null}, ${isClosed ? user.id : null},
                    ${isClosed ? null : start.at}, ${text(v.report)}, ${downtime === null ? null : Math.round(downtime)}, ${labor}, ${parts}, ${sub},
                    ${crewMin}, ${ref}, ${user.id}, ${start.at})
            returning id`;
          for (const c of crew) {
            if (c.minutes <= 0) continue;
            const share = laborGiven !== null && crewMin > 0 ? Math.round((laborGiven * c.minutes) / crewMin) : Math.round((c.minutes * c.cost) / 60);
            await sp`insert into work_order_labor (work_order_id, technician_id, kind, started_at, ended_at, minutes, hourly_cost_cents, comment)
                     values (${wo.id}, ${c.id}, 'work', ${start.at}, ${new Date(start.at.getTime() + c.minutes * 60000)}, ${c.minutes},
                             ${Math.round((share * 60) / c.minutes)}, 'Import de l''historique')`;
          }
          await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('work_order', ${wo.id}, 'import:create', ${user.id})`;
          if (ref) refs.add(`${eq.siteId}|${ref.toUpperCase()}`);
          push(report, { line: row.line, status: "create", label });
        });
      } catch (e) {
        push(report, { line: row.line, status: "error", label, message: friendly(e) });
      }
    }
    if (createdTechs.length) report.notes.push(`${createdTechs.length} ancien(s) intervenant(s) ajouté(s), désactivé(s) : ${createdTechs.slice(0, 15).join(", ")}${createdTechs.length > 15 ? "…" : ""}. Leur coût horaire est à 0 € : complétez-le dans Paramétrage si besoin.`);
    return report;
  });
}

/* ====================================================================== */
/*                                 Pièces                                 */
/* ====================================================================== */

const unitOf = (v: string | null) => {
  if (!v) return null;
  const f = fold(v);
  if (/^(u|un|unite|unites|piece|pieces|pce|pc|pcs|ea|unit)$/.test(f)) return "u";
  if (/^(m|metre|metres|ml)$/.test(f)) return "m";
  if (/^(l|litre|litres|lt)$/.test(f)) return "L";
  if (/^(kg|kilo|kilos|kilogramme|kilogrammes)$/.test(f)) return "kg";
  if (/^(rouleau|rouleaux|rlx|rl)$/.test(f)) return "rouleau";
  if (/^(boite|boites|bte)$/.test(f)) return "boîte";
  if (/^(paire|paires)$/.test(f)) return "paire";
  if (/^(lot|lots)$/.test(f)) return "lot";
  if (v.trim().length > 12) throw new RowError(`Unité « ${v} » trop longue (12 caractères au maximum).`);
  return v.trim().toLowerCase();
};

const yesNo = (v: string | null, label: string) => {
  if (v === null) return null;
  const f = fold(v);
  if (/^(x|oui|o|yes|y|vrai|true|1)$/.test(f)) return true;
  if (/^(non|n|no|faux|false|0|-)$/.test(f)) return false;
  throw new RowError(`${label} « ${v} » non reconnu : X, Oui ou Non.`);
};

export async function importParts(user: CurrentUser, parsed: ParsedFile, opts: { commit: boolean; updateExisting: boolean }) {
  const report = newReport("pieces", parsed, opts.commit);
  if (parsed.missing.length) return report;
  const hasStockedColumn = parsed.columns.includes("stocked");
  const fmtQ = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });

  return finish(opts.commit, async (tx) => {
    const sites = visibleSites(user);
    // Un seul stock par site : la colonne « Site » ne sert que s'il y en a plusieurs.
    const siteRows = await tx<{ id: string; code: string; name: string }[]>`
      select id, code, name from sites where (${sites}::uuid[] is null or id = any(${sites}::uuid[])) order by name`;
    const storeBySite = new Map<string, { id: string; code: string }>();
    const existing = new Map<string, { id: string; avg: number }>();
    for (const p of await tx<{ id: string; reference: string; avg: number }[]>`select id, reference, avg_cost_cents::float8 as avg from parts`) {
      existing.set(p.reference.toUpperCase(), { id: p.id, avg: p.avg });
    }
    const seen = new Map<string, number>();
    let stockLines = 0;
    let stockQty = 0;

    const storeOf = async (v: string | null) => {
      let site = siteRows.length === 1 ? siteRows[0] : undefined;
      if (v) {
        const f = fold(v);
        site = siteRows.find((x) => fold(x.code) === f || fold(x.name) === f);
        if (!site) throw new RowError(`Site « ${v} » inconnu (${siteRows.map((x) => x.name).join(", ")}).`);
      }
      if (!site) throw new RowError(`Site non renseigné : précisez-le (${siteRows.map((x) => x.name).join(", ")}).`);
      if (!storeBySite.has(site.id)) storeBySite.set(site.id, { id: await siteStoreId(tx, site.id), code: site.name });
      return storeBySite.get(site.id)!;
    };
    const qty = (k: string, label: string, v: ParsedFile["rows"][number]["values"]) => {
      const n = num(v[k]);
      if (n === null) return null;
      if (Number.isNaN(n) || n < 0 || n > 1e9) throw new RowError(`${label} « ${text(v[k])} » illisible ou négatif.`);
      return Math.round(n * 1000) / 1000;
    };

    for (const row of parsed.rows) {
      const v = row.values;
      const ref = text(v.reference);
      const name = text(v.name);
      const label = [ref, name].filter(Boolean).join(" — ") || "(ligne vide)";
      try {
        await tx.savepoint(async (sp) => {
          if (!ref) throw new RowError("Référence obligatoire.");
          if (ref.length > 60) throw new RowError("Référence trop longue (60 caractères au maximum).");
          const key = ref.toUpperCase();
          if (seen.has(key)) throw new RowError(`Référence en double dans le fichier (déjà ligne ${seen.get(key)}).`);
          seen.set(key, row.line);
          if (name && name.length > 160) throw new RowError("Désignation trop longue (160 caractères au maximum).");
          const family = text(v.family)?.slice(0, 60) ?? null;
          const unit = unitOf(text(v.unit));
          const stockedCell = yesNo(text(v.stocked), "Gérée en stock");
          const critical = yesNo(text(v.critical), "Critique");
          const quantity = qty("quantity", "Quantité", v);
          const min = qty("min", "Seuil minimum", v);
          const reorder = qty("reorder", "Quantité à commander", v);
          const costEuros = num(v.cost);
          if (costEuros !== null && (Number.isNaN(costEuros) || costEuros < 0)) throw new RowError(`Prix « ${text(v.cost)} » illisible.`);
          const cost = costEuros === null ? null : Math.round(costEuros * 100);
          const barcode = text(v.barcode)?.slice(0, 60) ?? null;
          const bin = text(v.bin)?.slice(0, 40) ?? null;
          // Colonne absente : gérée en stock. Colonne présente et case vide : non gérée.
          const stocked = stockedCell ?? (hasStockedColumn ? false : null);

          const ex = existing.get(key);
          if (ex && !opts.updateExisting) {
            push(report, { line: row.line, status: "skip", label, message: "Existe déjà : ignorée (mise à jour désactivée)." });
            return;
          }
          if (!ex && !name) throw new RowError("Désignation obligatoire pour une nouvelle pièce.");
          if (barcode) {
            const [dup] = await sp`select reference from parts where barcode = ${barcode} and upper(reference) <> ${key}`;
            if (dup) throw new RowError(`Code-barres déjà utilisé par la pièce ${dup.reference}.`);
          }
          const isStocked = stocked ?? true;
          const wantsStock = isStocked && (quantity !== null || min !== null || reorder !== null || bin !== null);
          const store = wantsStock ? await storeOf(text(v.site)) : text(v.site) ? await storeOf(text(v.site)) : null;
          let message: string | undefined;
          if (!isStocked && quantity) message = "Pièce non gérée en stock : la quantité est ignorée.";

          let id: string;
          let status: RowStatus;
          if (ex) {
            if (stocked === false) {
              const [left] = await sp<{ n: number }[]>`select coalesce(sum(quantity), 0)::float8 as n from part_stock where part_id = ${ex.id}`;
              if (left.n > 0) throw new RowError("Pièce marquée « non gérée en stock » alors qu'elle a du stock dans Octopus.");
            }
            await sp`
              update parts set name = coalesce(${name}, name), family = coalesce(${family}, family), unit = coalesce(${unit}, unit),
                is_stocked = coalesce(${stocked}, is_stocked), is_critical = coalesce(${critical}, is_critical),
                barcode = coalesce(${barcode}, barcode), avg_cost_cents = coalesce(${cost}, avg_cost_cents), updated_at = now()
              where id = ${ex.id}`;
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('part', ${ex.id}, 'import:update', ${user.id})`;
            id = ex.id;
            status = "update";
          } else {
            const [p] = await sp<{ id: string }[]>`
              insert into parts (reference, name, family, unit, is_stocked, is_critical, barcode, avg_cost_cents)
              values (${ref}, ${name}, ${family}, ${unit ?? "u"}, ${isStocked}, ${critical ?? false}, ${barcode}, ${cost ?? 0})
              returning id`;
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('part', ${p.id}, 'import:create', ${user.id})`;
            existing.set(key, { id: p.id, avg: cost ?? 0 });
            id = p.id;
            status = "create";
          }

          if (store && isStocked) {
            await sp`insert into part_stock (part_id, store_id) values (${id}, ${store.id}) on conflict do nothing`;
            const [cur] = await sp<{ quantity: number }[]>`
              select quantity::float8 as quantity from part_stock where part_id = ${id} and store_id = ${store.id} for update`;
            await sp`
              update part_stock set min_quantity = coalesce(${min}, min_quantity), reorder_quantity = coalesce(${reorder}, reorder_quantity),
                bin = coalesce(${bin}, bin), updated_at = now()
              where part_id = ${id} and store_id = ${store.id}`;
            if (quantity !== null && quantity !== cur.quantity) {
              const delta = Math.round((quantity - cur.quantity) * 1000) / 1000;
              const unitCost = cost ?? existing.get(key)!.avg;
              // Nouvelle pièce ou stock vide : une entrée (reprise). Sinon : une correction de l'écart.
              const kind = cur.quantity === 0 && delta > 0 ? "in" : "adjustment";
              await sp`
                insert into stock_movements (part_id, store_id, kind, quantity, unit_cost_cents, comment, moved_by)
                values (${id}, ${store.id}, ${kind}, ${delta}, ${Math.round(unitCost)}, 'Reprise de stock (import)', ${user.id})`;
              await sp`update part_stock set quantity = ${quantity} where part_id = ${id} and store_id = ${store.id}`;
              if (status === "update") message = `Stock${siteRows.length > 1 ? ` ${store.code}` : ""} : ${fmtQ(cur.quantity)} → ${fmtQ(quantity)} (correction enregistrée).`;
              stockLines++;
              stockQty += quantity;
            }
          }
          push(report, { line: row.line, status, label, message });
        });
      } catch (e) {
        push(report, { line: row.line, status: "error", label, message: friendly(e) });
      }
    }
    if (stockLines) report.notes.push(`Stock repris sur ${stockLines} pièce(s), ${fmtQ(stockQty)} unité(s) au total ; chaque reprise est tracée dans le journal des mouvements.`);
    return report;
  });
}

// ---------------------------------------------------------------------------
// Plans préventifs (calendrier). Clé : « Ancien n° » si présent, sinon équipement + intitulé.
// ---------------------------------------------------------------------------

const planTypeOf = (v: string | null) => {
  if (v === null) return "preventive" as const;
  const f = fold(v);
  if (/regl|obligatoire|visite periodique|periodique ext|controle ext|organisme/.test(f)) return "regulatory" as const;
  if (/prev|systemat|conditionnel/.test(f)) return "preventive" as const;
  throw new RowError(`Type « ${v} » non reconnu : Préventif ou Réglementaire.`);
};

const planStatusOf = (v: string | null) => {
  if (v === null) return "active" as const;
  const f = fold(v);
  if (/^(actif|active|oui|o|x|en service|1)$/.test(f)) return "active" as const;
  if (/^(suspendu|suspendue|inactif|inactive|non|n|0|arrete)$/.test(f)) return "suspended" as const;
  throw new RowError(`État « ${v} » non reconnu : Actif ou Suspendu.`);
};

const PERIOD_UNIT: Record<Period["unit"], [string, string]> = { day: ["jour", "jours"], week: ["semaine", "semaines"], month: ["mois", "mois"], year: ["an", "ans"] };

export async function importPlans(user: CurrentUser, parsed: ParsedFile, opts: { commit: boolean; updateExisting: boolean }) {
  const report = newReport("plans", parsed, opts.commit);
  if (parsed.missing.length) return report;
  const TZ = "Europe/Paris";
  const dayOf = (d: Date) => toLocalInput(d).slice(0, 10);

  return finish(opts.commit, async (tx) => {
    const sites = visibleSites(user);
    const equipment = new Map<string, { id: string; siteId: string; code: string }[]>();
    for (const e of await tx<{ id: string; siteId: string; code: string }[]>`
      select id, site_id, code from equipment where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))`) {
      const k = fold(e.code).replace(/[\s-]+/g, "");
      equipment.set(k, [...(equipment.get(k) ?? []), e]);
    }
    const techs = await tx<{ id: string; siteId: string; fullName: string }[]>`select id, site_id, full_name from technicians where active`;
    const byRef = new Map<string, string>();
    for (const p of await tx<{ id: string; externalRef: string }[]>`select id, external_ref from preventive_plans where external_ref is not null`) byRef.set(p.externalRef, p.id);
    const seenRef = new Map<string, number>();
    const seenKey = new Map<string, number>();
    const today = dayOf(new Date());
    let dueNow = 0;

    for (const row of parsed.rows) {
      const v = row.values;
      const ref = text(v.ref);
      const code = text(v.equipment);
      const name = text(v.name);
      const label = [ref ? `n° ${ref}` : null, code, name].filter(Boolean).join(" — ") || "(ligne vide)";
      try {
        await tx.savepoint(async (sp) => {
          if (!code) throw new RowError("Code équipement obligatoire.");
          if (!name) throw new RowError("Intitulé obligatoire.");
          if (name.length < 3 || name.length > 160) throw new RowError("Intitulé : entre 3 et 160 caractères.");
          if (ref) {
            if (ref.length > 40) throw new RowError("Ancien n° trop long (40 caractères au maximum).");
            if (seenRef.has(ref)) throw new RowError(`Ancien n° en double dans le fichier (déjà ligne ${seenRef.get(ref)}).`);
            seenRef.set(ref, row.line);
          }
          const near = equipment.get(fold(code).replace(/[\s-]+/g, "")) ?? [];
          // Code exact d'abord ; « MAB 08 » ou « mab-08 » seulement s'il n'y a pas d'ambiguïté.
          const exact = near.filter((e) => e.code.toUpperCase() === code.toUpperCase());
          const matches = exact.length ? exact : near;
          if (matches.length === 0) throw new RowError(`Équipement « ${code} » introuvable. Importez d'abord les équipements.`);
          if (matches.length > 1) {
            const codes = [...new Set(matches.map((e) => e.code))];
            throw new RowError(codes.length > 1 ? `Code « ${code} » ambigu : ${codes.join(", ")}. Écrivez le code exact.` : `Le code « ${code} » existe sur plusieurs sites : impossible de choisir.`);
          }
          const eq = matches[0];
          const key = `${eq.id}|${fold(name)}`;
          if (!ref) {
            if (seenKey.has(key)) throw new RowError(`Même équipement et même intitulé que la ligne ${seenKey.get(key)}.`);
            seenKey.set(key, row.line);
          }

          const periodRaw = text(v.period);
          if (!periodRaw) throw new RowError("Périodicité obligatoire.");
          const period = parsePeriod(periodRaw);
          if (!period) throw new RowError(`Périodicité « ${periodRaw} » non reconnue. Ex. : 6 mois, 2 semaines, 1 an, Mensuel, Quinzaine.`);
          const nextCell = date(v.next);
          if (nextCell === null) throw new RowError("Prochaine échéance obligatoire.");
          if (nextCell === "invalid") throw new RowError(`Prochaine échéance « ${text(v.next)} » illisible : 15/03/2027.`);
          const next = dayOf(nextCell.at);
          const lastCell = date(v.last);
          if (lastCell === "invalid") throw new RowError(`Dernière réalisation « ${text(v.last)} » illisible : 15/03/2026.`);
          const leadN = num(v.lead);
          if (leadN !== null && (Number.isNaN(leadN) || leadN < 0 || leadN > 365 || !Number.isInteger(leadN))) throw new RowError(`Jours d'avance « ${text(v.lead)} » : nombre entier de 0 à 365.`);
          const hoursN = num(v.hours);
          if (hoursN !== null && (Number.isNaN(hoursN) || hoursN < 0 || hoursN > 1000)) throw new RowError(`Durée « ${text(v.hours)} » illisible.`);
          const reschRaw = text(v.reschedule);
          const reschedule = reschRaw === null ? null : /realis|clotur|fin/.test(fold(reschRaw)) ? "completion" : /prev|echean|fixe/.test(fold(reschRaw)) ? "due_date" : "bad";
          if (reschedule === "bad") throw new RowError(`Recalcul « ${reschRaw} » : Date prévue ou Date de réalisation.`);
          const techRaw = text(v.technician);
          let techId: string | null = null;
          if (techRaw) {
            const t = techs.find((x) => x.siteId === eq.siteId && fold(x.fullName) === fold(techRaw));
            if (!t) throw new RowError(`Intervenant « ${techRaw} » inconnu sur le site de l'équipement.`);
            techId = t.id;
          }
          const instructions = text(v.instructions);
          if (instructions && instructions.length > 4000) throw new RowError("Consignes trop longues (4 000 caractères au maximum).");

          const cols = {
            name, equipment_id: eq.id, wo_type: planTypeOf(text(v.type)), trigger_kind: "calendar",
            interval_value: period.value, interval_unit: period.unit, status: planStatusOf(text(v.status)),
          };
          const optional = {
            ...(reschedule ? { reschedule_from: reschedule } : {}),
            ...(leadN !== null ? { lead_days: leadN } : {}),
            ...(hoursN !== null ? { estimated_minutes: Math.round(hoursN * 60) } : {}),
            ...(techId ? { default_technician_id: techId } : {}),
            ...(instructions ? { instructions } : {}),
            ...(lastCell ? { last_done_at: lastCell.at } : {}),
          };

          let id = ref ? byRef.get(ref) : undefined;
          if (!id && !ref) {
            const [ex] = await sp<{ id: string }[]>`select id from preventive_plans where equipment_id = ${eq.id} and lower(name) = lower(${name}) limit 1`;
            id = ex?.id;
          }
          const unitWord = PERIOD_UNIT[period.unit][period.value > 1 ? 1 : 0];
          let message = `Tous les ${period.value > 1 ? `${period.value} ` : ""}${unitWord}, prochaine échéance le ${next.split("-").reverse().join("/")}.`;
          if (cols.status === "active" && next <= today) {
            message += " Échue : le bon de travail sera créé dès l'import.";
            dueNow++;
          }

          if (id) {
            if (!opts.updateExisting) {
              push(report, { line: row.line, status: "skip", label, message: "Plan déjà présent : ignoré (mise à jour désactivée)." });
              return;
            }
            const [cur] = await sp<{ triggerKind: string }[]>`select trigger_kind from preventive_plans where id = ${id}`;
            if (cur.triggerKind !== "calendar") throw new RowError("Ce plan existe déjà dans Octopus avec un déclenchement par compteur ou mesure : modifiez-le à la main.");
            await sp`update preventive_plans set ${sp({ ...cols, ...optional } as Record<string, postgres.ParameterOrJSON<never>>)},
              anchor_on = ${next}::date, next_due_at = (${next}::date + time '18:00') at time zone ${TZ}, updated_at = now() where id = ${id}`;
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('preventive_plan', ${id}, 'import:update', ${user.id})`;
            push(report, { line: row.line, status: "update", label, message });
          } else {
            const [p] = await sp<{ id: string }[]>`
              insert into preventive_plans ${sp({ ...cols, ...optional, external_ref: ref, created_by: user.id } as Record<string, postgres.ParameterOrJSON<never>>)}
              returning id`;
            await sp`update preventive_plans set anchor_on = ${next}::date, next_due_at = (${next}::date + time '18:00') at time zone ${TZ} where id = ${p.id}`;
            await sp`insert into audit_log (entity_type, entity_id, action, user_id) values ('preventive_plan', ${p.id}, 'import:create', ${user.id})`;
            if (ref) byRef.set(ref, p.id);
            push(report, { line: row.line, status: "create", label, message });
          }
        });
      } catch (e) {
        push(report, { line: row.line, status: "error", label, message: friendly(e) });
      }
    }
    if (dueNow) report.notes.push(`${dueNow} plan(s) sont échus aujourd'hui ou avant : leurs bons de travail seront créés juste après l'import.`);
    return report;
  });
}
