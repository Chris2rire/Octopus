import ExcelJS from "exceljs";
import { getUser } from "@/lib/auth";
import { importAllowed } from "@/lib/import/rights";
import { columnsFor, type ImportKind } from "@/lib/import/columns";

export const dynamic = "force-dynamic";

const examples: Record<ImportKind, Record<string, string | number | Date>[]> = {
  equipements: [
    { code: "CMP-001", name: "Compresseur d'air n°1", site: "PRINC", location: "Bâtiment B > Local technique", family: "Compresseurs", criticality: 1, status: "En service", manufacturer: "Atlas", model: "GA 55", serial: "AV55-77812", commissioned: new Date(Date.UTC(2019, 2, 15)), value: 18500, notes: "Contrat d'entretien annuel" },
    { code: "MOT-CMP-001", name: "Moteur du compresseur n°1", site: "PRINC", location: "Bâtiment B > Local technique", family: "Moteurs électriques", parent: "CMP-001", criticality: 1, status: "En service", manufacturer: "Leroy", model: "45 kW" },
    { code: "PMP-012", name: "Pompe de relevage", site: "PRINC", location: "Bâtiment A > Ligne 2", family: "Pompes", criticality: 2, status: "À l'arrêt" },
  ],
  historique: [
    { ref: "OT-2024-0153", equipment: "CMP-001", type: "Correctif", title: "Fuite d'huile au joint d'arbre", start: new Date(Date.UTC(2024, 1, 12, 9, 15)), technician: "Karim Benali (1,5 h) ; Julie Roux (1 h)", hours: 2.5, partsCost: 85, downtime: 120, priority: 2, report: "Joint à lèvre remplacé, niveau d'huile complété." },
    { ref: "OT-2024-0201", equipment: "CMP-001", type: "Préventif", title: "Vidange et remplacement des filtres", start: new Date(Date.UTC(2024, 2, 4)), technician: "Julie Roux", hours: 1.5, partsCost: 140, report: "RAS." },
    { ref: "OT-2024-0230", equipment: "PMP-012", type: "Réglementaire", title: "Contrôle électrique annuel", start: new Date(Date.UTC(2024, 3, 2)), end: new Date(Date.UTC(2024, 3, 2)), subcontractCost: 320, report: "Rapport du bureau de contrôle sans réserve." },
  ],
  plans: [
    { ref: "IP-12", equipment: "CMP-001", name: "Vidange et filtres du compresseur", type: "Préventif", period: "6 mois", next: new Date(Date.UTC(2027, 2, 15)), lead: 7, hours: 1.5, instructions: "Vidanger l'huile\nRemplacer le filtre à huile et le filtre à air\nContrôler les courroies" },
    { ref: "IP-45", equipment: "CMP-001", name: "Contrôle de la soupape de sécurité", type: "Réglementaire", period: "1 an", next: new Date(Date.UTC(2027, 0, 11)), lead: 30, instructions: "Par l'organisme agréé. Joindre le rapport au bon." },
    { ref: "IP-76", equipment: "PMP-012", name: "Graissage des paliers", period: "Mensuel", next: new Date(Date.UTC(2027, 0, 4)), technician: "Karim Benali", hours: 0.5 },
  ],
  pieces: [
    { reference: "ROU-6205-2RS", name: "Roulement à billes 6205-2RS", family: "Roulements", unit: "u", stocked: "X", store: "MAG", bin: "A-01-02", quantity: 12, min: 4, reorder: 10, cost: 8.4 },
    { reference: "COUR-SPZ-1250", name: "Courroie trapézoïdale SPZ 1250", family: "Transmission", unit: "u", stocked: "X", critical: "X", store: "MAG", bin: "B-03-01", quantity: 1, min: 2, reorder: 4, cost: 18.9 },
    { reference: "HUILE-ISO46", name: "Huile hydraulique ISO VG 46", family: "Lubrifiants", unit: "L", stocked: "X", store: "MAG", bin: "Local huiles", quantity: 60, min: 20, reorder: 60, cost: 5.2 },
  ],
};

