// Colonnes des fichiers d'import. Les en-têtes sont reconnus sans tenir compte des majuscules, des accents,
// des astérisques ni des espaces ; plusieurs variantes sont acceptées pour chaque colonne (alias).

export type ImportKind = "equipements" | "historique" | "pieces" | "plans";

export type ColumnDef = {
  key: string;
  header: string; // en-tête écrit dans le modèle
  required?: boolean;
  help: string;
  aliases?: string[];
  width?: number;
  list?: string[]; // valeurs proposées (liste déroulante du modèle)
};

export const equipmentColumns: ColumnDef[] = [
  { key: "code", header: "Code", required: true, width: 14, help: "Identifiant unique de l'équipement sur son site. Ex. : PMP-012. Si le code existe déjà, la fiche est mise à jour.", aliases: ["code equipement", "repere", "reference", "ref", "matricule"] },
  { key: "name", header: "Nom", required: true, width: 36, help: "Désignation de l'équipement. Ex. : Pompe de relevage.", aliases: ["designation", "libelle", "nom equipement", "description"] },
  { key: "site", header: "Site", width: 18, help: "Code ou nom du site. Peut rester vide s'il n'y a qu'un site. Le site doit exister (Paramétrage > Sites).", aliases: ["usine", "etablissement"] },
  { key: "location", header: "Emplacement", width: 38, help: "Chemin dans l'arborescence, niveaux séparés par « > ». Ex. : Bâtiment A > Ligne 2. Les niveaux manquants sont créés.", aliases: ["localisation", "lieu", "zone", "atelier"] },
  { key: "family", header: "Famille", width: 18, help: "Code ou nom de la famille. Ex. : Pompes. Créée si elle n'existe pas.", aliases: ["categorie", "type equipement", "classe"] },
  { key: "parent", header: "Équipement parent", width: 16, help: "Code de l'équipement dont celui-ci est un sous-ensemble (même site). Ex. : le malaxeur pour son moteur.", aliases: ["parent", "code parent", "ensemble"] },
  { key: "criticality", header: "Criticité", width: 10, help: "1 = critique, 2 = importante, 3 = moyenne, 4 = faible. Par défaut : 2.", list: ["1", "2", "3", "4"], aliases: ["criticite", "importance"] },
  { key: "status", header: "État", width: 12, help: "En service, À l'arrêt ou Réformé. Par défaut : En service.", list: ["En service", "À l'arrêt", "Réformé"], aliases: ["etat", "statut"] },
  { key: "manufacturer", header: "Fabricant", width: 18, help: "Marque ou constructeur.", aliases: ["marque", "constructeur"] },
  { key: "model", header: "Modèle", width: 16, help: "Référence du modèle.", aliases: ["modele", "type"] },
  { key: "serial", header: "N° de série", width: 18, help: "Numéro de série.", aliases: ["numero de serie", "n serie", "no serie", "serie", "sn"] },
  { key: "commissioned", header: "Mise en service", width: 15, help: "Date de mise en service : 15/03/2021 ou date Excel.", aliases: ["date de mise en service", "date mise en service", "mes"] },
  { key: "value", header: "Valeur d'achat (€)", width: 16, help: "Montant en euros. Ex. : 12400,00", aliases: ["valeur d achat", "valeur", "prix d achat", "prix", "cout d achat"] },
  { key: "notes", header: "Notes", width: 40, help: "Remarques libres.", aliases: ["commentaire", "commentaires", "observations", "remarques"] },
];

