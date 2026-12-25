// Démarrage, navigation, événements, minuteur de repos et mise à jour.
import * as C from './calculs.js';
import { etat, ouvrir, noterMeta } from './stockage.js';
import { html, avis, icone } from './ui.js';
import * as semaine from './ecranSemaine.js';
import * as seance from './ecranSeance.js';
import * as suivi from './ecranSuivi.js';
import * as programme from './ecranProgramme.js';
import * as reglages from './ecranReglages.js';
import * as imports from './ecranImport.js';

const ECRANS = { semaine, seance, suivi, programme, reglages, import: imports };
const NOMS = { semaine: 'Semaine', seance: 'Séance', suivi: 'Suivi', programme: 'Programme', reglages: 'Réglages' };
const ecran = document.getElementById('ecran');
let route = '', nom = 'semaine', params = [];

function rendre() {
  const nouvelle = location.hash.slice(1) || 'semaine';
  const change = nouvelle !== route;
  route = nouvelle;
  [nom, ...params] = nouvelle.split('/').map(p => { try { return decodeURIComponent(p); } catch { return ''; } });
  if (!Object.hasOwn(ECRANS, nom)) { nom = 'semaine'; params = []; }
  const actif = document.activeElement?.id;
  ecran.innerHTML = ECRANS[nom].rendre(params);
  document.getElementById('onglets').innerHTML = html`${Object.keys(NOMS).map(n => html`<a href="#${n}" ${n === (nom === 'import' ? 'reglages' : nom) ? html`aria-current="page"` : ''}>${icone(n)}${NOMS[n]}</a>`)}`;
  document.title = `${NOMS[nom] ?? 'Import'} - Coach hybride`;
  if (change) { scrollTo(0, 0); ecran.focus({ preventScroll: true }); }
  else if (actif && actif !== 'ecran') document.getElementById(actif)?.focus({ preventScroll: true });
}
const outils = { rendre, lancerRepos };

async function executer(action, ...args) {
  try { await action(...args); } catch (e) {
    console.error(e);
    avis(e?.name === 'QuotaExceededError' ? "Mémoire de l'iPhone pleine : rien n'a été enregistré." : `Une erreur est survenue : ${e?.message ?? e}`);
  }
}
ecran.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) executer(ECRANS[nom].actions[b.dataset.act], b.dataset.v, outils, b);
});
for (const type of ['input', 'change']) ecran.addEventListener(type, e => {
  const c = e.target.dataset?.[type];
  if (c) executer(ECRANS[nom].actions[c], e.target, outils);
});
ecran.addEventListener('submit', e => { e.preventDefault(); executer(ECRANS[nom].actions[e.target.dataset.envoi], new FormData(e.target), outils, e.target); });
addEventListener('hashchange', () => { document.getElementById('fenetre').close(); rendre(); });

/* ---------- Minuteur : on garde l'heure de fin, jamais un compte à rebours ---------- */
const boite = document.getElementById('minuterie');
let horloge, annonce = false;
async function lancerRepos(secondes) {
  annonce = false;
  const ecriture = noterMeta('finRepos', secondes ? Date.now() + secondes * 1000 : null);
  afficherRepos();
  await ecriture;
}
function afficherRepos() {
  clearTimeout(horloge);
  const fin = etat.meta.finRepos;
  const reste = fin ? Math.ceil((fin - Date.now()) / 1000) : -Infinity;
  if (reste < -600) { boite.hidden = true; boite.dataset.mode = ''; return; }
  const mode = reste > 0 ? 'cours' : 'fini';
  if (boite.dataset.mode !== mode || boite.hidden) {
    boite.dataset.mode = mode; boite.hidden = false; boite.classList.toggle('fini', mode === 'fini');
    boite.innerHTML = mode === 'cours'
      ? html`<span class="temps" role="timer" aria-label="Repos restant"></span><button data-repos="-15" aria-label="Retirer 15 secondes">-15 s</button><button data-repos="30" aria-label="Ajouter 30 secondes">+30 s</button><button data-repos="stop">Passer</button>`
      : html`<span class="temps">Repos terminé</span><button data-repos="stop">Fermer</button>`;
    if (mode === 'fini' && !annonce && reste > -5) { annonce = true; avis('Repos terminé'); }
  }
  if (mode === 'cours') boite.firstElementChild.textContent = C.duree(reste);
  horloge = setTimeout(afficherRepos, mode === 'cours' ? 250 : 30000);
}
boite.addEventListener('click', e => {
  const v = e.target.closest('[data-repos]')?.dataset.repos;
  if (v === 'stop') executer(lancerRepos, 0);
  else if (v) executer(async () => { const p = noterMeta('finRepos', etat.meta.finRepos + v * 1000); afficherRepos(); await p; });
});

/* ---------- Hors ligne et mise à jour ---------- */
async function installer() {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const bandeau = document.getElementById('maj');
  const proposer = () => { if (reg.waiting && navigator.serviceWorker.controller) bandeau.hidden = false; };
  const suivre = sw => sw?.addEventListener('statechange', proposer);
  proposer(); suivre(reg.installing);
  reg.addEventListener('updatefound', () => suivre(reg.installing));
  let demande = false;
  document.getElementById('maj-bouton').onclick = () => { demande = true; reg.waiting?.postMessage('activer'); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (demande) location.reload(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}

// Au retour dans l'appli : minuteur juste, et jour à jour si minuit est passé.
let jour = C.dateLocale();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  afficherRepos();
  if (C.dateLocale() !== jour) { jour = C.dateLocale(); if (nom === 'semaine' || nom === 'programme') rendre(); }
});

try {
  await ouvrir();
  rendre();
  afficherRepos();
} catch (e) {
  console.error(e);
  ecran.innerHTML = html`<div class="entete"><h1>Coach hybride</h1></div><div class="contenu"><p class="note">Impossible d'ouvrir tes données (${e?.message ?? e}). Ferme complètement l'appli puis rouvre-la. En navigation privée, l'enregistrement peut être bloqué.</p></div>`;
}
installer().catch(e => console.error(e));
