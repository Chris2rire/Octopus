// Données de démonstration (à ne pas lancer sur la base de production).
// Usage : npm run db:seed   — vide les tables métier puis les remplit.
// Tous les comptes de démo ont le mot de passe « octopus ».
import postgres from "postgres";
import { hash } from "@node-rs/argon2";

const sql = postgres(process.env.DATABASE_URL ?? "postgres://octopus:octopus@localhost:5432/octopus", {
  max: 1,
  onnotice: () => {},
});

const daysAgo = (d: number, h = 9) => {
  const x = new Date();
  x.setUTCDate(x.getUTCDate() - d);
  x.setUTCHours(h, 0, 0, 0);
  return x;
};

async function main() {
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_SEED) {
    throw new Error("Refus : seed en production. Définir ALLOW_SEED=1 pour forcer.");
  }
  const pw = await hash("octopus");

  await sql.begin(async (tx) => {
    await tx.unsafe(`
      truncate scheduled_jobs, report_template_versions, report_templates, audit_log, attachments, work_order_labor, work_order_steps, work_order_subcontracts,
        stock_movements, work_requests, work_orders, preventive_plan_parts, preventive_plans,
        meter_readings, meters, equipment_moves, equipment_parts, contract_equipment, equipment,
        locations, technician_skills, certifications, technician_absences, technicians,
        sessions, user_sites, users, sites, equipment_families, failure_codes, task_list_steps, task_lists,
        dashboard_layouts, saved_filters, parts, part_stock, part_suppliers, suppliers, inventories, inventory_lines, stores, task_lists, task_list_steps, meters, meter_readings, preventive_plans, preventive_plan_parts, job_runs cascade;
      alter sequence work_order_seq restart with 1;
      alter sequence work_request_seq restart with 1;
    `);

    const roles = Object.fromEntries(
      (await tx<{ id: string; name: string }[]>`select id, name from roles`).map((r) => [r.name, r.id]),
    );

    const [site] = await tx`insert into sites (code, name, address) values ('PRINC', 'Usine principale', 'Zone industrielle') returning id`;
    const [site2] = await tx`insert into sites (code, name) values ('DEPOT', 'Dépôt logistique') returning id`;

    const users = [
      { login: "admin", name: "Administrateur", role: "admin", all: true },
      { login: "cmartin", name: "Claire Martin", role: "responsable", all: true },
      { login: "kbenali", name: "Karim Benali", role: "technicien", all: false },
      { login: "jroux", name: "Julie Roux", role: "technicien", all: false },
      { login: "lfaure", name: "Lucas Faure", role: "magasinier", all: false },
      { login: "pdurand", name: "Pauline Durand", role: "demandeur", all: false },
    ];
    const uid: Record<string, string> = {};
    for (const u of users) {
      const [r] = await tx`
        insert into users (login, full_name, email, password_hash, role_id, all_sites)
        values (${u.login}, ${u.name}, ${u.login + "@exemple.local"}, ${pw}, ${roles[u.role]}, ${u.all})
        returning id`;
      uid[u.login] = r.id;
      if (!u.all) await tx`insert into user_sites (user_id, site_id) values (${r.id}, ${site.id})`;
    }

    const tech: Record<string, string> = {};
    for (const [login, cost] of [["kbenali", 4800], ["jroux", 4500]] as const) {
      const [t] = await tx`
        insert into technicians (user_id, site_id, full_name, team, hourly_cost_cents)
        values (${uid[login]}, ${site.id}, ${users.find((u) => u.login === login)!.name}, 'Équipe jour', ${cost}) returning id`;
      tech[login] = t.id;
    }
    const [ext] = await tx`insert into technicians (site_id, full_name, team, hourly_cost_cents) values (${site.id}, 'Marc Lefèvre', 'Équipe nuit', 4800) returning id`;
    tech.mlefevre = ext.id;

    // Familles
    const fam: Record<string, string> = {};
    for (const [code, name] of [
      ["POMPE", "Pompes"], ["CONV", "Convoyeurs"], ["COMP", "Compresseurs"], ["MALAX", "Malaxeurs"],
      ["VENT", "Ventilation"], ["ELEC", "Électricité"], ["SECU", "Sécurité incendie"], ["BAT", "Bâtiment"],
    ]) {
      const [f] = await tx`insert into equipment_families (code, name) values (${code}, ${name}) returning id`;
      fam[code] = f.id;
    }

    // Emplacements
    const loc = async (code: string, name: string, kind: string, parent?: string, s = site.id) => {
      const [l] = await tx`insert into locations (site_id, parent_id, code, name, kind) values (${s}, ${parent ?? null}, ${code}, ${name}, ${kind}) returning id`;
      return l.id as string;
    };
    const batA = await loc("BAT-A", "Bâtiment A — Production", "building");
    const l1 = await loc("L1", "Ligne 1 — Conditionnement", "line", batA);
    const l2 = await loc("L2", "Ligne 2 — Mélange", "line", batA);
    const batB = await loc("BAT-B", "Bâtiment B — Utilités", "building");
    const chauf = await loc("LOC-TECH", "Local technique", "zone", batB);
    const quai = await loc("QUAI", "Quai d'expédition", "zone", batB);
    const dep = await loc("HALL", "Hall de stockage", "zone", undefined, site2.id);

    const eq: Record<string, string> = {};
    const equipments: [string, string, string, string, string, number, string?, string?][] = [
      ["MLX-002", "Malaxeur principal", "MALAX", l2, "Mixtech", 1, "MX-800", "MX8-2019-114"],
      ["PMP-012", "Pompe de relevage", "POMPE", l2, "Hydrafor", 2, "PR-40", "SN-48213-B"],
      ["PMP-013", "Pompe doseuse", "POMPE", l2, "Hydrafor", 2, "PD-12"],
      ["CNV-204", "Convoyeur à bande sortie mélangeur", "CONV", l2, "Transbelt", 2],
      ["CNV-101", "Convoyeur d'alimentation ligne 1", "CONV", l1, "Transbelt", 2],
      ["ENS-101", "Ensacheuse automatique", "CONV", l1, "Packline", 1, "EA-300"],
      ["FIL-101", "Filmeuse de palettes", "CONV", l1, "Packline", 3],
      ["CMP-001", "Compresseur d'air n°1", "COMP", chauf, "Airvis", 1, "AV-55", "AV55-77812"],
      ["CMP-002", "Compresseur d'air n°2 (secours)", "COMP", chauf, "Airvis", 2, "AV-55"],
      ["VNT-031", "Centrale de traitement d'air", "VENT", chauf, "Climaflux", 3],
      ["TGBT-01", "Tableau général basse tension", "ELEC", chauf, "Electrion", 1],
      ["EXT-B", "Extincteurs bâtiment B", "SECU", batB, undefined as unknown as string, 2],
      ["PRT-Q1", "Porte sectionnelle quai 1", "BAT", quai, "Portalis", 3],
      ["CHR-01", "Chariot élévateur électrique", "CONV", dep, "Liftor", 2, "LE-25"],
    ];
    for (const [code, name, f, location, manu, crit, model, serial] of equipments) {
      const s = location === dep ? site2.id : site.id;
      const [e] = await tx`
        insert into equipment (site_id, location_id, family_id, code, name, manufacturer, model, serial_number,
                               criticality, commissioned_on, purchase_value_cents, created_by)
        values (${s}, ${location}, ${fam[f]}, ${code}, ${name}, ${manu ?? null}, ${model ?? null}, ${serial ?? null},
                ${crit}, ${"2019-0" + (1 + (code.length % 9)) + "-15"}, ${(code.length * 1300 + 4000) * 100}, ${uid.admin})
        returning id`;
      eq[code] = e.id;
    }
    // Sous-équipement (arbre fonctionnel)
    const [moteur] = await tx`
      insert into equipment (site_id, location_id, parent_id, family_id, code, name, manufacturer, criticality)
      values (${site.id}, ${l2}, ${eq["MLX-002"]}, ${fam.ELEC}, 'MOT-MLX-002', 'Moteur du malaxeur 45 kW', 'Motorix', 1) returning id`;
    eq["MOT-MLX-002"] = moteur.id;
    await tx`update equipment set status = 'stopped' where id = ${eq["PMP-012"]}`;

    // Historique : BT clôturés (correctif et préventif) avec temps
    type Hist = [string, string, string, number, number, number, string, string?];
    const history: Hist[] = [
      ["MLX-002", "corrective", "Bruit anormal sur le réducteur", 62, 180, 120, "kbenali", "Roulement côté sortie usé, remplacé. Graissage effectué."],
      ["MLX-002", "corrective", "Arrêt d'urgence intempestif", 31, 60, 45, "jroux", "Contact du bouton d'arrêt oxydé, nettoyé et resserré."],
      ["MLX-002", "preventive", "Vidange du réducteur (semestrielle)", 20, 90, 0, "kbenali", "Huile remplacée, niveau OK, pas de limaille."],
      ["MLX-002", "corrective", "Fuite d'huile au joint d'arbre", 9, 150, 90, "kbenali", "Joint à lèvre remplacé."],
      ["CMP-001", "preventive", "Remplacement du filtre à air", 40, 30, 0, "jroux", "Filtre remplacé."],
      ["CMP-001", "corrective", "Pression insuffisante en sortie", 15, 120, 60, "mlefevre", "Clapet anti-retour bloqué, démonté et nettoyé."],
      ["ENS-101", "corrective", "Mauvaise soudure des sacs", 12, 75, 40, "jroux", "Résistance de soudure remplacée, réglage de la température."],
      ["CNV-204", "preventive", "Contrôle tension et alignement de la bande", 7, 45, 0, "kbenali", "Tension corrigée."],
      ["EXT-B", "regulatory", "Vérification annuelle des extincteurs", 25, 240, 0, "jroux", "12 extincteurs contrôlés, 1 remplacé."],
      ["TGBT-01", "regulatory", "Contrôle thermographique annuel", 45, 120, 0, "mlefevre", "Aucun point chaud détecté."],
    ];
    for (const [code, type, title, ago, mins, downtime, who, report] of history) {
      const start = daysAgo(ago, 8);
      const end = new Date(start.getTime() + mins * 60000);
      const cost = who === "jroux" ? 4500 : 4800;
      const [wo] = await tx`
        insert into work_orders (site_id, equipment_id, wo_type, title, priority, status, planned_start, planned_minutes,
          assigned_technician_id, started_at, finished_at, closed_at, closed_by, report, downtime_minutes,
          labor_cost_cents, created_by, created_at)
        values (${site.id}, ${eq[code]}, ${type}, ${title}, ${type === "corrective" ? 2 : 3}, 'closed', ${start}, ${mins},
          ${tech[who]}, ${start}, ${end}, ${end}, ${uid.cmartin}, ${report ?? null}, ${downtime || null},
          ${Math.round((mins / 60) * cost)}, ${uid.cmartin}, ${daysAgo(ago + 1)})
        returning id`;
      await tx`insert into work_order_labor (work_order_id, technician_id, kind, started_at, ended_at, minutes, hourly_cost_cents)
               values (${wo.id}, ${tech[who]}, 'work', ${start}, ${end}, ${mins}, ${cost})`;
    }

    // BT en cours
    const open: [string, string, string, number, string, string | null, number, number][] = [
      ["PMP-012", "corrective", "Fuite au joint de la pompe de relevage", 1, "in_progress", "kbenali", 0, 90],
      ["CNV-101", "preventive", "Graissage mensuel des paliers", 3, "planned", "jroux", -1, 45],
      ["VNT-031", "corrective", "Remplacement courroie du ventilateur", 2, "waiting_parts", "kbenali", 1, 120],
      ["CMP-002", "preventive", "Essai de démarrage du compresseur de secours", 3, "planned", null, -2, 30],
      ["PRT-Q1", "corrective", "Porte du quai 1 bloquée à mi-hauteur", 2, "draft", null, 0, 60],
      ["MLX-002", "preventive", "Contrôle de l'usure des pales du malaxeur", 3, "planned", "kbenali", 0, 360],
      ["ENS-101", "corrective", "Réglage du capteur de présence sac", 3, "draft", null, 1, 45],
      ["FIL-101", "corrective", "Remplacement du rouleau de pré-étirage", 2, "draft", null, 2, 90],
      ["PMP-013", "preventive", "Étalonnage de la pompe doseuse", 3, "draft", null, 5, 60],
      ["TGBT-01", "improvement", "Repérage et étiquetage des départs du TGBT", 4, "draft", null, 12, 240],
    ];
    for (const [code, type, title, prio, status, who, inDays, mins] of open) {
      const due = daysAgo(-inDays, 16);
      await tx`
        insert into work_orders (site_id, equipment_id, wo_type, title, priority, status, due_at, planned_start, planned_minutes,
          assigned_technician_id, started_at, created_by)
        values (${site.id}, ${eq[code]}, ${type}, ${title}, ${prio}, ${status}, ${due},
          ${status === "draft" ? null : daysAgo(-inDays, 8)}, ${mins}, ${who ? tech[who] : null},
          ${status === "in_progress" ? daysAgo(0, 7) : null}, ${uid.cmartin})`;
    }

    // Stock : magasins, articles, fournisseurs, stock initial et quelques mouvements
    const store: Record<string, string> = {};
    for (const [code, name, s] of [["MAG", "Magasin central", site.id], ["ATL", "Armoire atelier", site.id], ["DEP", "Magasin du dépôt", site2.id]] as const) {
      const [r] = await tx`insert into stores (site_id, code, name) values (${s}, ${code}, ${name}) returning id`;
      store[code] = r.id;
    }
    const [sup1] = await tx`insert into suppliers (name, contact_name, email, phone) values ('Rouleco Industrie', 'Service commercial', 'commandes@rouleco.example', '04 75 00 00 01') returning id`;
    const [sup2] = await tx`insert into suppliers (name, email) values ('ElecPro Distribution', 'agence@elecpro.example') returning id`;
    const part: Record<string, string> = {};
    // référence, désignation, unité, critique, coût (centimes), [magasin, quantité, seuil, réappro, emplacement][], fournisseur
    const parts: [string, string, string, boolean, number, [string, number, number, number, string][], string | null][] = [
      ["ROU-6205-2RS", "Roulement à billes 6205-2RS", "u", false, 840, [["MAG", 12, 4, 10, "A-01-02"], ["ATL", 2, 0, 0, "Tiroir 1"]], sup1.id],
      ["COUR-SPZ-1250", "Courroie trapézoïdale SPZ 1250", "u", true, 1890, [["MAG", 1, 2, 4, "B-03-01"]], sup1.id],
      ["JOINT-SPI-40", "Joint à lèvre 40 x 62 x 8", "u", false, 420, [["MAG", 6, 2, 6, "A-02-05"]], sup1.id],
      ["FILT-AIR-CMP", "Filtre à air de compresseur", "u", false, 3650, [["MAG", 3, 1, 2, "C-01-01"]], null],
      ["HUILE-ISO46", "Huile hydraulique ISO VG 46", "L", false, 520, [["MAG", 60, 20, 60, "Local huiles"], ["DEP", 20, 0, 0, "Rack 2"]], null],
      ["GRAISSE-EP2", "Graisse EP2, cartouche 400 g", "u", false, 690, [["ATL", 8, 3, 12, "Étagère haute"]], null],
      ["FUS-10A-GG", "Fusible 10 A gG 10 x 38", "u", false, 95, [["MAG", 40, 10, 50, "E-01-01"]], sup2.id],
      ["CONT-LC1D18", "Contacteur 18 A, bobine 24 V", "u", true, 6400, [["MAG", 0, 1, 2, "E-02-03"]], sup2.id],
      ["CAPT-IND-M18", "Détecteur inductif M18, PNP", "u", false, 4800, [["MAG", 4, 2, 4, "E-03-01"]], sup2.id],
      ["LED-T8-120", "Tube LED T8, 120 cm", "u", false, 1150, [["MAG", 18, 6, 20, "F-01-01"]], sup2.id],
    ];
    for (const [ref, name, unit, critical, cost, stocks, supplier] of parts) {
      const [r] = await tx`insert into parts (reference, name, unit, is_critical, avg_cost_cents) values (${ref}, ${name}, ${unit}, ${critical}, ${cost}) returning id`;
      part[ref] = r.id;
      for (const [st, q, min, reorder, bin] of stocks) {
        await tx`insert into part_stock (part_id, store_id, quantity, min_quantity, reorder_quantity, bin) values (${r.id}, ${store[st]}, ${q}, ${min}, ${reorder}, ${bin})`;
        if (q > 0) await tx`insert into stock_movements (part_id, store_id, kind, quantity, unit_cost_cents, comment, moved_by, moved_at)
                            values (${r.id}, ${store[st]}, 'in', ${q}, ${cost}, 'Stock initial', ${uid.admin}, ${daysAgo(60, 9)})`;
      }
      if (supplier) await tx`insert into part_suppliers (part_id, supplier_id, supplier_ref, price_cents, lead_time_days, is_preferred)
                             values (${r.id}, ${supplier}, ${"F-" + ref}, ${Math.round(cost * 1.05)}, 5, true)`;
    }
    // Nomenclature
    for (const [code, ref, q] of [["VNT-031", "COUR-SPZ-1250", 2], ["MLX-002", "ROU-6205-2RS", 4], ["PMP-012", "JOINT-SPI-40", 1], ["PMP-012", "ROU-6205-2RS", 2], ["CMP-001", "FILT-AIR-CMP", 1], ["CMP-001", "HUILE-ISO46", 8]] as const) {
      if (eq[code]) await tx`insert into equipment_parts (equipment_id, part_id, quantity) values (${eq[code]}, ${part[ref]}, ${q})`;
    }
    // Sortie de deux joints sur le BT en cours de la pompe (le stock seedé tient déjà compte de cette sortie : 8 - 2 = 6)
    const [woPump] = await tx`select id from work_orders where status = 'in_progress' and equipment_id = ${eq["PMP-012"] ?? null} limit 1`;
    if (woPump) {
      await tx`update part_stock set quantity = quantity + 2 where part_id = ${part["JOINT-SPI-40"]} and store_id = ${store.MAG}`;
      await tx`update stock_movements set quantity = quantity + 2 where part_id = ${part["JOINT-SPI-40"]} and kind = 'in'`;
      await tx`insert into stock_movements (part_id, store_id, kind, quantity, unit_cost_cents, work_order_id, moved_by, moved_at)
               values (${part["JOINT-SPI-40"]}, ${store.MAG}, 'out', -2, 420, ${woPump.id}, ${uid.kbenali}, ${daysAgo(0, 8)})`;
      await tx`update part_stock set quantity = quantity - 2 where part_id = ${part["JOINT-SPI-40"]} and store_id = ${store.MAG}`;
      await tx`update work_orders set parts_cost_cents = 840 where id = ${woPump.id}`;
    }

    // Préventif : gammes, compteurs, relevés et plans
    const paris = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
    const gamme = async (name: string, safety: string | null, steps: [string, number][]) => {
      const [g] = await tx`insert into task_lists (name, safety_notes) values (${name}, ${safety}) returning id`;
      let pos = 1;
      for (const [label, min] of steps) await tx`insert into task_list_steps (task_list_id, position, label, duration_minutes) values (${g.id}, ${pos++}, ${label}, ${min})`;
      return g.id as string;
    };
    const gGraissage = await gamme("Graissage des paliers de convoyeur", "Convoyeur consigné (cadenas personnel) avant toute intervention.", [
      ["Consigner le convoyeur", 5], ["Nettoyer les graisseurs", 10], ["Graisser les paliers (2 coups de pompe par palier)", 20], ["Vérifier l'absence de bruit et de chauffe au redémarrage", 10],
    ]);
    const gCompresseur = await gamme("Entretien compresseur 500 h", "Consigner l'alimentation électrique et purger le réseau d'air avant intervention.", [
      ["Consigner et purger", 10], ["Remplacer le filtre à air", 15], ["Contrôler le niveau d'huile, compléter si besoin", 10], ["Nettoyer le refroidisseur", 20], ["Contrôler la pression de service et les fuites", 15],
    ]);
    const gVidange = await gamme("Vidange de réducteur", "Laisser refroidir le réducteur : huile chaude.", [
      ["Vidanger l'huile usagée", 20], ["Contrôler la présence de limaille sur le bouchon magnétique", 5], ["Remplir avec l'huile préconisée", 20], ["Contrôler le niveau après 5 min de marche", 10],
    ]);
    const [mHeures] = await tx`insert into meters (equipment_id, name, unit, kind) values (${eq["CMP-001"]}, 'Heures de fonctionnement', 'h', 'counter') returning id`;
    for (const [d, v] of [[60, 11800], [30, 12010], [7, 12180], [0, 12230]] as const) {
      await tx`insert into meter_readings (meter_id, value, read_at, read_by) values (${mHeures.id}, ${v}, ${daysAgo(d, 7)}, ${uid.jroux})`;
    }
    const [mTemp] = await tx`insert into meters (equipment_id, name, unit, kind, max_threshold) values (${eq["PMP-012"]}, 'Température du palier', '°C', 'measure', 80) returning id`;
    for (const [d, v] of [[21, 61], [14, 64], [7, 66], [1, 71]] as const) {
      await tx`insert into meter_readings (meter_id, value, read_at, read_by) values (${mTemp.id}, ${v}, ${daysAgo(d, 7)}, ${uid.kbenali})`;
    }
    const plan = async (cols: Record<string, unknown>) => {
      const [p] = await tx`insert into preventive_plans ${tx(cols as Record<string, string>)} returning id`;
      return p.id as string;
    };
    // 1. Mensuel, en retard : le BT ouvert « Graissage mensuel des paliers » (échéance hier) lui est rattaché.
    const [woGraissage] = await tx`select id, due_at from work_orders where title = 'Graissage mensuel des paliers' and status not in ('closed','cancelled') limit 1`;
    const graissageDue = paris(woGraissage.due_at);
    const pGraissage = await plan({ name: "Graissage mensuel des paliers", equipment_id: eq["CNV-101"], task_list_id: gGraissage, trigger_kind: "calendar",
      interval_value: 1, interval_unit: "month", anchor_on: graissageDue, lead_days: 7, estimated_minutes: 45, default_technician_id: tech.jroux, created_by: uid.cmartin });
    await tx`update preventive_plans set next_due_at = ((${graissageDue}::date + interval '1 month')::date + time '18:00') at time zone 'Europe/Paris' where id = ${pGraissage}`;
    await tx`update work_orders set preventive_plan_id = ${pGraissage} where id = ${woGraissage.id}`;
    // Les opérations de la gamme, à cocher sur le bon (la première est déjà faite).
    await tx`insert into work_order_steps (work_order_id, position, label, duration_minutes, done)
             select ${woGraissage.id}, position, label, duration_minutes, position = 1 from task_list_steps where task_list_id = ${gGraissage} order by position`;
    // 2. Compteur : toutes les 500 h (dernier entretien à 11 800 h, compteur à 12 230 h).
    await plan({ name: "Entretien compresseur 500 h", equipment_id: eq["CMP-001"], task_list_id: gCompresseur, trigger_kind: "counter", meter_id: mHeures.id,
      counter_step: 500, last_counter_value: 11800, estimated_minutes: 70, default_technician_id: tech.jroux, priority: 2, created_by: uid.cmartin });
    // 3. Mesure : température du palier au-delà de 80 °C.
    await plan({ name: "Surveillance de la température du palier", equipment_id: eq["PMP-012"], trigger_kind: "measure", meter_id: mTemp.id,
      estimated_minutes: 60, priority: 2, instructions: "Contrôler le graissage et l'alignement, mesurer les vibrations.", created_by: uid.cmartin });
    // 4. Semestriel recalculé à la clôture : la dernière vidange (BT clôturé il y a 20 jours) lui est rattachée.
    const [woVidange] = await tx`select id, closed_at from work_orders where title = 'Vidange du réducteur (semestrielle)' limit 1`;
    const vidangeDone = paris(woVidange.closed_at);
    const pVidange = await plan({ name: "Vidange semestrielle du réducteur", equipment_id: eq["MLX-002"], task_list_id: gVidange, trigger_kind: "calendar",
      interval_value: 6, interval_unit: "month", reschedule_from: "completion", lead_days: 14, estimated_minutes: 55, default_technician_id: tech.kbenali, created_by: uid.cmartin });
    await tx`update preventive_plans set anchor_on = (${vidangeDone}::date + interval '6 months')::date,
             next_due_at = ((${vidangeDone}::date + interval '6 months')::date + time '18:00') at time zone 'Europe/Paris', last_done_at = ${woVidange.closed_at}
             where id = ${pVidange}`;
    await tx`update work_orders set preventive_plan_id = ${pVidange} where id = ${woVidange.id}`;
    await tx`insert into preventive_plan_parts (plan_id, part_id, quantity) values (${pVidange}, ${part["HUILE-ISO46"]}, 12)`;
    // 5. Réglementaire annuel, à venir.
    const pElec = await plan({ name: "Vérification électrique annuelle", equipment_id: eq["CMP-002"], trigger_kind: "calendar", wo_type: "regulatory",
      interval_value: 1, interval_unit: "year", anchor_on: paris(daysAgo(-45, 8)), lead_days: 30, estimated_minutes: 120, priority: 2,
      instructions: "Intervention du bureau de contrôle : accompagner le vérificateur et récupérer le rapport.", created_by: uid.cmartin });
    await tx`update preventive_plans set next_due_at = ((anchor_on) + time '18:00') at time zone 'Europe/Paris' where id = ${pElec}`;

    // Absences (pour le planning)
    const day = (n: number) => daysAgo(-n, 12).toISOString().slice(0, 10);
    for (const [who, from, to, reason] of [
      ["jroux", 1, 2, "Formation habilitation électrique"],
      ["mlefevre", 3, 7, "Congés"],
    ] as const) {
      await tx`insert into technician_absences (technician_id, starts_on, ends_on, reason) values (${tech[who]}, ${day(from)}, ${day(to)}, ${reason})`;
    }

    // Demandes d'intervention
    const reqs: [string, string, number, string, string?][] = [
      ["FIL-101", "Le film se déchire à chaque palette depuis ce matin.", 2, "new"],
      ["CNV-204", "Bruit de frottement côté moteur, la bande semble décentrée.", 3, "new"],
      ["CHR-01", "La batterie du chariot ne tient plus la charge une demi-journée.", 3, "new"],
      ["ENS-101", "Capteur de présence sac à nettoyer, fausses détections.", 4, "info_requested", "Pouvez-vous préciser à quelle cadence le défaut apparaît ?"],
      ["PRT-Q1", "Porte bloquée à mi-hauteur, impossible de charger le camion.", 1, "new"],
      ["CMP-001", "Purge automatique qui fuit en continu.", 3, "rejected", "Déjà traité dans le BT du compresseur la semaine dernière."],
    ];
    for (const [code, desc, urg, status, comment] of reqs) {
      await tx`
        insert into work_requests (site_id, equipment_id, requested_by, description, urgency, status, review_comment, reviewed_by, reviewed_at, created_at)
        values (${code === "CHR-01" ? site2.id : site.id}, ${eq[code]}, ${uid.pdurand}, ${desc}, ${urg}, ${status},
          ${comment ?? null}, ${comment ? uid.cmartin : null}, ${comment ? daysAgo(0, 7) : null}, ${daysAgo(urg % 3, 6 + urg)})`;
    }
  });
  console.log("Données de démonstration chargées. Comptes : admin, cmartin, kbenali, jroux, lfaure, pdurand — mot de passe « octopus ».");
  await sql.end();
}

main().catch(async (e) => {
  console.error(e);
  await sql.end();
  process.exit(1);
});
