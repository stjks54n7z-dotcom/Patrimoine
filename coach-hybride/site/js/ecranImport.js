import * as C from './calculs.js';
import { etat, enregistrer } from './stockage.js';
import { html, avis, icone, aller } from './ui.js';
import { lireHevy, devinerType, versSeance, trierCourses } from './hevy.js';
import { trouverSeance } from './suiviCalculs.js';

let hevy = null, sante = null, worker = null;
const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const libre = (date, type) => { const q = C.semaineDeDate(etat.reglages.reprises, date); if (!q) return false; const s = trouverSeance(etat, q.passage, q.semaine, type); return !s || (!s.faite && !s.exercices.some(e => e.series.some(x => x.valide))); };
const choix = date => ['A', 'B', 'C'].filter(t => libre(date, t));
const periode = l => { const d = l.map(x => x.date).sort(); return d.length ? `, du ${C.dateLongue(d[0])} au ${C.dateLongue(d.at(-1))}` : ''; };

function vueHevy() {
  return html`<section class="carte"><h2>1. Exporter depuis Hevy</h2><p>Dans Hevy : Profil, Réglages, puis Exporter et importer des données, Exporter les séances. Enregistre le fichier CSV dans Fichiers.</p></section>
    <section class="carte"><h2>2. Choisir le fichier</h2><div class="champ"><label for="csv">Fichier CSV</label><input type="file" id="csv" accept=".csv,text/csv,text/plain" data-change="csv"></div><p class="doux petit-texte">Le fichier est lu sur ton iPhone, sans aucun envoi.</p></section>
    ${hevy ? html`<section class="carte"><h2>3. Vérifier</h2>
      <p>${pluriel(hevy.seances.length, 'nouvelle séance', 'nouvelles séances')}${periode(hevy.seances)}. ${pluriel(hevy.courses.length, 'nouvelle course', 'nouvelles courses')}.</p>
      ${hevy.doublons ? html`<p class="doux">${pluriel(hevy.doublons, 'élément déjà présent, ignoré', 'éléments déjà présents, ignorés')}.</p>` : ''}
      ${hevy.ignorees ? html`<p class="doux">${pluriel(hevy.ignorees, 'ligne illisible, ignorée', 'lignes illisibles, ignorées')}.</p>` : ''}
      ${hevy.seances.some(s => choix(s.date).length) ? html`<p class="petit-texte">Pour les séances faites pendant le programme, choisis celle à cocher.</p>` : ''}
      <ul class="liste">${hevy.seances.slice(0, 40).map((s, i) => { const l = choix(s.date); return html`<li><div class="item"><span><strong>${s.titre || 'Séance'}</strong><br><span class="doux petit-texte">${C.dateJour(s.date)}. ${s.exercices.slice(0, 3).map(e => e.nom).join(', ')}${s.exercices.length > 3 ? '…' : ''}</span></span>
        ${l.length ? html`<select data-change="associer" data-i="${i}" aria-label="Séance à cocher pour ${s.titre || 'cette séance'}"><option value="">Aucune</option>${l.map(t => html`<option ${t === s.type ? html`selected` : ''}>${t}</option>`)}</select>` : ''}</div></li>`; })}</ul>
      ${hevy.seances.length > 40 ? html`<p class="doux">Et ${hevy.seances.length - 40} autres.</p>` : ''}
      <button class="bouton large" data-act="importerHevy" ${hevy.seances.length + hevy.courses.length ? '' : html`disabled`}>Importer</button></section>` : ''}`;
}
function vueSante() {
  const depuis = sante?.depuis ?? '', l = sante?.nouvelles?.filter(c => c.date >= depuis) ?? [];
  return html`<section class="carte"><h2>1. Exporter depuis Santé</h2><p>Dans l'app Santé : touche ta photo de profil, puis Exporter toutes les données de santé. Enregistre le zip dans Fichiers, touche-le pour l'ouvrir, et repère <strong>export.xml</strong> (parfois nommé exportation.xml).</p><p class="doux petit-texte">Une appli web ne peut pas se connecter à Santé : ce fichier est le seul moyen.</p></section>
    <section class="carte"><h2>2. Choisir le fichier</h2><div class="champ"><label for="xml">Fichier export.xml</label><input type="file" id="xml" accept=".xml,text/xml,application/xml" data-change="xml" ${worker ? html`disabled` : ''}></div>
      <p id="avance" role="status">${worker ? 'Lecture en cours…' : ''}</p>${worker ? html`<button class="bouton secondaire" data-act="arreter">Arrêter</button>` : ''}
      <p class="doux petit-texte">Seules les courses sont gardées : date, durée, distance, fréquence cardiaque. Pas de tracé GPS. Laisse l'appli ouverte pendant la lecture.</p></section>
    ${sante ? html`<section class="carte"><h2>3. Vérifier</h2>
      ${sante.nouvelles.length ? html`<div class="champ"><label for="depuis">Importer à partir du</label><input type="date" id="depuis" value="${depuis}" data-change="depuis"></div>` : ''}
      <p>${pluriel(l.length, 'nouvelle course', 'nouvelles courses')}${periode(l)}.</p>
      ${sante.doublons ? html`<p class="doux">${pluriel(sante.doublons, 'course déjà présente, ignorée', 'courses déjà présentes, ignorées')}.</p>` : ''}
      ${sante.ignorees ? html`<p class="doux">${pluriel(sante.ignorees, 'course sans distance, ignorée', 'courses sans distance, ignorées')}.</p>` : ''}
      <ul class="liste">${l.slice(0, 20).map(c => html`<li><div class="item"><span>${C.dateJour(c.date)}</span><span><strong>${C.nombre(c.km)} km</strong><br><span class="doux petit-texte">${C.duree(c.secondes)}${c.fcMoy ? `, FC ${c.fcMoy}` : ''}</span></span></div></li>`)}</ul>
      ${l.length > 20 ? html`<p class="doux">Et ${l.length - 20} autres.</p>` : ''}
      <button class="bouton large" data-act="importerSante" ${l.length ? '' : html`disabled`}>Importer</button></section>` : ''}`;
}
export function rendre([v]) {
  return html`<header class="entete"><a class="retour" href="#reglages">${icone('gauche')}Réglages</a><h1>${v === 'sante' ? 'Importer Apple Santé' : 'Importer Hevy'}</h1></header><div class="contenu">${v === 'sante' ? vueSante() : vueHevy()}</div>`;
}

