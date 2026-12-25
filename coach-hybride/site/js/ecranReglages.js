import * as C from './calculs.js';
import * as P from './programme.js';
import { etat, changerReglages, noterMeta, remplacerTout, effacerTout } from './stockage.js';
import { html, avis, demander, aller } from './ui.js';
import { exporter, nomFichier, lireSauvegarde, fusionner, COLLECTIONS } from './sauvegarde.js';
import { reprendreA } from './ecranSemaine.js';

const val = n => C.nombre(n).replace(/\s/g, '');
const UNITE = { paire: 'kg par haltère', ajout: 'kg ajoutés à la barre' };

export function rendre() {
  const r = etat.reglages, { reprises } = r, d = etat.meta.derniereSauvegarde;
  const option = (id, coche, texte, aide) => html`<div><label class="option" for="${id}"><input type="checkbox" id="${id}" data-change="option" ${coche ? html`checked` : ''}><span>${texte}</span></label><p class="doux petit-texte">${aide}</p></div>`;
  return html`<header class="entete"><h1>Réglages</h1></header><div class="contenu">
    <section class="carte"><h2>Sauvegarde</h2><p>Dernière sauvegarde : ${d ? C.dateLongue(d) : 'aucune'}.</p><p class="doux petit-texte">Tes données sont seulement sur cet iPhone. Supprimer l'icône peut les effacer : garde une copie dans Fichiers ou iCloud Drive.</p>
      <button class="bouton" data-act="exporter">Exporter mes données</button>
      <div class="champ"><label for="fichier">Importer une sauvegarde</label><input type="file" id="fichier" accept=".json,application/json" data-change="importer"></div></section>
    <section class="carte"><h2>Importer des séances</h2><a class="bouton secondaire" href="#import/hevy">Depuis Hevy</a><a class="bouton secondaire" href="#import/sante">Depuis Apple Santé</a></section>
    <section class="carte"><h2>Départ et allures</h2>
      <div class="champ"><label for="debut">Lundi de départ</label><input type="date" id="debut" value="${reprises[0].debut}" data-change="debut"></div>
      ${reprises.slice(1).map(x => html`<p class="petit-texte">Reprise à la semaine ${x.semaine} le ${C.dateLongue(x.debut)}</p>`)}
      <fieldset class="champ"><legend>Temps sur 5 km</legend><div class="grille2"><div><input id="min5" type="text" inputmode="numeric" value="${Math.floor(r.temps5km / 60)}" aria-label="Minutes sur 5 km" data-change="temps5"><span class="doux petit-texte">minutes</span></div><div><input id="sec5" type="text" inputmode="numeric" value="${r.temps5km % 60}" aria-label="Secondes sur 5 km" data-change="temps5"><span class="doux petit-texte">secondes</span></div></div></fieldset></section>
    <section class="carte"><h2>Épaule</h2>
      ${option('epauleSensible', r.epauleSensible, 'Épaule sensible', "Garde les haltères au sol à la place du couché barre tant que l'accord n'est pas coché.")}
      ${r.epauleSensible ? option('accordKine', r.accordKine, 'Accord de mon kiné', 'Autorise le couché barre à partir de la semaine 5.') : ''}</section>
    <section class="carte"><h2>Charges de référence</h2><p class="doux petit-texte">C'est la charge de départ de chaque exercice. Les autres semaines s'adaptent en proportion.</p>
      ${C.CLES_REFERENCE.map(c => html`<div class="champ"><label for="ref-${c}">${P.EXERCICES[c].nom}</label><input id="ref-${c}" type="text" inputmode="decimal" autocomplete="off" value="${val(C.referenceDe(c, r.facteurs))}" data-change="reference" data-cle="${c}"><span class="doux petit-texte">${UNITE[P.EXERCICES[c].unite] ?? 'kg'}. Prévu : ${val(C.referenceDefaut(c))}</span></div>`)}
      ${Object.keys(r.facteurs).length ? html`<button class="bouton secondaire" data-act="referencesDefaut">Revenir aux charges prévues</button>` : ''}</section>
    <section class="carte"><h2>Reprendre ou recommencer</h2><p class="doux petit-texte">La semaine choisie démarre ce lundi. Tout ce qui est déjà noté reste enregistré.</p>
      <div class="champ"><label for="reprise">Cette semaine devient</label><select id="reprise">${Array.from({ length: 12 }, (_, i) => html`<option value="${i + 1}">Semaine ${i + 1}</option>`)}</select></div><button class="bouton secondaire" data-act="reprise">Appliquer</button></section>
    <section class="carte"><h2>Tout effacer</h2><button class="bouton danger" data-act="effacer">Effacer toutes mes données</button></section>
    <p class="doux petit-texte">Pas de compte, pas de traceur, aucun envoi. Cette appli ne remplace pas un avis médical.</p></div>`;
}

const compter = d => ({ seances: d.seances.filter(s => s.faite).length, courses: d.courses.length, bilans: d.bilans.length, importees: d.importees.length });
const NOMS = { seances: 'séances faites', courses: 'courses', bilans: 'bilans', importees: 'séances Hevy' };

