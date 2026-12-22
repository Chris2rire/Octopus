# Installer Octopus sur PIE-MAINT (Windows, sans Docker)

Octopus tourne directement sur Windows avec deux logiciels gratuits, **Node.js** et **PostgreSQL**. Il démarre tout seul avec le serveur, même sans session ouverte. Les utilisateurs l'ouvrent dans leur navigateur à l'adresse **http://pie-maint**.

Durée : environ 30 minutes. Il faut un compte **administrateur** de PIE-MAINT et un **accès à Internet** pendant l'installation.

---

## Étape 1 — Installer Node.js

1. Sur https://nodejs.org, téléchargez la version **LTS** pour Windows (fichier `.msi`, 64 bits).
2. Lancez-la et gardez les options proposées. Laissez cochée l'option « Add to PATH ».
3. Si une case « Automatically install the necessary tools » apparaît, laissez-la **décochée** : elle n'est pas utile.

## Étape 2 — Installer PostgreSQL

1. Sur https://www.postgresql.org/download/windows/, cliquez sur « Download the installer ». Prenez une version 16, 17 ou 18 pour Windows x86-64.
2. Pendant l'installation :
   - **composants** : gardez *PostgreSQL Server* et *Command Line Tools*. *pgAdmin* est facultatif, *Stack Builder* inutile ;
   - **mot de passe** du compte `postgres` : choisissez-en un solide et **notez-le**. Il servira à l'étape 4 ;
   - **port** : laissez `5432` ;
   - **locale** : laissez la valeur par défaut.
3. À la fin, décochez « Launch Stack Builder ».

PostgreSQL est installé comme service Windows : il démarre tout seul avec le serveur.

## Étape 3 — Copier Octopus sur le serveur

1. Sur https://github.com/Chris2rire/Octopus, cliquez sur **Code → Download ZIP**.
2. Décompressez l'archive dans `C:\`, puis renommez le dossier `Octopus-main` en **`C:\Octopus`**.
3. Débloquez les fichiers téléchargés. Ouvrez **PowerShell en tant qu'administrateur** (clic droit sur le menu Démarrer → « Terminal (administrateur) » ou « Windows PowerShell (administrateur) »), puis tapez :

   ```powershell
   Get-ChildItem -Recurse C:\Octopus | Unblock-File
   ```

## Étape 4 — Lancer l'installation

Dans la même fenêtre PowerShell (administrateur) :

```powershell
cd C:\Octopus
powershell -ExecutionPolicy Bypass -File .\windows\install.ps1
```

Le script va :
1. vérifier Node.js et PostgreSQL ;
2. vous demander le **mot de passe du compte `postgres`** (étape 2), puis créer la base `octopus` et son compte avec un mot de passe aléatoire ;
3. télécharger les composants et compiler Octopus (quelques minutes) ;
4. créer les tables et vous demander le **mot de passe du compte `admin`** d'Octopus ;
5. créer deux tâches planifiées :
   - « Octopus », qui démarre l'application avec Windows et la relance si elle s'arrête ;
   - « Octopus - sauvegarde », qui sauvegarde la base chaque nuit à 2 h ;
6. ouvrir le port 80 dans le pare-feu Windows, pour le réseau de l'entreprise uniquement ;
7. démarrer Octopus et vérifier qu'il répond.

À la fin, le script affiche l'adresse à donner aux utilisateurs.

**Le port 80 est déjà utilisé ?** C'est souvent le cas si IIS est installé. Relancez avec un autre port :

```powershell
powershell -ExecutionPolicy Bypass -File .\windows\install.ps1 -Port 8080
```

L'adresse devient alors `http://pie-maint:8080`.

**Sauvegardes ailleurs que sur le disque C: ?** Ajoutez par exemple `-BackupDir "D:\Sauvegardes\Octopus"`. Pour sauvegarder sur un partage réseau (`\\NAS\Sauvegardes\Octopus`), le service informatique doit donner le droit d'écriture sur ce partage au **compte ordinateur** `PIE-MAINT$`, car les sauvegardes tournent sous le compte SYSTEM.

## Étape 5 — Première connexion et paramétrage

