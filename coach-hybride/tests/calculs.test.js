import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../site/js/calculs.js';
import * as P from '../site/js/programme.js';

const R = (extra = {}) => ({ reprises: [{ debut: '2026-12-28', semaine: 1 }], temps5km: 1711, facteurs: {}, epauleSensible: true, accordKine: false, allegees: [], ignores: [], ...extra });
const serie = (charge, reps, rpe) => ({ charge, reps, rpe, valide: true });

test('dates : lundi, passage à 2027, changement d’heure', () => {
  assert.equal(C.lundiDe('2027-01-01'), '2026-12-28');
  assert.equal(C.lundiDe('2027-01-03'), '2026-12-28');
  assert.equal(C.lundiDe('2027-01-04'), '2027-01-04');
  assert.equal(C.ajouterJours('2026-12-31', 1), '2027-01-01');
  assert.equal(C.ecartJours('2027-03-27', '2027-03-29'), 2);
  assert.equal(C.dateValide('2027-02-29'), false);
  assert.equal(C.dateValide('2028-02-29'), true);
  assert.equal(C.dateLocale(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
  assert.equal(C.dateLongue('2026-12-28'), '28 décembre 2026');
});

test('semaines du programme', () => {
  const r = R().reprises;
  assert.equal(C.semaineDeDate(r, '2026-12-27'), null);
  assert.deepEqual(C.semaineDeDate(r, '2026-12-31'), { passage: 0, semaine: 1 });
  assert.deepEqual(C.semaineDeDate(r, '2027-01-03'), { passage: 0, semaine: 1 });
  assert.deepEqual(C.semaineDeDate(r, '2027-01-04'), { passage: 0, semaine: 2 });
  assert.deepEqual(C.semaineDeDate(r, '2027-03-21'), { passage: 0, semaine: 12 });
  assert.equal(C.semaineDeDate(r, '2027-03-22'), null);
  assert.equal(C.semaineCourante(r, '2026-12-25').etat, 'avant');
  assert.deepEqual(C.semaineCourante(r, '2027-06-01'), { passage: 0, semaine: 12, etat: 'fini' });
});

test('reprise plus tôt : nouveau passage, ancien conservé', () => {
  const r = C.nouvelleReprise(R().reprises, '2027-02-15', 3);
  assert.deepEqual(C.semaineDeDate(r, '2027-01-12'), { passage: 0, semaine: 3 });
  assert.deepEqual(C.semaineDeDate(r, '2027-02-16'), { passage: 1, semaine: 3 });
  assert.equal(C.passageDe(r, 2), 0);
  assert.equal(C.passageDe(r, 3), 1);
  assert.equal(C.lundiDeSemaine(r, 1, 4), '2027-02-22');
  assert.equal(C.nouvelleReprise(r, '2027-02-15', 2).length, 2);
});

test('nombres et durées', () => {
  assert.equal(C.lireNombre('82,5'), 82.5);
  assert.equal(C.lireNombre(' 1 234.5 '), 1234.5);
  for (const x of ['', 'abc', '1,2,3', null, '1e5']) assert.equal(C.lireNombre(x), null);
  assert.equal(C.duree(1711), '28:31');
  assert.equal(C.duree(3725), '1:02:05');
  assert.equal(C.allureCourse(3300, 10), 330);
  assert.equal(C.allureCourse(100, 0), null);
});

test('allures pour 28:31', () => {
  const a = C.allures(1711);
  assert.equal(a.facile.texte, '7:14 à 7:59/km');
  assert.equal(a.seuil.texte, '5:56 à 6:09/km');
  assert.equal(a.km.texte, '5:30 à 5:40/km');
  assert.equal(a.dix.texte, '5:57/km');
});

test('1RM Epley', () => {
  assert.equal(C.epley(90, 10), 120);
  assert.equal(C.epley(100, 1), 100);
  assert.equal(C.epley(null, 5), null);
  assert.equal(C.epley(80, 0), null);
});

test('programme : tableau des mouvements principaux', () => {
  const attendu = {
    squat: ['5x5 80', '5x5 82.5', '5x5 85', '3x5 70', '4x4 87.5', '4x4 90', '4x4 92.5', '3x4 75', '4x3 92.5', '4x3 95', '3x3 97.5', '1x3 null'],
    souleve: ['4x5 100', '4x5 105', '4x5 107.5', '3x4 90', '4x4 110', '4x4 112.5', '4x4 115', '3x3 95', '4x3 117.5', '4x3 120', '3x3 122.5', '1x3 null'],
    squatTech: ['3x6 67.5', '3x6 70', '3x6 72.5', '2x5 60', '3x6 75', '3x6 77.5', '3x6 77.5', '2x5 65', '3x6 77.5', '3x6 80', '3x6 82.5', '2x5 70'],
    couche: ['3x8 20', '3x8 20', '3x8 20', '2x8 16', '4x5 45', '4x5 47.5', '4x5 50', '3x5 40', '4x4 52.5', '4x4 55', '4x3 57.5', '1x5 null'],
  };
  const ou = { squat: ['A', 0], souleve: ['B', 0], squatTech: ['C', 0], couche: ['C', 1] };
  for (const [cle, l] of Object.entries(attendu)) l.forEach((t, i) => {
    const f = C.prescription(ou[cle][0], i + 1, R({ accordKine: true }))[ou[cle][1]];
    assert.equal(`${f.series}x${f.repsMin} ${f.charge}`, t, `${cle} semaine ${i + 1}`);
  });
  assert.equal(P.COURSES.length, 12);
});

test('programme : exercices secondaires et semaines allégées', () => {
  const lire = (t, s) => Object.fromEntries(C.prescription(t, s, R()).map(f => [f.cle, `${C.texteSeries(f)} ${C.texteCharge(f)}`.trim()]));
  assert.deepEqual(lire('A', 1), { squat: '5x5 80 kg', devHalteres: '3x8-10 2x22 kg', rowingHaltere: '3x8-10 30 kg', elevations: '3x12-15 4-6 kg', mollets: '3x10-15 charge libre' });
  assert.deepEqual(lire('B', 5), { souleve: '4x4 110 kg', tirage: '3x8-10 59 kg', fentes: '3x8 par jambe 2x14 kg', landmine: '3x8-10 barre seule', planche: '3x30-45 s' });
  assert.equal(lire('B', 1).fentes, '3x8 par jambe 2x10 kg');
  assert.equal(lire('C', 9).roumain, '3x8 80 kg');
  assert.equal(lire('C', 5).roumain, '3x8 75 kg');
  for (const s of [4, 8, 12]) {
    assert.equal(lire('A', s).devHalteres, '2x8-10 2x18 kg');
    assert.equal(lire('A', s).rowingHaltere, '2x8-10 26 kg');
    assert.equal(lire('B', s).tirage, '2x8-10 45 kg');
    assert.equal(lire('B', s).fentes, '2x8 par jambe 2x8 kg');
    assert.equal(lire('C', s).roumain, '2x8 60 kg');
    assert.equal(lire('C', s).rowingAssis, '2x10 45 kg');
    assert.match(C.prescription('A', s, R())[1].effort, /^4 reps/);
  }
});

test('épaule sensible : couché barre seulement avec accord', () => {
  assert.equal(C.prescription('C', 6, R())[1].cle, 'haltSol');
  assert.equal(C.prescription('C', 6, R({ accordKine: true }))[1].cle, 'couche');
  assert.equal(C.prescription('C', 6, R({ epauleSensible: false }))[1].cle, 'couche');
  assert.equal(C.prescription('C', 2, R({ epauleSensible: false }))[1].cle, 'haltSol');
});

test('version 25 min et semaine allégée à la demande', () => {
  for (const t of 'ABC') assert.deepEqual(C.prescription(t, 2, R(), { courte: true }).map(f => f.series), [3, 2, 2]);
  assert.equal(C.prescription('A', 12, R(), { courte: true })[0].series, 1);
  const f = C.prescription('A', 6, R({ allegees: ['0-6'] }));
  assert.equal(`${f[0].series}x${f[0].repsMin} ${f[0].charge}`, '3x4 75');
  assert.equal(f[1].series, 2);
  assert.equal(C.prescription('A', 10, R({ allegees: ['0-10'] }))[0].charge, 75);
});

test('charges de référence modifiées', () => {
  const facteurs = { squat: C.facteurPour('squat', 80, 60), landmine: C.facteurPour('landmine', 0, 2.5) };
  assert.equal(C.referenceDe('squat', facteurs), 60);
  assert.equal(C.prescription('A', 1, R({ facteurs }))[0].charge, 60);
  assert.equal(C.prescription('A', 9, R({ facteurs }))[0].charge, 70);
  assert.equal(C.prescription('B', 1, R({ facteurs }))[3].charge, 2.5);
});

test('progression : réussite, maintien, échecs', () => {
  const prevu = { series: 3, repsMin: 5, repsMax: 5 };
  const ok = C.evaluer([serie(80, 5, 7), serie(80, 5, 8), serie(80, 5, 8)], prevu);
  const trop = C.evaluer([serie(80, 5, 8), serie(80, 5, 9), serie(80, 5, 9)], prevu);
  const rate = C.evaluer([serie(80, 5, 8), serie(80, 5, 8), serie(80, 3, 8)], prevu);
  const sansRpe = C.evaluer([serie(80, 5, null), serie(80, 5, 8), serie(80, 5, 8)], prevu);
  assert.equal(ok.resultat, 'reussi');
  assert.equal(trop.resultat, 'echec');
  assert.equal(rate.resultat, 'echec');
  assert.equal(sansRpe.resultat, 'partiel');
  assert.equal(C.evaluer([serie(80, 5, 7)], prevu).resultat, 'partiel');
  const o = { inc: 2.5, pas: 2.5 };
  assert.deepEqual([C.proposer([ok], o).charge, C.proposer([rate, ok], o).charge, C.proposer([rate, trop], o).charge], [82.5, 80, 70]);
  assert.equal(C.proposer([{ resultat: 'echec', charge: 72.5 }, rate], o).action, 'garder');
  assert.equal(C.proposer([], o), null);
});

test('progression : fourchette de reps d’abord, charge ensuite', () => {
  const prevu = { series: 2, repsMin: 8, repsMax: 10 };
  assert.equal(C.evaluer([serie(30, 9, 7), serie(30, 9, 7)], prevu).resultat, 'partiel');
  assert.equal(C.evaluer([serie(30, 10, 7), serie(30, 10, 7)], prevu).resultat, 'reussi');
});

test('proposition affichée seulement si elle change le plan', () => {
  const prevu = { series: 5, repsMin: 5, repsMax: 5 };
  const h = (charge, rpe) => [{ prevu, allegee: false, series: Array(5).fill(serie(charge, 5, rpe)) }];
  const [s2] = C.prescription('A', 2, R());
  assert.equal(C.propositionPour(s2, h(80, 7)), null);             // le plan prévoit déjà 82,5
  assert.equal(C.propositionPour(s2, h(80, 9)).charge, 80);        // échec : garder 80
  assert.equal(C.propositionPour(s2, h(85, 7)).charge, 87.5);      // en avance sur le plan
  assert.equal(C.propositionPour(C.prescription('A', 4, R())[0], h(85, 7)), null); // allégée
  const [s9] = C.prescription('A', 9, R());
  assert.equal(C.propositionPour(s9, [{ ...h(75, 6)[0], allegee: true }, ...h(92.5, 8)]).charge, 95);
  const court = [{ prevu: { series: 3, repsMin: 5, repsMax: 5 }, series: Array(3).fill(serie(85, 5, 7)) }];
  assert.equal(C.propositionPour(s2, court), null);                // les séries augmentent déjà
});

test('conseils : fatigue, coupure, test 5 km', () => {
  const base = { reglages: R(), bilans: [], activites: [], courses: [] };
  const genres = (d, j) => C.conseils({ ...base, ...d }, j).map(c => c.genre);
  const f = (l, fatigue) => ({ lundi: l, fatigue });
  assert.deepEqual(genres({ bilans: [f('2027-01-04', 8), f('2027-01-11', 9)], activites: [{ date: '2027-01-12', semaine: 3 }] }, '2027-01-19'), []); // semaine 4 déjà allégée
  assert.deepEqual(genres({ bilans: [f('2026-12-28', 8), f('2027-01-04', 9)], activites: [{ date: '2027-01-08', semaine: 2 }] }, '2027-01-12'), ['alleger']);
  assert.deepEqual(genres({ bilans: [f('2026-12-28', 8), f('2027-01-04', 7)], activites: [{ date: '2027-01-08', semaine: 2 }] }, '2027-01-12'), []);
  const c = C.conseils({ ...base, activites: [{ date: '2027-01-20', semaine: 4 }] }, '2027-02-04');
  assert.deepEqual(c[0].choix, [3, 2]);
  assert.deepEqual(genres({ activites: [{ date: '2027-01-20', semaine: 4 }] }, '2027-02-03'), []);
  assert.deepEqual(genres({}, '2026-12-25'), []);
  const apres = R({ reprises: C.nouvelleReprise(R().reprises, '2027-02-01', 3) });
  assert.deepEqual(genres({ reglages: apres, activites: [{ date: '2027-01-12', semaine: 3 }] }, '2027-02-04'), []);
  const t = C.conseils({ ...base, activites: [{ date: '2027-01-20', semaine: 4 }], courses: [{ id: 'x', type: 'test5', date: '2027-01-20', km: 5, secondes: 1650 }] }, '2027-01-21');
  assert.equal(t[0].temps, 1650);
  assert.deepEqual(C.conseils({ ...base, reglages: R({ ignores: [t[0].id] }), courses: [{ id: 'x', type: 'test5', date: '2027-01-20', km: 5, secondes: 1650 }] }, '2027-01-05'), []);
});

test('épaule et rappel de sauvegarde', () => {
  assert.equal(C.geneEpaule([{ lundi: '2027-01-04', epaule: 5 }], '2027-01-12'), 5);
  assert.equal(C.geneEpaule([{ lundi: '2026-12-28', epaule: 5 }], '2027-01-12'), 0);
  assert.equal(C.sauvegardeAncienne('2027-01-01', null, '2027-01-15'), false);
  assert.equal(C.sauvegardeAncienne('2027-01-01', null, '2027-01-16'), true);
  assert.equal(C.sauvegardeAncienne(null, null, '2027-01-16'), false);
});
