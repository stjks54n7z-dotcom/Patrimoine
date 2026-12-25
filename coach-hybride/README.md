# Coach hybride

Appli web installable sur iPhone pour suivre un programme de 12 semaines, force et course à pied. Elle fonctionne sans réseau, sans compte et sans traceur. Les données restent sur l'appareil.

## Mettre en ligne

1. Dans le dépôt GitHub : **Settings**, **Pages**, **Build and deployment**, **Source : GitHub Actions**.
2. Onglet **Actions**, **Tests et publication**, **Run workflow**. Ensuite, chaque changement sur `main` relance les tests, puis publie.

Le contenu de ce dossier doit être à la racine de son propre dépôt : GitHub ne lit les workflows qu'à cet endroit.

## Installer sur iPhone

Ouvrir l'adresse du site dans Safari, puis **Partager**, **Sur l'écran d'accueil**. Toujours utiliser l'icône ensuite : les données de l'icône et celles de Safari sont séparées.

**Supprimer l'icône peut effacer les données.** Exporter d'abord une sauvegarde : Réglages, Exporter mes données.

## Fichiers

- `site/js/programme.js` : le programme (séries, charges, courses, règles)
- `site/js/calculs.js` : dates, allures, 1RM, progression, conseils
- `site/js/sauvegarde.js` : format des données, migrations, export et import
- `site/js/stockage.js` : IndexedDB
- `site/js/ecran*.js` : un fichier par écran
- `site/js/hevy.js`, `sante.js`, `santeWorker.js` : lecture des fichiers importés
- `site/sw.js` : hors ligne et mises à jour
- `tests/` : tests avec des données inventées. `npm test`, sans rien installer (Node 22)

## À respecter

- Dépôt public : aucune donnée personnelle, sauvegarde ou clé, y compris dans les tests et les messages de commit.
- Fichier ajouté au site : le mettre dans la liste de `site/sw.js`. Un test le vérifie.
- Forme des données modifiée : augmenter `VERSION_SCHEMA` et ajouter une migration.
- Essai en local : `python3 -m http.server -d site`, puis `http://localhost:8000`.
