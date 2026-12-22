import type { HelpTopic } from "./types";

/*
 * Aide en ligne d'Octopus. Une rubrique par sujet : le guide général (comprendre le programme),
 * le paramétrage (mise en route, administration) et une rubrique par écran, ouverte par le bouton « ? ».
 * Pour ajouter un écran : une rubrique avec ses « routes », rien d'autre.
 */
export const TOPICS: HelpTopic[] = [
  /* ======================================================================
   * GUIDE GÉNÉRAL
   * ==================================================================== */
  {
    id: "bienvenue",
    title: "Comprendre Octopus",
    kind: "guide",
    summary: "À quoi sert Octopus, comment il est organisé et le vocabulaire de base.",
    sections: [
      {
        title: "À quoi sert Octopus",
        blocks: [
          { p: "Octopus est le logiciel de gestion de la maintenance (GMAO) de l'usine. Il garde la mémoire de tout ce que fait le service maintenance : ce qui tombe en panne, ce qui a été réparé, par qui, en combien de temps, avec quelles pièces et pour quel coût." },
          { p: "Il sert aussi à organiser le travail : recevoir les signalements de la production, préparer et répartir les interventions, ne pas oublier l'entretien préventif et les contrôles obligatoires, et suivre le stock de pièces détachées." },
        ],
      },
      {
        title: "Les grandes briques",
        blocks: [
          { defs: [
            ["Équipements", "Le patrimoine : machines, installations et leurs sous-ensembles, rangés en arborescence. Tout le reste s'y rattache."],
            ["Demandes", "Les signalements (« la filmeuse fait un bruit anormal »). N'importe quel salarié autorisé peut en faire une ; la maintenance l'accepte, la refuse ou la transforme en bon de travail."],
            ["Bons de travail (BT)", "Le travail à faire et ce qui a été fait : description, intervenant, temps passés, pièces consommées, compte rendu. Un BT clôturé rejoint l'historique de l'équipement."],
            ["Planning", "La répartition des BT entre les intervenants, jour par jour, en tenant compte des absences."],
            ["Préventif", "Les plans d'entretien (« graissage tous les mois », « vidange toutes les 500 h ») : Octopus crée tout seul le BT à l'échéance."],
            ["Pièces", "Le stock de pièces détachées, avec emplacement de rangement et seuils d'alerte. Consommer une pièce sur un BT la sort du stock."],
          ] },
        ],
      },
      {
        title: "Le parcours d'une intervention",
        blocks: [
          { steps: [
            "Quelqu'un signale un problème : c'est une demande (ou la maintenance crée directement un BT).",
            "Le responsable maintenance examine la demande et la transforme en bon de travail.",
            "Le BT est planifié : un intervenant, un jour, une heure (écran Planning).",
            "L'intervenant démarre le chronomètre, travaille, consomme des pièces, coche les opérations.",
            "Il passe le BT à « Terminé » et rédige le compte rendu.",
            "Le BT est clôturé : les coûts sont figés et l'intervention rejoint l'historique de l'équipement et les indicateurs.",
          ] },
          { tip: "Pour l'entretien préventif, les deux premières étapes n'existent pas : Octopus crée lui-même le BT à l'échéance du plan." },
        ],
      },
      {
        title: "Se repérer à l'écran",
        blocks: [
          { list: [
            "Le menu de gauche regroupe les écrans par thème. Vous ne voyez que ceux auxquels votre profil donne accès.",
            "La barre de recherche, en haut, trouve un équipement, un BT ou une demande par son numéro, son code ou un mot de son intitulé.",
            "Le bouton « Nouvelle demande » est toujours disponible pour signaler un problème.",
            "Le bouton « ? » en haut à droite ouvre l'aide de l'écran affiché. La touche F1 fait la même chose.",
            "Le rond avec vos initiales donne accès à votre compte (mot de passe) et à la déconnexion.",
          ] },
        ],
      },
      {
        title: "Trier et filtrer les tableaux",
        blocks: [
          { list: [
            "Cliquez sur le titre d'une colonne pour trier : une fois croissant, une deuxième fois décroissant, une troisième fois pour revenir à l'ordre d'origine. La flèche indique la colonne et le sens du tri.",
            "Tapez dans la case « Filtrer… » sous un titre pour ne garder que les lignes qui contiennent ce texte. Les majuscules et les accents ne comptent pas : « planifie » trouve « Planifié ».",
            "Plusieurs mots dans une case : toutes les lignes qui contiennent tous ces mots. « =texte » : valeur exacte.",
            "Colonnes à choix (statut, type, priorité, site, intervenant, famille…) : la case est une liste déroulante des valeurs présentes dans le tableau, avec le nombre de lignes de chacune. « Tous » enlève le filtre.",
            "Colonnes de nombres (stock, coût, durée…) : « >10 », « >=5 », « <3 » ou « =0 ».",
            "Les filtres de plusieurs colonnes se cumulent. Le bandeau au-dessus du tableau indique le nombre de lignes affichées et permet d'effacer tous les filtres ; la croix d'une case efface son filtre.",
            "Le tri et les filtres sont gardés quand vous ouvrez une fiche puis revenez à la liste, jusqu'à la fermeture du navigateur.",
          ] },
          { tip: "Le filtre porte sur les lignes chargées à l'écran. Pour les très longues listes (bons de travail, demandes), commencez par les onglets ou la recherche en haut de la page." },
        ],
      },
    ],
    related: ["premiers-pas", "profils", "glossaire"],
  },
  {
    id: "premiers-pas",
    title: "Premiers pas selon votre profil",
    kind: "guide",
    summary: "Ce que vous avez à faire au quotidien, selon que vous êtes demandeur, technicien, responsable ou magasinier.",
    sections: [
      {
        title: "Vous êtes demandeur (production, qualité…)",
        blocks: [
          { steps: [
            "Cliquez sur « Nouvelle demande » ou « Signaler un problème ».",
            "Choisissez l'équipement, décrivez ce que vous constatez et indiquez si la production est arrêtée.",
            "Suivez votre demande depuis l'accueil : vous voyez quand elle est acceptée, transformée en BT puis réalisée.",
          ] },
          { tip: "Si la maintenance vous demande un complément d'information, répondez directement depuis la demande." },
        ],
      },
      {
        title: "Vous êtes technicien",
        blocks: [
          { steps: [
            "Sur l'accueil, « Mes interventions » liste vos BT du jour et des jours suivants.",
            "Ouvrez un BT, démarrez le chronomètre (Travail ou Trajet) en commençant.",
            "Consommez les pièces utilisées, cochez les opérations de la gamme si c'est un préventif.",
            "Arrêtez le chronomètre, passez le BT à « Terminé » et rédigez le compte rendu.",
          ] },
          { tip: "Oublié de lancer le chronomètre ? « Saisir un temps » permet d'ajouter un temps après coup." },
        ],
      },
      {
        title: "Vous êtes responsable maintenance",
        blocks: [
          { list: [
            "Chaque matin : l'accueil montre les demandes à traiter, les BT en retard et les équipements à l'arrêt.",
            "Traitez les demandes : accepter, refuser, demander un complément ou transformer en BT.",
            "Répartissez le travail dans le Planning en glissant les BT sur les intervenants.",
            "Clôturez les BT terminés après avoir relu le compte rendu.",
            "Tenez à jour les plans préventifs et les gammes.",
          ] },
        ],
      },
      {
        title: "Vous êtes magasinier",
        blocks: [
          { list: [
            "Écran Pièces : le stock et l'emplacement de rangement de chaque pièce ; les pièces sous le seuil apparaissent en alerte.",
            "Enregistrez les entrées (réceptions) et les corrections d'inventaire.",
            "L'écran Mouvements est le journal de tout ce qui entre et sort, y compris les consommations sur les BT.",
          ] },
        ],
      },
    ],
    related: ["cycle-bt", "stock-guide"],
  },
  {
    id: "cycle-bt",
    title: "Statuts des demandes et des bons de travail",
    kind: "guide",
    summary: "Ce que veut dire chaque statut et qui peut faire avancer une demande ou un BT.",
    sections: [
      {
        title: "Statuts d'une demande",
        blocks: [
          { defs: [
            ["Nouvelle", "Envoyée, pas encore examinée par la maintenance."],
            ["Complément demandé", "La maintenance attend une précision du demandeur."],
            ["Acceptée", "Prise en compte ; elle sera transformée en BT."],
            ["Transformée en BT", "Un bon de travail a été créé : son avancement se suit sur le BT."],
            ["Refusée", "Non retenue ; le motif est indiqué au demandeur."],
            ["Annulée", "Retirée par le demandeur."],
          ] },
        ],
      },
      {
        title: "Statuts d'un bon de travail",
        blocks: [
          { defs: [
            ["Brouillon", "Créé, sans date ni intervenant. Il attend dans la colonne « À planifier » du planning."],
            ["Planifié", "Un intervenant et un créneau sont fixés."],
            ["En cours", "Le travail a commencé (chronomètre lancé ou statut changé à la main)."],
            ["En attente pièces", "Le travail est bloqué par une pièce manquante."],
            ["Terminé", "Le travail est fait ; le BT attend sa clôture."],
            ["Clôturé", "Compte rendu validé, coûts figés. Le BT n'est plus modifiable."],
            ["Annulé", "Abandonné ; il reste visible dans l'historique."],
          ] },
          { p: "Enchaînements possibles : Brouillon → Planifié → En cours ⇄ En attente pièces → Terminé → Clôturé. Un BT terminé peut être remis « En cours » si le travail n'est pas fini. Un BT peut être annulé tant qu'il n'est pas clôturé." },
          { warn: "Pour clôturer, il faut au moins un temps saisi et un compte rendu. Vérifiez les temps et les pièces avant : un BT clôturé n'est plus modifiable." },
          { p: "Un responsable peut rouvrir un BT clôturé (bouton « Rouvrir le BT », motif obligatoire) pour corriger un temps, une pièce ou le compte rendu. Le BT repasse « Terminé » ; il faut le clôturer à nouveau, et les coûts sont alors recalculés. La réouverture et son motif apparaissent dans le journal du BT." },
        ],
      },
      {
        title: "Priorités",
        blocks: [
          { defs: [
            ["Urgente", "Arrêt de production ou risque pour la sécurité : à traiter immédiatement."],
            ["Haute", "À traiter dans la journée."],
            ["Normale", "À planifier dans les jours qui viennent."],
            ["Basse", "Quand il y a du temps disponible."],
          ] },
        ],
      },
    ],
    related: ["demandes", "bons", "bon-fiche"],
  },
  {
    id: "preventif-guide",
    title: "Le préventif expliqué",
    kind: "guide",
    summary: "Plans, gammes, compteurs et mesures : comment Octopus crée les BT préventifs tout seul.",
    sections: [
      {
        title: "Le principe",
        blocks: [
          { p: "Un plan préventif dit quoi faire, sur quel équipement et à quel rythme. Quand l'échéance arrive, Octopus crée le bon de travail tout seul, avec les opérations à cocher, les consignes, l'intervenant habituel et les pièces à prévoir." },
          { p: "Un plan n'a jamais deux BT ouverts en même temps : tant que le précédent n'est pas clôturé, le plan apparaît « en retard » et aucun nouveau BT n'est créé." },
        ],
      },
      {
        title: "Les trois façons de déclencher un plan",
        blocks: [
          { defs: [
            ["Calendrier", "Tous les N jours, semaines, mois ou ans (« graissage mensuel »). Le BT est créé quelques jours avant l'échéance si vous l'avez demandé (jours d'avance)."],
            ["Compteur", "Toutes les N heures de fonctionnement, N cycles, N kilomètres… Le BT est créé quand un relevé franchit le seuil."],
            ["Mesure", "Quand une valeur relevée (température, pression, vibration…) sort de la plage autorisée."],
          ] },
        ],
      },
      {
        title: "Calcul de l'échéance suivante",
        blocks: [
          { defs: [
            ["Depuis la date prévue", "Rythme fixe : un plan mensuel prévu le 15 reste le 15 de chaque mois, même si l'intervention a été faite en retard. Recommandé pour les contrôles réglementaires."],
            ["Depuis la date de réalisation", "L'intervalle repart de la clôture du BT : une vidange tous les 6 mois faite le 20 mars revient le 20 septembre."],
          ] },
        ],
      },
      {
        title: "Les gammes",
        blocks: [
          { p: "Une gamme est une liste d'opérations réutilisable (« consigner la machine », « graisser les paliers », « vérifier la tension de la courroie »). Plusieurs plans peuvent utiliser la même gamme. Ses opérations sont recopiées dans chaque BT, où l'intervenant les coche." },
        ],
      },
      {
        title: "Quand les BT sont-ils créés ?",
        blocks: [
          { p: "Par la tâche planifiée « Création des BT préventifs à échéance » (toutes les 30 minutes par défaut), immédiatement après un relevé de compteur ou de mesure, ou à la demande avec le bouton « Générer les BT à échéance »." },
        ],
      },
    ],
    related: ["preventif", "gammes", "releves", "taches"],
  },
  {
    id: "stock-guide",
    title: "Le stock de pièces expliqué",
    kind: "guide",
    summary: "Stock, emplacements, seuils, mouvements et valorisation.",
    sections: [
      {
        title: "Les notions",
        blocks: [
          { defs: [
            ["Stock", "Chaque pièce a un seul stock (un par site si vous en avez plusieurs) et un emplacement de rangement : allée, étagère, tiroir."],
            ["Seuil minimum", "En dessous, la pièce passe « Sous le seuil » (alerte) ; à zéro, elle est « En rupture »."],
            ["Stock vide", "Stock à zéro pour une pièce sans seuil minimum : pas d'alerte, mais elle n'est pas « En stock ». Donnez-lui un seuil si elle doit toujours être disponible."],
            ["Quantité à recommander", "La quantité conseillée lors d'une commande."],
            ["Prix moyen (CMUP)", "Le coût moyen pondéré, recalculé à chaque entrée. C'est lui qui valorise le stock et les pièces consommées sur les BT."],
            ["Pièce critique", "Une pièce dont l'absence arrête une machine : à surveiller en priorité."],
          ] },
        ],
      },
      {
        title: "Les mouvements",
        blocks: [
          { defs: [
            ["Entrée", "Une réception : la quantité augmente et le prix moyen est recalculé."],
            ["Sortie", "Une consommation sur un BT (ou hors BT)."],
            ["Retour", "Une pièce non utilisée remise en stock depuis un BT."],
            ["Correction", "Un ajustement après comptage ; un commentaire est obligatoire."],
          ] },
          { warn: "Le stock ne peut jamais devenir négatif : Octopus refuse une sortie supérieure à la quantité disponible." },
        ],
      },
    ],
    related: ["pieces", "mouvements"],
  },
  {
    id: "profils",
    title: "Profils et droits d'accès",
    kind: "guide",
    summary: "Ce que chaque profil peut voir et faire.",
    sections: [
      {
        title: "Les profils fournis",
        blocks: [
          { defs: [
            ["Administrateur", "Tout, y compris le paramétrage, les imports et les tâches planifiées."],
            ["Responsable maintenance", "Équipements, demandes (validation), bons de travail, préventif, planning, intervenants ; consultation du stock et des indicateurs."],
            ["Technicien", "Ses bons de travail (temps, pièces, compte rendu), relevés de compteurs, consommation de pièces ; consultation des équipements et du préventif."],
            ["Magasinier", "Pièces et mouvements de stock ; consultation des équipements et des BT."],
            ["Demandeur", "Créer des demandes et suivre les siennes."],
          ] },
          { p: "Un utilisateur peut être limité à un ou plusieurs sites : il ne voit alors que les équipements, demandes et BT de ces sites." },
          { tip: "Les droits de chaque profil se consultent dans Paramétrage › Profils et droits." },
        ],
      },
    ],
    related: ["parametres"],
  },
  {
    id: "documents",
    title: "Documents associés",
    kind: "guide",
    summary: "Joindre et consulter des documents sur les équipements, les plans préventifs et les bons de travail.",
    sections: [
      {
        title: "Où les trouver",
        blocks: [
          { defs: [
            ["Équipement", "Onglet « Documents » de la fiche : notices, schémas, plans, photos, certificats."],
            ["Plan préventif", "Carte « Documents » de la fiche du plan : mode opératoire, check-list, consignes de sécurité."],
            ["Bon de travail", "Carte « Documents » : ceux joints au bon, ceux repris du plan préventif et ceux de l'équipement. La colonne « Provenance » dit d'où vient chacun."],
          ] },
          { p: "Chaque liste est un tableau : cliquez sur un en-tête pour trier, tapez ou choisissez une valeur dans la ligne sous les en-têtes pour filtrer." },
        ],
      },
      {
        title: "Consulter",
        blocks: [
          { list: [
            "« Consulter » ouvre le document dans un nouvel onglet : PDF, images (JPG, PNG…) et fichiers texte.",
            "Les autres fichiers (Word, Excel, DWG…) se téléchargent avec « Ouvrir » ; votre poste les ouvre avec le logiciel habituel.",
            "L'icône de téléchargement enregistre une copie sur votre poste.",
          ] },
        ],
      },
      {
        title: "Joindre et retirer",
        blocks: [
          { steps: [
            "Sur la fiche, cliquez sur « Joindre ».",
            "Choisissez un ou plusieurs fichiers (10 au maximum, 20 Mo chacun).",
            "Donnez un titre si vous le souhaitez (un seul fichier), puis « Joindre ».",
          ] },
          { defs: [
            ["Qui peut joindre", "Équipement : ceux qui modifient les équipements. Plan : ceux qui modifient les plans. BT : les intervenants et responsables, tant que le bon n'est pas clôturé ou annulé."],
            ["Qui peut retirer", "Les mêmes ; sur un BT, un intervenant ne retire que ce qu'il a joint lui-même, le responsable retire tout."],
          ] },
          { warn: "Les programmes et scripts (.exe, .bat, .ps1, .js…) sont refusés. Un même fichier ne peut pas être joint deux fois à la même fiche." },
        ],
      },
      {
        title: "Plans préventifs et BT",
        blocks: [
          { p: "Quand un plan crée un bon de travail à l'approche de l'échéance, ses documents sont repris sur le bon. Le fichier n'est pas copié : il est simplement lié." },
          { tip: "Un document ajouté au plan plus tard est repris sur les bons suivants, pas sur ceux déjà créés. Retirer un document du plan ne l'enlève pas des bons existants." },
        ],
      },
      {
        title: "Stockage",
        blocks: [
          { p: "Les documents sont enregistrés dans la base d'Octopus : ils sont sauvegardés avec elle chaque nuit. Un fichier qui n'est plus lié à aucune fiche est effacé." },
        ],
      },
    ],
    related: ["equipement-detail", "plan-detail", "bon-detail"],
  },
  {
    id: "glossaire",
    title: "Glossaire",
    kind: "guide",
    summary: "Les mots de la maintenance utilisés dans Octopus.",
    sections: [
      {
        title: "De A à Z",
        blocks: [
          { defs: [
            ["Arborescence", "Le rangement des équipements les uns dans les autres : une ligne contient des machines, qui contiennent des sous-ensembles."],
            ["BT", "Bon de travail : une intervention à faire ou faite."],
            ["Correctif", "Une intervention après une panne ou un défaut."],
            ["Criticité", "L'importance d'un équipement pour la production, de 1 (un arrêt bloque la production) à 4."],
            ["Disponibilité", "La part du temps où l'équipement peut produire."],
            ["Famille", "Un type d'équipement (pompe, convoyeur, compresseur…), utilisé pour les gammes et les statistiques."],
            ["Gamme", "Une liste d'opérations réutilisable, recopiée dans les BT préventifs."],
            ["MTBF", "Temps moyen de bon fonctionnement entre deux pannes."],
            ["MTTR", "Temps moyen de réparation."],
            ["Plan préventif", "La règle qui déclenche automatiquement un BT d'entretien."],
            ["Réglementaire", "Un contrôle obligatoire (électricité, extincteurs, appareils à pression…), souvent par un organisme extérieur."],
            ["Relevé", "Une valeur notée sur un compteur (heures, cycles) ou une mesure (température…)."],
            ["Réformé", "Un équipement retiré du service : il reste visible avec son historique."],
          ] },
        ],
      },
    ],
  },
  {
    id: "faq",
    title: "Questions fréquentes",
    kind: "guide",
    summary: "Les réponses aux questions qui reviennent le plus souvent.",
    sections: [
      {
        title: "Utilisation",
        blocks: [
          { defs: [
            ["Je ne vois pas un menu dont parle un collègue.", "Votre profil n'y donne pas accès. Demandez à l'administrateur."],
            ["J'ai clôturé un BT trop vite.", "Un responsable peut le rouvrir : bouton « Rouvrir le BT » sur la fiche, avec un motif. Corrigez, puis clôturez à nouveau."],
            ["Je ne peux pas clôturer un BT.", "Il faut au moins un temps saisi et un compte rendu, et le BT doit avoir commencé (En cours, En attente pièces ou Terminé)."],
            ["Le chronomètre refuse de démarrer.", "Vous avez déjà un chronomètre ouvert sur un autre BT : arrêtez-le d'abord."],
            ["Un plan préventif ne crée pas de BT.", "Vérifiez qu'il est « Actif », qu'il n'a pas déjà un BT ouvert, et que la tâche planifiée de création est active."],
            ["Comment trier ou filtrer une liste ?", "Cliquez sur le titre d'une colonne pour trier, ou tapez dans la case « Filtrer… » sous le titre (voir « Comprendre Octopus › Trier et filtrer les tableaux »)."],
            ["Comment imprimer un BT ?", "Sur la fiche du BT, bouton « Imprimer le BT ». Pour un PDF, choisissez « Enregistrer au format PDF » comme imprimante."],
            ["J'ai oublié mon mot de passe.", "L'administrateur peut vous en donner un nouveau dans Paramétrage › Utilisateurs ; changez-le ensuite dans Mon compte."],
          ] },
        ],
      },
    ],
  },

  /* ======================================================================
   * PARAMÉTRAGE ET ADMINISTRATION
   * ==================================================================== */
  {
    id: "mise-en-route",
    title: "Mise en route : par où commencer",
    kind: "parametrage",
    summary: "L'ordre conseillé pour paramétrer Octopus et reprendre les données de l'ancien logiciel.",
    module: "admin",
    sections: [
      {
        title: "L'ordre conseillé",
        blocks: [
          { steps: [
            "Paramétrage › Sites et emplacements : votre ou vos sites, puis les emplacements (ateliers, lignes, bâtiments).",
            "Paramétrage › Familles : les types d'équipements.",
            "Paramétrage › Utilisateurs : un compte par personne, avec son profil et ses sites.",
            "Intervenants : vérifiez l'équipe, le coût horaire et la capacité par jour de chaque technicien.",
            "Import : les équipements, puis les pièces et le stock, puis les plans préventifs, puis l'historique des BT.",
            "Paramétrage › Éditions : le logo de l'entreprise pour les impressions.",
            "Tâches planifiées : vérifiez que la création des BT préventifs est active.",
          ] },
          { tip: "Chaque import commence par une vérification à blanc : rien n'est enregistré tant que vous n'avez pas cliqué sur « Importer »." },
        ],
      },
    ],
    related: ["import", "parametres", "taches"],
  },
  {
    id: "exploitation",
    title: "Exploitation du serveur",
    kind: "parametrage",
    summary: "Sauvegardes, mises à jour, arrêt et redémarrage d'Octopus sur le serveur.",
    module: "admin",
    sections: [
      {
        title: "Sauvegardes",
        blocks: [
          { p: "La base est sauvegardée chaque nuit à 2 h par la tâche Windows « Octopus - sauvegarde ». Le résultat s'affiche dans Tâches planifiées, avec une alerte s'il n'y a pas eu de sauvegarde réussie depuis 36 heures." },
          { p: "Le logo des éditions et les modèles Crystal sont dans la base : ils font partie de la sauvegarde." },
        ],
      },
      {
        title: "Mises à jour",
        blocks: [
          { steps: [
            "Décompressez l'archive de mise à jour dans le dossier d'Octopus sur le serveur.",
            "Ouvrez PowerShell en administrateur, placez-vous dans le dossier, débloquez les fichiers : Get-ChildItem -Recurse | Unblock-File",
            "Lancez : powershell -ExecutionPolicy Bypass -File .\\windows\\update.ps1",
          ] },
          { p: "Le script sauvegarde la base, applique les évolutions, recompile et redémarre Octopus. Les utilisateurs doivent simplement recharger la page." },
        ],
      },
      {
        title: "En cas de problème",
        blocks: [
          { p: "Les journaux sont dans le dossier logs d'Octopus sur le serveur. Le guide INSTALLATION-WINDOWS.md (dossier docs) détaille l'installation, la restauration d'une sauvegarde et les erreurs connues." },
        ],
      },
    ],
    related: ["taches"],
  },

  /* ======================================================================
   * ÉCRANS
   * ==================================================================== */
  {
    id: "accueil",
    title: "Accueil",
    kind: "ecran",
    area: "Général",
    summary: "Le tableau de bord de la journée.",
    routes: ["/"],
    sections: [
      {
        title: "Ce que montre l'écran",
        blocks: [
          { p: "L'accueil s'adapte à votre profil." },
          { list: [
            "Les compteurs du haut (demandes à traiter, BT ouverts, BT en retard, équipements à l'arrêt) sont cliquables : ils ouvrent la liste correspondante.",
            "« Mes interventions » : vos BT à venir, pour un technicien.",
            "« Demandes à traiter » : les nouveaux signalements, pour un responsable.",
            "« Bons de travail en retard » et l'activité des 30 derniers jours.",
            "Pour un demandeur : ses dernières demandes et leur avancement.",
          ] },
        ],
      },
    ],
    related: ["premiers-pas"],
  },
  {
    id: "recherche",
    title: "Recherche",
    kind: "ecran",
    area: "Général",
    summary: "Trouver un équipement, un BT ou une demande.",
    routes: ["/recherche"],
    sections: [
      {
        title: "Utiliser la recherche",
        blocks: [
          { p: "Tapez dans la barre du haut au moins 2 caractères : un numéro de BT ou de demande, un code équipement (CMP-001) ou un mot de l'intitulé, puis Entrée. Les résultats sont groupés par type (équipements, bons de travail, demandes) ; cliquez pour ouvrir." },
          { tip: "Inutile de taper le numéro en entier : quelques chiffres suffisent souvent." },
        ],
      },
    ],
  },
  {
    id: "mon-compte",
    title: "Mon compte",
    kind: "ecran",
    area: "Général",
    summary: "Vos informations et votre mot de passe.",
    routes: ["/mon-compte"],
    sections: [
      {
        title: "Changer de mot de passe",
        blocks: [
          { steps: ["Saisissez votre mot de passe actuel.", "Saisissez le nouveau, puis confirmez-le.", "Enregistrez."] },
          { tip: "Choisissez une phrase de passe longue plutôt qu'un mot court et compliqué." },
        ],
      },
    ],
  },
  {
    id: "demandes",
    title: "Liste des demandes",
    kind: "ecran",
    area: "Interventions",
    summary: "Les signalements reçus par la maintenance et leur traitement.",
    routes: ["/demandes"],
    module: "work_requests",
    sections: [
      {
        title: "Ce que montre l'écran",
        blocks: [
          { p: "Toutes les demandes de vos sites (ou seulement les vôtres pour un demandeur), avec leur numéro, l'équipement, le demandeur, l'urgence et le statut. Le chiffre orange dans le menu indique les demandes nouvelles à examiner." },
          { list: ["Les onglets filtrent par statut : À traiter, Complément demandé, Transformées en BT…", "La recherche porte sur le numéro, la description et l'équipement.", "Cliquez sur une demande pour l'ouvrir et la traiter."] },
        ],
      },
    ],
    related: ["demande-detail", "demande-nouvelle", "cycle-bt"],
  },
  {
    id: "demande-nouvelle",
    title: "Signaler un problème",
    kind: "ecran",
    area: "Interventions",
    summary: "Créer une demande d'intervention.",
    routes: ["/demandes/nouvelle"],
    sections: [
      {
        title: "Remplir la demande",
        blocks: [
          { steps: [
            "Choisissez l'équipement concerné : tapez son code ou son nom.",
            "Décrivez ce que vous constatez : bruit, fuite, arrêt, message d'erreur, depuis quand.",
            "Indiquez l'urgence. Choisissez « Urgente » si la production est arrêtée ou s'il y a un risque pour la sécurité.",
            "Envoyez : la demande reçoit un numéro et apparaît dans les demandes à traiter de la maintenance.",
          ] },
          { tip: "Une description précise fait gagner du temps : ce que vous voyez, entendez, et ce qui a changé." },
        ],
      },
    ],
    related: ["demandes"],
  },
  {
    id: "demande-detail",
    title: "Fiche d'une demande",
    kind: "ecran",
    area: "Interventions",
    summary: "Examiner, accepter, refuser ou transformer une demande en BT.",
    routes: ["/demandes/*"],
    sections: [
      {
        title: "Traiter la demande (responsable)",
        blocks: [
          { defs: [
            ["Accepter", "La demande est prise en compte ; vous la transformerez en BT ensuite."],
            ["Demander un complément", "Le demandeur doit préciser ; sa réponse apparaît dans le fil de la demande."],
            ["Refuser", "Avec un motif, visible par le demandeur."],
            ["Transformer en BT", "Crée le bon de travail : la description est reprise, vous choisissez le type, la priorité et éventuellement l'intervenant et la date."],
          ] },
        ],
      },
      {
        title: "Suivre sa demande (demandeur)",
        blocks: [{ p: "Le statut et l'historique montrent où en est votre demande. Une fois transformée, le lien vers le BT permet de suivre l'intervention." }],
      },
    ],
    related: ["cycle-bt", "bon-detail"],
  },
  {
    id: "bons",
    title: "Liste des bons de travail",
    kind: "ecran",
    area: "Interventions",
    summary: "Toutes les interventions : à préparer, en cours, terminées.",
    routes: ["/bons"],
    module: "work_orders",
    sections: [
      {
        title: "Les vues",
        blocks: [
          { list: [
            "Les onglets filtrent rapidement : Ouverts, Mes BT (pour un technicien), En retard, Clôturés, Tous.",
            "La recherche porte sur le numéro, l'intitulé et l'équipement.",
            "Un BT en retard (date dépassée et pas terminé) est signalé en rouge.",
          ] },
          { p: "« Nouveau BT » crée une intervention décidée par la maintenance, sans demande préalable." },
        ],
      },
    ],
    related: ["bon-detail", "bon-nouveau", "cycle-bt"],
  },
  {
    id: "bon-nouveau",
    title: "Nouveau bon de travail",
    kind: "ecran",
    area: "Interventions",
    summary: "Créer une intervention sans demande préalable.",
    routes: ["/bons/nouveau"],
    sections: [
      {
        title: "Les champs",
        blocks: [
          { defs: [
            ["Équipement", "La machine concernée ; le site en découle."],
            ["Type", "Correctif (panne), Préventif, Réglementaire, Amélioration…"],
            ["Intitulé et description", "Ce qu'il faut faire, en une ligne puis en détail."],
            ["Priorité", "De Urgente à Basse."],
            ["Intervenant, date et durée prévue", "Facultatifs : sans eux, le BT arrive dans « À planifier » du planning."],
          ] },
        ],
      },
    ],
    related: ["planning", "bon-detail"],
  },
  {
    id: "bon-detail",
    title: "Fiche d'un bon de travail",
    kind: "ecran",
    area: "Interventions",
    summary: "Réaliser l'intervention : statut, temps, pièces, opérations, compte rendu, clôture.",
    routes: ["/bons/*"],
    sections: [
      {
        title: "Faire avancer le BT",
        blocks: [
          { p: "Les boutons de statut en haut proposent uniquement les étapes possibles (Démarrer, En attente de pièces, Terminé…). « Modifier » change l'intitulé, la priorité, l'intervenant ou la date tant que le BT n'est pas clôturé." },
        ],
      },
      {
        title: "Temps passés",
        blocks: [
          { list: [
            "Le chronomètre (Travail ou Trajet) compte le temps en direct ; il passe le BT « En cours ». Un seul chronomètre peut être ouvert à la fois par personne.",
            "« Saisir un temps » ajoute un temps après coup : intervenant, date, durée.",
            "Le coût de la main-d'œuvre est calculé avec le coût horaire de chaque intervenant.",
          ] },
        ],
      },
      {
        title: "Pièces",
        blocks: [
          { list: [
            "« Consommer une pièce » la sort du stock et l'impute au BT.",
            "« Remettre en stock » rend une pièce non utilisée.",
            "Pour un préventif, les pièces prévues par le plan sont proposées en tête.",
          ] },
        ],
      },
      {
        title: "Opérations (BT préventifs)",
        blocks: [{ p: "Les opérations de la gamme sont à cocher au fur et à mesure. Elles apparaissent aussi sur la fiche imprimée." }],
      },
      {
        title: "Documents",
        blocks: [{ p: "Le tableau réunit les documents du bon, ceux repris du plan préventif et ceux de l'équipement (colonne « Provenance »). « Consulter » ouvre un PDF ou une photo ; « Joindre » ajoute une photo de l'intervention, un rapport… tant que le bon n'est pas clôturé." }],
      },
      {
        title: "Compte rendu et clôture",
        blocks: [
          { steps: [
            "Rédigez le compte rendu : ce qui a été constaté et fait.",
            "Indiquez la durée d'arrêt de production si l'équipement a été arrêté.",
            "« Clôturer le BT » : les chronomètres ouverts sont arrêtés, les coûts figés, et vous pouvez remettre l'équipement en service.",
          ] },
          { warn: "Après la clôture, le BT n'est plus modifiable. Pour un préventif, la clôture calcule la prochaine échéance du plan." },
          { p: "Une erreur après la clôture ? Un responsable peut cliquer sur « Rouvrir le BT » (dans le bandeau « Bon de travail clôturé ») en indiquant le motif. Le BT repasse « Terminé », se corrige, puis se clôture à nouveau." },
        ],
      },
      {
        title: "Imprimer",
        blocks: [{ p: "« Imprimer le BT » ouvre la fiche papier dans un nouvel onglet : idéale pour l'atelier, avec des lignes à remplir à la main si le BT n'est pas clôturé." }],
      },
      {
        title: "Le journal",
        blocks: [{ p: "En bas à droite, le journal retrace qui a fait quoi et quand : création, changements de statut, temps, pièces, clôture." }],
      },
    ],
    related: ["cycle-bt", "bon-fiche", "pieces"],
  },
  {
    id: "bon-fiche",
    title: "Fiche BT imprimable",
    kind: "ecran",
    area: "Interventions",
    summary: "Imprimer ou enregistrer en PDF la fiche d'un bon de travail.",
    routes: ["/fiche-bt/*"],
    sections: [
      {
        title: "Imprimer",
        blocks: [
          { steps: ["Cliquez sur « Imprimer ».", "Choisissez l'imprimante, ou « Enregistrer au format PDF » pour un fichier.", "Format A4 portrait, marges par défaut."] },
          { p: "Le logo de l'entreprise apparaît en haut à gauche s'il est déposé dans Paramétrage › Éditions. Si un modèle Crystal est lié à cette édition, son nom et sa version sont imprimés en pied de page." },
        ],
      },
    ],
    related: ["bon-detail", "parametres"],
  },
  {
    id: "planning",
    title: "Planning",
    kind: "ecran",
    area: "Interventions",
    summary: "Répartir les BT entre les intervenants, jour par jour.",
    routes: ["/planning"],
    module: "planning",
    sections: [
      {
        title: "Lire le planning",
        blocks: [
          { list: [
            "Une ligne par intervenant, une colonne par jour ; les flèches changent de semaine, et l'option Week-end affiche le samedi et le dimanche.",
            "La jauge de chaque case montre la charge du jour par rapport à la capacité de l'intervenant.",
            "Les absences (congés, formation…) apparaissent en grisé.",
            "La colonne « À planifier » regroupe les BT sans intervenant ni date.",
          ] },
        ],
      },
      {
        title: "Planifier",
        blocks: [
          { list: [
            "Glissez un BT sur un intervenant et un jour ; il passe « Planifié ».",
            "Ou cliquez sur un BT pour choisir intervenant, jour, heure et durée dans une fenêtre (pratique au clavier ou sur tablette).",
            "Glissez un BT vers « À planifier » pour le déplanifier.",
          ] },
          { tip: "Octopus prévient si l'intervenant est absent ce jour-là ou si sa journée est déjà pleine." },
        ],
      },
    ],
    related: ["intervenants", "bon-detail"],
  },
  {
    id: "equipements",
    title: "Liste des équipements",
    kind: "ecran",
    area: "Patrimoine",
    summary: "Le patrimoine en arborescence ou en liste.",
    routes: ["/equipements"],
    module: "equipment",
    sections: [
      {
        title: "Les deux affichages",
        blocks: [
          { defs: [
            ["Arborescence", "Les équipements rangés les uns dans les autres ; dépliez une ligne pour voir ses sous-ensembles."],
            ["Liste", "Un tableau avec recherche par code ou nom, et des filtres rapides : À l'arrêt, Réformés."],
          ] },
          { p: "« Nouvel équipement » ajoute une machine ; pour en ajouter beaucoup, utilisez l'import." },
        ],
      },
    ],
    related: ["equipement-detail", "import"],
  },
  {
    id: "equipement-detail",
    title: "Fiche d'un équipement",
    kind: "ecran",
    area: "Patrimoine",
    summary: "Caractéristiques, historique, préventif et pièces d'un équipement.",
    routes: ["/equipements/*"],
    sections: [
      {
        title: "Les onglets",
        blocks: [
          { defs: [
            ["Général", "Identification, emplacement, criticité, fabricant, modèle, n° de série, dates."],
            ["Historique", "Toutes les interventions clôturées, avec temps et coûts."],
            ["Préventif", "Les plans de l'équipement et ses compteurs ; « Nouveau plan » en crée un directement pour lui."],
            ["Pièces", "La nomenclature : les pièces de rechange qui s'y montent, avec leur stock."],
            ["Documents", "Notices, schémas, plans, photos, certificats de l'équipement, en tableau. Ils apparaissent aussi sur chacun de ses bons de travail."],
          ] },
          { p: "« Signaler un problème » crée une demande déjà rattachée à l'équipement." },
        ],
      },
      {
        title: "Créer ou modifier",
        blocks: [
          { defs: [
            ["Code", "Unique sur le site (ex. CMP-001). Il sert à l'import et à la recherche."],
            ["Équipement parent", "Pour le ranger dans l'arborescence (une ligne, une machine)."],
            ["Criticité", "1 = un arrêt bloque la production ; 4 = sans conséquence."],
            ["État", "En service, À l'arrêt ou Réformé (retiré du service, l'historique est gardé)."],
          ] },
        ],
      },
    ],
    related: ["equipements", "preventif"],
  },
  {
    id: "preventif",
    title: "Plans préventifs",
    kind: "ecran",
    area: "Préventif",
    summary: "La liste des plans et leur prochaine échéance.",
    routes: ["/preventif"],
    module: "preventive",
    sections: [
      {
        title: "Ce que montre l'écran",
        blocks: [
          { list: [
            "Chaque plan avec son équipement, son déclenchement, la prochaine échéance ou la progression du compteur.",
            "« En retard » : l'échéance est passée et le BT n'est pas clôturé.",
            "Les filtres trient par déclenchement (calendrier, compteur, mesure), type (préventif, réglementaire) et état.",
          ] },
          { p: "« Générer les BT à échéance » lance tout de suite la création des BT, sans attendre la tâche planifiée. « Importer » reprend des plans depuis un fichier." },
        ],
      },
    ],
    related: ["plan-detail", "preventif-guide", "import"],
  },
  {
    id: "plan-detail",
    title: "Fiche et formulaire d'un plan préventif",
    kind: "ecran",
    area: "Préventif",
    summary: "Créer un plan, le suspendre, voir ses BT passés et à venir.",
    routes: ["/preventif/*"],
    sections: [
      {
        title: "Le formulaire en quatre étapes",
        blocks: [
          { defs: [
            ["1. Quoi", "L'intitulé (repris dans les BT), l'équipement et le type (préventif ou réglementaire)."],
            ["2. Quand", "Le déclenchement (calendrier, compteur ou mesure), la périodicité, la première échéance, les jours d'avance et le mode de recalcul. L'aperçu affiche les prochaines dates."],
            ["3. Comment", "La gamme d'opérations, la durée prévue, l'intervenant habituel et les consignes."],
            ["4. Pièces", "Les pièces à prévoir, proposées sur le BT."],
          ] },
          { tip: "Si la première échéance est déjà passée, le BT est créé dès l'enregistrement." },
        ],
      },
      {
        title: "La fiche du plan",
        blocks: [
          { list: [
            "Les prochaines échéances et le BT en cours.",
            "L'historique des BT créés par le plan.",
            "Les documents du plan (mode opératoire, check-list…) : ils sont repris sur chaque BT créé.",
            "« Suspendre » arrête la création des BT (arrêt de la machine, saison…) ; « Réactiver » la relance.",
          ] },
        ],
      },
    ],
    related: ["preventif-guide", "gammes"],
  },
  {
    id: "gammes",
    title: "Gammes",
    kind: "ecran",
    area: "Préventif",
    summary: "Les listes d'opérations réutilisables.",
    routes: ["/gammes", "/gammes/*"],
    module: "preventive",
    sections: [
      {
        title: "Créer une gamme",
        blocks: [
          { steps: [
            "Donnez un nom et, si besoin, une famille d'équipements.",
            "Ajoutez les opérations dans l'ordre, avec une durée indicative.",
            "Réordonnez avec les flèches ; la durée totale se calcule seule.",
          ] },
          { p: "Une gamme modifiée s'applique aux BT créés ensuite ; les BT déjà créés gardent leurs opérations." },
        ],
      },
    ],
    related: ["preventif-guide"],
  },
  {
    id: "releves",
    title: "Relevés de compteurs et de mesures",
    kind: "ecran",
    area: "Préventif",
    summary: "Saisir les heures de fonctionnement, cycles, températures…",
    routes: ["/releves", "/releves/*"],
    module: "meters",
    sections: [
      {
        title: "Saisir des relevés",
        blocks: [
          { list: [
            "Le tableau permet une saisie rapide : une valeur par compteur, puis Enregistrer.",
            "Un compteur ne peut pas baisser : si le compteur a été remplacé ou remis à zéro, cochez « compteur remis à zéro ».",
            "Une mesure hors seuils est signalée et peut créer un BT immédiatement.",
          ] },
          { p: "La fiche d'un compteur montre sa courbe, les seuils et les plans qui l'utilisent." },
        ],
      },
    ],
    related: ["preventif-guide"],
  },
  {
    id: "pieces",
    title: "Pièces",
    kind: "ecran",
    area: "Stock et achats",
    summary: "Le catalogue des pièces, leur stock et leur emplacement.",
    routes: ["/pieces", "/pieces/*"],
    module: "stock",
    sections: [
      {
        title: "La liste",
        blocks: [
          { list: [
            "Le stock, l'emplacement de rangement, l'état (En stock, Sous le seuil, Rupture, Stock vide) et le coût moyen de chaque pièce.",
            "Filtre par famille, et filtres rapides : Sous le seuil (ce qu'il faut recommander), En rupture, Stock à zéro, Critiques, Désactivés.",
          ] },
        ],
      },
      {
        title: "La fiche d'une pièce",
        blocks: [
          { list: [
            "Le stock, le seuil minimum, la quantité à recommander et l'emplacement de rangement ; « Régler » modifie les trois derniers.",
            "Le bouton « Mouvement » : entrée, sortie, retour, correction.",
            "Les équipements sur lesquels la pièce se monte et ses derniers mouvements.",
          ] },
          { tip: "Une pièce « non gérée en stock » (consommable de faible valeur) peut être imputée sur un BT sans suivi de quantité." },
        ],
      },
    ],
    related: ["stock-guide", "mouvements"],
  },
  {
    id: "mouvements",
    title: "Mouvements de stock",
    kind: "ecran",
    area: "Stock et achats",
    summary: "Le journal de toutes les entrées et sorties.",
    routes: ["/mouvements"],
    module: "stock",
    sections: [
      {
        title: "Lire le journal",
        blocks: [
          { p: "Chaque ligne est un mouvement : date, pièce, type, quantité, coût, BT éventuel et auteur. Filtrez par type, pièce ou période (du… au…). Les anciens transferts entre magasins restent visibles dans l'historique." },
          { p: "Un mouvement ne se supprime pas : pour corriger une erreur, faites un mouvement inverse ou une correction." },
        ],
      },
    ],
    related: ["stock-guide"],
  },
  {
    id: "intervenants",
    title: "Intervenants",
    kind: "ecran",
    area: "Pilotage",
    summary: "L'équipe de maintenance : coût, capacité et absences.",
    routes: ["/intervenants", "/intervenants/*"],
    module: "technicians",
    sections: [
      {
        title: "La fiche d'un intervenant",
        blocks: [
          { defs: [
            ["Coût horaire", "Sert à calculer le coût de main-d'œuvre des BT."],
            ["Capacité par jour", "Le nombre d'heures disponibles, utilisé par les jauges du planning."],
            ["Actif", "Un intervenant inactif n'apparaît plus dans le planning ni dans les listes de choix."],
          ] },
          { p: "Les comptes des techniciens (profil Technicien) se créent dans Paramétrage › Utilisateurs. « Nouvel intervenant » sert pour une personne sans compte : intérimaire, prestataire régulier." },
        ],
      },
      {
        title: "Les absences",
        blocks: [{ p: "Sur la fiche, ajoutez les absences (congés, RTT, maladie, formation…) avec leurs dates. Elles apparaissent dans le planning, qui prévient si vous planifiez un BT ce jour-là." }],
      },
    ],
    related: ["planning"],
  },
  {
    id: "taches",
    title: "Tâches planifiées",
    kind: "ecran",
    area: "Pilotage",
    summary: "Les actions qu'Octopus lance tout seul, à heure fixe.",
    routes: ["/taches", "/taches/*"],
    module: "admin",
    sections: [
      {
        title: "Les tâches",
        blocks: [
          { defs: [
            ["Création des BT préventifs à échéance", "Crée les BT des plans arrivés à échéance (toutes les 30 min par défaut)."],
            ["Nettoyage des sessions expirées", "Supprime les connexions expirées (chaque nuit)."],
            ["Nettoyage de l'historique des tâches", "Efface les traces de plus de 6 mois (chaque dimanche)."],
            ["Sauvegarde de la base", "Tâche Windows du serveur ; Octopus affiche seulement son dernier résultat."],
          ] },
        ],
      },
      {
        title: "Ce que vous pouvez faire",
        blocks: [
          { list: [
            "« Lancer maintenant » exécute la tâche tout de suite et affiche le résultat.",
            "« Modifier » règle la fréquence : à intervalle régulier, certains jours à une heure donnée, ou une fois par mois. La prochaine exécution s'affiche avant d'enregistrer.",
            "« Désactiver » suspend la tâche sans perdre son réglage.",
            "« Historique des exécutions » liste les 100 derniers passages, avec leur résultat.",
          ] },
          { p: "Les heures sont celles de l'usine (Paris), changements d'heure compris. Si le serveur était arrêté à l'heure prévue, la tâche part dans la minute qui suit son redémarrage." },
        ],
      },
    ],
    related: ["exploitation", "preventif-guide"],
  },
  {
    id: "import",
    title: "Import de données",
    kind: "ecran",
    area: "Pilotage",
    summary: "Reprendre équipements, pièces, plans préventifs et historique depuis Excel ou CSV.",
    routes: ["/import"],
    sections: [
      {
        title: "Le principe",
        blocks: [
          { steps: [
            "Choisissez l'onglet : Équipements, Pièces et stock, Plans préventifs ou Historique des BT.",
            "Téléchargez le modèle Excel : chaque colonne y est expliquée.",
            "Déposez votre fichier (Excel ou CSV) et cliquez sur « Vérifier le fichier » : Octopus montre ligne par ligne ce qui sera créé, mis à jour ou refusé, sans rien enregistrer.",
            "Corrigez les lignes en erreur si besoin, puis cliquez sur « Importer ».",
          ] },
          { tip: "Les noms de colonnes de l'ancien logiciel sont reconnus dans la plupart des cas : inutile de renommer." },
        ],
      },
      {
        title: "Ordre et doublons",
        blocks: [
          { list: [
            "Importez d'abord les équipements : les plans, les pièces liées et l'historique s'y rattachent par leur code.",
            "Le code (équipements), la référence (pièces) et l'ancien numéro (plans, BT) servent de clé : réimporter le même fichier met à jour au lieu de créer des doublons.",
            "Les plans actifs déjà échus créent leur BT dès l'import ; importez-les « Suspendu » pour les activer plus tard.",
          ] },
        ],
      },
    ],
    related: ["mise-en-route"],
  },
  {
    id: "parametres",
    title: "Paramétrage",
    kind: "ecran",
    area: "Pilotage",
    summary: "Utilisateurs, profils, sites, familles et éditions.",
    routes: ["/parametres"],
    module: "admin",
    sections: [
      {
        title: "Les onglets",
        blocks: [
          { defs: [
            ["Utilisateurs", "Un compte par personne : identifiant, profil, sites autorisés. Vous pouvez désactiver un compte ou lui donner un nouveau mot de passe (8 caractères au minimum) : ses connexions en cours sont alors fermées."],
            ["Profils et droits", "Ce que chaque profil peut lire, créer, modifier ou supprimer, module par module."],
            ["Sites et emplacements", "Vos sites et, pour chacun, les emplacements (bâtiments, ateliers, lignes)."],
            ["Familles", "Les types d'équipements."],
            ["Éditions", "Le logo imprimé sur les documents et la bibliothèque des modèles Crystal Reports."],
          ] },
        ],
      },
      {
        title: "Éditions : logo et modèles Crystal",
        blocks: [
          { list: [
            "Logo : image PNG, JPEG ou WebP de 1 Mo maximum, imprimée en haut à gauche des documents. « Retirer » remet le logo Octopus.",
            "Modèles Crystal : vos fichiers .rpt conservés avec leurs versions. Octopus ne les exécute pas ; un modèle lié à une édition (ex. Fiche bon de travail) voit son nom et sa version imprimés en pied de page, pour savoir lequel modifier.",
            "« Nouvelle version » garde les précédentes dans l'historique, toutes téléchargeables.",
          ] },
        ],
      },
    ],
    related: ["profils", "mise-en-route"],
  },
  {
    id: "a-venir",
    title: "Écrans en préparation",
    kind: "ecran",
    area: "Pilotage",
    summary: "Achats, fournisseurs, inventaires, réapprovisionnement, indicateurs.",
    routes: ["/achats", "/fournisseurs", "/inventaires", "/reapprovisionnement", "/indicateurs", "/parametres/diagnostic"],
    sections: [
      {
        title: "Pas encore disponible",
        blocks: [
          { p: "Ces écrans sont prévus dans une prochaine version d'Octopus : demandes d'achat et commandes, fournisseurs et contrats, inventaires tournants, propositions de réapprovisionnement, indicateurs (MTBF, MTTR, disponibilité, coûts) et arbre de défaillances." },
          { p: "En attendant, la liste des pièces filtrée sur « Sous le seuil » montre ce qu'il faut recommander, et l'historique de chaque équipement donne ses temps et coûts." },
        ],
      },
    ],
  },
];

const topicIndex = new Map(TOPICS.map((t) => [t.id, t]));
export const topicById = (id: string) => topicIndex.get(id) ?? null;

/** La rubrique de l'écran affiché ; la règle la plus précise l'emporte (« /bons/nouveau » avant « /bons/* »). */
export function topicForPath(pathname: string): HelpTopic | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  let best: { t: HelpTopic; score: number } | null = null;
  for (const t of TOPICS) {
    for (const r of t.routes ?? []) {
      const score = matchRoute(r, path);
      if (score > (best?.score ?? 0)) best = { t, score };
    }
  }
  return best?.t ?? null;
}

function matchRoute(rule: string, path: string): number {
  const r = rule.split("/").filter(Boolean);
  const p = path.split("/").filter(Boolean);
  if (rule === "/") return p.length === 0 ? 1000 : 0;
  const wildTail = r[r.length - 1] === "*";
  if (wildTail ? p.length < r.length : p.length !== r.length) return 0;
  let score = 0;
  for (let i = 0; i < r.length; i++) {
    if (r[i] === "*") score += 1;
    else if (r[i] === p[i]) score += 10;
    else return 0;
  }
  return score;
}
