import * as C from './calculs.js';
import * as P from './programme.js';
import { etat, enregistrer, supprimer } from './stockage.js';
import { html, avis, icone, aller, demander } from './ui.js';
import { parSemaine, texteBilan, LEVERS } from './suiviCalculs.js';
import { graphique, montrerValeur } from './graphiques.js';
import { courante } from './ecranSemaine.js';

const VUES = { courses: 'Courses', bilan: 'Bilan', graphiques: 'Graphiques' };
const allureTexte = (s, km) => { const a = C.allureCourse(s, km); return a ? `${C.duree(a)}/km` : '-'; };
const semaineTexte = d => {
  const s = C.dateValide(d) && C.semaineDeDate(etat.reglages.reprises, d);
  return s ? `Cette course cochera R pour la semaine ${s.semaine}.` : 'Cette date est hors du programme : la course sera gardée sans cocher de semaine.';
};
const val = n => n == null ? '' : C.nombre(n).replace(/\s/g, '');
const champ = (nom, libelle, valeur, mode = 'decimal', plus = '') => html`<div class="champ"><label for="${nom}">${libelle}</label><input id="${nom}" name="${nom}" type="text" inputmode="${mode}" autocomplete="off" value="${valeur}" ${plus}></div>`;

function vueCourses() {
  const l = [...etat.courses].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.modifieLe - a.modifieLe);
  const hevy = [...etat.importees].sort((a, b) => a.date < b.date ? 1 : -1);
  return html`<a class="bouton large" href="#suivi/course/nouvelle">Ajouter une course</a>
    ${l.length ? html`<ul class="liste">${l.map(c => html`<li><a class="item" href="#suivi/course/${c.id}"><span><strong>${P.TYPES_COURSE[c.type]}</strong><br><span class="doux petit-texte">${C.dateJour(c.date)}${c.note ? '. ' + c.note.slice(0, 60) : ''}</span></span><span><strong>${C.nombre(c.km)} km</strong><br><span class="doux petit-texte">${C.duree(c.secondes)}, ${allureTexte(c.secondes, c.km)}</span></span></a></li>`)}</ul>` : html`<p class="doux">Aucune course notée pour l'instant.</p>`}
    ${hevy.length ? html`<details><summary>Séances importées de Hevy (${hevy.length})</summary><ul class="liste">${hevy.map(h => html`<li><div class="item"><span><strong>${h.titre || 'Séance'}</strong><br><span class="doux petit-texte">${C.dateJour(h.date)}, ${h.exercices.length} exercice${h.exercices.length > 1 ? 's' : ''}</span></span><button class="bouton petit secondaire" data-act="retirerImport" data-v="${h.id}" aria-label="Supprimer ${h.titre || 'la séance'} du ${C.dateCourte(h.date)}">Supprimer</button></div></li>`)}</ul></details>` : ''}`;
}

function formCourse(id) {
  const c = etat.courses.find(x => x.id === id);
  if (!c && id !== 'nouvelle') return html`<div class="contenu"><p>Cette course n'existe plus. <a href="#suivi/courses">Retour</a></p></div>`;
  const cour = courante(), type = c?.type ?? (cour.etat === 'en cours' ? P.COURSES[cour.semaine - 1].type : 'facile'), date = c?.date ?? C.dateLocale(), s = c?.secondes;
  return html`<header class="entete"><a class="retour" href="#suivi/courses">${icone('gauche')}Suivi</a><h1>${c ? 'Modifier la course' : 'Nouvelle course'}</h1></header>
    <div class="contenu"><form data-envoi="garderCourse" data-id="${c?.id ?? ''}" novalidate>
      <div class="champ"><label for="date">Date</label><input type="date" id="date" name="date" value="${date}" data-change="dateCourse"><p class="doux petit-texte" id="aide-date">${semaineTexte(date)}</p></div>
      <div class="champ"><label for="type">Type</label><select id="type" name="type">${Object.entries(P.TYPES_COURSE).map(([k, n]) => html`<option value="${k}" ${k === type ? html`selected` : ''}>${n}</option>`)}</select></div>
      ${champ('km', 'Distance en km', val(c?.km), 'decimal', html`data-input="allure"`)}
      <fieldset class="champ"><legend>Temps</legend><div class="grille3">
        ${[['h', 'heures', s && Math.floor(s / 3600)], ['m', 'minutes', s && Math.floor(s % 3600 / 60)], ['s', 'secondes', s && Math.round(s % 60)]].map(([n, l, v]) => html`<div><input id="t${n}" name="t${n}" type="text" inputmode="numeric" autocomplete="off" value="${v ?? ''}" aria-label="Temps, ${l}" data-input="allure"><span class="doux petit-texte" aria-hidden="true">${l}</span></div>`)}</div></fieldset>
      <p>Allure : <strong id="allure" aria-live="polite">${c ? allureTexte(c.secondes, c.km) : '-'}</strong></p>
      <div class="grille3">${champ('fcMoy', 'FC moy.', val(c?.fcMoy), 'numeric')}${champ('fcMax', 'FC max', val(c?.fcMax), 'numeric')}${champ('effort', 'Effort /10', val(c?.effort))}</div>
      <div class="champ"><label for="note">Note</label><textarea id="note" name="note" maxlength="2000">${c?.note ?? ''}</textarea></div>
      <p class="erreur" id="erreur" role="alert"></p>
      <button class="bouton large">Enregistrer</button>
      ${c ? html`<button type="button" class="bouton secondaire large" data-act="supprimerCourse" data-v="${c.id}">Supprimer la course</button>` : ''}</form></div>`;
}

