// Lecture du fichier CSV exporté par Hevy. Fonctions pures, tolérantes sur les noms de colonnes.
import { lireNombre, dateValide, semaineDeDate, idSeance, prescription, variante, estAllegee } from './calculs.js';
import { COMPOSITION, EXERCICES } from './programme.js';

const simple = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function lireCsv(texte) {
  texte = texte.replace(/^\ufeff/, '');
  const tete = texte.slice(0, (texte + '\n').search(/\r?\n/)).replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].sort((a, b) => tete.split(b).length - tete.split(a).length)[0];
  const lignes = [];
  let ligne = [], champ = '', cite = false;
  const finLigne = () => { ligne.push(champ); champ = ''; if (ligne.some(x => x !== '')) lignes.push(ligne); ligne = []; };
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (cite) { if (c !== '"') champ += c; else if (texte[i + 1] === '"') { champ += '"'; i++; } else cite = false; }
    else if (c === '"' && champ === '') cite = true;
    else if (c === sep) { ligne.push(champ); champ = ''; }
    else if (c === '\n') finLigne();
    else if (c !== '\r') champ += c;
  }
  finLigne();
  return lignes;
}

const COLONNES = {
  titre: ['title', 'workouttitle', 'workoutname', 'titre'], debut: ['starttime', 'start', 'date', 'workoutdate', 'debut'],
  exercice: ['exercisetitle', 'exercisename', 'exercise', 'exercice'], genre: ['settype', 'typedeserie'],
  kg: ['weightkg', 'weight', 'poidskg', 'chargekg'], lbs: ['weightlbs', 'weightlb'], reps: ['reps', 'repetitions'], rpe: ['rpe'],
  km: ['distancekm', 'distance'], miles: ['distancemiles', 'distancemi'], metres: ['distancemeters', 'distancem'], duree: ['durationseconds', 'seconds', 'duration', 'dureesecondes'],
};
const MOIS = [['jan'], ['feb', 'fev'], ['mar'], ['apr', 'avr'], ['may', 'mai'], ['jun', 'juin'], ['jul', 'juil'], ['aug', 'aou'], ['sep'], ['oct'], ['nov'], ['dec']];
export function lireDateHeure(t) {
  const s = simple(t), p = n => String(n).padStart(2, '0');
  const heure = /(\d{1,2}):(\d{2})/.exec(s), h = heure ? `${p(heure[1])}${heure[2]}` : '0000';
  let m, d;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) d = m[0];
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) d = `${m[3]}-${p(m[2])}-${p(m[1])}`;
  else if ((m = /(\d{1,2})\.? ([a-z]+)\.?,? (\d{4})/.exec(s)) || ((m = /([a-z]+)\.? (\d{1,2}),? (\d{4})/.exec(s)) && (m = [0, m[2], m[1], m[3]]))) {
    const i = MOIS.findIndex(l => l.some(x => m[2].startsWith(x)));
    d = `${m[3]}-${p(i + 1)}-${p(m[1])}`;
  }
  return dateValide(d) ? { date: d, heure: h } : null;
}

// Du plus précis au plus général : le premier motif reconnu gagne. null = reconnu mais non comparable.
const MOTIFS = [
  [/bulgar|split squat|fentes? bulgare/, 'fentes'], [/goblet/, 'goblet'], [/(front|smith|hack|sumo|overhead|box|avant|sissy|jump).*squat|squat.*(front|smith|hack|sumo|overhead|box|avant|machine|jump)/, null], [/^(back )?squat\b/, 'squat'],
  [/romanian|roumain/, 'roumain'], [/trap bar|hex bar/, 'trapBar'], [/sumo/, null], [/^deadlift|^souleve de terre/, 'souleve'],
  [/floor press|au sol/, 'haltSol'], [/(incline|decline|close|smith|dumbbell|haltere|machine).*(bench|couche)|(bench|couche).*(incline|decline|close|serre|smith|dumbbell|haltere|machine)/, null], [/bench press|developpe couche/, 'couche'],
  [/leg press|presse a cuisses/, 'presse'], [/leg curl/, 'legCurl'], [/dumbbell row|row.*dumbbell|rowing.*haltere/, 'rowingHaltere'], [/seated.*row|rowing assis/, 'rowingAssis'],
  [/straight arm|bras tendus/, 'tirageTendus'], [/lat pulldown|tirage vertical/, 'tirage'], [/lateral raise|elevations? laterale/, 'elevations'], [/face pull/, 'facePull'],
  [/standing calf|mollets debout/, 'mollets'], [/^plank|^planche/, 'planche'], [/dead bug/, 'deadBug'],
];
export const reconnaitre = nom => { const n = simple(nom); return MOTIFS.find(([m]) => m.test(n))?.[1] ?? null; };
const COURSE = /^(running|run|course|treadmill|tapis)\b/;

