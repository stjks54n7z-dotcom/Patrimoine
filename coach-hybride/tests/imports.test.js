import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../site/js/hevy.js';
import { LecteurSante } from '../site/js/sante.js';
import { reglagesDefaut, NORMALISER } from '../site/js/sauvegarde.js';

// Données inventées.
const CSV = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Full body A","5 Jan 2027, 18:10","5 Jan 2027, 19:10","","Squat (Barbell)",,"dit ""ok"", puis
retour à la ligne",0,"warmup",20,10,,,
"Full body A","5 Jan 2027, 18:10","5 Jan 2027, 19:10","","Squat (Barbell)",,"",1,"normal",62.5,5,,,7.5
"Full body A","5 Jan 2027, 18:10","5 Jan 2027, 19:10","","Squat (Barbell)",,"",2,"normal",62.5,5,,,8
"Full body A","5 Jan 2027, 18:10","5 Jan 2027, 19:10","","Machin <b>inconnu</b>",,"",0,"normal",10,12,,,
"Tapis","7 Jan 2027, 08:00","7 Jan 2027, 08:40","","Running",,"",0,"normal",,,6.5,2400,
"Cassée","pas une date","","","Squat (Barbell)",,"",0,"normal",10,5,,,`;

test('Hevy : guillemets, échauffement, RPE, course, ligne illisible', () => {
  const r = H.lireHevy(CSV);
  assert.equal(r.seances.length, 1);
  assert.equal(r.ignorees, 1);
  const [s] = r.seances;
  assert.equal(s.date, '2027-01-05');
  assert.deepEqual(s.exercices[0], { nom: 'Squat (Barbell)', cle: 'squat', series: [{ charge: 62.5, reps: 5, rpe: 7.5, valide: true }, { charge: 62.5, reps: 5, rpe: 8, valide: true }] });
  assert.equal(s.exercices[1].cle, null);
  assert.deepEqual([r.courses[0].km, r.courses[0].secondes, r.courses[0].date], [6.5, 2400, '2027-01-07']);
  assert.equal(H.lireHevy(CSV).seances[0].id, s.id); // identifiant stable : pas de doublon au deuxième import
  assert.ok(NORMALISER.importees(s) && NORMALISER.courses(r.courses[0]));
});
test('Hevy : point-virgule, virgule décimale, livres, colonnes dans un autre ordre', () => {
  const r = H.lireHevy('\ufeffexercise_title;weight_kg;reps;start_time\r\nBench Press (Barbell);42,5;5;2027-01-05 18:10:00\r\n');
  assert.deepEqual([r.seances[0].exercices[0].cle, r.seances[0].exercices[0].series[0].charge], ['couche', 42.5]);
  assert.equal(H.lireHevy('Exercise Name,Weight (lbs),Reps,Date\nDeadlift,220,5,2027-01-05').seances[0].exercices[0].series[0].charge, 99.75);
  assert.throws(() => H.lireHevy('a,b\n1,2'), /Colonnes/);
  assert.throws(() => H.lireHevy(''), /Colonnes/);
});
test('Hevy : dates', () => {
  for (const t of ['5 Jan 2027, 18:10', '5 janv. 2027, 18:10', '2027-01-05 18:10:00', '05/01/2027 18:10', 'Jan 5, 2027, 18:10']) assert.deepEqual(H.lireDateHeure(t), { date: '2027-01-05', heure: '1810' }, t);
  assert.equal(H.lireDateHeure('31 Feb 2027'), null);
});
test('Hevy : exercices reconnus et séance associée', () => {
  const noms = { 'Romanian Deadlift (Barbell)': 'roumain', 'Deadlift (Trap bar)': 'trapBar', 'Incline Bench Press (Dumbbell)': null, 'Bench Press (Dumbbell)': null, 'Front Squat': null, 'Bulgarian Split Squat': 'fentes', 'Développé couché (barre)': 'couche', 'Floor Press (Dumbbell)': 'haltSol' };
  for (const [n, c] of Object.entries(noms)) assert.equal(H.reconnaitre(n), c, n);
  const [s] = H.lireHevy(CSV).seances;
  assert.equal(H.devinerType(s), 'A');
  const x = H.versSeance(s, 'A', reglagesDefaut());
  assert.equal(x.id, '0-2-A');
  assert.deepEqual([x.faite, x.exercices.length, x.exercices[0].prevu.series], [true, 1, 5]);
  assert.equal(H.versSeance(s, 'C', reglagesDefaut()).exercices[0].cle, 'squatTech');
  assert.equal(H.versSeance({ ...s, date: '2026-01-01' }, 'A', reglagesDefaut()), null);
});
test('doublons de courses', () => {
  const c = { id: 'a', date: '2027-01-07', km: 6.5, secondes: 2400 };
  const r = H.trierCourses([c], [{ ...c, id: 'b', km: 6.45, secondes: 2430 }, { ...c, id: 'd', km: 10 }, { ...c, id: 'e', km: 10 }, { ...c, id: 'f', date: '2027-01-08' }]);
  assert.deepEqual([r.nouvelles.map(x => x.id), r.doublons], [['d', 'f'], 2]);
});

const XML = `<?xml version="1.0"?><!DOCTYPE HealthData [ <!ELEMENT Workout ((MetadataEntry|WorkoutEvent)*)> <!ATTLIST Workout duration CDATA #IMPLIED> ]>
<HealthData locale="fr_FR"><Record type="HKQuantityTypeIdentifierHeartRate" value="99"/>
<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30.5" durationUnit="min" sourceName="Montre &gt; é" creationDate="2027-01-03 09:00:00 +0100" startDate="2027-01-03 08:15:30 +0100" endDate="2027-01-03 08:46:00 +0100">
 <MetadataEntry key="note" value="a > b"/><WorkoutEvent type="HKWorkoutEventTypeSegment"/>
 <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" average="141.6" minimum="90" maximum="165" unit="count/min"/>
 <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" sum="5.123" unit="km"/>
 <WorkoutRoute sourceName="x"><FileReference path="/workout-routes/route.gpx"/></WorkoutRoute>
</Workout>
<Workout workoutActivityType="HKWorkoutActivityTypeCycling" duration="60" durationUnit="min" totalDistance="20" totalDistanceUnit="km" startDate="2027-01-04 08:00:00 +0100"/>
<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="1800" durationUnit="s" totalDistance="3" totalDistanceUnit="mi" startDate="2026-12-31 23:50:00 +0100"/>
<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="10" durationUnit="min" startDate="2027-01-05 08:00:00 +0100"/>
</HealthData>`;
test('Santé : même résultat quelle que soit la coupure des morceaux', () => {
  const attendu = [
    { id: 'sante-2027-01-03-081530', date: '2027-01-03', type: 'autre', km: 5.12, secondes: 1830, fcMoy: 142, fcMax: 165, effort: null, note: '', source: 'sante' },
    { id: 'sante-2026-12-31-235000', date: '2026-12-31', type: 'autre', km: 4.83, secondes: 1800, fcMoy: null, fcMax: null, effort: null, note: '', source: 'sante' },
  ];
  for (const taille of [1, 2, 7, 64, 333, XML.length]) {
    const r = [], l = new LecteurSante(c => r.push(c));
    for (let i = 0; i < XML.length; i += taille) l.pousser(XML.slice(i, i + taille));
    assert.deepEqual(r, attendu, `morceaux de ${taille}`);
    assert.equal(l.ignorees, 1);
    assert.ok(NORMALISER.courses(r[0]));
  }
});