export const actions = {
  async exporter(_, { rendre }) {
    const nom = nomFichier(), fichier = new File([exporter(etat)], nom, { type: 'application/json' });
    if (navigator.canShare?.({ files: [fichier] })) {
      try { await navigator.share({ files: [fichier] }); }
      catch (e) { if (e.name === 'AbortError') { avis('Sauvegarde annulée.'); return; } telecharger(fichier); }
    } else telecharger(fichier);
    await noterMeta('derniereSauvegarde', C.dateLocale());
    avis('Sauvegarde créée. Vérifie que le fichier est bien rangé.'); rendre();
  },
  async importer(champ, { rendre }) {
    const f = champ.files[0]; champ.value = '';
    if (!f) return;
    let lu;
    try { if (f.size > 100e6) throw new Error('Ce fichier est trop gros pour une sauvegarde.'); lu = lireSauvegarde(await f.text()); } catch (e) { avis(e.message); return; }
    const a = compter(etat), b = compter(lu.donnees);
    const choix = await demander('Importer cette sauvegarde ?', html`<p>${lu.exporteLe ? `Créée le ${C.dateLongue(lu.exporteLe)}.` : ''} Départ du programme : ${C.dateLongue(lu.donnees.reglages.reprises[0].debut)}.</p>
      <table><thead><tr><th></th><th scope="col">Fichier</th><th scope="col">iPhone</th></tr></thead><tbody>${COLLECTIONS.map(c => html`<tr><th scope="row">${NOMS[c]}</th><td>${b[c]}</td><td>${a[c]}</td></tr>`)}</tbody></table>
      ${lu.ignorees ? html`<p>${lu.ignorees} élément(s) illisible(s) seront ignorés.</p>` : ''}<p class="petit-texte">Fusionner garde tout et retient la version la plus récente en cas de doublon. Remplacer efface d'abord ce qui est sur l'iPhone.</p>`,
    [{ valeur: 'fusion', texte: 'Fusionner' }, { valeur: 'remplacer', texte: 'Remplacer', classe: 'danger' }]);
    if (!choix) return;
    await remplacerTout(choix === 'fusion' ? fusionner(etat, lu.donnees) : lu.donnees);
    avis('Données importées.'); rendre();
  },
  async debut(champ, { rendre }) {
    if (!C.dateValide(champ.value)) { champ.value = etat.reglages.reprises[0].debut; return; }
    const lundi = C.lundiDe(champ.value), [premiere, ...suite] = etat.reglages.reprises;
    if (suite.length && lundi >= suite[0].debut) { avis('Choisis une date avant ta première reprise.'); rendre(); return; }
    await changerReglages({ reprises: [{ ...premiere, debut: lundi }, ...suite] });
    avis(lundi === champ.value ? 'Départ enregistré.' : `Départ au lundi ${C.dateCourte(lundi)}.`); rendre();
  },
  async temps5(_, { rendre }) {
    const [m, s] = ['min5', 'sec5'].map(i => C.lireNombre(document.getElementById(i).value)), t = m * 60 + s;
    if (!Number.isInteger(m) || !Number.isInteger(s) || s < 0 || s > 59 || t < 600 || t > 7200) { avis('Entre un temps entre 10 min et 2 h.'); return; }
    await changerReglages({ temps5km: t }); avis('Allures recalculées.'); rendre();
  },
  async option(champ, { rendre }) { await changerReglages({ [champ.id]: champ.checked }); rendre(); },
  async reference(champ, { rendre }) {
    const { cle } = champ.dataset, n = C.lireNombre(champ.value), base = C.referenceDefaut(cle), facteurs = { ...etat.reglages.facteurs };
    if (n == null || n > 500 || (P.EXERCICES[cle].unite === 'ajout' ? n < 0 : n <= 0)) { avis('Entre une charge en kg, par exemple 82,5.'); return; }
    if (n === base) delete facteurs[cle]; else facteurs[cle] = C.facteurPour(cle, base, n);
    await changerReglages({ facteurs }); avis('Charge enregistrée.'); rendre();
  },
  async referencesDefaut(_, { rendre }) { await changerReglages({ facteurs: {} }); avis('Charges prévues rétablies.'); rendre(); },
  async reprise() {
    const n = document.getElementById('reprise').value;
    if (!await demander(`Reprendre à la semaine ${n} ?`, `Elle commencera le lundi ${C.dateLongue(C.lundiDe(C.dateLocale()))}.`, [{ valeur: 'oui', texte: 'Reprendre' }])) return;
    await reprendreA(+n); aller('semaine');
  },
  async effacer(_, { rendre }) {
    if (!await demander('Tout effacer ?', 'Séances, courses, bilans et réglages seront supprimés de cet iPhone.', [{ valeur: 'oui', texte: 'Continuer', classe: 'danger' }])) return;
    if (!await demander('Dernière vérification', "C'est définitif. As-tu exporté une sauvegarde ?", [{ valeur: 'oui', texte: 'Effacer définitivement', classe: 'danger' }], 'Ne rien effacer')) return;
    await effacerTout(); avis('Toutes les données ont été effacées.'); rendre();
  },
};
function telecharger(fichier) {
  const url = URL.createObjectURL(fichier), a = document.createElement('a');
  a.href = url; a.download = fichier.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
