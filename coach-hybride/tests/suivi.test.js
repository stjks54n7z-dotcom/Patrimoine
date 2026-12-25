import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../site/js/suiviCalculs.js';
import { reglagesDefaut } from '../site/js/sauvegarde.js';
import { TYPES_COURSE, EXERCICES } from '../site/js/programme.js';
import { html } from '../site/js/ui.js';

const etat = () => ({ reglages: reglagesDefaut(), bilans: [{ lundi: '2026-12-28', fatigue: 6, sommeil: 7.5, epaule: 1, remarque: '' }], importees: [],
  courses: [{ id: 'c', date: '2027-01-03', type: 'facile', km: 5, secondes: 2250, fcMoy: 140, fcMax: null, effort: 4, note: '' }],
  seances: [{ id: '0-1-A', passage: 0, semaine: 1, type: 'A', date: '2026-12-30', faite: true, modifieLe: 1, exercices: [{ emplacement: 'squat', cle: 'squat', prevu: {}, series: [{ charge: 60, reps: 5, rpe: 7, valide: true }, { charge: 60, reps: 5, rpe: 7, valide: true }, { charge: 999, reps: 5, rpe: null, valide: false }] }] }] });

test('une course coche R pour la semaine de sa date', () => {
  const e = etat();
  assert.equal(V.estFaite(e, 0, 1, 'R'), true);
  assert.equal(V.estFaite(e, 0, 2, 'R'), false);
  assert.equal(V.estFaite(e, 0, 1, 'A'), true);
});
test('totaux par semaine : séries non validées exclues', () => {
  const [s1, s2] = V.parSemaine(etat(), '2027-01-05');
  assert.deepEqual([s1.km, s1.seances, s1.rm.squat], [5, 2, 70]);
  assert.deepEqual([s2.km, s2.seances], [0, 0]);
});
test('bilan pour Claude', () => {
  const t = V.texteBilan(etat(), 0, 1, { types: TYPES_COURSE, fiches: EXERCICES });
  for (const x of ['Séances faites : 2/4 (A, R)', 'Squat : 2 x 5 reps à 60 kg (RPE 7)', '5 km en 37:30, 7:30/km, FC moy. 140, effort 4/10', 'Fatigue : 6/10', 'Sommeil : 7,5 h', "Gêne à l'épaule : 1/10"]) assert.ok(t.includes(x), `${x}\n---\n${t}`);
  assert.ok(!t.includes('999'));
});
test('affichage : texte échappé', () => {
  assert.equal(String(html`<p title="${'"'}">${'<img onerror=x>'}</p>`), '<p title="&quot;">&lt;img onerror=x&gt;</p>');
});