export const historyColumns: ColumnDef[] = [
  { key: "ref", header: "Ancien n°", width: 14, help: "Numéro du bon dans l'ancien système. Fortement conseillé : un bon déjà importé avec ce numéro est ignoré (pas de doublon si vous réimportez).", aliases: ["ancien numero", "numero", "n bt", "n bon", "no bt", "bt", "ot", "n ot", "reference"] },
  { key: "equipment", header: "Code équipement", required: true, width: 16, help: "Code de l'équipement concerné. Il doit exister dans Octopus (importez d'abord les équipements).", aliases: ["equipement", "code", "repere"] },
  { key: "site", header: "Site", width: 18, help: "Code ou nom du site. Utile seulement si le même code d'équipement existe sur plusieurs sites.", aliases: ["usine"] },
  { key: "type", header: "Type", required: true, width: 14, help: "Correctif, Préventif, Réglementaire ou Amélioration.", list: ["Correctif", "Préventif", "Réglementaire", "Amélioration"], aliases: ["type d intervention", "nature"] },
  { key: "title", header: "Intitulé", required: true, width: 40, help: "Résumé de l'intervention. Ex. : Remplacement du roulement côté moteur.", aliases: ["libelle", "objet", "travaux", "designation"] },
  { key: "start", header: "Date de début", required: true, width: 16, help: "Date (et heure si connue) du début : 15/03/2024 ou 15/03/2024 08:30.", aliases: ["date", "debut", "date debut", "date intervention", "date d intervention"] },
  { key: "end", header: "Date de fin", width: 16, help: "Date de fin. Par défaut : la date de début (plus le temps passé).", aliases: ["fin", "date fin", "date de cloture", "cloture"] },
  { key: "technician", header: "Intervenant", width: 20, help: "Nom de l'intervenant. Plusieurs : « DUPONT Jean (2 h) ; MARTIN Paul (1,5 h) ». S'il n'existe pas, une fiche « ancien intervenant » est créée (désactivée).", aliases: ["technicien", "intervenants", "realise par", "executant"] },
  { key: "hours", header: "Temps passé (h)", width: 14, help: "Heures de main-d'œuvre. Ex. : 1,5 pour 1 h 30.", aliases: ["temps passe", "temps", "duree", "heures", "duree h", "temps h"] },
  { key: "laborCost", header: "Coût main-d'œuvre (€)", width: 18, help: "Si vide, calculé avec le coût horaire de l'intervenant.", aliases: ["cout main d oeuvre", "cout mo", "main d oeuvre"] },
  { key: "partsCost", header: "Coût pièces (€)", width: 14, help: "Montant des pièces consommées.", aliases: ["cout pieces", "pieces", "cout des pieces"] },
  { key: "subcontractCost", header: "Coût sous-traitance (€)", width: 18, help: "Montant facturé par un prestataire.", aliases: ["cout sous traitance", "sous traitance", "prestataire"] },
  { key: "downtime", header: "Arrêt de production (min)", width: 18, help: "Durée de l'arrêt de production causé, en minutes.", aliases: ["arret de production", "arret", "duree d arret", "temps d arret"] },
  { key: "priority", header: "Priorité", width: 10, help: "1 = urgente … 4 = basse. Par défaut : 3.", list: ["1", "2", "3", "4"], aliases: ["priorite", "urgence"] },
  { key: "report", header: "Compte rendu", width: 50, help: "Ce qui a été constaté et fait.", aliases: ["compte-rendu", "rapport", "commentaire", "observations", "travaux realises"] },
  { key: "description", header: "Description", width: 50, help: "La demande ou les consignes de départ (ce qui était à faire).", aliases: ["demande", "travaux demandes", "consignes", "description de la demande"] },
  { key: "status", header: "Statut", width: 14, help: "Clos (par défaut), À faire, En cours, Attente de pièces ou Annulé. Un bon non clos est créé ouvert, avec la date de début comme échéance.", list: ["Clos", "À faire", "En cours", "Attente de pièces", "Annulé"], aliases: ["etat", "statut du bt", "etat du bt"] },
];

export const partColumns: ColumnDef[] = [
  { key: "reference", header: "Référence", required: true, width: 16, help: "Code unique de la pièce. Ex. : AQU001. Si la référence existe déjà, la fiche est mise à jour.", aliases: ["code piece", "code", "ref", "code article", "reference piece", "article"] },
  { key: "name", header: "Désignation", required: true, width: 36, help: "Nom de la pièce. Ex. : Courroie crantée AQ1.", aliases: ["libelle", "nom", "description", "designation piece"] },
  { key: "family", header: "Famille", width: 18, help: "Regroupement libre : machine, ligne ou type de pièce. Ex. : PALETTISEUR, Roulements.", aliases: ["categorie", "groupe", "famille piece"] },
  { key: "unit", header: "Unité", width: 10, help: "u (unité), m, L, kg, rouleau, lot, boîte, paire… « UNITE » ou vide = u.", aliases: ["unite", "unite de stock", "u"] },
  { key: "stocked", header: "Gérée en stock", width: 12, help: "X, Oui ou vide. Une pièce non gérée en stock peut être référencée sans quantité. Par défaut (colonne absente) : oui.", list: ["X", "Non"], aliases: ["geree en stock", "stockee", "stock gere", "gere en stock"] },
  { key: "critical", header: "Critique", width: 10, help: "X ou Oui si son absence arrête une machine.", list: ["X"], aliases: ["piece critique", "critique"] },
  { key: "store", header: "Magasin", width: 14, help: "Code ou nom du magasin. Peut rester vide s'il n'y a qu'un magasin actif. Le magasin doit exister (Pièces > Magasins).", aliases: ["code magasin", "depot"] },
  { key: "bin", header: "Emplacement", width: 16, help: "Rangement dans le magasin : allée, étagère, tiroir.", aliases: ["emplacement de rangement", "casier", "rangement", "adresse"] },
  { key: "quantity", header: "Quantité en stock", width: 12, help: "Stock physique actuel. Ex. : 12. Sur une pièce existante, l'écart est enregistré comme une correction de stock.", aliases: ["quantite reelle", "quantite", "stock", "qte", "stock reel", "quantite physique"] },
  { key: "min", header: "Seuil minimum", width: 12, help: "Alerte quand le stock descend à ce niveau. Ex. : 2.", aliases: ["seuil de reapprovisionnement", "seuil", "stock mini", "stock minimum", "minimum", "seuil mini", "point de commande"] },
  { key: "reorder", header: "Quantité à commander", width: 12, help: "Quantité habituelle de réapprovisionnement.", aliases: ["quantite a commander", "quantite de commande", "qte commande", "lot de commande"] },
  { key: "cost", header: "Prix unitaire (€)", width: 12, help: "Prix moyen unitaire HT (PUMP). Sert à valoriser le stock.", aliases: ["pump", "cmup", "prix unitaire", "prix moyen", "cout unitaire", "prix", "pu"] },
  { key: "barcode", header: "Code-barres", width: 16, help: "Facultatif.", aliases: ["code barre", "ean", "gencod"] },
];

