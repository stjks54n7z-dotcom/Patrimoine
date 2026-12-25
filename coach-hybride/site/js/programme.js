// Données du programme de 12 semaines. Aucun calcul ici : pour changer le programme, on change ce fichier.

export const BLOCS = [
  { numero: 1, nom: 'Reprendre le rythme', de: 1, a: 4, but: 'Volume et technique.' },
  { numero: 2, nom: 'Construire la force', de: 5, a: 8, but: 'Plus lourd, moins de reps.' },
  { numero: 3, nom: 'Intensifier', de: 9, a: 12, but: 'Séries courtes, affûtage et tests.' },
];

export const SEMAINES_ALLEGEES = [4, 8, 12];

export const SEANCES = {
  A: { nom: 'Full body A', accent: 'Squat' },
  B: { nom: 'Full body B', accent: 'Soulevé de terre' },
  C: { nom: 'Full body C', accent: 'Technique et développé' },
  R: { nom: 'Course R', accent: 'Course à pied' },
};

// [séries, reps, charge en kg], une ligne par semaine. charge null = test.
const T = (series, reps) => ({ series, reps, charge: null, test: true });
const L = (series, reps, charge) => ({ series, reps, charge });
export const PRINCIPAUX = {
  squat: [L(5, 5, 80), L(5, 5, 82.5), L(5, 5, 85), L(3, 5, 70), L(4, 4, 87.5), L(4, 4, 90), L(4, 4, 92.5), L(3, 4, 75), L(4, 3, 92.5), L(4, 3, 95), L(3, 3, 97.5), T(1, 3)],
  souleve: [L(4, 5, 100), L(4, 5, 105), L(4, 5, 107.5), L(3, 4, 90), L(4, 4, 110), L(4, 4, 112.5), L(4, 4, 115), L(3, 3, 95), L(4, 3, 117.5), L(4, 3, 120), L(3, 3, 122.5), T(1, 3)],
  squatTech: [L(3, 6, 67.5), L(3, 6, 70), L(3, 6, 72.5), L(2, 5, 60), L(3, 6, 75), L(3, 6, 77.5), L(3, 6, 77.5), L(2, 5, 65), L(3, 6, 77.5), L(3, 6, 80), L(3, 6, 82.5), L(2, 5, 70)],
  // Semaines 1 à 4 : haltères au sol (null = pas de couché barre).
  couche: [null, null, null, null, L(4, 5, 45), L(4, 5, 47.5), L(4, 5, 50), L(3, 5, 40), L(4, 4, 52.5), L(4, 4, 55), L(4, 3, 57.5), T(1, 5)],
};