let lundiChoisi = null;
function lundis() {
  const l = C.lundiDe(C.dateLocale()), tous = new Set(etat.bilans.map(b => b.lundi));
  for (let i = 0; i < 16; i++) tous.add(C.ajouterJours(l, -7 * i));
  return [...tous].sort().reverse();
}
const nomLundi = l => { const s = C.semaineDeDate(etat.reglages.reprises, l); return `${s ? `Semaine ${s.semaine}, ` : ''}du ${C.dateCourte(l)} au ${C.dateCourte(C.ajouterJours(l, 6))}`; };
function vueBilan() {
  const l = lundiChoisi ?? C.lundiDe(C.dateLocale()), b = etat.bilans.find(x => x.lundi === l);
  return html`<form data-envoi="garderBilan" novalidate>
    <div class="champ"><label for="lundi">Semaine</label><select id="lundi" name="lundi" data-change="choisirLundi">${lundis().map(x => html`<option value="${x}" ${x === l ? html`selected` : ''}>${nomLundi(x)}</option>`)}</select></div>
    <div class="grille2">${champ('fatigue', 'Fatigue /10', val(b?.fatigue))}${champ('sommeil', 'Sommeil, h par nuit', val(b?.sommeil))}</div>
    ${champ('epaule', "Gêne à l'épaule /10", val(b?.epaule))}
    <div class="champ"><label for="remarque">Remarque</label><textarea id="remarque" name="remarque" maxlength="2000">${b?.remarque ?? ''}</textarea></div>
    <p class="erreur" id="erreur" role="alert"></p><button class="bouton large">Enregistrer le bilan</button></form>`;
}

function vueGraphiques() {
  const s = parSemaine(etat, C.dateLocale()), avec = f => s.map(l => ({ lundi: l.lundi, semaine: l.semaine, valeur: f(l) }));
  const couleurs = { squat: 'A', souleve: 'B', couche: 'C' };
  return html`${graphique({ id: 'km', titre: 'Km par semaine', unite: 'km', genre: 'barres', couleur: 'R', lignes: avec(l => l.km) })}
    ${graphique({ id: 'seances', titre: 'Séances faites', unite: 'sur 4', dec: 0, genre: 'barres', couleur: 'J', max: 4, lignes: avec(l => l.seances) })}
    ${Object.entries(LEVERS).map(([k, { nom }]) => graphique({ id: k, titre: `1RM estimé, ${nom.toLowerCase()}`, unite: 'kg', genre: 'courbe', couleur: couleurs[k], lignes: avec(l => l.rm[k] ?? null) }))}
    <p class="doux petit-texte">Meilleure estimation de la semaine avec la formule d'Epley, sur des séries de 12 reps ou moins. Ce n'est pas un objectif à tester.</p>`;
}

export function rendre([v = 'courses', id]) {
  if (v === 'course') return formCourse(id);
  if (!Object.hasOwn(VUES, v)) v = 'courses';
  const c = courante();
  return html`<header class="entete"><h1>Suivi</h1></header><div class="contenu">
    <section class="carte"><h2>Mon bilan pour Claude</h2><p class="doux petit-texte">Un texte à coller dans ta conversation avec ton coach. Rien n'est envoyé.</p>
      <div class="champ"><label for="semaine-bilan">Semaine à copier</label><select id="semaine-bilan">${Array.from({ length: 12 }, (_, i) => html`<option value="${i + 1}" ${i + 1 === c.semaine ? html`selected` : ''}>Semaine ${i + 1}</option>`)}</select></div>
      <button class="bouton" data-act="copier">Copier mon bilan pour Claude</button></section>
    <nav class="segments" aria-label="Suivi">${Object.entries(VUES).map(([k, n]) => html`<a href="#suivi/${k}" ${k === v ? html`aria-current="page"` : ''}>${n}</a>`)}</nav>
    ${{ courses: vueCourses, bilan: vueBilan, graphiques: vueGraphiques }[v]()}</div>`;
}

