# Journal de construction — Octopus

Écrans vérifiés par le test de bout en bout `tests/e2e/parcours.mjs` (Playwright) : à 1440 px, 820 px (tablette) et 390 px (téléphone), sans erreur dans la console et sans débordement horizontal. Captures dans `replica/clone-screens/`.

| ID | date | état | ce qui manque | ce qui a été plus dur que prévu |
| --- | --- | --- | --- | --- |
| coquille | 2026-12-17 | fait | — | Les 30 routes existent ; les écrans non construits affichent une page « en cours de construction » protégée par les droits. |
| S01 Connexion | 2026-12-17 | fait | LDAP / Active Directory (could) | Le client PostgreSQL renommait les clés JSON des droits (work_requests → workRequests) : les droits sont maintenant lus en texte. |
| S02 Accueil | 2026-12-17 | partiel | widgets déplaçables, favoris | Contenu différent selon le profil (demandeur, technicien, responsable). |
| S03 Équipements | 2026-12-17 | fait | import Excel (bouton désactivé) | — |
| S04 Fiche équipement | 2026-12-17 | partiel | onglets Préventif, Pièces, Documents, Amortissement | — |
| S05 Création / modification | 2026-12-17 | fait | champs personnalisés (could) | React 19 vide les formulaires après envoi : tous les formulaires passent maintenant par `useFormAction`, qui garde la saisie en cas d'erreur. |
| S06 Liste des DI | 2026-12-17 | fait | actions groupées | — |
| S07 Nouvelle DI | 2026-12-17 | partiel | photo, scan QR | Sélecteur d'équipement avec recherche au clavier (combobox) écrit sur mesure. |
| S08 Portail demandeur | 2026-12-17 | partiel | page séparée sans menu | Assuré par le profil Demandeur (menu réduit à Accueil + Demandes). |
| S09 Fiche DI / validation | 2026-12-17 | fait | — | — |
| S10 Liste des BT | 2026-12-17 | fait | export, kanban | Vue en cartes sous 1024 px. |
| S11 Fiche BT | 2026-12-17 | partiel | opérations de gamme, pièces, sous-traitance, diagnostic, documents, impression PDF | **Blocage intermittent** : après certaines actions, l'écran ne se mettait pas à jour (environ 1 fois sur 5), alors que la base était à jour. Cause : un défaut de React 19.1 / Next.js 15.5 avec les actions serveur très rapides. Corrigé en passant à **Next.js 16.5 / React 19.3** (0 échec sur 50 essais ensuite). |
| S28 Paramétrage | 2026-12-17 | partiel | matrice des profils, listes de référence (types, priorités), magasins, diagnostic | Ajouté plus tôt que prévu : sans lui, une installation neuve sur PIE-MAINT ne permettait pas de créer les comptes. |
| S29 Recherche | 2026-12-17 | partiel | palette Ctrl+K | — |
| S12 Planning | 2026-12-18 | fait | vue jour et mois, saisie des absences à l'écran, contrôle des habilitations | Glisser-déposer natif (pas de dnd-kit) + bouton « Planifier » pour le clavier et le tactile. Les journées sont calculées à l'heure de Paris. L'absence et la surcharge avertissent sans bloquer. Absences saisies dans S26. |
| S26 Intervenants | 2026-12-18 | partiel | compétences et habilitations (avec date d'expiration) | Liste, fiche, création d'un intervenant sans compte, capacité par jour, absences. Une absence qui chevauche une autre est refusée ; les BT déjà prévus pendant l'absence sont signalés avec un lien pour replanifier. |
| S22 Magasins | 2026-12-21 | fait | — | Code unique par site ; un magasin qui contient du stock ne peut pas être désactivé. |
| S18 Articles | 2026-12-21 | fait | import Excel des articles | Filtres seuil, rupture, critiques, magasin ; compteur d'alertes dans le menu. |
| S19 Fiche article | 2026-12-21 | fait | fournisseurs modifiables (avec les achats) | Stock et réglages par magasin, coût moyen pondéré, consommation sur 12 mois, nomenclature, derniers mouvements. |
| S20 Mouvements | 2026-12-21 | fait | scan caméra | Entrée (CMUP), sortie libre ou sur BT, retour, transfert, correction motivée. Tout se fait dans une transaction avec verrous : testé avec 5 sorties simultanées. |
| F06 Pièces sur le BT | 2026-12-21 | fait | — | Magasin proposé : le mieux fourni pour une sortie, celui de la sortie pour un retour. |
| Vocabulaire | 2026-12-21 | fait | — | À la demande du client : « Articles » devient « Pièces » (menu, écrans, messages, adresse /pieces avec redirection depuis /articles). Sur le BT : « Consommer une pièce » et « Remettre en stock ». |
| Import pièces | 2026-12-21 | fait | — | Migration 0003 : famille de pièce. Référence = clé ; cases vides = pas de changement ; quantité : entrée « Reprise de stock (import) » si stock vide, sinon correction de l'écart ; réimport idempotent (testé). |
| Import plans | 2026-12-21 | fait | plans au compteur ou à la mesure (à créer à la main) | Migration 0005 : ancien n° (external_ref, unique). Calendrier seulement ; périodicité lue en clair ; code équipement exact puis approché (MAB 08 / MAB-08) ; plans actifs échus : BT générés juste après l'import. 162 fiches MicroMaint testées : 162 créées, réimport = 162 mises à jour. |
| Import historique v2 | 2026-12-21 | fait | — | Colonnes « Statut » (Clos, À faire, En cours, Attente de pièces, Annulé : les bons non clos sont créés ouverts, échéance = date de début) et « Description » ; plusieurs intervenants par bon avec leurs heures. 643 fiches MicroMaint testées : 643 importées, 1 011 h, réimport = 643 ignorées. |
| Fiche BT imprimable | 2026-12-21 | fait | impression groupée (plusieurs BT d'un coup) | Reprise de l'état Crystal « Fich_BT » (le .rpt est chiffré : mise en page relevée sur la sortie PDF). Page /fiche-bt/[id] sans menu, A4, une page ; bouton « Imprimer le BT » sur S11. BT ouvert : lignes vides à remplir à la main, cases « Ligne propre » et « Inventaire des outils ». |
| Logo des éditions | 2026-12-21 | fait | — | Paramétrage > Éditions : logo de l'entreprise (PNG/JPEG/WebP, 1 Mo, reconnu par signature, SVG refusé) stocké dans la table settings (suit les sauvegardes, jamais dans le dépôt). Servi par /api/logo-edition (connexion requise). Remplace le logo Octopus en haut à gauche de la fiche BT. |
| Modèles Crystal | 2026-12-21 | fait | — | Migration 0006 : report_templates + report_template_versions (bytea, 20 Mo, signature OLE vérifiée). Paramétrage > Éditions : ajout, nouvelle version, historique, téléchargement (réservé au paramétrage), suppression. Un modèle peut être lié à une édition d'Octopus (une seule par édition) : son fichier et sa version sont imprimés en pied de page. Octopus n'exécute pas les .rpt. |
| Tâches planifiées | 2026-12-21 | fait | tâches qui envoient des e-mails (pas encore de messagerie) | Migration 0007 : scheduled_jobs. Catalogue en code (lib/jobs/catalog.ts) : BT préventifs (30 min), sessions expirées (03:30), historique > 6 mois (dimanche 04:00). Planification intervalle / jours + heure / mensuelle, heure de Paris avec changements d'heure (tests unitaires). Verrou en base (running_since, périmé après 2 h) : 3 passages simultanés = 1 exécution. Écran /taches : lancer, activer, modifier, historique. Sauvegarde Windows tracée dans job_runs par backup.ps1 (alerte > 36 h). |
| Aide en ligne | 2026-12-22 | fait | — | 39 rubriques en français (lib/help/content.ts) : guide général (8), paramétrage (2), une par écran (29). Bouton « ? » / F1 : panneau latéral avec l'aide de l'écran affiché (texte chargé à l'ouverture). /aide : sommaire filtré selon les droits, recherche sans accents ; /aide/[id] : rubrique en pleine page, « Aller à l'écran ». Test unitaire : chaque page de l'application a sa rubrique. |
| Tri et filtres des tableaux | 2026-12-22 | fait | listes en cartes sur téléphone (pas de filtre par colonne) ; petits tableaux de saisie du BT et du planning | Composant commun GridTable (components/ui/grid-table.tsx) : tri par clic sur l'en-tête (croissant, décroissant, retour), filtre sous chaque en-tête (sans accents ni majuscules, mots multiples, =exact, >, >=, <, <= sur les nombres), bandeau « N lignes sur M » et effacement, mémoire de session. DataTable s'appuie dessus. Appliqué à : BT, demandes, équipements, pièces, stock par magasin, mouvements, plans, historique d'un plan, relevés, intervenants, magasins, utilisateurs, historique des tâches, rapport d'import. |
| Suppression des magasins | 2026-12-22 | fait | — | Migration 0008 : les magasins d'un même site fusionnés en un seul stock (quantités, seuils et quantités à recommander additionnés ; emplacement du magasin conservé en priorité ; mouvements, inventaires et lignes d'achat rattachés), index unique stores(site_id). La table stores reste comme support technique (un stock par site, créé à la demande). Interface : plus d'écran Magasins (/parametres/magasins redirigé vers /pieces), plus de transfert, plus de choix de magasin ; le choix « Site » n'apparaît qu'avec plusieurs sites. Import des pièces : colonne Site (la colonne Magasin de MicroMaint est ignorée). |
| Réouverture d'un BT | 2026-12-22 | fait | — | Bouton « Rouvrir le BT » sur un BT clôturé (droit work_orders « create », comme l'annulation), motif obligatoire inscrit au journal (audit status:closed->done + reason). Le BT repasse « Terminé », redevient modifiable ; coûts recalculés à la nouvelle clôture. Préventif : une nouvelle clôture ne recalcule plus l'échéance si le plan a déjà créé un BT plus récent. |
| État « Stock vide » | 2026-12-22 | fait | — | Une pièce à zéro sans seuil minimum s'affichait « En stock ». Nouvel état « Stock vide » (gris, sans alerte), filtre rapide « Stock à zéro », état par site corrigé sur la fiche. |
| S13 Plans préventifs | 2026-12-21 | fait | — | Échéance, progression du compteur, BT en cours, retard ; génération manuelle. |
| S14 Plan préventif | 2026-12-21 | fait | plan sur un groupe d'équipements, jours fériés | Formulaire en 4 cartes plutôt qu'un assistant en 5 étapes : tout reste visible et modifiable. Migration 0004 : date d'ancrage (pas de dérive 31 janv. → 28 févr. → 28 mars), consignes, dernière réalisation ; droit « relevés » pour le responsable. |
| S15 Gammes | 2026-12-21 | fait | compétence requise par opération | Opérations réordonnables, durée, consignes de sécurité recopiées dans le BT. |
| S16 Relevés | 2026-12-21 | fait | import de relevés, tournée | Compteurs et mesures ; relevé en baisse refusé sauf remise à zéro ; courbe SVG avec seuils. |
| Moteur préventif | 2026-12-21 | fait | — | lib/domain/preventive.ts (testé : node --test) + generateDue : verrou consultatif, un seul BT ouvert par plan, rattrapage une échéance à la fois. Lancé par instrumentation.ts toutes les 30 min (PREVENTIVE_AUTO=off pour couper), à l'enregistrement d'un plan et à chaque relevé. Testé en mode autonome (Windows). |
| Mon compte | 2026-12-17 | fait | — | Changement de mot de passe. |
| Import | 2026-12-18 | fait | import des pièces et des plans préventifs (avec ces écrans) | Équipements et historique des BT depuis Excel ou CSV : modèle téléchargeable, vérification « à blanc » (tout est calculé dans une transaction puis annulé), erreurs ligne par ligne, réimport sans doublon grâce à l'ancien n°. Les dates Excel arrivent en UTC : converties à l'heure de l'usine. |
| Installation | 2026-12-17 | partiel | test réel de l'image Docker | Dockerfile, compose, Caddy (HTTPS), sauvegarde et guide sont écrits. Le mode autonome a été testé hors Docker (migrations, premier admin, démarrage, santé). L'image n'a pas pu être construite ici (Docker Hub inaccessible depuis l'environnement de travail). |

## Fonctions « must »

11 faites, 9 partielles, 17 à faire (sur 37).

## Prochain lot (ordre de `architecture.md`)

1. Préventif : gammes S15, plans S13/S14, relevés S16, tâche automatique de génération des BT.
2. Stock : articles S18/S19, magasins S22, mouvements S20, pièces sur le BT.
3. Pièces jointes (photos de DI et de BT) et impression PDF des BT.
4. Indicateurs S27 (planning S12 fait le 18/12).
