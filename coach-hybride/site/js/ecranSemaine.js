import * as C from './calculs.js';
import * as P from './programme.js';
import { etat, enregistrer, changerReglages } from './stockage.js';
import { html, avis, coche, icone, aller } from './ui.js';
import { trouverSeance, estFaite, coursesDeSemaine, activites, historique } from './suiviCalculs.js';

const TYPES = ['A', 'B', 'C', 'R'];
export const courante = () => C.semaineCourante(etat.reglages.reprises, C.dateLocale());
const lireSemaine = p => /^([1-9]|1[0-2])$/.test(p ?? '') ? +p : courante().semaine;

const X = { A: 30, B: 86, C: 208, R: 264 }, H = { A: 92, B: 116, C: 116, R: 92 };
function barre(semaine, faites) {
  return html`<svg class="barre" viewBox="0 0 344 124" role="group" aria-label="Séances de la semaine ${semaine}">
    <rect class="metal" x="4" y="57" width="336" height="10" rx="4"/><rect class="metal" x="138" y="50" width="8" height="24" rx="2"/><rect class="metal" x="198" y="50" width="8" height="24" rx="2"/>
    ${TYPES.map(t => html`<a href="#seance/${semaine}/${t}" class="${t} ${faites[t] ? 'fait' : ''}" aria-label="${P.SEANCES[t].nom}, ${faites[t] ? 'faite' : 'à faire'}. Ouvrir.">
      <rect class="disque" x="${X[t]}" y="${62 - H[t] / 2}" width="50" height="${H[t]}" rx="9"/><text x="${X[t] + 25}" y="70" aria-hidden="true">${t}</text></a>`)}
  </svg>`;
}

export const ligneExercice = (f, complement) => html`<li><div class="haut"><span>${f.nom}</span><span>${C.texteSeries(f)}${C.texteCharge(f) ? html`<br>${C.texteCharge(f)}` : ''}</span></div>
  <div class="doux petit-texte">${f.effort}. Repos ${f.reposTexte}.${f.note ? ' ' + f.note : ''}${f.alt ? html`<br>Alternative : ${P.EXERCICES[f.alt].nom}` : ''}</div>${complement ?? ''}</li>`;

export function detailCourse(semaine) {
  const c = P.COURSES[semaine - 1], a = C.allures(etat.reglages.temps5km);
  return html`<p><strong>${c.titre}</strong></p>${c.detail ? html`<p>${c.detail}</p>` : ''}
    <ul class="petit-texte">${c.allures.map(k => html`<li>${a[k].nom} : <strong>${a[k].texte}</strong></li>`)}</ul>
    <p class="doux petit-texte">${P.REPERE_FACILE}</p>`;
}

function propositions(presc, id) {
  return presc.map(f => ({ f, p: C.propositionPour(f, historique(etat, f.cle, { saufId: id })) }))
    .filter(x => x.p && !etat.reglages.ignores.includes(idProposition(id, x.f, x.p)));
}
export const idProposition = (id, f, p) => `prop-${id}-${f.cle}-${p.charge}`;
export const texteProposition = (f, p) => `${{ augmenter: 'Monter à', garder: 'Garder', baisser: 'Baisser à' }[p.action]} ${C.texteCharge({ ...f, chargeMax: null }, p.charge)} : ${p.raison}.`;

function carte(type, passage, semaine, faite) {
  const { nom, accent } = P.SEANCES[type], s = trouverSeance(etat, passage, semaine, type);
  const tete = html`<div class="ligne entre"><div><h2>${nom}</h2><p class="doux">${accent}</p></div>${coche(faite, 'cocher', `${semaine}-${type}`, `${nom} faite`)}</div>`;
  if (type === 'R') {
    const courses = coursesDeSemaine(etat, passage, semaine);
    return html`<section class="carte R">${tete}<div class="pile">${detailCourse(semaine)}</div>
      ${courses.map(c => html`<p class="petit-texte">Notée le ${C.dateCourte(c.date)} : ${C.nombre(c.km)} km en ${C.duree(c.secondes)}</p>`)}
      <details><summary>Version courte</summary><p>${P.COURSE_COURTE}</p></details>
      <p class="doux petit-texte">${P.COURSE_BONUS}</p>
      <a class="bouton large" href="#suivi/course/nouvelle">Noter ma course</a></section>`;
  }
  const presc = C.prescription(type, semaine, etat.reglages, { passage });
  const props = propositions(presc, C.idSeance(passage, semaine, type));
  const enCours = s?.exercices.some(e => e.series.some(x => x.valide));
  return html`<section class="carte ${type}">${tete}
    <ul class="exos">${presc.map(f => { const x = !faite && props.find(p => p.f === f); return ligneExercice(f, x ? html`<div class="petit-texte"><strong>Proposition.</strong> ${texteProposition(f, x.p)}</div>` : ''); })}</ul>
    <details><summary>Version 25 min</summary><ul class="exos">${C.prescription(type, semaine, etat.reglages, { passage, courte: true }).map(f => html`<li><div class="haut"><span>${f.nom}</span><span>${C.texteSeries(f)}<br>${C.texteCharge(f)}</span></div></li>`)}</ul><p class="doux petit-texte">Les deux derniers exercices s'enchaînent.</p></details>
    <a class="bouton large ${faite ? 'secondaire' : ''}" href="#seance/${semaine}/${type}">${faite ? 'Revoir la séance' : enCours ? 'Reprendre la séance' : 'Commencer'}</a></section>`;
}