function arreter() { worker?.terminate(); worker = null; }
export const actions = {
  async csv(champ, { rendre }) {
    const f = champ.files[0]; if (!f) return;
    hevy = null;
    try {
      if (f.size > 100e6) throw new Error('Ce fichier est trop gros.');
      const lu = lireHevy(await f.text()), connus = new Set(etat.importees.map(i => i.id));
      const seances = lu.seances.filter(s => !connus.has(s.id)), { nouvelles, doublons } = trierCourses(etat.courses, lu.courses);
      const pris = new Set(); // une seule séance importée par case du programme
      for (const s of seances) {
        const t = devinerType(s), q = C.semaineDeDate(etat.reglages.reprises, s.date), cle = q && `${q.passage}-${q.semaine}-${t}`;
        if (t && libre(s.date, t) && !pris.has(cle)) { s.type = t; pris.add(cle); }
      }
      hevy = { seances, courses: nouvelles, doublons: doublons + lu.seances.length - seances.length, ignorees: lu.ignorees };
    } catch (e) { avis(e.message); }
    rendre();
  },
  associer(champ) { hevy.seances[champ.dataset.i].type = champ.value || null; },
  async importerHevy() {
    const prets = new Map();
    for (const s of hevy.seances) {
      const x = s.type && libre(s.date, s.type) ? versSeance(s, s.type, etat.reglages) : null;
      if (x && !prets.has(x.id)) { prets.set(x.id, x); s.associee = true; }
    }
    const n = hevy.seances.length + hevy.courses.length;
    if (prets.size) await enregistrer('seances', ...prets.values());
    if (hevy.courses.length) await enregistrer('courses', ...hevy.courses);
    if (hevy.seances.length) await enregistrer('importees', ...hevy.seances);
    hevy = null; avis(`Import terminé : ${pluriel(n, 'élément', 'éléments')}.`); aller('suivi', 'courses');
  },
  xml(champ, { rendre }) {
    const f = champ.files[0]; if (!f) return;
    arreter(); sante = null;
    worker = new Worker(new URL('santeWorker.js', import.meta.url), { type: 'module' });
    const fin = texte => { arreter(); if (texte) avis(texte); if (location.hash === '#import/sante') rendre(); };
    worker.onerror = () => fin('La lecture a échoué.');
    worker.onmessage = ({ data }) => {
      if (data.genre === 'avance') { const z = document.getElementById('avance'); if (z) z.textContent = `Lecture : ${Math.round(data.part * 100)} %, ${pluriel(data.trouvees, 'course trouvée', 'courses trouvées')}`; }
      else if (data.genre === 'erreur') fin(data.texte);
      else { const t = trierCourses(etat.courses, data.courses); t.nouvelles.sort((a, b) => a.id < b.id ? 1 : -1); sante = { ...t, ignorees: data.ignorees, depuis: '' }; fin(); }
    };
    worker.postMessage(f);
    rendre();
  },
  arreter(_, { rendre }) { arreter(); rendre(); },
  depuis(champ, { rendre }) { sante.depuis = champ.value; rendre(); },
  async importerSante() {
    const l = sante.nouvelles.filter(c => c.date >= sante.depuis);
    await enregistrer('courses', ...l);
    sante = null; avis(`Import terminé : ${pluriel(l.length, 'course', 'courses')}.`); aller('suivi', 'courses');
  },
};
