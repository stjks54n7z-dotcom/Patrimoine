import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../site/js/sauvegarde.js';

const exemple = () => ({
  reglages: { modifieLe: 5, reprises: [{ debut: '2026-12-28', semaine: 1 }, { debut: '2027-02-15', semaine: 3 }], temps5km: 1600, epauleSensible: false, accordKine: true, facteurs: { squat: 0.75, landmine: 2.5 }, allegees: ['1-6'], ignores: ['test5-x-1600'] },
  seances: [{ id: '0-1-A', passage: 0, semaine: 1, type: 'A', date: '2027-01-01', faite: true, courte: false, allegee: false, modifieLe: 10,
    exercices: [{ emplacement: 'squat', cle: 'presse', prevu: { series: 5, repsMin: 5, repsMax: 5, charge: null, test: false }, series: [{ charge: 101.25, reps: 5, rpe: 7.5, valide: true }, { charge: null, reps: null, rpe: null, valide: false }] }] }],
  courses: [{ id: 'c1', date: '2027-01-02', type: 'facile', km: 5.43, secondes: 2400, fcMoy: 140, fcMax: null, effort: 4, note: '<b>"Vent" & pluie</b>\nfin', source: 'saisie', modifieLe: 11 }],
  bilans: [{ id: '2026-12-28', lundi: '2026-12-28', fatigue: 0, sommeil: 7.5, epaule: 1, remarque: 'Été', modifieLe: 12 }],
  importees: [{ id: 'hevy-1', date: '2026-12-20', titre: 'Essai', associee: false, modifieLe: 13, exercices: [{ nom: 'Squat', cle: 'squat', series: [{ charge: 50, reps: 5, rpe: null, valide: true }] }, { nom: 'Inconnu', cle: null, series: [] }] }],
});

test('export puis import : aucune perte', () => {
  const { donnees, ignorees } = S.lireSauvegarde(S.exporter(exemple()));
  assert.deepEqual(donnees, exemple());
  assert.equal(ignorees, 0);
});

test('fusion : la version la plus récente gagne, rien ne disparaît', () => {
  const local = exemple(), autre = exemple();
  autre.courses[0] = { ...autre.courses[0], km: 6, modifieLe: 99 };
  autre.bilans[0] = { ...autre.bilans[0], fatigue: 9, modifieLe: 1 };
  autre.courses.push({ ...autre.courses[0], id: 'c2' });
  autre.seances = [];
  const f = S.fusionner(local, autre);
  assert.equal(f.courses.length, 2);
  assert.equal(f.courses[0].km, 6);
  assert.equal(f.bilans[0].fatigue, 0);
  assert.equal(f.seances.length, 1);
});

test('fichiers refusés', () => {
  assert.throws(() => S.lireSauvegarde('oups'), /lisible/);
  assert.throws(() => S.lireSauvegarde('null'), /Coach hybride/);
  assert.throws(() => S.lireSauvegarde('{"application":"coach-hybride","schema":999}'), /plus récente/);
});

test('éléments abîmés ignorés, clés piégées comprises', () => {
  const b = JSON.parse(S.exporter(exemple()));
  b.courses.push({ id: '"><img>', date: '2027-01-02', type: 'facile', km: 5, secondes: 1 }, { id: 'z', date: 'hier' }, null, { id: 'y', date: '2027-01-02', type: 'constructor', km: 5, secondes: 100 });
  b.seances[0].exercices.push({ cle: 'toString', emplacement: 'squat' });
  const { donnees, ignorees } = S.lireSauvegarde(JSON.stringify(b));
  assert.equal(ignorees, 4);
  assert.deepEqual(donnees.seances, exemple().seances);
});

test('migrations appliquées dans l’ordre', () => {
  const m = [d => ({ ...d, trace: 'a' }), d => ({ ...d, trace: d.trace + 'b' })];
  assert.equal(S.migrer({}, 1, m).trace, 'ab');
  assert.equal(S.migrer({ trace: 'x' }, 2, m).trace, 'xb');
  assert.deepEqual(S.migrer({ a: 1 }, 3, m), { a: 1 });
  assert.equal(S.MIGRATIONS.length, S.VERSION_SCHEMA - 1);
});