const erreur = t => { document.getElementById('erreur').textContent = t; };
// Champ facultatif : null s'il est vide, exception s'il est hors limites.
function facultatif(f, nom, libelle, min, max) {
  const t = String(f.get(nom) ?? '').trim(), n = C.lireNombre(t);
  if (!t) return null;
  if (n == null || n < min || n > max) throw new Error(`${libelle} : entre un nombre de ${min} à ${max}.`);
  return n;
}
function lireTemps(f) {
  const [h, m, s] = ['th', 'tm', 'ts'].map(k => { const t = String(f.get(k) ?? '').trim(); return t ? C.lireNombre(t) : 0; });
  return [h, m, s].some(x => x == null || x < 0) ? null : h * 3600 + m * 60 + s;
}
export const actions = {
  valeur: montrerValeur,
  async copier() {
    const n = +document.getElementById('semaine-bilan').value;
    const t = texteBilan(etat, C.passageDe(etat.reglages.reprises, n), n, { types: P.TYPES_COURSE, fiches: P.EXERCICES });
    try { await navigator.clipboard.writeText(t); avis('Bilan copié. Colle-le dans ta conversation.'); }
    catch { await demander('Copie ton bilan', html`<p>Appuie longuement sur le texte, puis Tout sélectionner et Copier.</p><textarea readonly rows="10" aria-label="Bilan">${t}</textarea>`, [], 'Fermer'); }
  },
  dateCourse(c) { document.getElementById('aide-date').textContent = semaineTexte(c.value); },
  allure(c) { const f = new FormData(c.form); document.getElementById('allure').textContent = allureTexte(lireTemps(f), C.lireNombre(f.get('km'))); },
  async garderCourse(f, _, form) {
    let c;
    try {
      const date = f.get('date'), km = C.lireNombre(f.get('km')), secondes = lireTemps(f);
      if (!C.dateValide(date)) throw new Error('Choisis une date.');
      if (!(km >= 0.01 && km <= 1000)) throw new Error('Indique la distance en km, par exemple 5,2.');
      if (!(secondes >= 1 && secondes <= 864000)) throw new Error('Indique le temps de la course.');
      c = { date, type: f.get('type'), km, secondes, fcMoy: facultatif(f, 'fcMoy', 'FC moyenne', 20, 260), fcMax: facultatif(f, 'fcMax', 'FC max', 20, 260), effort: facultatif(f, 'effort', 'Effort', 0, 10), note: f.get('note').trim() };
    } catch (e) { erreur(e.message); return; }
    const avant = etat.courses.find(x => x.id === form.dataset.id);
    await enregistrer('courses', { source: 'saisie', ...avant, ...c, id: avant?.id ?? `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` });
    if (c.type === 'test5' && c.km >= 4.8 && c.km <= 5.3) { avis('Test enregistré.'); aller('semaine'); return; } // la proposition de recalcul s'y affiche
    avis('Course enregistrée.'); aller('suivi', 'courses');
  },
  async supprimerCourse(id) {
    if (!await demander('Supprimer cette course ?', 'Elle ne pourra pas être retrouvée, sauf dans une sauvegarde.', [{ valeur: 'oui', texte: 'Supprimer', classe: 'danger' }])) return;
    await supprimer('courses', id); avis('Course supprimée.'); aller('suivi', 'courses');
  },
  async retirerImport(id, { rendre }) {
    if (!await demander('Supprimer cette séance importée ?', 'Les séances cochées dans Semaine ne changent pas.', [{ valeur: 'oui', texte: 'Supprimer', classe: 'danger' }])) return;
    await supprimer('importees', id); rendre();
  },
  choisirLundi(c, { rendre }) { lundiChoisi = c.value; rendre(); },
  async garderBilan(f, { rendre }) {
    let b;
    try { b = { lundi: f.get('lundi'), fatigue: facultatif(f, 'fatigue', 'Fatigue', 0, 10), sommeil: facultatif(f, 'sommeil', 'Sommeil', 0, 24), epaule: facultatif(f, 'epaule', "Gêne à l'épaule", 0, 10), remarque: f.get('remarque').trim() }; }
    catch (e) { erreur(e.message); return; }
    await enregistrer('bilans', b); avis('Bilan enregistré.'); rendre();
  },
};
