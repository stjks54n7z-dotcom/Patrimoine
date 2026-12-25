// Forme des données, migrations, export et import. Fonctions pures.
import { dateValide, dateLocale, lundiDe, nouvelleReprise } from './calculs.js';
import { DEFAUTS, EXERCICES, TYPES_COURSE } from './programme.js';

export const VERSION_SCHEMA = 1;
export const COLLECTIONS = ['seances', 'courses', 'bilans', 'importees'];

// MIGRATIONS[n] transforme des données de version n + 1 en version n + 2.
// Pour changer la forme des données : augmenter VERSION_SCHEMA et ajouter une fonction ici, sans modifier les anciennes.
export const MIGRATIONS = [];
export function migrer(donnees, version, migrations = MIGRATIONS) {
  return migrations.slice(version - 1).reduce((d, m) => m(d), donnees);
}

export const reglagesDefaut = () => ({
  modifieLe: 0, reprises: [{ debut: DEFAUTS.debut, semaine: 1 }], temps5km: DEFAUTS.temps5km,
  epauleSensible: true, accordKine: false, facteurs: {}, allegees: [], ignores: [],
});

/* ---------- Contrôle de chaque champ : un fichier importé peut contenir n'importe quoi ---------- */
const num = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null;
const ent = (x, min, max) => Number.isInteger(x) ? num(x, min, max) : null;
const txt = (x, max = 2000) => typeof x === 'string' ? x.slice(0, max) : '';
const liste = x => Array.isArray(x) ? x : [];
const idOk = x => typeof x === 'string' && /^[\w.:+-]{1,120}$/.test(x);
const temps = x => num(x, 0, 1e14) ?? 0;

const serie = s => ({ charge: num(s?.charge, 0, 1000), reps: num(s?.reps, 0, 1000), rpe: num(s?.rpe, 0, 10), valide: s?.valide === true });
const exercice = e => {
  if (!e || !Object.hasOwn(EXERCICES, e.cle) || !Object.hasOwn(EXERCICES, e.emplacement)) return null;
  const p = e.prevu ?? {};
  return {
    emplacement: e.emplacement, cle: e.cle, series: liste(e.series).slice(0, 30).map(serie),
    prevu: { series: ent(p.series, 1, 30) ?? 1, repsMin: ent(p.repsMin, 0, 1000) ?? 0, repsMax: ent(p.repsMax, 0, 1000) ?? 0, charge: num(p.charge, 0, 1000), test: p.test === true },
  };
};

export const NORMALISER = {
  seances(s) {
    const passage = ent(s?.passage, 0, 1000), semaine = ent(s?.semaine, 1, 12);
    if (passage == null || semaine == null || !['A', 'B', 'C', 'R'].includes(s.type) || !dateValide(s.date)) return null;
    return { id: `${passage}-${semaine}-${s.type}`, passage, semaine, type: s.type, date: s.date, faite: s.faite === true, courte: s.courte === true,
      allegee: s.allegee === true, exercices: liste(s.exercices).slice(0, 20).map(exercice).filter(Boolean), modifieLe: temps(s.modifieLe) };
  },
  courses(c) {
    if (!idOk(c?.id) || !dateValide(c.date) || !Object.hasOwn(TYPES_COURSE, c.type)) return null;
    const km = num(c.km, 0.01, 1000), secondes = num(c.secondes, 1, 864000);
    if (km == null || secondes == null) return null;
    return { id: c.id, date: c.date, type: c.type, km, secondes, fcMoy: num(c.fcMoy, 20, 260), fcMax: num(c.fcMax, 20, 260),
      effort: num(c.effort, 0, 10), note: txt(c.note), source: ['sante', 'hevy'].includes(c.source) ? c.source : 'saisie', modifieLe: temps(c.modifieLe) };
  },
  bilans(b) {
    if (!dateValide(b?.lundi) || lundiDe(b.lundi) !== b.lundi) return null;
    return { id: b.lundi, lundi: b.lundi, fatigue: num(b.fatigue, 0, 10), sommeil: num(b.sommeil, 0, 24), epaule: num(b.epaule, 0, 10), remarque: txt(b.remarque), modifieLe: temps(b.modifieLe) };
  },
  // Séances venues de Hevy.
  importees(i) {
    if (!idOk(i?.id) || !dateValide(i.date)) return null;
    return { id: i.id, date: i.date, titre: txt(i.titre, 200), associee: i.associee === true, modifieLe: temps(i.modifieLe),
      exercices: liste(i.exercices).slice(0, 60).map(e => ({ nom: txt(e?.nom, 200), cle: Object.hasOwn(EXERCICES, e?.cle) ? e.cle : null, series: liste(e?.series).slice(0, 60).map(serie) })) };
  },
};

