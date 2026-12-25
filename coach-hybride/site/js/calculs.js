// Calculs et règles, en fonctions pures : ni écran, ni stockage.
import * as P from './programme.js';

/* ---------- Dates : chaînes locales AAAA-MM-JJ, calculées en UTC pour ignorer les changements d'heure ---------- */
const JOUR = 86400000;
const versMs = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const depuisMs = ms => new Date(ms).toISOString().slice(0, 10);
export const dateValide = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(versMs(d)) && depuisMs(versMs(d)) === d;
export const ajouterJours = (d, n) => depuisMs(versMs(d) + n * JOUR);
export const ecartJours = (a, b) => Math.round((versMs(b) - versMs(a)) / JOUR);
export const lundiDe = d => ajouterJours(d, -((new Date(versMs(d)).getUTCDay() + 6) % 7));
export function dateLocale(m = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}`;
}
const fmt = o => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' });
const F_COURT = fmt({ day: 'numeric', month: 'short' });
const F_LONG = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const F_JOUR = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const dateCourte = d => F_COURT.format(versMs(d));
export const dateLongue = d => F_LONG.format(versMs(d));
export const dateJour = d => F_JOUR.format(versMs(d));

/* ---------- Nombres et durées ---------- */
// Virgule ou point décimal. Vide ou illisible : null.
export function lireNombre(t) {
  const s = String(t ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return Number(s);
}
export const nombre = (n, dec = 2) => n == null ? '' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: dec }).format(n);
export function duree(s) {
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}
export const allureCourse = (secondes, km) => secondes > 0 && km > 0 ? Math.round(secondes / km) : null;

/* ---------- Allures ---------- */
export const allure5km = temps => Math.round(temps / 5);
export function allures(temps5km) {
  const a = allure5km(temps5km), r = {};
  for (const [cle, { nom, mult }] of Object.entries(P.ALLURES)) {
    const bornes = mult.map(m => Math.round(a * m));
    r[cle] = { nom, bornes, texte: bornes.map(duree).join(' à ') + '/km' };
  }
  return r;
}

/* ---------- 1RM estimé (Epley) ---------- */
export const epley = (charge, reps) => !(charge > 0) || !(reps >= 1) ? null : reps === 1 ? charge : charge * (1 + reps / 30);

/* ---------- Semaines du programme ----------
   reprises : [{ debut: lundi, semaine: n }]. La première est le départ. Chaque reprise ajoute un « passage » :
   refaire la semaine 3 ne touche donc pas à ce qui a été noté la première fois. */
export const nouvelleReprise = (reprises, lundi, semaine) =>
  [...reprises.filter(r => r.debut < lundi), { debut: lundi, semaine }];

export function semaineDeDate(reprises, date) {
  let passage = -1;
  reprises.forEach((r, i) => { if (r.debut <= date) passage = i; });
  if (passage < 0) return null; // avant le programme
  const r = reprises[passage];
  const semaine = r.semaine + Math.floor(ecartJours(r.debut, date) / 7);
  return semaine > 12 ? null : { passage, semaine };
}
export function semaineCourante(reprises, date) {
  const s = semaineDeDate(reprises, date);
  if (s) return { ...s, etat: 'en cours' };
  if (date < reprises[0].debut) return { passage: 0, semaine: reprises[0].semaine, etat: 'avant' };
  return { passage: reprises.length - 1, semaine: 12, etat: 'fini' };
}
// Passage affiché pour une semaine : le plus récent qui la contient.
export function passageDe(reprises, semaine) {
  for (let i = reprises.length - 1; i > 0; i--) if (reprises[i].semaine <= semaine) return i;
  return 0;
}
export const lundiDeSemaine = (reprises, passage, semaine) =>
  ajouterJours(reprises[passage].debut, (semaine - reprises[passage].semaine) * 7);
export const idSeance = (passage, semaine, type) => `${passage}-${semaine}-${type}`;

/* ---------- Charges et prescriptions ---------- */
const arrondi = (x, pas) => Math.round((x + 1e-9) / pas) * pas;
const palier = (base, semaine) => base.filter(([s]) => s <= semaine).at(-1)[1];

// Charge de référence de base (celle du début), avant réglage personnel.
export function referenceDefaut(cle) {
  if (P.PRINCIPAUX[cle]) return P.PRINCIPAUX[cle].find(Boolean).charge;
  return P.EXERCICES[cle].base?.[0][1] ?? null;
}
export const CLES_REFERENCE = Object.keys(P.EXERCICES).filter(c => referenceDefaut(c) != null);

// facteurs : rapport à la charge prévue. Pour « barre + n kg », c'est un ajout en kg.
function adapter(cle, charge, facteurs) {
  if (charge == null) return null;
  const e = P.EXERCICES[cle], f = facteurs?.[cle];
  if (f == null) return charge;
  if (e.unite === 'ajout') return Math.max(0, charge + f);
  return arrondi(charge * f, e.pas);
}
export const referenceDe = (cle, facteurs) => adapter(cle, referenceDefaut(cle), facteurs);
export function facteurPour(cle, chargePrevueDeBase, voulue) {
  return P.EXERCICES[cle].unite === 'ajout' ? voulue - chargePrevueDeBase : voulue / chargePrevueDeBase;
}

export const estAllegee = (semaine, passage, reglages) =>
  P.SEMAINES_ALLEGEES.includes(semaine) || !!reglages.allegees?.includes(`${passage}-${semaine}`);

function fiche(cle, semaine, ctx) {
  const e = P.EXERCICES[cle], { allegee, bloc, facteurs } = ctx;
  const commun = {
    cle, nom: e.nom, unite: e.unite, inc: e.inc ?? null, leger: !!e.leger, haut: !!e.haut, epaule: !!e.epaule,
    note: e.note ?? '', parJambe: !!e.parJambe, duree: !!e.duree, alt: e.alt ?? null, allegee, test: false,
    repos: e.repos ?? P.REPOS_SECONDAIRE.repos, reposTexte: e.reposTexte ?? P.REPOS_SECONDAIRE.reposTexte,
  };
  const table = P.PRINCIPAUX[cle];
  if (table) {
    // Semaine allégée à la demande : on prend la ligne allégée du bloc (semaine 8 pour le bloc 3, la 12 étant un test).
    const ligne = table[(ctx.surDemande ? Math.min(bloc * 4, 8) : semaine) - 1];
    if (!ligne) return null;
    const effort = ligne.test ? (cle === 'couche' ? '2 reps en réserve, sans gêne' : '1-2 reps en réserve')
      : allegee && semaine !== 12 ? 'RPE 6, 4 reps en réserve'
        : { squat: 'RPE 7-8', souleve: 'RPE 7-8', squatTech: 'RPE 6-7', couche: 'RPE 7' }[cle];
    return { ...commun, principal: true, test: !!ligne.test, series: ligne.series, repsMin: ligne.reps, repsMax: ligne.reps,
      chargeBase: ligne.charge, charge: adapter(cle, ligne.charge, facteurs), effort };
  }
  const base = e.base ? (allegee ? e.allege ?? palier(e.base, semaine) : palier(e.base, semaine)) : null;
  return { ...commun, principal: false, series: allegee ? P.SERIES_ALLEGEES : P.SERIES_SECONDAIRES,
    repsMin: e.reps[0], repsMax: e.reps[1], chargeBase: base, charge: adapter(cle, base, facteurs),
    chargeMax: e.chargeMax ?? null, effort: `${allegee ? '4' : e.rir ?? '2-3'} reps en réserve` };
}

export const coucheAutorise = reglages => !reglages.epauleSensible || !!reglages.accordKine;

export function prescription(type, semaine, reglages, { passage = 0, courte = false } = {}) {
  const allegee = estAllegee(semaine, passage, reglages);
  const ctx = { allegee, surDemande: allegee && !P.SEMAINES_ALLEGEES.includes(semaine), bloc: Math.ceil(semaine / 4), facteurs: reglages.facteurs };
  const cles = (courte ? P.VERSION_COURTE : P.COMPOSITION)[type];
  return cles.map((cle, i) => {
    let f;
    if (cle === 'couche' && (semaine <= 4 || !coucheAutorise(reglages))) {
      f = fiche('haltSol', semaine, ctx);
      if (semaine > 4) f.remplace = 'couche';
    } else f = fiche(cle, semaine, ctx);
    f.emplacement = cle;
    if (courte) f.series = i === 0 ? Math.min(3, f.series) : 2;
    return f;
  });
}

// Même travail avec un autre exercice.
export function variante(presc, cle, semaine, reglages, passage = 0) {
  if (cle === presc.cle) return presc;
  const e = P.EXERCICES[cle];
  if (e.base) { // haltères au sol à la place du couché barre
    const allegee = estAllegee(semaine, passage, reglages);
    return { ...fiche(cle, semaine, { allegee, facteurs: reglages.facteurs }), emplacement: presc.emplacement };
  }
  return { ...presc, cle, nom: e.nom, unite: e.unite, inc: e.inc ?? null, leger: !!e.leger, haut: !!e.haut, epaule: false, note: '',
    charge: null, chargeBase: null, chargeMax: null, test: false, duree: false,
    parJambe: cle === 'monteesBanc',
    ...(presc.duree ? { repsMin: 8, repsMax: 12 } : {}),
    effort: presc.test ? '2-3 reps en réserve' : presc.effort };
}

export function texteCharge(f, charge = f.charge) {
  if (f.unite === 'aucune') return '';
  if (charge == null) return f.test ? 'charge du test à choisir' : f.leger ? 'charge légère' : 'charge libre';
  if (f.unite === 'paire') return `2x${nombre(charge)} kg`;
  if (f.unite === 'ajout') return charge ? `barre + ${nombre(charge)} kg` : 'barre seule';
  if (f.chargeMax > charge && charge === f.charge) return `${nombre(charge)}-${nombre(f.chargeMax)} kg`;
  return `${nombre(charge)} kg`;
}
export function texteSeries(f) {
  const r = f.repsMin === f.repsMax ? f.repsMin : `${f.repsMin}-${f.repsMax}`;
  return `${f.series}x${r}${f.duree ? ' s' : ''}${f.parJambe ? ' par jambe' : ''}`;
}

/* ---------- Progression ---------- */
export const RPE_MAX = 8; // RPE 8 = 2 reps en réserve

// series : [{ charge, reps, rpe, valide }] ; prevu : { series, repsMin, repsMax }
export function evaluer(series, prevu) {
  const v = series.filter(s => s.valide);
  if (!v.length) return null;
  const charges = v.map(s => s.charge).filter(c => c != null);
  const rate = v.some(s => (s.reps ?? 0) < prevu.repsMin || s.rpe > RPE_MAX);
  let resultat = 'partiel', raison = '';
  if (rate) { resultat = 'echec'; raison = 'reps manquantes ou moins de 2 reps en réserve'; }
  else if (v.length < prevu.series) raison = 'toutes les séries ne sont pas validées';
  else if (v.some(s => s.rpe == null)) raison = 'RPE non noté';
  else if (v.some(s => s.reps < prevu.repsMax)) raison = 'il reste des reps à gagner dans la fourchette';
  else { resultat = 'reussi'; raison = 'séries validées avec au moins 2 reps en réserve'; }
  return { resultat, raison, charge: charges.length ? (rate ? Math.max(...charges) : Math.min(...charges)) : null };
}

// bilans : résultats d'evaluer(), du plus récent au plus ancien.
export function proposer(bilans, { inc, pas = 0.25 }) {
  const b = bilans.filter(x => x?.charge != null);
  if (!b.length) return null;
  const [d, avant] = b;
  if (d.resultat === 'reussi') return { action: 'augmenter', charge: d.charge + inc, raison: d.raison };
  // Une baisse déjà faite entre deux échecs remet le compte à zéro.
  if (d.resultat === 'echec' && avant?.resultat === 'echec' && avant.charge <= d.charge)
    return { action: 'baisser', charge: Math.floor(d.charge * 0.9 / pas + 1e-9) * pas, raison: 'deux échecs de suite' };
  return { action: 'garder', charge: d.charge, raison: d.raison };
}

// Proposition à afficher pour un exercice prévu : seulement si elle diffère du plan, et jamais en semaine allégée ou de test.
// historique : [{ series, prevu, allegee }] du plus récent au plus ancien.
export function propositionPour(presc, historique) {
  if (presc.allegee || presc.test || presc.leger || !presc.inc || presc.unite === 'aucune') return null;
  const h = historique.filter(x => !x.allegee && !x.prevu.test && x.series.some(s => s.valide));
  if (!h.length) return null;
  const p = proposer(h.map(x => evaluer(x.series, x.prevu)), { inc: presc.inc, pas: P.EXERCICES[presc.cle].pas ?? 1.25 });
  if (!p) return null;
  if (P.EXERCICES[presc.cle].pas) p.charge = arrondi(p.charge, P.EXERCICES[presc.cle].pas);
  // Un seul paramètre à la fois : pas de kilos en plus si les séries ou les reps augmentent déjà.
  if (p.action === 'augmenter' && (presc.repsMax > h[0].prevu.repsMax || presc.series > h[0].prevu.series)) return null;
  if (presc.charge == null) return p.action === 'garder' ? null : p;
  if (p.action === 'augmenter' ? p.charge > presc.charge : p.charge < presc.charge) return p;
  return null;
}

/* ---------- Conseils d'ensemble ---------- */
export function conseils({ reglages, bilans, activites, courses }, aujourdhui) {
  const r = [], { reprises } = reglages;
  const lundi = lundiDe(aujourdhui), cour = semaineCourante(reprises, aujourdhui);
  const parLundi = new Map(bilans.map(b => [b.lundi, b]));

  // Fatigue : la semaine en cours et la précédente, ou les deux précédentes.
  const haute = l => (parLundi.get(l)?.fatigue ?? 0) >= 8;
  const l1 = ajouterJours(lundi, -7), l2 = ajouterJours(lundi, -14);
  if (cour.etat === 'en cours' && haute(l1) && (haute(lundi) || haute(l2))) {
    // Si la semaine en cours est déjà notée fatigante, on allège la suivante.
    const semaine = haute(lundi) ? cour.semaine + 1 : cour.semaine;
    if (semaine <= 12 && !estAllegee(semaine, cour.passage, reglages))
      r.push({ id: `fatigue-${lundi}`, genre: 'alleger', cible: `${cour.passage}-${semaine}`, texte: `Fatigue à 8/10 ou plus deux semaines de suite. Tu peux alléger la semaine ${semaine}.` });
  }

  // Coupure de plus de 2 semaines.
  if (cour.etat === 'en cours') {
    const passees = activites.filter(a => a.date <= aujourdhui).sort((a, b) => a.date < b.date ? 1 : -1);
    const repere = [passees[0]?.date, reprises[cour.passage].debut].filter(Boolean).sort().at(-1);
    if (ecartJours(repere, aujourdhui) > 14) {
      const derniere = passees.find(a => a.semaine)?.semaine ?? 1;
      const choix = [...new Set([Math.max(1, derniere - 1), Math.max(1, derniere - 2)])];
      r.push({ id: `coupure-${repere}`, genre: 'reprendre', choix, texte: 'Plus de 2 semaines sans séance. Reprendre un peu plus tôt dans le programme rend le retour plus facile.' });
    }
  }

  // Test 5 km : proposer de recalculer les allures.
  const test = courses.filter(c => c.type === 'test5' && c.km >= 4.8 && c.km <= 5.3).sort((a, b) => a.date < b.date ? 1 : -1)[0];
  if (test) {
    const temps = Math.round(test.secondes / test.km * 5);
    if (temps !== reglages.temps5km)
      r.push({ id: `test5-${test.id}-${temps}`, genre: 'temps5', temps, texte: `Ton test du ${dateCourte(test.date)} donne ${duree(temps)} sur 5 km. Recalculer tes allures avec ce temps ?` });
  }
  return r.filter(c => !reglages.ignores?.includes(c.id));
}

// Dernière gêne à l'épaule notée cette semaine ou la précédente.
export function geneEpaule(bilans, aujourdhui) {
  const min = ajouterJours(lundiDe(aujourdhui), -7);
  return bilans.filter(b => b.epaule != null && b.lundi >= min && b.lundi <= aujourdhui).sort((a, b) => a.lundi < b.lundi ? 1 : -1)[0]?.epaule ?? 0;
}
export const SEUIL_EPAULE = 3;
export const sauvegardeAncienne = (derniere, premiereDonnee, aujourdhui) => {
  const repere = derniere ?? premiereDonnee;
  return !!repere && ecartJours(repere, aujourdhui) > 14;
};
