// Écrans. Tous les calculs viennent de moteur.js ; les données restent dans ce navigateur.
import * as M from './moteur.js';
const { euro, euroRond, euroCourt, TYPES } = M;

const params = await (await fetch('parametres.json')).json();
const CLE = 'patrimoine';
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const aujourdhui = () => M.isoJour(new Date());
const dateFr = j => new Date(j + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
const majuscule = s => s[0].toUpperCase() + s.slice(1);
const nouvelId = () => Math.random().toString(36).slice(2, 10);

function normaliser(d) {
  const v = M.etatVide();
  if (d?.version !== 1 || !Array.isArray(d.comptes) || !Array.isArray(d.depenses) || !Array.isArray(d.budget?.categories) || !Array.isArray(d.revenus?.ponctuels))
    throw new Error('Ce fichier n\'est pas une sauvegarde Patrimoine.');
  const e = { ...v, ...d };
  for (const k of ['profil', 'revenus', 'budget', 'regles', 'projection']) e[k] = { ...v[k], ...d[k] };
  return M.majPrecaution(e);
}
let etat = null, onglet = 'accueil', avant = null;
let illisible = false;
try { const t = localStorage.getItem(CLE); if (t) etat = normaliser(JSON.parse(t)); } catch { illisible = true; }

function enregistrer(e, message) {
  avant = etat; etat = e;
  etat.prevus[M.moisDe(aujourdhui())] = M.prevuDuMois(etat, M.moisDe(aujourdhui()));
  try { localStorage.setItem(CLE, JSON.stringify(etat)); }
  catch { message = 'Enregistrement impossible : exporte une sauvegarde'; }
  afficher();
  if (message) avis(message, !!avant);
}
const modifier = (f, message) => { const e = structuredClone(etat); f(e); enregistrer(M.majPrecaution(e), message); };

let minuterie;
function avis(texte, annulable) {
  const a = $('#avis');
  a.innerHTML = `<span>${h(texte)}</span>${annulable ? '<button data-act="annuler">Annuler</button>' : ''}`;
  a.classList.add('visible'); clearTimeout(minuterie);
  minuterie = setTimeout(() => a.classList.remove('visible'), 6000);
}

// ---------- Éléments communs ----------
const TRACES = {
  accueil: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  budget: '<path d="M4 7h16v12H4zM4 7l11-3v3M16 13h1"/>',
  comptes: '<path d="M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16"/>',
  plan: '<path d="M5 5h14v15H5zM5 9h14M9 3v4M15 3v4M9 14l2 2 4-4"/>',
  projections: '<path d="M4 4v16h16M7 15l4-4 3 2 5-6"/>',
  reglages: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${TRACES[n]}</svg>`;
const tete = titre => `<header class="tete"><h1>${titre}</h1><button class="rond" data-act="reglages" aria-label="Réglages">${ico('reglages')}</button></header>`;
const jauge = (v, max, plein = false) => `<div class="jauge${plein ? ' plein' : ''}" aria-hidden="true"><i style="width:${max > 0 ? Math.min(100, Math.max(0, v / max * 100)) : 0}%"></i></div>`;
const PIED = `<p class="pied">Recommandations indicatives, calculées à partir de tes règles. Elles ne remplacent pas un conseiller agréé. Un placement en bourse peut perdre de la valeur.</p>`;

let recos = [];
function carteConseil(r) {
  const direct = r.action?.vers;
  const libelle = direct ? 'Marquer comme fait' : r.action?.type === 'reglages' ? 'Ouvrir les réglages' : r.action?.type === 'compte' ? 'Compléter' : 'J\'ai vu';
  return `<article class="carte conseil${r.priorite === 1 ? ' urgent' : ''}"><h3>${h(r.titre)}</h3><p>${h(r.texte)}</p>
    <div class="rangee"><button class="fort" data-act="faire" data-id="${h(r.id)}">${libelle}</button><button data-act="reporter" data-id="${h(r.id)}">Reporter</button></div></article>`;
}

// ---------- Écrans ----------
const ecrans = {
  bienvenue() {
    return `<header class="tete"><h1>Patrimoine</h1></header>
      ${illisible ? '<p class="erreur">Les données enregistrées sont illisibles. Restaure une sauvegarde.</p>' : ''}
      <p>Ton budget, ton épargne et la prochaine chose à faire. Tes données restent dans cet appareil, rien n'est envoyé.</p>
      <div class="rangee"><button class="fort" data-act="restaurer">Charger mon fichier de données</button><button data-act="vierge">Partir de zéro</button></div>${PIED}`;
  },
  accueil() {
    const j = aujourdhui(), b = M.budgetDuMois(etat, j), pr = etat.regles.precaution, s = M.soldeDe(etat, 'ldds');
    const dp = s >= pr ? null : M.datePrecaution(etat, params, j);
    const prochaines = M.echeances(etat, params, j).slice(0, 3);
    return `${tete('Patrimoine')}
      <section class="reste"><p class="doux">Reste à vivre en ${h(M.libelleMois(b.mois))}</p>
        <strong class="${b.reste < 0 ? 'alerte' : ''}">${euro(b.reste)}</strong>
        <p class="doux">${b.reste > 0 ? `soit ${euro(b.parJour)} par jour jusqu'à la fin du mois` : 'Le budget du mois est utilisé.'}</p>
        <div class="rangee"><button class="fort" data-act="depense">Ajouter une dépense</button></div></section>
      <h2>À faire</h2>${recos.length ? carteConseil(recos[0]) : '<p class="carte">Rien à faire pour le moment.</p>'}
      ${recos.length > 1 ? `<details><summary>Voir les ${recos.length - 1} autres</summary>${recos.slice(1).map(carteConseil).join('')}</details>` : ''}
      <h2>Où j'en suis</h2>
      <div class="carte"><div class="entre"><h3>Précaution</h3><span class="num">${euroCourt(s)} sur ${euroCourt(pr)}</span></div>
        ${jauge(s, pr)}<p class="doux">${s >= pr ? 'Complète.' : dp ? `Complète en ${h(M.libelleMois(dp))} si tu suis le plan.` : 'Renseigne une épargne mensuelle pour estimer la date.'}</p></div>
      <div class="carte entre"><h3>Patrimoine financier</h3><strong class="num">${euro(M.patrimoine(etat))}</strong></div>
      <h2>Dates à retenir</h2><ul class="liste">${prochaines.map(e => `<li class="entre"><span>${h(e.titre)}</span><span class="doux num">${dateFr(e.date)}</span></li>`).join('')}</ul>${PIED}`;
  },
  budget() {
    const b = M.budgetDuMois(etat, aujourdhui());
    const dep = etat.depenses.filter(d => M.moisDe(d.date) === b.mois).sort((x, y) => y.date.localeCompare(x.date));
    const nom = id => etat.budget.categories.find(c => c.id === id)?.nom ?? 'Sans catégorie';
    return `${tete('Budget')}
      <div class="carte"><div class="entre"><h3>Reste à vivre</h3><strong class="num ${b.reste < 0 ? 'alerte' : ''}">${euro(b.reste)}</strong></div>
        ${jauge(b.depenseVariable, b.disponible, b.reste < 0)}
        <p class="doux">${euro(M.revenuCourant(etat))} de revenus, moins ${euro(etat.budget.epargneVisee)} d'épargne et ${euro(b.engage)} de charges fixes. ${euro(b.depenseVariable)} dépensés.</p></div>
      <div class="rangee"><button class="fort" data-act="depense">Ajouter une dépense</button><button data-act="csv">Importer un relevé</button></div>
      <h2>Enveloppes</h2><ul class="liste">${b.categories.map(c => `<li><button class="ligne" data-act="categorie" data-id="${h(c.id)}"><span class="entre"><span>${h(c.nom)}</span><span class="num">${euroCourt(c.depense)} sur ${euroCourt(c.montant)}</span></span>
        ${jauge(c.depense, c.montant, c.reste < 0)}${c.type === 'fixe' ? '<span class="doux">Déjà comptée en entier dans le reste à vivre</span>' : `<span class="doux ${c.reste < 0 ? 'alerte' : ''}">${c.reste < 0 ? `Dépassée de ${euroCourt(-c.reste)}` : `Reste ${euroCourt(c.reste)}`}</span>`}</button></li>`).join('')}</ul>
      <button class="lien" data-act="categorie">Ajouter une enveloppe</button>
      <h2>Dépenses du mois</h2>${dep.length ? `<ul class="liste">${dep.map(d => `<li><button class="ligne" data-act="depense" data-id="${h(d.id)}"><span class="entre"><span>${h(d.libelle || nom(d.categorie))}</span><span class="num">${euro(d.montant)}</span></span><span class="doux">${h(nom(d.categorie))}, ${dateFr(d.date)}</span></button></li>`).join('')}</ul>` : '<p class="doux">Aucune dépense saisie ce mois-ci.</p>'}`;
  },
  comptes() {
    return `${tete('Comptes')}<p class="doux">Patrimoine financier</p><p style="font-size:2rem;font-weight:700;letter-spacing:-.03em">${euro(M.patrimoine(etat))}</p>
      <h2>Mes comptes</h2>${etat.comptes.length ? `<ul class="liste">${etat.comptes.map(c => {
        const t = TYPES[c.type], v = c.versements ?? c.solde, plaf = t.plafond && M.param(etat, params, t.plafond);
        const infos = [t.taux && `${String(M.param(etat, params, t.taux)).replace('.', ',')} % par an`, plaf && `${euroRond(v)} versés sur ${euroRond(plaf)}`,
          t.ansFiscaux && (c.ouverture ? `${t.ansFiscaux} ans le ${dateFr(M.anneesPlus(c.ouverture, t.ansFiscaux))}` : 'date d\'ouverture à compléter')].filter(Boolean);
        return `<li><button class="ligne" data-act="compte" data-id="${h(c.id)}"><span class="entre"><strong>${h(c.nom)}</strong><strong class="num">${euro(c.solde)}</strong></span><span class="doux">${h(infos.join(', '))}</span></button></li>`;
      }).join('')}</ul>` : '<p class="doux">Aucun compte. Ajoute ton premier livret.</p>'}
      <div class="rangee"><button class="fort" data-act="compte">Ajouter un compte</button></div>
      <p class="pied">L'immobilier n'est pas compté ici. Touche un compte pour mettre à jour son solde.</p>`;
  },
  plan() {
    const j = aujourdhui(), mois = M.simuler(etat, params, { jour: j, mois: 24 });
    const passes = Object.keys(etat.prevus).filter(m => m < M.moisDe(j)).sort().reverse().slice(0, 12);
    return `${tete('Plan d\'épargne')}<p>Dans l'ordre : précaution de ${euroCourt(etat.regles.precaution)}, ouverture de l'assurance-vie${etat.regles.projets ? `, projets (${euroCourt(etat.regles.projets)})` : ''}, puis PEA.</p>
      <h2>Les 24 prochains mois</h2><ul class="liste">${mois.map(m => `<li><div class="entre"><strong>${h(majuscule(M.libelleMois(m.mois)))}</strong><span class="num">${euroCourt(m.prevu)}</span></div>
        ${m.lignes.map(l => `<div class="entre doux"><span>${TYPES[l.type].nom}, ${h(l.motif)}</span><span class="num">${euroCourt(l.montant)}</span></div>`).join('')}
        ${m.dejaVerse ? `<div class="entre doux"><span>Déjà versé</span><span class="num">${euroCourt(m.dejaVerse)}</span></div>` : ''}
        ${m.transfertLep ? `<div class="entre doux"><span>Transfert du LEP vers le LDDS</span><span class="num">${euroCourt(m.transfertLep)}</span></div>` : ''}</li>`).join('')}</ul>
      ${passes.length ? `<h2>Prévu et réalisé</h2><ul class="liste">${passes.map(m => `<li class="entre"><span>${h(majuscule(M.libelleMois(m)))}</span><span class="num">${euroCourt(M.versementsDuMois(etat, m))} sur ${euroCourt(etat.prevus[m])}</span></li>`).join('')}</ul>` : ''}`;
  },
  projections() {
    const j = aujourdhui(), p = etat.projection;
    const o = { hausse: p.avecHausse ? p.hausse : 0, inflation: p.reel ? p.inflation : 0, frais: p.frais };
    const series = M.SCENARIOS.map((r, i) => ({ r, i, pts: M.projeter(etat, params, j, { ...o, annees: p.annees, rendement: r }) }));
    const objectifs = [100000, 500000, 1000000];
    return `${tete('Projections')}
      <div class="carte"><h3>Patrimoine financier dans ${p.annees} ans</h3>
        <p class="doux" style="margin:4px 0 12px">Sans gain en bourse : ${euroRond(series[0].pts.at(-1).total)}. À 7 % par an : ${euroRond(series[3].pts.at(-1).total)}. ${p.reel ? 'En euros d\'aujourd\'hui.' : 'En euros courants.'}</p>
        <div class="legende">${series.map(s => `<span><i class="cle" style="background:var(--s${s.i})"></i>${s.r} % par an</span>`).join('')}</div>
        ${graphe(series)}
        <details><summary>Voir le tableau</summary><div class="table"><table><thead><tr><th>Année</th>${series.map(s => `<th>${s.r} %</th>`).join('')}</tr></thead><tbody>
        ${series[0].pts.filter(x => x.an % 5 === 0).map(x => `<tr><th>${x.annee}</th>${series.map(s => `<td>${euroRond(s.pts[x.an].total)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></div>
      <div class="carte"><label>Durée<select data-proj="annees">${[10, 20, 30, 40].map(a => `<option value="${a}"${a === p.annees ? ' selected' : ''}>${a} ans</option>`).join('')}</select></label>
        <label class="case">Épargne en hausse de ${String(p.hausse).replace('.', ',')} % par an<input type="checkbox" data-proj="avecHausse"${p.avecHausse ? ' checked' : ''}></label>
        <label class="case" style="margin:0">En euros d'aujourd'hui (inflation de ${String(p.inflation).replace('.', ',')} %)<input type="checkbox" data-proj="reel"${p.reel ? ' checked' : ''}></label></div>
      <h2>Date estimée par objectif</h2><div class="carte table"><table><thead><tr><th>Rendement</th>${objectifs.map(x => `<th>${euroRond(x)}</th>`).join('')}</tr></thead><tbody>
        ${M.SCENARIOS.map(r => `<tr><th>${r} %</th>${objectifs.map(x => { const d = M.dateObjectif(etat, params, j, x, { ...o, rendement: r }); return `<td>${d ? d.slice(0, 4) : 'plus de 60 ans'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="pied">Aucun rendement n'est garanti. Le scénario à 0 % n'est pas le pire cas : la bourse a déjà perdu environ la moitié de sa valeur sur certaines périodes. Le rendement s'applique au PEA et aux autres placements, après ${String(p.frais).replace('.', ',')} % de frais ; les livrets gardent leur taux actuel. Impôts à la sortie non déduits.</p>`;
  },
};

// ---------- Graphique ----------
const G = { l: 340, h: 220, g: 44, d: 30, t: 10, b: 24 };
let serieGraphe = [];
function graphe(series) {
  serieGraphe = series;
  const n = series[0].pts.length - 1, brut = Math.max(1, ...series.flatMap(s => s.pts.map(p => p.total)));
  const puiss = 10 ** Math.floor(Math.log10(brut / 4)), pas = [1, 1.5, 2, 2.5, 3, 4, 5, 10].map(k => k * puiss).find(k => k * 4 >= brut), max = pas * 4;
  const x = i => G.g + i / n * (G.l - G.g - G.d), y = v => G.h - G.b - v / max * (G.h - G.t - G.b);
  const court = v => v >= 1e6 ? `${String(+(v / 1e6).toFixed(2)).replace('.', ',')} M€` : v >= 1000 ? `${String(+(v / 1000).toFixed(1)).replace('.', ',')} k€` : `${v} €`;
  let dernier = Infinity;
  const etiq = [...series].reverse().map(s => { const yy = Math.min(dernier === Infinity ? Infinity : 1e9, y(s.pts.at(-1).total)); const pos = dernier === Infinity ? yy : Math.max(yy, dernier + 12); dernier = pos; return { s, pos }; });
  const trop = Math.max(0, etiq.at(-1).pos - (G.h - G.b));
  return `<div class="graphe" id="graphe" data-n="${n}"><svg viewBox="0 0 ${G.l} ${G.h}" role="img" aria-label="Patrimoine projeté selon quatre rendements. Les valeurs sont dans le tableau qui suit.">
    ${[0, 1, 2, 3, 4].map(k => `<line x1="${G.g}" x2="${G.l - G.d}" y1="${y(k * pas)}" y2="${y(k * pas)}" stroke="var(--${k ? 'grille' : 'axe'})"/><text x="${G.g - 6}" y="${y(k * pas) + 4}" text-anchor="end">${court(k * pas)}</text>`).join('')}
    ${[0, n / 2, n].map(i => `<text x="${x(i)}" y="${G.h - 6}" text-anchor="middle">${series[0].pts[i].annee}</text>`).join('')}
    ${series.map(s => `<polyline fill="none" stroke="var(--s${s.i})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${s.pts.map((p, i) => `${x(i).toFixed(1)},${y(p.total).toFixed(1)}`).join(' ')}"/>`).join('')}
    ${etiq.map(e => `<text x="${G.l - G.d + 5}" y="${e.pos - trop + 4}">${e.s.r} %</text>`).join('')}
    <line id="curseur" y1="${G.t}" y2="${G.h - G.b}" stroke="var(--axe)" visibility="hidden"/></svg><div class="bulle" id="bulle"></div></div>`;
}
function survol(ev) {
  const g = ev.target.closest?.('#graphe'); if (!g) return;
  const r = g.getBoundingClientRect(), n = +g.dataset.n, larg = G.l - G.g - G.d;
  const i = Math.max(0, Math.min(n, Math.round(((ev.clientX - r.left) / r.width * G.l - G.g) / larg * n)));
  const X = G.g + i / n * larg, c = $('#curseur'), b = $('#bulle');
  c.setAttribute('x1', X); c.setAttribute('x2', X); c.setAttribute('visibility', 'visible');
  b.innerHTML = `<strong>${serieGraphe[0].pts[i].annee}</strong>${[...serieGraphe].reverse().map(s => `<div class="entre"><span><i class="cle" style="background:var(--s${s.i})"></i>${s.r} %</span><span class="num">${euroRond(s.pts[i].total)}</span></div>`).join('')}`;
  b.style.display = 'block';
  const px = X / G.l * r.width;
  b.style.left = `${px > r.width / 2 ? Math.max(0, px - b.offsetWidth - 10) : px + 10}px`;
}
const finSurvol = () => { const b = $('#bulle'); if (b) { b.style.display = 'none'; $('#curseur').setAttribute('visibility', 'hidden'); } };
document.addEventListener('pointermove', survol);
document.addEventListener('pointerdown', ev => { if (ev.target.closest?.('#graphe')) survol(ev); else finSurvol(); });
document.addEventListener('pointerout', ev => { if (ev.pointerType === 'mouse' && ev.target.closest?.('#graphe') && !ev.relatedTarget?.closest?.('#graphe')) finSurvol(); });

function afficher() {
  const nav = $('#onglets');
  nav.hidden = !etat; nav.style.display = etat ? '' : 'none';
  if (!etat) { $('#ecran').innerHTML = ecrans.bienvenue(); return; }
  recos = M.conseiller(etat, params, aujourdhui());
  $('#ecran').innerHTML = ecrans[onglet]();
  nav.innerHTML = [['accueil', 'Accueil'], ['budget', 'Budget'], ['comptes', 'Comptes'], ['plan', 'Plan'], ['projections', 'Projections']]
    .map(([id, n]) => `<button data-act="onglet" data-id="${id}"${id === onglet ? ' aria-current="page"' : ''}>${ico(id)}${n}</button>`).join('');
}

// ---------- Formulaires ----------
const champ = (nom, libelle, valeur, o = {}) => `<label>${h(libelle)}<input name="${nom}" value="${h(o.montant && valeur != null ? String(valeur).replace('.', ',') : valeur)}" ${o.montant ? 'inputmode="decimal" data-montant' : ''} type="${o.type ?? 'text'}" ${o.requis ? 'required' : ''} autocomplete="off"></label>`;
const choix = (nom, libelle, options, valeur) => `<label>${h(libelle)}<select name="${nom}">${options.map(([v, n]) => `<option value="${h(v)}"${v === valeur ? ' selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
let surValider = null, surSupprimer = null;
/** Ouvre une feuille ; `valider` reçoit les champs (montants convertis en nombres, vide = null). */
function feuille(titre, corps, bouton, valider, supprimer) {
  surValider = valider; surSupprimer = supprimer;
  const f = $('#feuille');
  f.innerHTML = `<form novalidate><h2 id="feuille-titre">${h(titre)}</h2>${corps}<p class="erreur" role="alert" hidden></p>
    <div class="rangee">${bouton ? `<button class="fort" type="submit">${h(bouton)}</button>` : ''}<button type="button" data-act="fermer">${bouton ? 'Annuler' : 'Fermer'}</button>${supprimer ? '<button type="button" class="danger" data-act="supprimer">Supprimer</button>' : ''}</div></form>`;
  if (!f.open) f.showModal();
  f.scrollTop = 0;
}
const fermer = () => $('#feuille').close();
$('#feuille').addEventListener('submit', ev => {
  ev.preventDefault();
  const form = ev.target, v = Object.fromEntries(new FormData(form)), err = form.querySelector('.erreur');
  try {
    for (const i of form.querySelectorAll('input')) {
      if (i.required && !i.value.trim()) throw new Error(`Remplis « ${i.closest('label').firstChild.textContent} ».`);
      if ('montant' in i.dataset) {
        const n = M.lireMontant(i.value);
        if (i.value.trim() && (n === null || n < 0)) throw new Error(`« ${i.closest('label').firstChild.textContent} » doit être un nombre positif.`);
        v[i.name] = n;
      }
    }
    const garder = surValider(v, form);
    if (garder !== true) fermer();
  } catch (e) { err.textContent = e.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); }
});

const optionsCategories = () => etat.budget.categories.map(c => [c.id, c.nom]);
function feuilleDepense(id) {
  const d = etat.depenses.find(x => x.id === id);
  feuille(d ? 'Modifier la dépense' : 'Nouvelle dépense',
    champ('montant', 'Montant en euros', d?.montant, { montant: true, requis: true }) + choix('categorie', 'Enveloppe', optionsCategories(), d?.categorie ?? 'loisirs')
    + champ('libelle', 'Libellé (facultatif)', d?.libelle) + champ('date', 'Date', d?.date ?? aujourdhui(), { type: 'date', requis: true }), 'Enregistrer',
    v => {
      if (!v.montant) throw new Error('Le montant doit être supérieur à zéro.');
      modifier(e => { const n = { id: d?.id ?? nouvelId(), ...v }; if (d) e.depenses[e.depenses.findIndex(x => x.id === id)] = n; else e.depenses.push(n); }, 'Dépense enregistrée');
    }, d && (() => modifier(e => { e.depenses = e.depenses.filter(x => x.id !== id); }, 'Dépense supprimée')));
}
function feuilleCategorie(id) {
  const c = etat.budget.categories.find(x => x.id === id);
  const utilisee = etat.depenses.some(d => d.categorie === id);
  const seulLoisir = c?.type === 'loisirs' && etat.budget.categories.filter(x => x.type === 'loisirs').length === 1;
  feuille(c ? 'Modifier l\'enveloppe' : 'Nouvelle enveloppe', champ('nom', 'Nom', c?.nom, { requis: true }) + champ('montant', 'Montant par mois', c?.montant, { montant: true, requis: true })
    + choix('type', 'Type', [['fixe', 'Charge fixe'], ['variable', 'Dépense courante'], ['loisirs', 'Loisirs (surplus versé à l\'épargne)']], c?.type ?? 'variable'), 'Enregistrer',
    v => modifier(e => { if (c) Object.assign(e.budget.categories.find(x => x.id === id), v); else e.budget.categories.push({ id: nouvelId(), ...v }); }, 'Enveloppe enregistrée'),
    c && !utilisee && !seulLoisir && (() => modifier(e => { e.budget.categories = e.budget.categories.filter(x => x.id !== id); }, 'Enveloppe supprimée')));
}
function feuilleCompte(id) {
  const c = etat.comptes.find(x => x.id === id);
  feuille(c ? c.nom : 'Nouveau compte', (c ? '' : choix('type', 'Type de compte', Object.entries(TYPES).map(([k, t]) => [k, t.nom]), 'livretA'))
    + champ('nom', c ? 'Nom' : 'Nom (facultatif)', c?.nom) + champ('solde', 'Solde actuel', c?.solde, { montant: true, requis: true })
    + champ('versements', 'Total versé depuis l\'ouverture', c?.versements, { montant: true }) + champ('ouverture', 'Date d\'ouverture', c?.ouverture, { type: 'date' }), 'Enregistrer',
    v => modifier(e => {
      const type = c?.type ?? v.type;
      const n = { type, nom: v.nom.trim() || TYPES[type].nom, solde: v.solde, versements: v.versements, ouverture: v.ouverture || null };
      if (c) Object.assign(e.comptes.find(x => x.id === id), n); else e.comptes.push({ id: nouvelId(), ...n });
    }, 'Compte enregistré'), c && (() => modifier(e => { e.comptes = e.comptes.filter(x => x.id !== id); }, 'Compte supprimé')));
}
function feuilleFaire(r) {
  const a = r.action;
  if (a?.type === 'reglages') return feuilleReglages();
  if (a?.type === 'compte') return feuilleCompte(a.id);
  if (!a) return modifier(e => { e.recos[r.id] = { statut: 'fait', date: aujourdhui() }; }, 'Noté');
  feuille(r.titre, `<p style="margin-bottom:14px">Fais d'abord le virement dans l'appli de ta banque, puis confirme ici le montant réel.</p>${champ('montant', 'Montant viré', r.montant, { montant: true, requis: true })}`, 'C\'est fait',
    v => {
      if (!v.montant) throw new Error('Le montant doit être supérieur à zéro.');
      if (a.type === 'transfert' && v.montant > M.soldeDe(etat, a.de)) throw new Error('Ce montant dépasse le solde du compte de départ.');
      enregistrer(M.appliquer(etat, r, aujourdhui(), v.montant), 'Solde mis à jour');
    });
}
function feuilleReporter(r) {
  const j = aujourdhui();
  feuille('Reporter', choix('jusqua', 'Me le rappeler', [[M.jourPlus(j, 3), 'Dans 3 jours'], [M.jourPlus(j, 7), 'Dans une semaine'], [`${M.moisPlus(M.moisDe(j), 1)}-01`, 'Le mois prochain']], M.jourPlus(j, 7)), 'Reporter',
    v => modifier(e => { e.recos[r.id] = { statut: 'reporte', jusqua: v.jusqua }; }, `Reporté au ${dateFr(v.jusqua)}`));
}
function feuilleReglages() {
  const e = etat, m = { montant: true };
  feuille('Réglages', `<h3>Revenus et épargne</h3><br>${champ('netMensuel', 'Net payé par mois', e.revenus.netMensuel, m)}${champ('epargneVisee', 'Épargne visée par mois', e.budget.epargneVisee, m)}
    ${champ('loyerNet', 'Loyer net de charges et de prêt, par mois', e.revenus.loyerNet, m)}
    <h3>Foyer fiscal</h3><br><div class="duo">${champ('parts', 'Parts', e.profil.parts, m)}${champ('rfr', 'Revenu fiscal de réf.', e.profil.rfr, m)}</div>${champ('revenuImposable', 'Revenu net imposable du foyer', e.profil.revenuImposable, m)}
    <h3>Règles</h3><br><div class="duo">${champ('precaution', 'Précaution', e.regles.precaution, m)}${champ('projets', 'Projets et vacances', e.regles.projets, m)}</div>${champ('amorceAV', 'Ouverture de l\'assurance-vie', e.regles.amorceAV, m)}
    <h3>Projections</h3><br><div class="duo">${champ('hausse', 'Hausse épargne, %', e.projection.hausse, m)}${champ('inflation', 'Inflation, %', e.projection.inflation, m)}</div>
    <h3>Primes et 13e mois</h3><ul class="liste" style="margin:10px 0">${e.revenus.ponctuels.map(p => `<li><button type="button" class="ligne" data-act="ponctuel" data-id="${h(p.id)}"><span class="entre"><span>${h(p.libelle)}</span><span class="num">${euroCourt(p.montant)}</span></span><span class="doux">${h(M.libelleMois(p.mois))}${p.annuel ? ', puis chaque année' : ''}</span></button></li>`).join('') || '<li class="doux">Aucune prime.</li>'}</ul>
    <button type="button" class="lien" data-act="ponctuel">Ajouter une prime</button><br><br>
    <h3>Autres</h3><div class="rangee"><button type="button" data-act="taux">Taux et plafonds</button><button type="button" data-act="exporter">Exporter une sauvegarde</button><button type="button" data-act="restaurer">Restaurer</button></div>
    <p class="doux" style="margin-top:12px">Tes données ne sont que sur cet appareil. Exporte une sauvegarde de temps en temps.</p>`, 'Enregistrer',
    v => {
      if (!v.parts || v.parts < 1) throw new Error('Il faut au moins 1 part.');
      modifier(x => {
        const n = k => v[k] ?? 0;
        Object.assign(x.revenus, { netMensuel: n('netMensuel'), loyerNet: n('loyerNet') });
        x.budget.epargneVisee = n('epargneVisee');
        Object.assign(x.profil, { parts: v.parts, rfr: v.rfr, revenuImposable: v.revenuImposable });
        if (n('precaution') !== x.regles.precaution) x.regles.precautionAtteinte = false;
        Object.assign(x.regles, { precaution: n('precaution'), projets: n('projets'), amorceAV: n('amorceAV') });
        Object.assign(x.projection, { hausse: n('hausse'), inflation: n('inflation') });
      }, 'Réglages enregistrés');
    });
}
function feuillePonctuel(id) {
  const p = etat.revenus.ponctuels.find(x => x.id === id);
  feuille(p ? 'Modifier la prime' : 'Nouvelle prime', champ('libelle', 'Libellé', p?.libelle, { requis: true }) + champ('montant', 'Montant net', p?.montant, { montant: true, requis: true })
    + champ('mois', 'Mois de versement (AAAA-MM)', p?.mois ?? M.moisDe(aujourdhui()), { type: 'month', requis: true }) + `<label class="case">Revient chaque année<input type="checkbox" name="annuel"${p?.annuel ? ' checked' : ''}></label>`, 'Enregistrer',
    v => {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.mois)) throw new Error('Écris le mois sous la forme 2027-02.');
      modifier(e => { const n = { id: p?.id ?? nouvelId(), libelle: v.libelle, montant: v.montant, mois: v.mois, annuel: !!v.annuel }; if (p) e.revenus.ponctuels[e.revenus.ponctuels.findIndex(x => x.id === id)] = n; else e.revenus.ponctuels.push(n); }, 'Prime enregistrée');
    }, p && (() => modifier(e => { e.revenus.ponctuels = e.revenus.ponctuels.filter(x => x.id !== id); }, 'Prime supprimée')));
}
function feuilleTaux() {
  const b = M.baremeConfirme(params);
  feuille('Taux et plafonds', Object.entries(params.valeurs).map(([k, p]) => {
    const s = etat.parametres[k];
    const source = p.source.startsWith('http') ? `<a href="${h(p.source)}" target="_blank" rel="noopener">source</a>` : h(p.source);
    return `${champ(k, `${p.libelle} (${p.unite})`, M.param(etat, params, k), { montant: true, requis: true })}<p class="doux" style="margin:-8px 0 16px">${s ? `Modifié par toi, le ${dateFr(s.effet)}` : `Depuis le ${dateFr(p.effet)}, ${p.statut}, ${source}`}</p>`;
  }).join('') + `<h3>Barème de l'impôt, revenus ${b.revenus}</h3><p class="doux" style="margin:8px 0">${b.tranches.map(t => `${t.taux} % ${t.jusqua ? `jusqu'à ${euroRond(t.jusqua)}` : 'au-delà'}`).join(', ')}, par part.</p>
    <label class="case">J'ai vérifié les taux des livrets aujourd'hui<input type="checkbox" name="verifie"></label>`, 'Enregistrer',
    v => modifier(e => {
      for (const k of Object.keys(params.valeurs)) if (v[k] !== M.param(etat, params, k)) e.parametres[k] = { valeur: v[k], effet: aujourdhui() };
      if (v.verifie) for (const k of ['livretA_taux', 'ldds_taux', 'lep_taux']) e.parametres[k] = { valeur: v[k], effet: aujourdhui() };
    }, 'Taux enregistrés'));
}
function exporter() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(etat, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `patrimoine-${aujourdhui()}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function feuilleRestaurer() {
  feuille('Charger mes données', `${etat ? '<p style="margin-bottom:14px">Le fichier remplacera toutes les données actuelles de cet appareil.</p>' : ''}<label>Fichier de sauvegarde (.json)<input type="file" name="fichier" accept=".json,application/json" required></label>`, 'Charger',
    (v, form) => {
      v.fichier.text().then(t => { enregistrer(normaliser(JSON.parse(t)), 'Données chargées'); illisible = false; fermer(); })
        .catch(e => { const p = form.querySelector('.erreur'); p.textContent = e instanceof SyntaxError ? 'Ce fichier n\'est pas une sauvegarde Patrimoine.' : e.message; p.hidden = false; });
      return true;
    });
}
function feuilleCsv() {
  feuille('Importer un relevé', '<p style="margin-bottom:14px">Le fichier est lu sur cet appareil. Seules les dépenses sont proposées.</p><label>Relevé de compte (.csv)<input type="file" name="fichier" accept=".csv,text/csv,text/plain" required></label>', 'Lire le fichier',
    (v, form) => {
      v.fichier.arrayBuffer().then(b => {
        let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); }
        feuilleTri(M.lireReleve(t, etat));
      }).catch(e => { const p = form.querySelector('.erreur'); p.textContent = e.message; p.hidden = false; });
      return true;
    });
}
function feuilleTri({ depenses, ignorees }) {
  const options = d => [['', 'Ne pas importer'], ...optionsCategories()].map(([i, n]) => `<option value="${h(i)}"${i === (d.doublon ? '' : d.categorie) ? ' selected' : ''}>${h(n)}</option>`).join('');
  feuille(`${depenses.length} dépenses trouvées`, `<p class="doux" style="margin-bottom:14px">Choisis une enveloppe pour chaque dépense à garder. Laisse de côté les virements vers ton épargne. ${ignorees} lignes ignorées (crédits ou illisibles).</p>
    ${depenses.map((d, i) => `<label>${h(d.libelle)}<br>${dateFr(d.date)}, <strong>${euro(d.montant)}</strong>${d.doublon ? ', déjà enregistrée' : ''}<select name="l${i}">${options(d)}</select></label>`).join('')}`, depenses.length ? 'Importer' : '',
    v => {
      const g = depenses.map((d, i) => ({ id: nouvelId(), date: d.date, montant: d.montant, libelle: d.libelle, categorie: v[`l${i}`] })).filter(d => d.categorie);
      if (!g.length) throw new Error('Choisis une enveloppe pour au moins une dépense.');
      modifier(e => { e.depenses.push(...g); }, `${g.length} dépense${g.length > 1 ? 's' : ''} importée${g.length > 1 ? 's' : ''}, ${depenses.length - g.length} laissée${depenses.length - g.length > 1 ? 's' : ''} de côté`);
    });
}

// ---------- Actions ----------
const actions = {
  onglet: id => { onglet = id; afficher(); scrollTo(0, 0); $('#ecran').focus({ preventScroll: true }); },
  depense: feuilleDepense, categorie: feuilleCategorie, compte: feuilleCompte, ponctuel: feuillePonctuel,
  reglages: feuilleReglages, taux: feuilleTaux, csv: feuilleCsv, restaurer: feuilleRestaurer, exporter, fermer,
  faire: id => feuilleFaire(recos.find(r => r.id === id)), reporter: id => feuilleReporter(recos.find(r => r.id === id)),
  supprimer: () => { surSupprimer(); fermer(); },
  annuler: () => { if (avant) enregistrer(avant); avant = null; $('#avis').classList.remove('visible'); },
  vierge: () => { enregistrer(M.etatVide()); feuilleReglages(); },
};
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act]');
  if (b) actions[b.dataset.act](b.dataset.id);
  else if (ev.target === $('#feuille')) fermer();
});
document.addEventListener('change', ev => {
  const k = ev.target.dataset?.proj; if (!k) return;
  modifier(e => { e.projection[k] = k === 'annees' ? Number(ev.target.value) : ev.target.checked; });
});
// Au retour sur l'app un autre jour, les conseils sont recalculés.
let jourAffiche = aujourdhui();
document.addEventListener('visibilitychange', () => { if (!document.hidden && aujourdhui() !== jourAffiche && !$('#feuille').open) { jourAffiche = aujourdhui(); if (etat) enregistrer(etat); } });

if (etat) enregistrer(etat); else afficher();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
