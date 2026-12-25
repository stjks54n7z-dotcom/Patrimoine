import * as C from './calculs.js';
import * as P from './programme.js';
import { etat, enregistrer, changerReglages } from './stockage.js';
import { html, avis, coche, icone, aller, demander } from './ui.js';
import { trouverSeance, estFaite, historique, resumeSeries, coursesDeSemaine } from './suiviCalculs.js';
import { courante, detailCourse, basculer, idProposition, texteProposition } from './ecranSemaine.js';

let vue = null; // séance affichée : { s, presc }
let focus = null; // série en cours de réglage, « exercice-série »

const aNotes = s => s.exercices.some(e => e.series.some(x => x.valide));
const reference = f => ({ series: f.series, repsMin: f.repsMin, repsMax: f.repsMax, charge: f.charge, test: f.test });

// Préremplissage : charge de la dernière fois, sauf en semaine allégée où l'on part de la charge prévue.
function nouvellesSeries(f, id) {
  const h = historique(etat, f.cle, { saufId: id, importees: true }).find(x => !x.allegee || f.allegee);
  return Array.from({ length: f.series }, (_, i) => {
    const d = h?.series[Math.min(i, h.series.length - 1)];
    const charge = f.unite === 'aucune' ? null : f.allegee && f.charge != null ? f.charge : d?.charge ?? f.charge;
    const reps = f.repsMin === f.repsMax ? f.repsMin : Math.min(f.repsMax, Math.max(f.repsMin, d?.reps ?? f.repsMin));
    return { charge, reps, rpe: null, valide: false };
  });
}

function preparer(semaine, type) {
  const passage = C.passageDe(etat.reglages.reprises, semaine), id = C.idSeance(passage, semaine, type);
  const garde = trouverSeance(etat, passage, semaine, type);
  const s = garde ? structuredClone(garde) : { id, passage, semaine, type, date: C.dateLocale(), faite: false, courte: false, exercices: [] };
  if (!aNotes(s)) s.allegee = C.estAllegee(semaine, passage, etat.reglages);
  composer(s);
  return { s };
}
// Aligne la séance sur la version choisie, sans jamais retirer une série validée.
function composer(s, tailler = false) {
  const presc = C.prescription(s.type, s.semaine, etat.reglages, { passage: s.passage, courte: s.courte });
  const exercices = presc.map(f0 => {
    const e = s.exercices.find(x => x.emplacement === f0.emplacement);
    const f = C.variante(f0, e?.cle ?? f0.cle, s.semaine, etat.reglages, s.passage);
    if (s.courte) f.series = f0.series;
    if (!e) return { emplacement: f0.emplacement, cle: f0.cle, prevu: reference(f0), series: nouvellesSeries(f0, s.id) };
    const series = e.series.slice();
    while (tailler && series.length > f.series && !series.at(-1).valide) series.pop();
    const neuves = nouvellesSeries(f, s.id);
    while (series.length < f.series) series.push(series.length ? { ...series.at(-1), rpe: null, valide: false } : neuves[0]);
    return { ...e, series, prevu: series.some(x => x.valide) && !s.courte && e.prevu.series === f.series ? e.prevu : reference(f) };
  });
  const places = new Set(presc.map(f => f.emplacement));
  s.exercices = [...exercices, ...s.exercices.filter(e => !places.has(e.emplacement) && e.series.some(x => x.valide))];
}
function ficheDe(s, e) {
  const complet = C.prescription(s.type, s.semaine, etat.reglages, { passage: s.passage });
  const courte = s.courte && C.prescription(s.type, s.semaine, etat.reglages, { passage: s.passage, courte: true }).find(f => f.emplacement === e.emplacement);
  const f0 = courte || complet.find(f => f.emplacement === e.emplacement);
  return { f0, f: { ...C.variante(f0, e.cle, s.semaine, etat.reglages, s.passage), series: f0.series } };
}
const garder = () => enregistrer('seances', vue.s);

const nb = n => n == null ? '' : C.nombre(n).replace(/\s/g, '');
function ligneSerie(e, f, i, j) {
  const x = e.series[j], id = `${i}-${j}`, champ = (cle, nom, mode) => html`<input id="${cle}-${id}" type="text" inputmode="${mode}" autocomplete="off" value="${nb(x[cle])}" aria-label="${nom}, série ${j + 1}, ${f.nom}" data-input="saisie" data-cle="${cle}" data-ou="${id}" data-change="regler" ${cle === 'charge' && f.unite === 'aucune' ? html`disabled placeholder="-"` : ''}>`;
  return html`<div class="serie ${x.valide ? 'valide' : ''}"><span class="num" aria-hidden="true">${j + 1}</span>${champ('charge', 'Charge en kg', 'decimal')}${champ('reps', f.duree ? 'Secondes' : 'Reps', 'numeric')}${champ('rpe', 'RPE', 'decimal')}${coche(x.valide, 'valider', id, `Série ${j + 1} validée, ${f.nom}`)}</div>`;
}