export function lireHevy(texte) {
  const [tete, ...lignes] = lireCsv(texte);
  const noms = (tete ?? []).map(t => simple(t).replace(/[^a-z]/g, '')), col = {};
  for (const [c, l] of Object.entries(COLONNES)) { const i = l.map(x => noms.indexOf(x)).find(x => x >= 0); if (i != null) col[c] = i; }
  if (col.debut == null || col.exercice == null) throw new Error("Colonnes non reconnues. Choisis le fichier CSV des séances exporté par Hevy.");
  const seances = new Map(), courses = [];
  let ignorees = 0;
  for (const l of lignes) {
    const v = c => col[c] == null ? '' : (l[col[c]] ?? '').trim(), n = c => lireNombre(v(c));
    const quand = lireDateHeure(v('debut')), nom = v('exercice');
    if (!quand || !nom) { ignorees++; continue; }
    const titre = v('titre'), id = `hevy-${quand.date}-${quand.heure}-${simple(titre).replace(/[^a-z0-9]+/g, '').slice(0, 40)}`;
    const km = n('km') ?? (n('miles') != null ? n('miles') * 1.609344 : n('metres') != null ? n('metres') / 1000 : null), secondes = n('duree');
    if (COURSE.test(simple(nom)) && km > 0 && secondes > 0) {
      courses.push({ id: `${id}-r${courses.length}`, date: quand.date, type: 'autre', km: Math.round(km * 100) / 100, secondes: Math.round(secondes), fcMoy: null, fcMax: null, effort: null, note: titre, source: 'hevy' });
      continue;
    }
    if (!seances.has(id)) seances.set(id, { id, date: quand.date, titre, associee: false, exercices: [] });
    if (/warm|echauf/.test(simple(v('genre')))) continue;
    const s = seances.get(id), charge = n('kg') ?? (n('lbs') != null ? Math.round(n('lbs') * 0.45359237 * 4) / 4 : null);
    let e = s.exercices.find(x => x.nom === nom);
    if (!e) s.exercices.push(e = { nom, cle: reconnaitre(nom), series: [] });
    e.series.push({ charge, reps: n('reps') ?? secondes, rpe: n('rpe'), valide: true });
  }
  return { seances: [...seances.values()].filter(s => s.exercices.length).sort((a, b) => a.id < b.id ? 1 : -1), courses, ignorees };
}

// Quelle séance du programme ? Le titre d'abord, sinon les mouvements reconnus.
export function devinerType(s) {
  const t = /(?:full ?body|seance)\s*([abc])\b/.exec(simple(s.titre));
  if (t) return t[1].toUpperCase();
  const cles = new Set(s.exercices.map(e => e.cle));
  if (cles.has('souleve') || cles.has('trapBar')) return 'B';
  if (cles.has('roumain') || cles.has('rowingAssis') || cles.has('couche') || cles.has('haltSol')) return 'C';
  return cles.has('squat') || cles.has('presse') ? 'A' : null;
}

export function versSeance(imp, type, reglages) {
  const q = semaineDeDate(reglages.reprises, imp.date);
  if (!q || !COMPOSITION[type]) return null;
  const { passage, semaine } = q, presc = prescription(type, semaine, reglages, { passage }), exercices = [];
  for (const e of imp.exercices) {
    const cle = type === 'C' && e.cle === 'squat' ? 'squatTech' : e.cle;
    if (!cle) continue;
    const f0 = presc.find(f => f.cle === cle) ?? presc.find(f => f.alt === cle || EXERCICES[f.emplacement].alt === cle || f.emplacement === cle);
    if (!f0 || exercices.some(x => x.emplacement === f0.emplacement)) continue;
    const f = variante(f0, cle, semaine, reglages, passage);
    exercices.push({ emplacement: f0.emplacement, cle, series: e.series, prevu: { series: f.series, repsMin: f.repsMin, repsMax: f.repsMax, charge: f.charge, test: f.test } });
  }
  return { id: idSeance(passage, semaine, type), passage, semaine, type, date: imp.date, faite: true, courte: false, allegee: estAllegee(semaine, passage, reglages), exercices };
}

// Même jour, distance à 5 % près et durée à 10 % près : très probablement la même course.
export const memeCourse = (a, b) => a.id === b.id || (a.date === b.date && Math.abs(a.km - b.km) <= .05 * Math.max(a.km, b.km) && Math.abs(a.secondes - b.secondes) <= .1 * Math.max(a.secondes, b.secondes));
export function trierCourses(existantes, lues) {
  const nouvelles = [];
  for (const c of lues) if (![...existantes, ...nouvelles].some(x => memeCourse(x, c))) nouvelles.push(c);
  return { nouvelles, doublons: lues.length - nouvelles.length };
}