function noteConseil(c) {
  const boutons = c.genre === 'alleger' ? html`<button class="bouton petit" data-act="alleger" data-v="${c.cible}">Alléger</button>`
    : c.genre === 'reprendre' ? c.choix.map(n => html`<button class="bouton petit" data-act="reprendre" data-v="${n}">Reprendre à la semaine ${n}</button>`)
      : html`<button class="bouton petit" data-act="temps5" data-v="${c.temps}">Recalculer</button>`;
  return html`<div class="note"><p>${c.texte}</p><div class="rangee">${boutons}<button class="bouton petit secondaire" data-act="ignorer" data-v="${c.id}">Non merci</button></div></div>`;
}

export function rendre([p]) {
  const jour = C.dateLocale(), { reprises } = etat.reglages, cour = courante();
  const semaine = lireSemaine(p), passage = C.passageDe(reprises, semaine);
  const lundi = C.lundiDeSemaine(reprises, passage, semaine), bloc = P.BLOCS[Math.ceil(semaine / 4) - 1];
  const faites = Object.fromEntries(TYPES.map(t => [t, estFaite(etat, passage, semaine, t)]));
  const conseils = C.conseils({ reglages: etat.reglages, bilans: etat.bilans, courses: etat.courses, activites: activites(etat) }, jour);
  const premiere = activites(etat).map(a => a.date).sort()[0];
  const repere = cour.etat === 'avant' ? `Le programme commence le ${C.dateLongue(reprises[0].debut)}.` : cour.etat === 'fini' ? 'Les 12 semaines sont passées. Tu peux relancer un cycle dans Réglages.' : semaine !== cour.semaine ? html`<a href="#semaine">Revenir à la semaine ${cour.semaine}</a>` : '';
  return html`<header class="entete"><div class="ligne">
      <button class="rond" id="prec" data-act="voir" data-v="${semaine - 1}" aria-label="Semaine précédente" ${semaine === 1 ? html`disabled` : ''}>${icone('gauche')}</button>
      <div class="semaine-titre"><h1>Semaine ${semaine}<span class="vo"> sur 12</span></h1><p class="petit-texte">${C.dateCourte(lundi)} au ${C.dateCourte(C.ajouterJours(lundi, 6))}</p><p class="petit-texte">Bloc ${bloc.numero} : ${bloc.nom}${C.estAllegee(semaine, passage, etat.reglages) ? ', semaine allégée' : ''}</p></div>
      <button class="rond" id="suiv" data-act="voir" data-v="${semaine + 1}" aria-label="Semaine suivante" ${semaine === 12 ? html`disabled` : ''}>${icone('droite')}</button></div>
      ${barre(semaine, faites)}</header>
    <div class="contenu">${repere ? html`<p>${repere}</p>` : ''}${conseils.map(noteConseil)}
      <p class="doux petit-texte">${P.CONSEIL_SEMAINE}</p>
      ${TYPES.map(t => carte(t, passage, semaine, faites[t]))}
      ${C.sauvegardeAncienne(etat.meta.derniereSauvegarde, premiere, jour) ? html`<p class="doux petit-texte">Dernière sauvegarde : ${etat.meta.derniereSauvegarde ? C.dateLongue(etat.meta.derniereSauvegarde) : 'aucune'}. <a href="#reglages">Sauvegarder</a></p>` : ''}
    </div>`;
}

export async function basculer(semaine, type) {
  const passage = C.passageDe(etat.reglages.reprises, semaine);
  const s = trouverSeance(etat, passage, semaine, type);
  if (type === 'R' && coursesDeSemaine(etat, passage, semaine).length) { avis('Une course notée valide cette semaine. Tu peux la modifier dans Suivi.'); return; }
  const base = s ?? { passage, semaine, type, date: C.dateLocale(), courte: false, exercices: [], allegee: C.estAllegee(semaine, passage, etat.reglages) };
  const dejaNotee = s?.exercices.some(e => e.series.some(x => x.valide));
  await enregistrer('seances', { ...base, faite: !s?.faite, date: s && (s.faite || dejaNotee) ? s.date : C.dateLocale() });
}
export async function reprendreA(semaine) {
  const lundi = C.lundiDe(C.dateLocale());
  await changerReglages({ reprises: C.nouvelleReprise(etat.reglages.reprises, lundi, semaine) });
}

export const actions = {
  voir: v => aller('semaine', v),
  async cocher(v, { rendre }) { const [s, t] = v.split('-'); await basculer(+s, t); rendre(); },
  async alleger(v, { rendre }) { await changerReglages({ allegees: [...etat.reglages.allegees, v] }); avis('Semaine allégée.'); rendre(); },
  async reprendre(v, { rendre }) { await reprendreA(+v); avis(`Cette semaine devient la semaine ${v}.`); if (location.hash === '#semaine' || !location.hash) rendre(); else aller('semaine'); },
  async temps5(v, { rendre }) { await changerReglages({ temps5km: +v }); avis('Allures recalculées.'); rendre(); },
  async ignorer(v, { rendre }) { await changerReglages({ ignores: [...etat.reglages.ignores, v] }); rendre(); },
};