function carteExercice(e, i) {
  const { s } = vue, { f0, f } = ficheDe(s, e);
  const h = historique(etat, f.cle, { saufId: s.id, importees: true })[0];
  const p = !s.faite && !e.series.every(x => x.valide) && C.propositionPour(f, historique(etat, f.cle, { saufId: s.id }));
  const montrer = p && !etat.reglages.ignores.includes(idProposition(s.id, f, p));
  const active = focus?.startsWith(`${i}-`) ? +focus.split('-')[1] : e.series.findIndex(x => !x.valide);
  const autreCharge = f.charge != null && f.unite !== 'aucune' && e.series.some(x => !x.valide && x.charge !== f.charge);
  const alternatives = [f0.cle, f0.alt].filter(Boolean);
  const gene = f0.epaule && e.cle === f0.cle && C.geneEpaule(etat.bilans, C.dateLocale());
  return html`<section class="carte ${s.type}"><div><h2>${f.nom}</h2>
      <p><strong>${C.texteSeries(f)}${C.texteCharge(f) ? ', ' + C.texteCharge(f) : ''}</strong></p>
      <p class="doux petit-texte">${f.effort}. Repos ${f.reposTexte}.${f.note ? ' ' + f.note : ''}</p>
      ${h ? html`<p class="doux petit-texte">Dernière fois, ${C.dateCourte(h.date)} : ${resumeSeries(h.series, f)}</p>` : ''}</div>
    ${f0.remplace === 'couche' ? html`<p class="petit-texte">Le couché barre demande l'accord de ton kiné. <a href="#reglages">Réglages</a></p>` : ''}
    ${gene > C.SEUIL_EPAULE && f0.alt ? html`<div class="note"><p>Gêne à l'épaule notée à ${C.nombre(gene)}/10. L'alternative est conseillée : ${P.EXERCICES[f0.alt].nom}.</p></div>` : ''}
    ${montrer ? html`<div class="note"><p><strong>Proposition.</strong> ${texteProposition(f, p)}</p><div class="rangee"><button class="bouton petit" data-act="appliquer" data-v="${i}">Appliquer</button><button class="bouton petit secondaire" data-act="refuser" data-v="${i}">${f.charge == null ? 'Non merci' : 'Garder le plan'}</button></div></div>` : ''}
    ${alternatives.length > 1 ? html`<div class="segments" role="group" aria-label="Exercice choisi">${alternatives.map(c => html`<button id="alt-${i}-${c}" aria-pressed="${c === e.cle ? 'true' : 'false'}" data-act="alternative" data-v="${i}-${c}">${P.EXERCICES[c].nom}</button>`)}</div>` : ''}
    <div class="series"><div class="serie tetes" aria-hidden="true"><span></span><span>${f.unite === 'paire' ? 'kg, chacun' : f.unite === 'ajout' ? 'kg ajoutés' : 'kg'}</span><span>${f.duree ? 'secondes' : f.parJambe ? 'reps/jambe' : 'reps'}</span><span>RPE</span><span>Fait</span></div>
      ${e.series.map((_, j) => html`${ligneSerie(e, f, i, j)}${j === active && f.unite !== 'aucune' ? html`<div class="pas" role="group" aria-label="Régler la charge de la série ${j + 1}">${[-2.5, -1.25, 1.25, 2.5].map(d => html`<button id="pas-${i}-${d}" data-act="pas" data-v="${i}/${j}/${d}" aria-label="${d > 0 ? 'Ajouter' : 'Retirer'} ${C.nombre(Math.abs(d))} kg">${d > 0 ? '+' : '-'}${C.nombre(Math.abs(d))}</button>`)}</div>` : ''}`)}</div>
    <div class="rangee">${autreCharge ? html`<button class="bouton petit secondaire" data-act="prevue" data-v="${i}">Mettre la charge prévue : ${C.texteCharge({ ...f, chargeMax: null })}</button>` : ''}<button class="bouton petit secondaire" data-act="ajouter" data-v="${i}">Ajouter une série</button></div></section>`;
}

function choisir() {
  const c = courante();
  return html`<header class="entete"><h1>Séance</h1><p>Semaine ${c.semaine}. Laquelle fais-tu ?</p></header><div class="contenu"><div class="choix">
    ${Object.entries(P.SEANCES).map(([t, x]) => html`<a class="${t}" href="#seance/${c.semaine}/${t}"><span><span class="cond">${x.nom}</span><br>${x.accent}</span><span class="petit-texte">${estFaite(etat, c.passage, c.semaine, t) ? 'Faite' : 'Ouvrir'}</span></a>`)}</div></div>`;
}

export function rendre([sem, type]) {
  if (!sem) { // onglet : on retrouve la séance commencée et non terminée
    const e = etat.seances.filter(s => !s.faite && aNotes(s) && s.passage === C.passageDe(etat.reglages.reprises, s.semaine) && C.ecartJours(s.date, C.dateLocale()) <= 2).sort((a, b) => b.modifieLe - a.modifieLe)[0];
    if (!e) { vue = null; return choisir(); }
    sem = e.semaine; type = e.type;
  }
  sem = +sem;
  if (!(sem >= 1 && sem <= 12) || !Object.hasOwn(P.SEANCES, type)) { vue = null; return choisir(); }
  const tete = html`<header class="entete"><a class="retour" href="#semaine/${sem}">${icone('gauche')}Semaine ${sem}</a><h1>${P.SEANCES[type].nom}</h1><p>${P.SEANCES[type].accent}</p></header>`;
  if (type === 'R') {
    vue = { s: { semaine: sem, type } };
    const passage = C.passageDe(etat.reglages.reprises, sem), faite = estFaite(etat, passage, sem, 'R'), courses = coursesDeSemaine(etat, passage, sem);
    return html`${tete}<div class="contenu"><section class="carte R">${detailCourse(sem)}</section>
      <section class="carte"><h2>Version courte</h2><p>${P.COURSE_COURTE}</p><p class="doux">${P.COURSE_BONUS}</p></section>
      ${courses.map(c => html`<p>Notée le ${C.dateCourte(c.date)} : ${C.nombre(c.km)} km en ${C.duree(c.secondes)}.</p>`)}
      <a class="bouton large" href="#suivi/course/nouvelle">Noter ma course</a>
      ${courses.length ? '' : html`<button class="bouton secondaire large" data-act="cocherR">${faite ? 'Décocher la course' : 'Cocher sans noter de détail'}</button>`}</div>`;
  }
  const id = C.idSeance(C.passageDe(etat.reglages.reprises, sem), sem, type);
  if (vue?.s.id !== id) focus = null;
  vue = preparer(sem, type);
  const { s } = vue;
  return html`${tete}<div class="contenu">
    <div class="segments" role="group" aria-label="Version"><button id="v-complete" aria-pressed="${String(!s.courte)}" data-act="version" data-v="">Complète</button><button id="v-courte" aria-pressed="${String(s.courte)}" data-act="version" data-v="1">25 min</button></div>
    ${s.courte ? html`<p class="doux petit-texte">Enchaîne les deux exercices secondaires, puis repose-toi 1 min.</p>` : ''}
    ${s.exercices.map(carteExercice)}
    <div class="champ"><label for="date">Date de la séance</label><input type="date" id="date" value="${s.date}" data-change="date"></div>
    <button class="bouton large" data-act="terminer">${s.faite ? 'Séance faite. Retour à la semaine' : 'Terminer la séance'}</button>
    <p class="doux petit-texte">Chaque série est enregistrée tout de suite. RPE 8 = 2 reps en réserve.</p></div>`;
}

const aVenir = (e, depuis = 0) => e.series.filter((x, j) => j >= depuis && !x.valide);
export const actions = {
  async cocherR(_, { rendre }) { await basculer(vue.s.semaine, 'R'); rendre(); },
  async version(v, { rendre }) { vue.s.courte = !!v; composer(vue.s, true); focus = null; await garder(); rendre(); },
  // Pendant la frappe : on enregistre sans redessiner, pour ne pas fermer le clavier.
  async saisie(champ) {
    const [i, j] = champ.dataset.ou.split('-').map(Number), e = vue.s.exercices[i], cle = champ.dataset.cle;
    const n = C.lireNombre(champ.value), max = cle === 'rpe' ? 10 : 1000;
    if (champ.value.trim() && (n == null || n < 0 || n > max)) { champ.setAttribute('aria-invalid', 'true'); return; }
    champ.removeAttribute('aria-invalid');
    const avant = e.series[j].charge;
    e.series[j][cle] = n;
    if (cle === 'charge') for (const x of aVenir(e, j + 1)) if (x.charge === avant || x.charge == null) x.charge = n;
    focus = `${i}-${j}`;
    await garder();
    for (const c of document.querySelectorAll(`[data-cle="charge"][data-ou^="${i}-"]`)) if (c !== champ) c.value = nb(e.series[+c.dataset.ou.split('-')[1]].charge);
  },
  regler(champ) {
    if (champ.getAttribute('aria-invalid')) avis(champ.dataset.cle === 'rpe' ? 'Le RPE va de 0 à 10.' : 'Entre un nombre, par exemple 82,5.');
  },
  async pas(v, { rendre }) {
    const [i, j, d] = v.split('/').map(Number), e = vue.s.exercices[i], avant = e.series[j].charge;
    const n = Math.max(0, (avant ?? 0) + d);
    e.series[j].charge = n;
    for (const x of aVenir(e, j + 1)) if (x.charge === avant) x.charge = n;
    await garder(); rendre();
  },
  async valider(v, { rendre, lancerRepos }) {
    const [i, j] = v.split('-').map(Number), { s } = vue, e = s.exercices[i], x = e.series[j];
    if (!x.valide && x.reps == null) { avis('Indique les reps avant de valider.'); return; }
    if (!aNotes(s) && !s.faite) s.date = C.dateLocale();
    x.valide = !x.valide; focus = null;
    await garder();
    rendre();
    if (!x.valide) return;
    const reste = s.exercices.some(y => y.series.some(z => !z.valide));
    const enchaine = s.courte && i > 0;
    if (!reste) await lancerRepos(0);
    else if (!enchaine) await lancerRepos(ficheDe(s, e).f.repos);
    else if (i === 2) await lancerRepos(60);
  },
  async ajouter(v, { rendre }) { const e = vue.s.exercices[v]; e.series.push({ ...e.series.at(-1), rpe: null, valide: false }); await garder(); rendre(); },
  async prevue(v, { rendre }) { const e = vue.s.exercices[v], { f } = ficheDe(vue.s, e); aVenir(e).forEach(x => { x.charge = f.charge; }); await garder(); rendre(); },
  async alternative(v, { rendre }) {
    const k = v.indexOf('-'), e = vue.s.exercices[+v.slice(0, k)], cle = v.slice(k + 1);
    if (e.cle === cle) return;
    if (e.series.some(x => x.valide) && !await demander('Changer d\'exercice ?', 'Les séries déjà validées sur cet exercice seront effacées.', [{ valeur: 'oui', texte: 'Changer', classe: 'danger' }])) return;
    e.cle = cle;
    const { f } = ficheDe(vue.s, e);
    e.prevu = reference(f); e.series = nouvellesSeries(f, vue.s.id); focus = null;
    await garder(); rendre();
  },
  async appliquer(v, { rendre }) {
    const e = vue.s.exercices[v], { f } = ficheDe(vue.s, e), p = C.propositionPour(f, historique(etat, f.cle, { saufId: vue.s.id }));
    if (!p) return;
    aVenir(e).forEach(x => { x.charge = p.charge; });
    if (f.chargeBase != null) {
      await changerReglages({ facteurs: { ...etat.reglages.facteurs, [f.cle]: C.facteurPour(f.cle, f.chargeBase, p.charge) } });
      e.prevu.charge = p.charge;
      avis('Charge appliquée à cette séance et aux suivantes.');
    } else await changerReglages({ ignores: [...etat.reglages.ignores, idProposition(vue.s.id, f, p)] });
    await garder(); rendre();
  },
  async refuser(v, { rendre }) {
    const { f } = ficheDe(vue.s, vue.s.exercices[v]), p = C.propositionPour(f, historique(etat, f.cle, { saufId: vue.s.id }));
    if (p) await changerReglages({ ignores: [...etat.reglages.ignores, idProposition(vue.s.id, f, p)] });
    rendre();
  },
  async date(champ) { if (C.dateValide(champ.value)) { vue.s.date = champ.value; await garder(); } else champ.value = vue.s.date; },
  async terminer(_, { lancerRepos }) {
    const { s } = vue;
    if (!s.faite) { s.faite = true; await garder(); await lancerRepos(0); avis('Séance enregistrée.'); }
    aller('semaine', s.semaine);
  },
};
