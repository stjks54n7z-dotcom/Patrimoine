// Lectures croisées des données : fonctions pures qui reçoivent « etat ».
import * as C from './calculs.js';
import { SEANCES } from './programme.js';

export const trouverSeance = (etat, passage, semaine, type) => etat.seances.find(s => s.id === C.idSeance(passage, semaine, type));

export function coursesDeSemaine(etat, passage, semaine) {
  return etat.courses.filter(c => {
    const s = C.semaineDeDate(etat.reglages.reprises, c.date);
    return s && s.passage === passage && s.semaine === semaine;
  }).sort((a, b) => a.date < b.date ? -1 : 1);
}
export const estFaite = (etat, passage, semaine, type) =>
  !!trouverSeance(etat, passage, semaine, type)?.faite || (type === 'R' && coursesDeSemaine(etat, passage, semaine).length > 0);

export function activites(etat) {
  return [
    ...etat.seances.filter(s => s.faite || s.exercices.some(e => e.series.some(x => x.valide))).map(s => ({ date: s.date, semaine: s.semaine })),
    ...etat.courses.map(c => ({ date: c.date, semaine: C.semaineDeDate(etat.reglages.reprises, c.date)?.semaine })),
    ...etat.importees.map(i => ({ date: i.date, semaine: C.semaineDeDate(etat.reglages.reprises, i.date)?.semaine })),
  ];
}

// Passages précédents sur un exercice, du plus récent au plus ancien.
export function historique(etat, cle, { saufId, importees = false } = {}) {
  const l = [];
  for (const s of etat.seances) if (s.id !== saufId) for (const e of s.exercices)
    if (e.cle === cle && e.series.some(x => x.valide)) l.push({ date: s.date, ordre: s.modifieLe, allegee: s.allegee, prevu: e.prevu, series: e.series.filter(x => x.valide) });
  if (importees) for (const i of etat.importees) if (!i.associee) for (const e of i.exercices)
    if (e.cle === cle && e.series.some(x => x.valide)) l.push({ date: i.date, ordre: 0, allegee: false, importee: true, prevu: { test: false }, series: e.series });
  return l.sort((a, b) => a.date === b.date ? b.ordre - a.ordre : a.date < b.date ? 1 : -1);
}

const parGroupe = (series, f) => {
  const g = [];
  for (const s of series) { const t = f(s); if (g.at(-1)?.t === t) g.at(-1).n++; else g.push({ t, n: 1 }); }
  return g.map(x => x.n > 1 ? `${x.n} x ${x.t}` : x.t).join(', ');
};
export function resumeSeries(series, fiche) {
  return parGroupe(series.filter(s => s.valide), s => {
    const c = C.texteCharge({ ...fiche, chargeMax: null }, s.charge);
    return `${s.reps ?? '?'}${fiche.duree ? ' s' : ' reps'}${s.charge != null && c ? ' à ' + c : ''}${s.rpe != null ? ` (RPE ${C.nombre(s.rpe)})` : ''}`;
  });
}

/* ---------- Séries hebdomadaires pour les graphiques ---------- */
export const LEVERS = { squat: { nom: 'Squat', cles: ['squat', 'squatTech'] }, souleve: { nom: 'Soulevé de terre', cles: ['souleve'] }, couche: { nom: 'Développé couché', cles: ['couche'] } };
export function parSemaine(etat, aujourdhui) {
  const { reprises } = etat.reglages, debut = reprises[0].debut;
  const n = Math.max(12, Math.floor(C.ecartJours(debut, aujourdhui) / 7) + 1);
  const lignes = Array.from({ length: n }, (_, i) => {
    const lundi = C.ajouterJours(debut, i * 7);
    return { lundi, semaine: C.semaineDeDate(reprises, lundi)?.semaine ?? null, km: 0, seances: 0, rm: {}, types: new Set() };
  });
  const ligne = d => lignes[Math.floor(C.ecartJours(debut, d) / 7)];
  for (const c of etat.courses) { const l = ligne(c.date); if (l) { l.km += c.km; l.types.add('R'); } }
  for (const s of etat.seances) if (s.faite && reprises[s.passage]) ligne(C.lundiDeSemaine(reprises, s.passage, s.semaine))?.types.add(s.type);
  for (const [lever, { cles }] of Object.entries(LEVERS)) for (const cle of cles) for (const h of historique(etat, cle, { importees: true })) {
    const l = ligne(h.date);
    if (l) for (const x of h.series) if (x.valide && x.reps <= 12) {
      const rm = C.epley(x.charge, x.reps);
      if (rm > (l.rm[lever] ?? 0)) l.rm[lever] = rm;
    }
  }
  return lignes.map(l => ({ ...l, seances: l.types.size, km: Math.round(l.km * 100) / 100 })).slice(-16);
}

/* ---------- Texte à coller dans la conversation avec le coach ---------- */
export function texteBilan(etat, passage, semaine, { types, fiches }) {
  const { reglages } = etat, lundi = C.lundiDeSemaine(reglages.reprises, passage, semaine);
  const faites = Object.keys(SEANCES).filter(t => estFaite(etat, passage, semaine, t));
  const l = [`Bilan semaine ${semaine}/12, du ${C.dateLongue(lundi)} au ${C.dateLongue(C.ajouterJours(lundi, 6))}`,
    `Séances faites : ${faites.length}/4${faites.length ? ` (${faites.join(', ')})` : ''}`, ''];
  for (const t of ['A', 'B', 'C']) {
    const s = trouverSeance(etat, passage, semaine, t);
    const notes = s?.exercices.filter(e => e.series.some(x => x.valide)) ?? [];
    if (!s?.faite && !notes.length) continue;
    l.push(`${SEANCES[t].nom}, ${C.dateCourte(s.date)}${s.courte ? ', version 25 min' : ''}${s.faite ? '' : ', en cours'}`);
    for (const e of notes) l.push(`- ${fiches[e.cle].nom} : ${resumeSeries(e.series, fiches[e.cle])}`);
    if (!notes.length) l.push('- cochée sans détail');
    l.push('');
  }
  const courses = coursesDeSemaine(etat, passage, semaine);
  if (courses.length) {
    l.push('Courses');
    for (const c of courses) l.push(`- ${C.dateCourte(c.date)}, ${types[c.type]} : ${C.nombre(c.km)} km en ${C.duree(c.secondes)}, ${C.duree(C.allureCourse(c.secondes, c.km))}/km`
      + (c.fcMoy ? `, FC moy. ${C.nombre(c.fcMoy, 0)}` : '') + (c.fcMax ? `, FC max ${C.nombre(c.fcMax, 0)}` : '')
      + (c.effort != null ? `, effort ${C.nombre(c.effort)}/10` : '') + (c.note ? `. ${c.note.replace(/\s+/g, ' ')}` : ''));
    l.push('');
  } else if (faites.includes('R')) l.push('Course : cochée sans détail', '');
  const b = etat.bilans.find(x => x.lundi === lundi);
  l.push('Ressenti');
  l.push(`- Fatigue : ${b?.fatigue != null ? C.nombre(b.fatigue) + '/10' : 'non notée'}`);
  l.push(`- Sommeil : ${b?.sommeil != null ? C.nombre(b.sommeil) + ' h par nuit' : 'non noté'}`);
  l.push(`- Gêne à l'épaule : ${b?.epaule != null ? C.nombre(b.epaule) + '/10' : 'non notée'}`);
  if (b?.remarque) l.push(`- Remarque : ${b.remarque.replace(/\s+/g, ' ')}`);
  l.push('', `Référence 5 km : ${C.duree(reglages.temps5km)}`);
  return l.join('\n');
}