const dateKeys = new Set(["commissioned", "start", "end", "next", "last"]);
const moneyKeys = new Set(["value", "laborCost", "partsCost", "subcontractCost", "cost"]);

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Connexion requise", { status: 401 });
  const t = new URL(req.url).searchParams.get("type");
  const kind: ImportKind = t === "historique" || t === "pieces" || t === "plans" ? t : "equipements";
  if (!importAllowed(user, kind)) return new Response("Accès réservé", { status: 403 });

  const cols = columnsFor(kind);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Octopus";

  const fill = (ws: ExcelJS.Worksheet, rows: Record<string, string | number | Date>[]) => {
    ws.columns = cols.map((c) => ({ header: c.required ? `${c.header}*` : c.header, key: c.key, width: c.width ?? 16 }));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FF141A22" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7EEFC" } };
    head.alignment = { vertical: "middle", wrapText: true };
    head.height = 30;
    ws.views = [{ state: "frozen", ySplit: 1 }];
    cols.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      if (dateKeys.has(c.key)) col.numFmt = c.key === "commissioned" ? "dd/mm/yyyy" : "dd/mm/yyyy hh:mm";
      if (moneyKeys.has(c.key)) col.numFmt = "#,##0.00";
      ws.getCell(1, i + 1).note = c.help;
    });
    for (const r of rows) ws.addRow(r);
    // Listes déroulantes sur les colonnes à valeurs fixes (5 000 lignes)
    cols.forEach((c, i) => {
      if (!c.list) return;
      const letter = ws.getColumn(i + 1).letter;
      for (let r = 2; r <= 5000; r++) {
        ws.getCell(`${letter}${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`"${c.list.join(",")}"`],
          showErrorMessage: true,
          errorStyle: "warning",
          errorTitle: "Valeur inattendue",
          error: `Valeurs possibles : ${c.list.join(", ")}`,
        };
      }
    });
  };

  // 1re feuille : à remplir (vide). 2e : exemple. 3e : mode d'emploi.
  fill(wb.addWorksheet(kind === "equipements" ? "Équipements" : kind === "pieces" ? "Pièces" : kind === "plans" ? "Plans" : "Historique"), []);
  fill(wb.addWorksheet("Exemple"), examples[kind]);

  const help = wb.addWorksheet("Mode d'emploi");
  help.columns = [{ width: 26 }, { width: 13 }, { width: 100 }];
  const intro =
    kind === "plans"
      ? [
          "Import des plans préventifs dans Octopus",
          "1. Importez d'abord les équipements. 2. Remplissez la première feuille (« Plans »), une ligne par plan (déclenchement au calendrier).",
          "3. Dans Octopus : Préventif > Importer, déposez ce fichier, cliquez sur « Vérifier » puis sur « Importer ».",
          "Avec un « Ancien n° », un plan déjà importé est mis à jour au lieu d'être recréé. Les plans actifs dont l'échéance est passée créent leur bon de travail dès l'import : mettez-les « Suspendu » si vous préférez les activer plus tard.",
        ]
      : kind === "pieces"
      ? [
          "Import des pièces et de leur stock dans Octopus",
          "1. Créez d'abord vos magasins dans Octopus (Pièces > Magasins). 2. Remplissez la première feuille (« Pièces »), une ligne par pièce.",
          "3. Dans Octopus : Pièces > Importer, déposez ce fichier, cliquez sur « Vérifier » puis sur « Importer ».",
          "Une référence déjà présente met à jour la fiche (les cases vides ne changent rien). La quantité en stock est tracée dans le journal des mouvements : entrée pour une nouvelle pièce, correction de l'écart pour une pièce existante.",
        ]
      : kind === "equipements"
      ? [
          "Import des équipements dans Octopus",
          "1. Remplissez la première feuille (« Équipements »), une ligne par équipement. La feuille « Exemple » montre trois lignes types.",
          "2. Dans Octopus : Équipements > Importer, déposez ce fichier, cliquez sur « Vérifier » puis sur « Importer ».",
          "Un code déjà présent sur le site met à jour la fiche existante (les cases vides ne changent rien). Les familles et les emplacements manquants sont créés.",
        ]
      : [
          "Import de l'historique des bons de travail dans Octopus",
          "1. Importez d'abord les équipements. 2. Remplissez la première feuille (« Historique »), une ligne par intervention passée.",
          "3. Dans Octopus : Bons de travail > Importer l'historique, déposez ce fichier, cliquez sur « Vérifier » puis sur « Importer ».",
          "Les bons « Clos » (statut par défaut) rejoignent l'historique et les indicateurs des équipements ; les autres (À faire, En cours…) sont créés ouverts. Avec un « Ancien n° », un même bon n'est jamais importé deux fois.",
        ];
  intro.forEach((t, i) => {
    const r = help.addRow([t]);
    if (i === 0) r.font = { bold: true, size: 14 };
    help.mergeCells(r.number, 1, r.number, 3);
  });
  help.addRow([]);
  const h = help.addRow(["Colonne", "Obligatoire", "Contenu attendu"]);
  h.font = { bold: true };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7EEFC" } };
  for (const c of cols) {
    const r = help.addRow([c.header, c.required ? "oui" : "", c.help]);
    r.alignment = { wrapText: true, vertical: "top" };
  }
  help.addRow([]);
  help.addRow(["Formats acceptés : dates 15/03/2024 ou 15/03/2024 08:30 (ou cellules date d'Excel) ; nombres 1 234,50 ou 1234.5. Les noms de colonnes peuvent varier légèrement (accents, majuscules)."]);
  help.mergeCells(help.lastRow!.number, 1, help.lastRow!.number, 3);

  const buf = await wb.xlsx.writeBuffer();
  const name = `Octopus - modele import ${kind === "pieces" ? "pieces" : kind}.xlsx`;
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