// Fiche de chaque exercice.
//  base    : charge par palier de semaines [à partir de la semaine, kg]
//  allege  : charge des semaines allégées
//  unite   : 'barre', 'paire' (2 x n kg), 'kg', 'ajout' (barre + n kg), 'libre' (charge non fixée)
//  inc     : hausse proposée ; pas : arrondi des charges ; haut : haut du corps ; epaule : sollicite l'épaule
export const EXERCICES = {
  squat: { nom: 'Squat', unite: 'barre', inc: 2.5, pas: 2.5, repos: 180, reposTexte: '3 min', alt: 'presse' },
  souleve: { nom: 'Soulevé de terre', unite: 'barre', inc: 2.5, pas: 2.5, repos: 210, reposTexte: '3-4 min', alt: 'trapBar' },
  squatTech: { nom: 'Squat technique', unite: 'barre', inc: 2.5, pas: 2.5, repos: 180, reposTexte: '3 min', alt: 'goblet' },
  couche: { nom: 'Développé couché barre', unite: 'barre', inc: 1.25, pas: 1.25, haut: true, epaule: true, repos: 180, reposTexte: '3 min', alt: 'haltSol' },
  haltSol: { nom: 'Développé haltères au sol', unite: 'paire', inc: 1.25, pas: 0.25, haut: true, epaule: true, repos: 120, reposTexte: '2 min', reps: [8, 10], base: [[1, 20]], allege: 16, alt: 'pompes' },

  devHalteres: { nom: 'Développé haltères prise neutre', unite: 'paire', inc: 1.25, pas: 0.25, haut: true, epaule: true, reps: [8, 10], base: [[1, 22]], allege: 18, rir: '3', alt: 'pompes' },
  rowingHaltere: { nom: 'Rowing haltère', unite: 'kg', inc: 1.25, pas: 0.25, haut: true, reps: [8, 10], base: [[1, 30]], allege: 26, alt: 'rowingPoitrine' },
  elevations: { nom: 'Élévations latérales légères', unite: 'kg', leger: true, haut: true, epaule: true, reps: [12, 15], base: [[1, 4]], chargeMax: 6, pas: 0.25, alt: 'facePull' },
  mollets: { nom: 'Mollets debout', unite: 'libre', inc: 2.5, reps: [10, 15], note: 'Descente en 3 s.', alt: 'molletsPresse' },

  tirage: { nom: 'Tirage vertical prise neutre', unite: 'kg', inc: 1.25, pas: 0.25, haut: true, epaule: true, reps: [8, 10], base: [[1, 52], [5, 59]], allege: 45, note: 'Sans gêne.', alt: 'tirageTendus' },
  fentes: { nom: 'Fentes bulgares', unite: 'paire', inc: 2.5, pas: 0.25, reps: [8, 8], parJambe: true, base: [[1, 10], [5, 14]], allege: 8, alt: 'monteesBanc' },
  landmine: { nom: 'Développé landmine', unite: 'ajout', inc: 2.5, pas: 1.25, haut: true, epaule: true, reps: [8, 10], base: [[1, 0]], allege: 0, note: 'Barre seule, puis +2,5 kg.', alt: 'elevationsOmoplate' },
  planche: { nom: 'Planche', unite: 'aucune', duree: true, reps: [30, 45], repos: 60, reposTexte: '1 min', alt: 'deadBug' },

  roumain: { nom: 'Soulevé de terre roumain', unite: 'barre', inc: 2.5, pas: 2.5, reps: [8, 8], base: [[1, 70], [5, 75], [9, 80]], allege: 60, alt: 'legCurl' },
  rowingAssis: { nom: 'Rowing assis', unite: 'kg', inc: 1.25, pas: 0.25, haut: true, reps: [10, 10], base: [[1, 52], [5, 59]], allege: 45, alt: 'rowingMachine' },
  facePull: { nom: 'Face pull léger', unite: 'libre', leger: true, haut: true, epaule: true, reps: [15, 15], alt: 'oiseau' },

  // Alternatives : même nombre de séries et de reps, charge choisie par l'utilisateur.
  presse: { nom: 'Presse à cuisses', unite: 'libre', inc: 2.5 },
  trapBar: { nom: 'Soulevé trap bar', unite: 'libre', inc: 2.5 },
  goblet: { nom: 'Goblet squat', unite: 'libre', inc: 2.5 },
  pompes: { nom: 'Pompes mains surélevées', unite: 'aucune', haut: true },
  rowingPoitrine: { nom: 'Rowing poitrine appuyée', unite: 'libre', inc: 1.25, haut: true },
  molletsPresse: { nom: 'Mollets à la presse', unite: 'libre', inc: 2.5 },
  tirageTendus: { nom: 'Tirage bras tendus léger', unite: 'libre', leger: true, haut: true },
  monteesBanc: { nom: 'Montées sur banc', unite: 'libre', inc: 2.5 },
  elevationsOmoplate: { nom: "Élévations dans le plan de l'omoplate", unite: 'libre', leger: true, haut: true },
  deadBug: { nom: 'Dead bug', unite: 'aucune' },
  legCurl: { nom: 'Leg curl', unite: 'libre', inc: 2.5 },
  rowingMachine: { nom: 'Rowing machine', unite: 'libre', inc: 1.25, haut: true },
  oiseau: { nom: 'Oiseau léger', unite: 'libre', leger: true, haut: true },
};

export const COMPOSITION = {
  A: ['squat', 'devHalteres', 'rowingHaltere', 'elevations', 'mollets'],
  B: ['souleve', 'tirage', 'fentes', 'landmine', 'planche'],
  C: ['squatTech', 'couche', 'roumain', 'rowingAssis', 'facePull'],
};
// Version 25 min : le premier mouvement, puis deux exercices secondaires enchaînés.
export const VERSION_COURTE = {
  A: ['squat', 'devHalteres', 'rowingHaltere'],
  B: ['souleve', 'tirage', 'fentes'],
  C: ['squatTech', 'roumain', 'rowingAssis'],
};

export const SERIES_SECONDAIRES = 3;
export const SERIES_ALLEGEES = 2;
export const REPOS_SECONDAIRE = { repos: 90, reposTexte: '1 min 30' };