1. Depuis un poste du réseau, ouvrez **http://pie-maint**.
2. Connectez-vous avec `admin` et le mot de passe choisi à l'étape 4.
3. Dans **Paramétrage** :
   - **Sites et emplacements** : renommez « Site principal », puis créez vos bâtiments, ateliers et lignes ;
   - **Familles** : créez vos familles d'équipements ;
   - **Utilisateurs** : créez les comptes. Cochez « intervient sur les équipements » pour les techniciens.
4. Dans **Équipements**, créez vos machines.

Si `http://pie-maint` ne répond pas depuis un poste, essayez avec l'adresse IP du serveur, par exemple `http://192.168.1.20`. Si l'adresse IP fonctionne, demandez au service informatique d'ajouter `pie-maint` dans le DNS.

---

## Au quotidien

| besoin | quoi faire |
| --- | --- |
| Voir si Octopus tourne | Ouvrir `http://localhost/api/health` sur le serveur : la page doit afficher `{"ok":true}`. |
| Arrêter Octopus | PowerShell (administrateur) : `powershell -ExecutionPolicy Bypass -File C:\Octopus\windows\stop.ps1`. Ajoutez `-Disable` pour qu'il ne redémarre plus avec Windows. |
| Démarrer Octopus | `powershell -ExecutionPolicy Bypass -File C:\Octopus\windows\start.ps1` |
| Redémarrer Octopus | `stop.ps1` puis `start.ps1`, ou redémarrer le serveur. |
| Lire les journaux | Dossier `C:\Octopus\logs` : les fichiers les plus récents. |
| Sauvegarder tout de suite | PowerShell (administrateur) : `powershell -ExecutionPolicy Bypass -File C:\Octopus\windows\backup.ps1` |
| Vérifier les sauvegardes | Fichier `C:\Octopus\logs\sauvegardes.log` : une ligne « OK » par nuit. |

## Mettre à jour Octopus

1. Téléchargez la nouvelle version (ZIP) et décompressez-la **par-dessus** `C:\Octopus`, en remplaçant les fichiers. Le fichier `windows\octopus.env` et le dossier `logs` sont conservés.
2. Débloquez les fichiers : `Get-ChildItem -Recurse C:\Octopus | Unblock-File`
3. Lancez :

   ```powershell
   cd C:\Octopus
   powershell -ExecutionPolicy Bypass -File .\windows\update.ps1
   ```

Le script sauvegarde la base, arrête Octopus, recompile, met la base à jour et relance l'application.

### Mise à jour sans toucher à la base de données

Quand une version n'apporte que des écrans ou des corrections (aucun nouveau fichier dans `db\migrations`), vous pouvez la mettre en place sans sauvegarde ni modification de la base :

```powershell
cd C:\Octopus
powershell -ExecutionPolicy Bypass -File .\windows\update.ps1 -SansBase
```

Le script vérifie d'abord que la version ne demande aucun changement de base. Sinon, il s'arrête sans rien modifier et vous demande de relancer sans `-SansBase`.

## Restaurer une sauvegarde

⚠️ Toutes les données actuelles sont remplacées. Le script fait d'abord une sauvegarde de l'état actuel, par précaution.

```powershell
cd C:\Octopus
powershell -ExecutionPolicy Bypass -File .\windows\restore.ps1 -File "C:\Octopus-Sauvegardes\octopus_2027-01-15_0200.dump"
```

## Sécurité : à savoir

- Octopus est servi en **HTTP** sur le réseau local. Les mots de passe circulent donc en clair entre les postes et le serveur. C'est acceptable sur un réseau d'entreprise fermé. Le HTTPS pourra être ajouté ensuite, avec le certificat de l'entreprise.
- Le fichier `C:\Octopus\windows\octopus.env` contient le mot de passe de la base. Seuls les administrateurs et le compte SYSTEM peuvent le lire.
- Le pare-feu n'ouvre le port qu'aux réseaux « Domaine » et « Privé », jamais au réseau « Public ».

## Aide en ligne

Chaque écran d'Octopus a son aide : bouton **?** en haut à droite, ou touche **F1**. Le guide complet (comprendre Octopus, premiers pas selon le profil, préventif, stock, paramétrage, exploitation) est dans le menu du compte › **Aide et guide d'utilisation**, ou à l'adresse `/aide`.

## Tâches planifiées

