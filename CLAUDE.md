# Patrimoine : récap du projet

App web personnelle (budget, épargne, conseils), installée sur un iPhone depuis Safari avec « Sur l'écran d'accueil ». Elle est publiée par GitHub Pages depuis la branche `main`, dossier racine. Première version : 24 décembre 2026. Elle fonctionne sur l'iPhone.

**Ce dépôt est public.** Aucun chiffre personnel ici : ni code, ni tests, ni messages de commit, ni ce fichier.

## Ce qui a été fait
- Au départ, une app iOS native était prévue. Choix final : une page web, car tout doit rester gratuit, sans compte Apple payant.
- Moteur de calcul et de conseil, avec 86 tests réussis.
- Six écrans : Accueil, Budget, Projets, Comptes, Plan, Graphiques (Mon mois, Suivi et Projections). Plus les Réglages.
- Salaire et épargne saisis mois par mois ; un mois vide utilise le montant habituel.
- Option « payé en fin de mois » : à partir du jour de paie, salaire, versements et projets comptent pour le mois suivant (`moisEpargne`, champ `mois` des mouvements). Les dépenses restent dans leur mois.
- Projets : cagnottes séparées, liées à un livret (déjà comprises dans son solde) ou « à part » (ajoutées au patrimoine). Leur argent ne compte ni dans la précaution, ni dans les projections.
- Accueil personnalisable (blocs, ordre, couleur) et bloc « Où placer mon argent » du mois.
- « Mon mois » : graphique des flux (revenus, groupes, détail) pour chaque mois, prévu ou réel. Le toucher l'ouvre en plein écran, à l'horizontale (scène tournée en CSS, car une page web ne peut pas faire pivoter l'iPhone), avec zoom et déplacement. Le champ `groupe` d'une enveloppe est facultatif.
- Import de relevés CSV, export et restauration d'une sauvegarde, ouverture hors connexion.

## Fichiers
- `moteur.js` : calculs et règles, en fonctions pures, sans écran ni stockage
- `graphiques.js` : courbes et colonnes en SVG, bulle au toucher
- `app.js` : écrans et formulaires ; `style.css` : apparence ; `index.html` : page
- `parametres.json` : taux, plafonds et barèmes, avec date d'effet, source et statut
- `sw.js` : hors connexion ; `manifest.webmanifest` et icônes : installation
- `tests.html` et `tests.js` : tests du moteur, à ouvrir via un serveur local (pas en `file://`)

## Règles du conseiller
1. Précaution d'abord, sur le LDDS (montant réglable), puis ouverture de l'assurance-vie, puis projets sur le Livret A, puis long terme : part risquée sur le PEA, part stable sur l'assurance-vie en fonds en euros. Quand le plafond de versements du PEA est atteint, assurance-vie.
2. Précaution entamée : la reconstituer, PEA suspendu.
3. LEP inéligible (revenu fiscal de référence et parts) : transfert vers le LDDS.
4. PER : seulement pour la part de revenu net imposable au-dessus de la tranche à 11 %. Ne pas utiliser le revenu fiscal de référence, qui inclut les heures sup exonérées. Rappel en novembre.
5. Primes et 13e mois : mêmes priorités, hors du reste à vivre.
6. Alertes : budget dépassé, dépenses trop rapides, épargne sous le plan 2 mois de suite.
7. Loisirs non dépensés : proposés à l'épargne en fin de mois.
8. Projets : versement calculé d'après l'objectif et la date, retiré du reste à vivre, à côté du plan d'épargne. Support selon le délai, jamais la bourse pour un projet proche.
9. Salaire différent de l'habitude : proposer d'adapter l'épargne du mois seulement.
10. Niveau de risque choisi par l'utilisateur (`partRisque`, 60 % par défaut) ; répartition du mois affichée en sans risque, stable, risqué. Pas de nom de fonds ni d'action : l'utilisateur n'en veut pas.
11. Aucun rendement présenté comme garanti. Garder la mention « recommandations indicatives ».

## À respecter
- Gratuit, sans serveur. JavaScript simple, sans bibliothèque ni compilation.
- Les données sont dans le `localStorage` de l'iPhone (clé `patrimoine`, `version: 1`). Toute modification doit continuer à les lire sans rien perdre.
- Français, montants au format 1 234,56 €, mode sombre, taille de texte de l'iPhone respectée.
- Fichier ajouté à l'app : le mettre dans la liste de `sw.js` et changer le nom du cache.
- Seul un barème d'impôt au statut « confirmé » est utilisé. Celui des revenus 2026 est encore un projet : à vérifier après le vote.

## Façon de travailler
- L'utilisateur n'est pas développeur : expliquer simplement, une étape à la fois, en français.
- Lancer les tests avant de publier.
- Demander son accord avant de mettre à jour `main` : cela change l'app sur son téléphone.
- Lui rappeler d'exporter une sauvegarde avant une mise à jour importante.
- Ne jamais demander d'identifiants bancaires.

## Limites connues
- Pas de widgets, de Siri, de notifications ni de Face ID.
- Pas de synchronisation : chaque appareil a ses propres données. L'iPhone est l'appareil principal.
- Pas de connexion à la banque : il faudrait un agrégateur et une clé secrète, impossible dans une page publique. Piste gratuite à étudier : Enable Banking, avec un programme sur ordinateur.

## Idées en attente
- Rappels à ajouter au Calendrier de l'iPhone (à faire en premier)
- Verrouillage par Face ID
- Import CSV adapté au format de sa banque
- Autre app, dans un autre dépôt. Idées proposées : visite de diagnostic avec photos, calculette de structure, temps par affaire, carnet du bailleur, état des lieux, entretien maison et voiture, sport, repas et courses