export function normaliserReglages(r) {
  const d = reglagesDefaut();
  if (!r || typeof r !== 'object') return d;
  const reprises = liste(r.reprises).filter(x => dateValide(x?.debut) && lundiDe(x.debut) === x.debut && ent(x.semaine, 1, 12))
    .reduce((acc, x) => nouvelleReprise(acc, x.debut, x.semaine), []);
  const facteurs = {};
  for (const [c, f] of Object.entries(r.facteurs ?? {})) if (Object.hasOwn(EXERCICES, c) && num(f, -1000, 1000) != null) facteurs[c] = f;
  const textes = x => liste(x).filter(idOk).slice(-500);
  return { modifieLe: temps(r.modifieLe), reprises: reprises.length ? reprises : d.reprises, temps5km: num(r.temps5km, 600, 7200) ?? d.temps5km,
    epauleSensible: r.epauleSensible !== false, accordKine: r.accordKine === true, facteurs, allegees: textes(r.allegees), ignores: textes(r.ignores) };
}

/* ---------- Export ---------- */
export function exporter(donnees, maintenant = new Date()) {
  const sortie = { application: 'coach-hybride', schema: VERSION_SCHEMA, exporteLe: maintenant.toISOString(), reglages: donnees.reglages };
  for (const c of COLLECTIONS) sortie[c] = donnees[c];
  return JSON.stringify(sortie, null, 1);
}
export const nomFichier = (maintenant = new Date()) => `coach-hybride-${dateLocale(maintenant)}.json`;

/* ---------- Import ---------- */
export function lireSauvegarde(texte) {
  let brut;
  try { brut = JSON.parse(texte); } catch { throw new Error("Ce fichier n'est pas une sauvegarde lisible."); }
  if (brut?.application !== 'coach-hybride' || !Number.isInteger(brut.schema) || brut.schema < 1) throw new Error("Ce fichier ne vient pas de Coach hybride.");
  if (brut.schema > VERSION_SCHEMA) throw new Error("Cette sauvegarde vient d'une version plus récente. Mets d'abord l'appli à jour.");
  const d = migrer(brut, brut.schema);
  const donnees = { reglages: normaliserReglages(d.reglages) };
  let ignorees = 0;
  for (const c of COLLECTIONS) {
    const uniques = new Map();
    for (const x of liste(d[c])) { const n = NORMALISER[c](x); if (n) uniques.set(n.id, n); else ignorees++; }
    donnees[c] = [...uniques.values()];
  }
  return { donnees, ignorees, exporteLe: dateValide(String(brut.exporteLe).slice(0, 10)) ? brut.exporteLe.slice(0, 10) : null };
}

// Fusion : rien n'est supprimé ; pour un même élément, la version modifiée le plus récemment gagne.
export function fusionner(local, importe) {
  const r = { reglages: importe.reglages.modifieLe > local.reglages.modifieLe ? importe.reglages : local.reglages };
  for (const c of COLLECTIONS) {
    const m = new Map(local[c].map(x => [x.id, x]));
    for (const x of importe[c]) if (!m.has(x.id) || x.modifieLe > m.get(x.id).modifieLe) m.set(x.id, x);
    r[c] = [...m.values()];
  }
  return r;
}