export const planColumns: ColumnDef[] = [
  { key: "ref", header: "Ancien n°", width: 10, help: "Numéro de la fiche dans l'ancien logiciel. Fortement conseillé : un plan déjà importé avec ce numéro est mis à jour au lieu d'être recréé.", aliases: ["n fiche", "numero", "n ip", "ip", "reference", "n plan"] },
  { key: "equipment", header: "Code équipement", required: true, width: 14, help: "Code de l'équipement. Il doit exister dans Octopus (importez d'abord les équipements).", aliases: ["equipement", "code", "repere"] },
  { key: "name", header: "Intitulé", required: true, width: 40, help: "Nom du plan, repris comme intitulé des bons de travail. Ex. : Graissage mensuel des paliers.", aliases: ["titre", "titre ip", "libelle", "nom du plan", "plan"] },
  { key: "type", header: "Type", width: 14, help: "Préventif ou Réglementaire (contrôle obligatoire, visite périodique d'un organisme). Par défaut : Préventif.", list: ["Préventif", "Réglementaire"], aliases: ["type de travail", "nature"] },
  { key: "period", header: "Périodicité", required: true, width: 14, help: "Ex. : 6 mois, 2 semaines, 1 an, Mensuel, Annuel, Trimestre, Quinzaine, Hebdomadaire.", aliases: ["frequence", "declencheur", "periode", "intervalle"] },
  { key: "next", header: "Prochaine échéance", required: true, width: 14, help: "Date de la prochaine intervention : 15/03/2027. Les suivantes en découlent.", aliases: ["prochaine date", "echeance", "date prochaine", "prochaine"] },
  { key: "last", header: "Dernière réalisation", width: 14, help: "Date de la dernière intervention (information).", aliases: ["derniere date", "dernier bt", "date dernier bt", "derniere intervention"] },
  { key: "lead", header: "Créer le BT (jours avant)", width: 12, help: "Nombre de jours d'avance pour créer le bon de travail. Par défaut : 0 (le jour de l'échéance).", aliases: ["jours avant", "anticipation", "delai"] },
  { key: "reschedule", header: "Recalcul depuis", width: 16, help: "« Date prévue » (rythme fixe, par défaut) ou « Date de réalisation » (l'intervalle repart de la clôture).", list: ["Date prévue", "Date de réalisation"], aliases: ["recalcul", "mode de recalcul"] },
  { key: "hours", header: "Durée (h)", width: 10, help: "Durée estimée en heures. Ex. : 1,5.", aliases: ["duree", "temps", "temps prevu", "duree estimee"] },
  { key: "technician", header: "Intervenant", width: 18, help: "Nom de l'intervenant par défaut (doit exister dans Octopus). Facultatif.", aliases: ["technicien", "intervenant par defaut"] },
  { key: "status", header: "État", width: 10, help: "Actif (les BT seront créés automatiquement) ou Suspendu. Par défaut : Actif.", list: ["Actif", "Suspendu"], aliases: ["etat", "statut", "actif"] },
  { key: "instructions", header: "Consignes", width: 60, help: "Ce que l'intervenant doit faire : recopié dans chaque bon de travail.", aliases: ["commentaires", "commentaire", "description", "travaux", "consignes"] },
];

export const columnsFor = (k: ImportKind) =>
  k === "equipements" ? equipmentColumns : k === "pieces" ? partColumns : k === "plans" ? planColumns : historyColumns;

/** « Équipement parent* » → « equipement parent » */
export const normalizeHeader = (h: string) =>
  h
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[*°'’_.\-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function headerMap(kind: ImportKind, headers: string[]) {
  const cols = columnsFor(kind);
  const map = new Map<number, string>();
  const found = new Set<string>();
  headers.forEach((h, i) => {
    const n = normalizeHeader(String(h ?? ""));
    if (!n) return;
    const col = cols.find((c) => normalizeHeader(c.header) === n) ?? cols.find((c) => c.aliases?.some((a) => normalizeHeader(a) === n));
    if (col && !found.has(col.key)) {
      map.set(i, col.key);
      found.add(col.key);
    }
  });
  const missing = cols.filter((c) => c.required && !found.has(c.key)).map((c) => c.header);
  const ignored = headers.filter((h, i) => String(h ?? "").trim() && !map.has(i)).map(String);
  return { map, missing, ignored };
}