export const COURSES = [
  { type: 'facile', titre: 'Footing facile, 40 min', allures: ['facile'] },
  { type: 'fractionne', titre: '30 s rapides / 30 s trot', detail: '15 min faciles, 2 x 8 x (30 s rapides / 30 s trot) avec 3 min faciles entre les blocs, 8 min faciles.', allures: ['facile', 'rapide'], rapide: true },
  { type: 'longue', titre: 'Sortie longue facile, 55 min', allures: ['facile'] },
  { type: 'test5', titre: 'Test 5 km', detail: '15 min faciles, 3 accélérations de 15 s, puis 5 km au chrono.', allures: ['facile'], rapide: true },
  { type: 'seuil', titre: 'Seuil 3 x 8 min', detail: '12 min faciles, 3 x 8 min (2 min de trot), 8 min faciles.', allures: ['facile', 'seuil'], rapide: true },
  { type: 'longue', titre: 'Sortie longue facile, 65 min', allures: ['facile'] },
  { type: 'fractionne', titre: '4 x 1 km', detail: '15 min faciles, 4 x 1 km (2 min de trot), 8 min faciles.', allures: ['facile', 'km'], rapide: true },
  { type: 'facile', titre: 'Footing allégé, 35 min', allures: ['facile'] },
  { type: 'seuil', titre: 'Seuil 3 x 10 min', detail: '12 min faciles, 3 x 10 min (2 min de trot), 8 min faciles.', allures: ['facile', 'seuil'], rapide: true },
  { type: 'longue', titre: '60 min faciles, puis 10 min à allure 10 km', detail: '60 min faciles, 10 min à allure 10 km, 5 min faciles.', allures: ['facile', 'dix'] },
  { type: 'fractionne', titre: '5 x 1 km', detail: '15 min faciles, 5 x 1 km (2 min de trot), 8 min faciles.', allures: ['facile', 'km'], rapide: true },
  { type: 'test10', titre: 'Test 10 km', detail: 'Test 10 km après 10 min faciles.', allures: ['facile', 'dix'], rapide: true },
];
export const COURSE_COURTE = '25 min faciles, qui valident la semaine.';
export const COURSE_BONUS = 'Une course facile de 25 à 35 min en bonus, seulement si tu en as envie.';

export const TYPES_COURSE = {
  facile: 'Footing facile', longue: 'Sortie longue', fractionne: 'Fractionné', seuil: 'Seuil',
  test5: 'Test 5 km', test10: 'Test 10 km', autre: 'Autre course',
};

// Multiplicateurs de l'allure sur 5 km.
export const ALLURES = {
  facile: { nom: 'Facile', mult: [1.27, 1.40] },
  seuil: { nom: 'Seuil', mult: [1.04, 1.08] },
  dix: { nom: 'Allure 10 km', mult: [1.043] },
  km: { nom: '1 km', mult: [0.965, 0.995] },
  rapide: { nom: '30 s rapides', mult: [0.89, 0.935] },
};
export const REPERE_FACILE = 'Facile = tu peux parler en phrases complètes. Ce critère passe avant la fréquence cardiaque.';
export const OBJECTIF = 'Objectif suivant : 10 km en moins de 55 min, soit 5:30/km, fin juillet 2027.';

export const CONSEIL_SEMAINE = 'Si possible : un jour sans full body entre deux full body, et au moins 24 h entre un full body et une course rapide.';

export const REGLES = [
  'Toutes les séries validées avec au moins 2 reps en réserve : +2,5 kg proposés (+1,25 kg pour le haut du corps).',
  'Sinon, on garde la charge. Deux échecs de suite : -10 % proposés.',
  "Un seul paramètre augmente à la fois. Pour une fourchette comme 8-10, on monte d'abord les reps, puis la charge.",
  'Fatigue à 8/10 ou plus deux semaines de suite : semaine allégée proposée.',
  'Plus de 2 semaines sans séance : reprise une ou deux semaines plus tôt proposée.',
  "Gêne à l'épaule au-delà de 3/10 : exercice alternatif proposé.",
  "L'appli propose, tu décides.",
];
export const SECURITE = [
  { quoi: 'Douleur persistante, crampes inhabituelles ou fourmillements', faire: 'Arrête et contacte ton médecin.' },
  { quoi: 'Douleur dans la poitrine, malaise, spasmes ou gêne respiratoire', faire: 'Arrête et appelle le 15 ou le 112.', urgent: true },
];

export const DEFAUTS = { debut: '2026-12-28', temps5km: 28 * 60 + 31 };
