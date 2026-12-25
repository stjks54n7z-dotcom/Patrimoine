// Lecture par morceaux de export.xml (Apple Santé). Garde seulement les courses à pied :
// date, durée, distance et fréquence cardiaque. Tout le reste, tracés compris, est ignoré.
const DEBUT = '<Workout ', FIN = '</Workout>';
const LIMITE = 1 << 20; // une balise plus longue que 1 Mo n'est pas une vraie balise

function finBalise(t, i) { // '>' final, hors guillemets
  let q = '';
  for (; i < t.length; i++) { const c = t[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') return i; }
  return -1;
}
function attributs(balise) {
  const a = {};
  for (const m of balise.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[m[1]] = m[2] ?? m[3];
  return a;
}
const enKm = (v, u) => { const n = parseFloat(v), f = { km: 1, m: .001, mi: 1.609344, yd: .0009144, ft: .0003048 }[u ?? 'km']; return n > 0 && f ? n * f : null; };
const enSecondes = (v, u) => { const n = parseFloat(v), f = { s: 1, sec: 1, min: 60, h: 3600, hr: 3600 }[u ?? 'min']; return n > 0 && f ? n * f : null; };

export class LecteurSante {
  constructor(surCourse) { this.sur = surCourse; this.t = ''; this.w = null; this.ignorees = 0; }
  pousser(morceau) {
    this.t += morceau;
    let i = 0;
    for (;;) {
      if (!this.w) {
        const d = this.t.indexOf(DEBUT, i);
        if (d < 0) { this.t = this.t.slice(Math.max(i, this.t.length - DEBUT.length + 1)); return; }
        const f = finBalise(this.t, d);
        if (f < 0) { this.t = this.t.length - d > LIMITE ? '' : this.t.slice(d); return; }
        const balise = this.t.slice(d, f + 1);
        i = f + 1;
        this.w = attributs(balise);
        if (balise.endsWith('/>')) this.clore();
      } else {
        const d = this.t.indexOf('<', i);
        if (d < 0) { this.t = ''; return; }
        const f = finBalise(this.t, d);
        if (f < 0) { this.t = this.t.length - d > LIMITE ? '' : this.t.slice(d); return; }
        const balise = this.t.slice(d, f + 1);
        i = f + 1;
        if (balise === FIN) this.clore();
        else if (balise.startsWith('<WorkoutStatistics ')) this.statistique(attributs(balise));
      }
    }
  }
  statistique(a) {
    if (a.type === 'HKQuantityTypeIdentifierHeartRate') { this.w.fcMoy = parseFloat(a.average); this.w.fcMax = parseFloat(a.maximum); }
    if (a.type === 'HKQuantityTypeIdentifierDistanceWalkingRunning') this.w.km = enKm(a.sum, a.unit);
  }
  clore() {
    const w = this.w; this.w = null;
    if (w.workoutActivityType !== 'HKWorkoutActivityTypeRunning') return;
    const km = w.km ?? enKm(w.totalDistance, w.totalDistanceUnit), secondes = enSecondes(w.duration, w.durationUnit);
    const quand = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(w.startDate ?? '');
    if (!km || !secondes || !quand) { this.ignorees++; return; }
    const fc = x => x >= 20 && x <= 260 ? Math.round(x) : null;
    this.sur({ id: `sante-${quand[1]}-${quand.slice(2, 5).join('')}`, date: quand[1], type: 'autre', km: Math.round(km * 100) / 100, secondes: Math.round(secondes),
      fcMoy: fc(w.fcMoy), fcMax: fc(w.fcMax), effort: null, note: '', source: 'sante' });
  }
}
