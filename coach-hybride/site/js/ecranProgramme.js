import * as C from './calculs.js';
import * as P from './programme.js';
import { etat } from './stockage.js';
import { html } from './ui.js';
import { courante } from './ecranSemaine.js';

const court = f => `${f.series}x${f.repsMin === f.repsMax ? f.repsMin : `${f.repsMin}-${f.repsMax}`}${f.test ? ', test' : ` à ${C.texteCharge(f)}`}`;
export function rendre() {
  const a = C.allures(etat.reglages.temps5km), c = courante(), { reprises } = etat.reglages;
  return html`<header class="entete"><h1>Programme</h1><p>12 semaines, 3 blocs, 4 séances par semaine</p></header><div class="contenu">
    <section class="note urgence"><h2>Sécurité</h2>${P.SECURITE.map(s => html`<p>${s.quoi} : <strong>${s.faire}</strong></p>`)}</section>
    <section class="carte"><h2>Tes allures</h2><p class="doux petit-texte">Calculées avec ${C.duree(etat.reglages.temps5km)} sur 5 km. <a href="#reglages">Modifier</a></p>
      <table><tbody>${Object.values(a).map(x => html`<tr><th scope="row">${x.nom}</th><td><strong>${x.texte}</strong></td></tr>`)}</tbody></table><p>${P.REPERE_FACILE}</p><p>${P.OBJECTIF}</p></section>
    ${P.BLOCS.map(b => html`<section class="carte"><div><h2>Bloc ${b.numero} : ${b.nom}</h2><p class="doux">Semaines ${b.de} à ${b.a}. ${b.but}</p></div>
      <ul>${Array.from({ length: 4 }, (_, i) => b.de + i).map(s => {
        const passage = C.passageDe(reprises, s), o = { passage }, [A, B, X] = ['A', 'B', 'C'].map(t => C.prescription(t, s, etat.reglages, o)), course = P.COURSES[s - 1];
        return html`<li><details ${s === c.semaine ? html`open` : ''}><summary>Semaine ${s}${C.estAllegee(s, passage, etat.reglages) ? ', allégée' : ''}</summary>
          <p class="doux petit-texte">À partir du ${C.dateLongue(C.lundiDeSemaine(reprises, passage, s))}</p>
          <table><tbody>${[A[0], B[0], X[0], X[1]].map((f, i) => html`<tr><th scope="row">${'ABCC'[i]}</th><td>${f.nom}<br><strong>${court(f)}</strong></td></tr>`)}<tr><th scope="row">R</th><td>${course.detail ?? course.titre}</td></tr></tbody></table>
          <p><a class="retour" href="#semaine/${s}">Ouvrir la semaine ${s}</a></p></details></li>`; })}</ul></section>`)}
    <section class="carte"><h2>Règles de progression</h2><ul class="puces">${P.REGLES.map(r => html`<li>${r}</li>`)}</ul></section></div>`;
}
export const actions = {};