Octopus lance lui-même ses tâches régulières, sans tâche Windows supplémentaire. Elles se règlent dans **Pilotage → Tâches planifiées** (profil administrateur) : fréquence (intervalle, certains jours à une heure donnée, une fois par mois), activation, lancement immédiat, historique des exécutions.

| Tâche | Par défaut |
| --- | --- |
| Création des BT préventifs à échéance | toutes les 30 minutes |
| Nettoyage des sessions expirées | chaque jour à 03:30 |
| Nettoyage de l'historique des tâches (plus de 6 mois) | le dimanche à 04:00 |

Les heures sont celles de l'usine (heure de Paris, changements d'heure compris). Si le serveur était arrêté à l'heure prévue, la tâche part dans la minute qui suit son redémarrage.

La **sauvegarde** reste une tâche Windows (« Octopus - sauvegarde », chaque nuit à 2 h) : son résultat s'affiche sur le même écran, avec une alerte s'il n'y a pas eu de sauvegarde réussie depuis 36 heures.

Pour couper la création automatique des BT préventifs (par exemple pendant une reprise de données), désactivez la tâche à l'écran, ou ajoutez `PREVENTIVE_AUTO=off` dans `windows\octopus.env` puis redémarrez Octopus. `JOBS_AUTO=off` arrête toutes les tâches.

## Éditions : logo et modèles Crystal

Dans **Paramétrage → Éditions** :
- **Logo des éditions** : le logo de l'entreprise imprimé en haut à gauche des documents (PNG, JPEG ou WebP, 1 Mo au maximum).
- **Modèles Crystal Reports** : vos fichiers `.rpt` conservés avec leurs versions. Octopus ne les exécute pas ; lier un modèle à une édition imprime son nom et sa version en pied de page.

Le logo et les modèles sont enregistrés dans la base de données : ils sont compris dans les sauvegardes et ne quittent jamais le serveur.

## Documents associés

Les documents joints aux équipements, aux plans préventifs et aux bons de travail (notices, plans, photos…) sont enregistrés **dans la base de données**, comme le logo : ils sont compris dans la sauvegarde nocturne. Limite : 20 Mo par fichier. Prévoyez la place correspondante sur le disque de la base et des sauvegardes (quelques Go pour plusieurs milliers de documents).

## En cas de problème

**« Cannot read properties of null (reading 'useContext') » pendant la compilation** : la compilation avait été lancée depuis un chemin écrit avec une autre casse que le vrai dossier (`C:\octopus` au lieu de `C:\Octopus`). Depuis la version du 21/12/2026, les scripts corrigent eux-mêmes la casse et repartent d'une compilation propre : relancez simplement la mise à jour.


| symptôme | cause probable | solution |
| --- | --- | --- |
| « Node.js est introuvable » | PowerShell a été ouvert avant l'installation de Node.js. | Fermer puis rouvrir PowerShell en administrateur. |
| « Connexion à PostgreSQL refusée » | Mauvais mot de passe du compte `postgres`. | Relancer `install.ps1` avec le bon mot de passe. |
| « Le port 80 est déjà utilisé » | IIS ou un autre site web tourne sur le serveur. | Relancer avec `-Port 8080`. |
| Échec pendant « npm ci » | Pas d'accès à Internet, ou proxy d'entreprise. | Vérifier l'accès à `registry.npmjs.org` ; avec un proxy : `npm config set proxy http://proxy:port` puis `npm config set https-proxy http://proxy:port`. |
| La page ne s'ouvre pas depuis les postes, mais `http://localhost` fonctionne sur le serveur | Pare-feu ou nom de serveur. | Essayer l'adresse IP ; vérifier que le réseau du serveur est en profil « Domaine » ou « Privé ». |
| « Une erreur est survenue » dans Octopus | Voir le journal. | Dernier fichier `*_erreurs.log` dans `C:\Octopus\logs`. |

### « Module … has no exported member » pendant la mise à jour

Un fichier d'une ancienne version est resté dans le dossier (décompresser une archive ne supprime jamais les fichiers retirés). Depuis la version du 22/12/2026, `update.ps1` supprime lui-même ces fichiers grâce à la liste `windows\fichiers.txt`. Pour une mise à jour faite avec un script plus ancien, supprimez le dossier indiqué dans le message (par exemple `Remove-Item -LiteralPath "C:\Octopus\app\(app)\parametres\magasins" -Recurse -Force`) puis relancez `update.ps1`.
