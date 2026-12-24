// Écrans. Tous les calculs viennent de moteur.js ; les données restent dans ce navigateur.
import * as M from './moteur.js';
import { courbes, colonnes, flux, legende, dessinerGrand, gestesFlux, zoomFlux } from './graphiques.js';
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
  if (!Array.isArray(e.projets)) e.projets = [];
  for (const k of ['profil', 'revenus', 'budget', 'regles', 'projection', 'apparence']) e[k] = { ...v[k], ...d[k] };
  return M.majPrecaution(e);
}
let etat = null, onglet = 'accueil', avant = null;
let moisFlux = null, fluxReel = false; // mois et mode du graphique des flux
let moisVu = null, vueGraph = 'flux', dureeSuivi = 6; // moisVu : mois passé affiché dans Budget, null pour le mois en cours
let illisible = false;
try { const t = localStorage.getItem(CLE); if (t) etat = normaliser(JSON.parse(t)); } catch { illisible = true; }

function enregistrer(e, message) {
  avant = etat; etat = e;
  const mois = M.moisDe(aujourdhui());
  for (const m of [mois, M.moisEpargne(etat, aujourdhui())]) etat.prevus[m] = M.prevuDuMois(etat, m);
  etat.historique[mois] = M.photo(etat, mois);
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
  reglages: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  projets: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>',
  graphiques: '<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>',
};
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${TRACES[n]}</svg>`;
const tete = titre => `<header class="tete"><h1>${titre}</h1><button class="rond" data-act="reglages" aria-label="Réglages">${ico('reglages')}</button></header>`;
const jauge = (v, max, plein = false, couleur = null) => `<div class="jauge${plein ? ' plein' : ''}" aria-hidden="true"><i style="width:${max > 0 ? Math.min(100, Math.max(0, v / max * 100)) : 0}%${couleur == null ? '' : `;background:var(--s${Number(couleur)})`}"></i></div>`;
const PIED = `<p class="pied">Recommandations indicatives, calculées à partir de tes règles. Elles ne remplacent pas un conseiller agréé. Un placement en bourse peut perdre de la valeur.</p>`;

let recos = [];
function carteConseil(r) {
  const direct = r.action?.vers;
  const t = r.action?.type;
  const libelle = direct || t === 'projet' ? 'Marquer comme fait' : t === 'epargneMois' ? 'Changer l\'épargne du mois' : t === 'salaire' ? 'Saisir' : t === 'modifierProjet' ? 'Modifier le projet' : t === 'reglages' ? 'Ouvrir les réglages' : t === 'compte' ? 'Compléter' : 'J\'ai vu';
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
    const { masques } = etat.apparence;
    return tete('Patrimoine') + ordreBlocs().filter(id => !masques.includes(id)).map(id => blocs[id].rendu()).join('')
      + '<button class="lien" data-act="personnaliser">Personnaliser l\'accueil</button>' + PIED;
  },
  budget() {
    const courant = M.moisDe(aujourdhui()), mois = moisVu ?? courant, passe = mois < courant;
    const b = M.budgetDuMois(etat, passe ? `${mois}-${M.joursDansMois(mois)}` : aujourdhui(), { passe });
    const dep = etat.depenses.filter(d => M.moisDe(d.date) === mois).sort((x, y) => y.date.localeCompare(x.date));
    const nom = id => etat.budget.categories.find(c => c.id === id)?.nom ?? 'Sans catégorie';
    const salaire = etat.revenus.salaires[mois], propre = etat.budget.epargnesMois[mois] != null;
    return `${tete('Budget')}
      <div class="mois"><button class="rond" data-act="mois" data-id="-1" aria-label="Mois précédent">‹</button><strong>${h(majuscule(M.libelleMois(mois)))}</strong><button class="rond" data-act="mois" data-id="1" aria-label="Mois suivant"${passe ? '' : ' disabled'}>›</button></div>
      <ul class="liste"><li><button class="ligne" data-act="salaire" data-id="${mois}"><span class="entre"><span>${etat.revenus.paieFin ? `Paie de fin ${h(M.libelleMois(M.moisPlus(mois, -1)))}` : 'Salaire du mois'}</span><strong class="num">${euro(salaire ?? etat.revenus.netMensuel)}</strong></span>
        <span class="doux">${salaire == null ? 'Net habituel. Touche pour saisir le vrai montant' : 'Saisi par toi'}${propre ? `, épargne du mois fixée à ${euroCourt(b.epargne)}` : ''}</span></button></li></ul>
      <button class="lien" data-act="salaires">Voir et saisir toute l'année</button>
      <div class="carte"><div class="entre"><h3>Reste à vivre</h3><strong class="num ${b.reste < 0 ? 'alerte' : ''}">${euro(b.reste)}</strong></div>
        ${jauge(b.depenseVariable, b.disponible, b.reste < 0)}
        <p class="doux">${euro(b.revenu)} de revenus, moins ${euro(b.epargne)} d'épargne${b.projets ? `, ${euro(b.projets)} pour tes projets` : ''} et ${euro(b.engage)} de charges fixes. ${euro(b.depenseVariable)} dépensés.</p></div>
      <div class="rangee"><button class="fort" data-act="depense">Ajouter une dépense</button><button data-act="csv">Importer un relevé</button></div>
      <h2>Enveloppes</h2><ul class="liste">${b.categories.map(c => `<li><button class="ligne" data-act="categorie" data-id="${h(c.id)}"><span class="entre"><span>${h(c.nom)}</span><span class="num">${euroCourt(c.depense)} sur ${euroCourt(c.montant)}</span></span>
        ${jauge(c.depense, c.montant, c.reste < 0)}${c.type === 'fixe' ? '<span class="doux">Déjà comptée en entier dans le reste à vivre</span>' : `<span class="doux ${c.reste < 0 ? 'alerte' : ''}">${c.reste < 0 ? `Dépassée de ${euroCourt(-c.reste)}` : `Reste ${euroCourt(c.reste)}`}</span>`}</button></li>`).join('')}</ul>
      <button class="lien" data-act="categorie">Ajouter une enveloppe</button>
      <h2>Dépenses du mois</h2>${dep.length ? `<ul class="liste">${dep.map(d => `<li><button class="ligne" data-act="depense" data-id="${h(d.id)}"><span class="entre"><span>${h(d.libelle || nom(d.categorie))}</span><span class="num">${euro(d.montant)}</span></span><span class="doux">${h(nom(d.categorie))}, ${dateFr(d.date)}</span></button></li>`).join('')}</ul>` : '<p class="doux">Aucune dépense saisie ce mois-là.</p>'}`;
  },
  projets() {
    const j = aujourdhui(), moisE = M.moisEpargne(etat, j), mois = M.projetsDuMois(etat, moisE);
    const quand = moisE === M.moisDe(j) ? 'ce mois-ci' : `pour ${M.libelleMois(moisE)}`;
    const total = M.totalProjets(etat), prevu = M.arrondi(mois.reduce((t, x) => t + x.prevu, 0));
    const reserve = etat.regles.projets;
    return `${tete('Projets')}
      ${mois.length ? `<p class="doux">Mis de côté pour ${mois.length} projet${mois.length > 1 ? 's' : ''}</p><p class="total">${euro(total)}</p>
        <p class="doux">${euroCourt(prevu)} prévus ${quand}, déjà retirés du reste à vivre.</p>` : '<p>Crée une cagnotte par projet : voyage, voiture, cadeaux… Chacune a son objectif, sa date et son argent, séparés du reste.</p>'}
      ${mois.map(({ projet: p, aVerser, verse }) => {
        const fin = M.dateProjet(etat, p, j), c = M.compteDuProjet(etat, p), atteint = p.cible != null && p.solde >= p.cible;
        const pct = p.cible > 0 ? ` (${Math.min(100, Math.floor(p.solde / p.cible * 100))} %)` : '';
        const infos = [c ? `sur ${c.nom}` : 'à part de tes comptes', p.echeance && `pour ${M.libelleMois(p.echeance)}`].filter(Boolean).join(', ');
        return `<article class="carte projet"><button class="ligne" data-act="projet" data-id="${h(p.id)}"><span class="entre"><strong>${h(p.emoji)} ${h(p.nom)}</strong><span class="num">${euroCourt(p.solde)}${p.cible != null ? ` sur ${euroCourt(p.cible)}` : ''}</span></span></button>
          ${p.cible > 0 ? jauge(p.solde, p.cible, false, p.couleur) : ''}
          <p class="doux">${h(majuscule(infos))}${pct}. ${atteint ? 'Objectif atteint.' : p.cible == null ? '' : fin ? `Prêt en ${h(M.libelleMois(fin))} à ce rythme.` : 'Ajoute une date ou un versement mensuel pour estimer la fin.'}</p>
          ${atteint ? '' : `<p class="doux">${verse ? `${euroCourt(verse)} versés ${quand}. ` : ''}${aVerser ? `Reste ${euroCourt(aVerser)} à verser ${quand}.` : ''}</p>`}
          <div class="rangee"><button class="fort" data-act="verser" data-id="${h(p.id)}">Verser</button><button data-act="retirer" data-id="${h(p.id)}"${p.solde ? '' : ' disabled'}>Retirer</button><button data-act="projet" data-id="${h(p.id)}">Modifier</button></div></article>`;
      }).join('')}
      <div class="rangee"><button class="fort" data-act="projet">Créer un projet</button></div>
      ${mois.length && reserve ? `<p class="pied">Ta réserve générale « Projets et vacances » de ${euroCourt(reserve)} reste prévue dans le plan, en plus de ces projets. Si elle fait double emploi, mets-la à 0 dans les Réglages.</p>` : ''}`;
  },
  comptes() {
    return `${tete('Comptes')}<p class="doux">Patrimoine financier</p><p class="total">${euro(M.patrimoine(etat))}</p>
      <h2>Mes comptes</h2>${etat.comptes.length ? `<ul class="liste">${etat.comptes.map(c => {
        const t = TYPES[c.type], v = c.versements ?? c.solde, plaf = t.plafond && M.param(etat, params, t.plafond);
        const infos = [t.taux && `${String(M.param(etat, params, t.taux)).replace('.', ',')} % par an`, plaf && `${euroRond(v)} versés sur ${euroRond(plaf)}`,
          t.ansFiscaux && (c.ouverture ? `${t.ansFiscaux} ans le ${dateFr(M.anneesPlus(c.ouverture, t.ansFiscaux))}` : 'date d\'ouverture à compléter')].filter(Boolean);
        const reserve = etat.projets.filter(p => p.compte === c.id).reduce((x, p) => x + p.solde, 0);
        if (reserve) infos.push(`dont ${euroCourt(M.arrondi(reserve))} pour tes projets`);
        return `<li><button class="ligne" data-act="compte" data-id="${h(c.id)}"><span class="entre"><strong>${h(c.nom)}</strong><strong class="num">${euro(c.solde)}</strong></span><span class="doux">${h(infos.join(', '))}</span></button></li>`;
      }).join('')}</ul>` : '<p class="doux">Aucun compte. Ajoute ton premier livret.</p>'}
      ${etat.projets.some(p => !M.compteDuProjet(etat, p) && p.solde) ? `<h2>Projets à part</h2><ul class="liste">${etat.projets.filter(p => !M.compteDuProjet(etat, p) && p.solde).map(p => `<li class="entre"><span>${h(p.emoji)} ${h(p.nom)}</span><strong class="num">${euro(p.solde)}</strong></li>`).join('')}</ul>` : ''}
      <div class="rangee"><button class="fort" data-act="compte">Ajouter un compte</button></div>
      <p class="pied">L'immobilier n'est pas compté ici. Touche un compte pour mettre à jour son solde.</p>`;
  },
  plan() {
    const j = aujourdhui(), mois = M.simuler(etat, params, { jour: j, mois: 24 }), projets = M.calendrierProjets(etat, j, 24);
    const passes = Object.keys(etat.prevus).filter(m => m < M.moisDe(j)).sort().reverse().slice(0, 12);
    return `${tete('Plan d\'épargne')}${blocs.placement.rendu()}<h2>Les 24 prochains mois</h2><p style="margin-bottom:10px">Dans l'ordre : précaution de ${euroCourt(etat.regles.precaution)}, ouverture de l'assurance-vie${etat.regles.projets ? `, projets (${euroCourt(etat.regles.projets)})` : ''}${etat.projets.length ? ', puis ' : ', puis '}${etat.regles.partRisque} % risqué (PEA) et ${100 - etat.regles.partRisque} % stable (assurance-vie).${etat.projets.length ? ' Tes projets avancent à côté.' : ''}</p><ul class="liste">${mois.map((m, i) => `<li><div class="entre"><strong>${h(majuscule(M.libelleMois(m.mois)))}</strong><span class="num">${euroCourt(M.arrondi(m.prevu + projets[i].lignes.reduce((t, l) => t + l.montant, 0)))}</span></div>
        ${m.lignes.map(l => `<div class="entre doux"><span>${TYPES[l.type].nom}, ${h(l.motif)}</span><span class="num">${euroCourt(l.montant)}</span></div>`).join('')}
        ${projets[i].lignes.filter(l => l.montant).map(l => `<div class="entre doux"><span>${h(l.nom)}, projet</span><span class="num">${euroCourt(l.montant)}</span></div>`).join('')}
        ${m.dejaVerse ? `<div class="entre doux"><span>Déjà versé</span><span class="num">${euroCourt(m.dejaVerse)}</span></div>` : ''}
        ${m.transfertLep ? `<div class="entre doux"><span>Transfert du LEP vers le LDDS</span><span class="num">${euroCourt(m.transfertLep)}</span></div>` : ''}</li>`).join('')}</ul>
      ${passes.length ? `<h2>Prévu et réalisé</h2><ul class="liste">${passes.map(m => `<li class="entre"><span>${h(majuscule(M.libelleMois(m)))}</span><span class="num">${euroCourt(M.versementsDuMois(etat, m))} sur ${euroCourt(etat.prevus[m])}</span></li>`).join('')}</ul>` : ''}`;
  },
  projections() {
    const j = aujourdhui(), p = etat.projection;
    const o = { hausse: p.avecHausse ? p.hausse : 0, inflation: p.reel ? p.inflation : 0, frais: p.frais };
    const series = M.SCENARIOS.map((r, i) => ({ r, i, pts: M.projeter(etat, params, j, { ...o, annees: p.annees, rendement: r }) }));
    const objectifs = [100000, 500000, 1000000];
    return `<div class="carte"><h3>Patrimoine financier dans ${p.annees} ans</h3>
        <p class="doux" style="margin:4px 0 12px">Sans gain en bourse : ${euroRond(series[0].pts.at(-1).total)}. À 7 % par an : ${euroRond(series[3].pts.at(-1).total)}. ${p.reel ? 'En euros d\'aujourd\'hui.' : 'En euros courants.'}</p>
        ${legende(series.map(s => ({ i: s.i, nom: `${s.r} % par an` })))}
        ${courbes('projections', { series: series.map(s => ({ i: s.i, nom: `${s.r} %`, valeurs: s.pts.map(p => p.total) })), etiquettes: series[0].pts.map(p => p.annee), format: euroRond, bouts: true, aria: 'Patrimoine projeté selon quatre rendements. Les valeurs sont dans le tableau qui suit.' })}
        <details><summary>Voir le tableau</summary><div class="table"><table><thead><tr><th>Année</th>${series.map(s => `<th>${s.r} %</th>`).join('')}</tr></thead><tbody>
        ${series[0].pts.filter(x => x.an % 5 === 0).map(x => `<tr><th>${x.annee}</th>${series.map(s => `<td>${euroRond(s.pts[x.an].total)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></div>
      <div class="carte"><label>Durée<select data-proj="annees">${[10, 20, 30, 40].map(a => `<option value="${a}"${a === p.annees ? ' selected' : ''}>${a} ans</option>`).join('')}</select></label>
        <label class="case">Épargne en hausse de ${String(p.hausse).replace('.', ',')} % par an<input type="checkbox" data-proj="avecHausse"${p.avecHausse ? ' checked' : ''}></label>
        <label class="case" style="margin:0">En euros d'aujourd'hui (inflation de ${String(p.inflation).replace('.', ',')} %)<input type="checkbox" data-proj="reel"${p.reel ? ' checked' : ''}></label></div>
      <h2>Date estimée par objectif</h2><div class="carte table"><table><thead><tr><th>Rendement</th>${objectifs.map(x => `<th>${euroRond(x)}</th>`).join('')}</tr></thead><tbody>
        ${M.SCENARIOS.map(r => `<tr><th>${r} %</th>${objectifs.map(x => { const d = M.dateObjectif(etat, params, j, x, { ...o, rendement: r }); return `<td>${d ? d.slice(0, 4) : 'plus de 60 ans'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="pied">Aucun rendement n'est garanti. Le scénario à 0 % n'est pas le pire cas : la bourse a déjà perdu environ la moitié de sa valeur sur certaines périodes. Le rendement s'applique au PEA et aux autres placements, après ${String(p.frais).replace('.', ',')} % de frais ; les livrets gardent leur taux actuel et la part stable est calculée au taux du Livret A. Impôts à la sortie non déduits. L'argent de tes projets, destiné à être dépensé, n'est pas compté.</p>`;
  },
  graphiques() {
    const onglets = [['flux', 'Mon mois'], ['suivi', 'Suivi'], ['projections', 'Projections']];
    return `${tete('Graphiques')}<div class="segments">${onglets.map(([id, n]) => `<button data-act="vue" data-id="${id}" aria-pressed="${id === vueGraph}">${n}</button>`).join('')}</div>${{ flux: ecranFlux, suivi, projections: ecrans.projections }[vueGraph]()}`;
  },
};

// ---------- Flux du mois ----------
const COULEURS_GROUPES = [1, 4, 3, 5];
function donneesFlux(mois, reel) {
  const f = M.fluxDuMois(etat, params, aujourdhui(), mois, reel), base = f.total + f.manque;
  if (!f.groupes.length || !base) return null;
  // La couleur suit le groupe, dans l'ordre des enveloppes, et ne change pas d'un mois à l'autre.
  const noms = [...new Set(etat.budget.categories.map(M.groupeDe))];
  const couleur = g => g.cle === 'epargne' ? 'var(--s2)' : g.cle === 'projets' ? 'var(--s0)' : `var(--s${COULEURS_GROUPES[noms.indexOf(g.nom) % 4]})`;
  const groupes = f.groupes.map(g => ({ ...g, couleur: couleur(g) }));
  if (f.disponible) groupes.push({ nom: 'Disponible', montant: f.disponible, couleur: 'var(--encre2)', items: [] });
  const sources = f.manque ? [...f.sources, { nom: 'Manque', montant: f.manque }] : f.sources;
  return { f, sources, groupes, format: euroRond, aria: `Répartition des revenus de ${M.libelleMois(mois)}. Les montants sont dans le tableau de la page Graphiques.` };
}
function carteFlux(mois, reel) {
  const d = donneesFlux(mois, reel);
  if (!d) return '<p>Ajoute ton salaire et tes enveloppes pour voir où va ton argent.</p>';
  const { f, groupes } = d;
  const pct = n => f.total ? `${Math.round(n / f.total * 100)} %` : '0 %';
  return `<p class="resume">${reel ? 'Tu as mis' : 'Tu mets'} de côté <strong>${pct(f.cote)}</strong> de tes revenus${f.disponible ? ` (jusqu'à <strong>${pct(f.cote + f.disponible)}</strong> possible)` : ''}. Sur <strong>${euroCourt(f.total)}</strong> : <strong>${euroCourt(f.depenses)}</strong> de dépenses, <strong>${euroCourt(f.cote)}</strong> d'épargne et de projets, ${f.manque ? `il manque <strong class="alerte">${euroCourt(f.manque)}</strong>` : `il reste <strong>${euroCourt(f.disponible)}</strong>`}.</p>
    <div class="ouvrir" data-act="grandFlux" data-id="${mois}|${reel ? 1 : ''}">${flux(d)}</div>
    <button data-act="grandFlux" data-id="${mois}|${reel ? 1 : ''}">Voir en grand</button>
    <details><summary>Voir le tableau</summary><div class="table"><table><tbody>${groupes.map(g => `<tr><th>${h(g.nom)}</th><td><strong>${euro(g.montant)}</strong></td></tr>${g.items.map(i => `<tr class="doux"><td style="text-align:left;padding-left:18px">${h(i.nom)}</td><td>${euro(i.montant)}</td></tr>`).join('')}`).join('')}</tbody></table></div></details>`;
}
let grand = null; // mois et mode affichés en plein écran
function afficherGrand() {
  const courant = M.moisDe(aujourdhui()), reel = grand.mois < courant || (grand.mois === courant && grand.reel);
  $('#grand-titre').textContent = `${majuscule(M.libelleMois(grand.mois))}, ${reel ? 'réel' : 'prévu'}`;
  $('#grand [data-act=grandMois][data-id="1"]').disabled = grand.mois >= M.moisPlus(courant, 12);
  dessinerGrand(donneesFlux(grand.mois, reel));
}
function ecranFlux() {
  const courant = M.moisDe(aujourdhui()), mois = moisFlux ?? courant, passe = mois < courant, futur = mois > courant;
  const reel = passe || (!futur && fluxReel);
  return `<div class="mois"><button class="rond" data-act="moisFlux" data-id="-1" aria-label="Mois précédent">‹</button><strong>${h(majuscule(M.libelleMois(mois)))}</strong><button class="rond" data-act="moisFlux" data-id="1" aria-label="Mois suivant"${mois >= M.moisPlus(courant, 12) ? ' disabled' : ''}>›</button></div>
    ${passe || futur ? '' : `<div class="segments">${[['', 'Prévu'], ['1', 'Réel']].map(([v, n]) => `<button data-act="fluxReel" data-id="${v}" aria-pressed="${!!v === reel}">${n}</button>`).join('')}</div>`}
    <div class="carte">${carteFlux(mois, reel)}</div>
    <p class="pied">${reel ? 'Réel : ce que tu as noté dans l\'app. Les charges fixes comptent selon ton budget actuel, même non saisies.' : 'Prévu : tes enveloppes, ton plan d\'épargne et tes projets.'} Touche le graphique pour l\'ouvrir en grand. Pour séparer loyer, électricité ou téléphone, crée une enveloppe pour chacun dans Budget.</p>`;
}

// ---------- Suivi ----------
const moisCourt = m => new Date(`${m}-15T12:00`).toLocaleDateString('fr-FR', { month: 'short' });
const tableau = (tetes, lignes) => `<details><summary>Voir le tableau</summary><div class="table"><table><thead><tr>${tetes.map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${lignes.map(([a, ...l]) => `<tr><th>${h(a)}</th>${l.map(v => `<td>${euroRond(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
const titresMois = l => l.map(x => majuscule(M.libelleMois(x.mois)));
function graphMois(nb, id) {
  const l = M.suivi(etat, aujourdhui(), nb);
  const series = [{ i: 0, nom: 'Revenus', valeurs: l.map(x => x.revenu) }, { i: 1, nom: 'Dépenses saisies', valeurs: l.map(x => x.depenses) }, { i: 2, nom: 'Épargne et projets', valeurs: l.map(x => x.epargne) }];
  return legende(series) + colonnes(id, { series, etiquettes: l.map(x => moisCourt(x.mois)), titres: titresMois(l), format: euroRond, aria: 'Revenus, dépenses et versements par mois. Les valeurs sont dans le tableau qui suit.' })
    + tableau(['Mois', 'Revenus', 'Dépenses', 'Épargne'], l.map((x, i) => [titresMois(l)[i], x.revenu, x.depenses, x.epargne]));
}
const barres = l => { const max = Math.max(...l.map(x => x.montant)); return l.map(x => `<div class="barre"><div class="entre"><span>${h(x.nom)}</span><span class="num">${euroCourt(x.montant)}</span></div><i style="width:${Math.max(1, x.montant / max * 100)}%;background:var(--s${x.i ?? 0})"></i></div>`).join(''); };
const GROUPES = [['livret', 'Livrets', 0], ['invest', 'Placements', 1], ['projet', 'Projets', 2]];
function suivi() {
  const j = aujourdhui(), ev = M.evolution(etat, j, dureeSuivi), rep = M.repartitionPatrimoine(etat);
  const mois = M.moisDe(j), cats = M.budgetDuMois(etat, j).categories.filter(c => c.depense > 0).sort((a, b) => b.depense - a.depense);
  const series = [{ i: 0, nom: 'Patrimoine total', valeurs: ev.map(x => x.total) }, { i: 2, nom: 'Dont projets', valeurs: ev.map(x => x.projets) }];
  return `<label>Période<select data-duree>${[6, 12].map(n => `<option value="${n}"${n === dureeSuivi ? ' selected' : ''}>${n} derniers mois</option>`).join('')}</select></label>
    <div class="carte"><h3 style="margin-bottom:10px">Mois par mois</h3>${graphMois(dureeSuivi, 'mois')}
      <p class="doux">Les dépenses et les versements comptent ici seulement s'ils sont notés dans l'app.</p></div>
    <div class="carte"><h3 style="margin-bottom:10px">Évolution du patrimoine</h3>${ev.length > 1 ? legende(series) + courbes('evolution', { series, etiquettes: ev.map(x => moisCourt(x.mois)), titres: titresMois(ev), format: euroRond, aria: 'Patrimoine total et argent des projets par mois. Les valeurs sont dans le tableau qui suit.' })
      + tableau(['Mois', 'Total', 'Projets'], ev.map((x, i) => [titresMois(ev)[i], x.total, x.projets]))
      : '<p class="doux">Le suivi commence ce mois-ci. La courbe apparaîtra le mois prochain.</p>'}</div>
    <div class="carte"><h3 style="margin-bottom:10px">Où est mon argent</h3>${rep.length ? legende(GROUPES.filter(g => rep.some(x => x.groupe === g[0])).map(g => ({ i: g[2], nom: g[1] }))) + barres(rep.map(x => ({ ...x, i: GROUPES.find(g => g[0] === x.groupe)[2] }))) : '<p class="doux">Ajoute un compte ou un projet pour voir la répartition.</p>'}</div>
    <div class="carte"><h3 style="margin-bottom:10px">Dépenses de ${h(M.libelleMois(mois))}</h3>${cats.length ? barres(cats.map(c => ({ nom: c.nom, montant: c.depense }))) : '<p class="doux">Aucune dépense saisie ce mois-ci.</p>'}</div>`;
}

// ---------- Blocs de l'accueil, affichés dans l'ordre choisi ----------
const blocs = {
  reste: { nom: 'Reste à vivre', rendu() {
    const b = M.budgetDuMois(etat, aujourdhui());
    return `<section class="reste"><p class="doux">Reste à vivre en ${h(M.libelleMois(b.mois))}</p>
      <strong class="${b.reste < 0 ? 'alerte' : ''}">${euro(b.reste)}</strong>
      <p class="doux">${b.reste > 0 ? `soit ${euro(b.parJour)} par jour jusqu'à la fin du mois` : 'Le budget du mois est utilisé.'}</p>
      <div class="rangee"><button class="fort" data-act="depense">Ajouter une dépense</button><button data-act="salaire" data-id="${M.moisEpargne(etat, aujourdhui())}">Mon salaire</button></div></section>`;
  } },
  afaire: { nom: 'À faire', rendu: () => `<h2>À faire</h2>${recos.length ? carteConseil(recos[0]) : '<p class="carte">Rien à faire pour le moment.</p>'}
    ${recos.length > 1 ? `<details><summary>${recos.length === 2 ? 'Voir l\'autre' : `Voir les ${recos.length - 1} autres`}</summary>${recos.slice(1).map(carteConseil).join('')}</details>` : ''}` },
  ensemble: { nom: 'Vue d\'ensemble', rendu() {
    const rep = M.repartitionPatrimoine(etat), g = GROUPES.map(([id, nom, i]) => ({ nom, i, montant: M.arrondi(rep.filter(x => x.groupe === id).reduce((t, x) => t + x.montant, 0)) })).filter(x => x.montant > 0);
    return `<h2>Vue d'ensemble</h2><div class="carte"><div class="entre"><h3>Patrimoine financier</h3><strong class="num">${euro(M.patrimoine(etat))}</strong></div>
      ${g.length ? `<div class="parts" aria-hidden="true">${g.map(x => `<i style="flex:${x.montant};background:var(--s${x.i})"></i>`).join('')}</div>${g.map(x => `<div class="entre doux"><span><i class="cle" style="background:var(--s${x.i})"></i>${x.nom}</span><span class="num">${euroCourt(x.montant)}</span></div>`).join('')}` : ''}</div>`;
  } },
  flux: { nom: 'Où va mon argent', rendu: () => `<h2>Où va mon argent</h2><div class="carte">${carteFlux(M.moisDe(aujourdhui()), false)}</div>` },
  projets: { nom: 'Mes projets', rendu: () => `<h2>Mes projets</h2>${etat.projets.length ? `<ul class="liste">${etat.projets.map(p => `<li><button class="ligne" data-act="onglet" data-id="projets"><span class="entre"><span>${h(p.emoji)} ${h(p.nom)}</span><span class="num">${euroCourt(p.solde)}${p.cible != null ? ` sur ${euroCourt(p.cible)}` : ''}</span></span>${p.cible > 0 ? jauge(p.solde, p.cible, false, p.couleur) : ''}</button></li>`).join('')}</ul>` : '<div class="carte"><p>Voyage, voiture, cadeaux… crée une cagnotte par projet.</p><div class="rangee"><button data-act="projet">Créer un projet</button></div></div>'}` },
  placement: { nom: 'Où placer mon argent ce mois-ci', rendu() {
    const j = aujourdhui(), mois = M.moisEpargne(etat, j), m = M.simuler(etat, params, { jour: j, mois: 1 })[0];
    const projets = M.projetsDuMois(etat, mois).filter(x => x.prevu > 0 || x.verse > 0);
    const primes = M.primesDuMois(etat, mois);
    const POURQUOI = { 'précaution': 'précaution, à compléter en premier', 'lancer les 8 ans': 'pour démarrer le délai fiscal de 8 ans', projets: 'réserve générale pour tes projets', 'long terme': 'part risquée, à garder au moins 8 ans', 'part stable': 'part stable, sur le fonds en euros' };
    const rep = M.repartitionRisque(etat, params, j), attente = rep.length && !rep.find(x => x.niveau === 'risque').montant && etat.regles.partRisque > 0;
    const ligne = (nom, detail, montant) => `<li><div class="entre"><span>${h(nom)}</span><strong class="num">${montant}</strong></div><span class="doux">${h(detail)}</span></li>`;
    const lignes = [...m.lignes.map(l => ligne(TYPES[l.type].nom, POURQUOI[l.motif], euroCourt(l.montant))),
      ...projets.map(x => ligne(`${x.projet.emoji} ${x.projet.nom}`, x.aVerser ? M.supportProjet(etat, params, x.projet, j) : 'projet, versement du mois fait', euroCourt(x.aVerser || x.verse) + (x.aVerser ? '' : ' ✓'))),
      ...(m.dejaVerse ? [ligne('Épargne déjà versée', 'déjà notée dans l\'app', `${euroCourt(m.dejaVerse)} ✓`)] : [])];
    return `<h2>Où placer mon argent en ${h(M.libelleMois(mois))}</h2>${rep.length ? `<div class="carte" style="margin-bottom:10px"><h3>Répartition du mois</h3><div class="parts" aria-hidden="true">${rep.filter(x => x.montant).map(x => `<i style="flex:${x.montant};background:var(--s${COULEUR_NIVEAU[x.niveau]})"></i>`).join('')}</div>
      ${rep.map(x => `<div class="niveau"><div class="entre"><span><i class="cle" style="background:var(--s${COULEUR_NIVEAU[x.niveau]})"></i>${M.NIVEAUX[x.niveau].nom}</span><span class="num"><strong>${x.pct} %</strong>, ${euroCourt(x.montant)}</span></div><p class="doux">${h(M.NIVEAUX[x.niveau].detail)}</p></div>`).join('')}
      ${attente ? '<p class="doux" style="margin-top:10px">Rien de risqué ce mois-ci : ta précaution et tes premières étapes passent avant.</p>' : ''}</div>` : ''}${lignes.length ? `<ul class="liste">${lignes.join('')}</ul>` : '<p class="carte">Indique une épargne mensuelle dans les Réglages, ou crée un projet, pour savoir où placer ton argent.</p>'}
      <button class="lien" data-act="risque">Changer mon niveau de risque</button>
      <div class="carte" style="margin-top:10px"><h3>À savoir ce mois-ci</h3><ul class="reperes">${[...primes.map(p => `${p.libelle} de ${euroCourt(p.montant)} : comprise dans la répartition ci-dessus.`), ...M.reperesDuMois(j)].map(t => `<li>${h(t)}</li>`).join('')}</ul></div>`;
  } },
  graphique: { nom: 'Graphique des 6 derniers mois', rendu: () => `<h2>Mois par mois</h2><div class="carte">${graphMois(6, 'accueil')}</div>` },
  precaution: { nom: 'Précaution', rendu() {
    const pr = etat.regles.precaution, s = M.soldeLibre(etat, 'ldds'), dp = s >= pr ? null : M.datePrecaution(etat, params, aujourdhui());
    return `<h2>Précaution</h2><div class="carte"><div class="entre"><h3>Sur le LDDS</h3><span class="num">${euroCourt(s)} sur ${euroCourt(pr)}</span></div>
      ${jauge(s, pr)}<p class="doux">${s >= pr ? 'Complète.' : dp ? `Complète en ${h(M.libelleMois(dp))} si tu suis le plan.` : 'Renseigne une épargne mensuelle pour estimer la date.'}</p></div>`;
  } },
  dates: { nom: 'Dates à retenir', rendu: () => `<h2>Dates à retenir</h2><ul class="liste">${M.echeances(etat, params, aujourdhui()).slice(0, 3).map(e => `<li class="entre"><span>${h(e.titre)}</span><span class="doux num">${dateFr(e.date)}</span></li>`).join('')}</ul>` },
};
const ordreBlocs = () => [...new Set([...etat.apparence.ordre.filter(id => Object.hasOwn(blocs, id)), ...Object.keys(blocs)])];
const COULEURS = [['vert', 'Vert'], ['bleu', 'Bleu'], ['violet', 'Violet'], ['terre', 'Terre'], ['rose', 'Rose']];

function afficher() {
  const nav = $('#onglets');
  nav.hidden = !etat; nav.style.display = etat ? '' : 'none';
  if (!etat) { $('#ecran').innerHTML = ecrans.bienvenue(); return; }
  document.documentElement.dataset.accent = etat.apparence.couleur;
  recos = M.conseiller(etat, params, aujourdhui());
  $('#ecran').innerHTML = ecrans[onglet]();
  nav.innerHTML = [['accueil', 'Accueil'], ['budget', 'Budget'], ['projets', 'Projets'], ['comptes', 'Comptes'], ['plan', 'Plan'], ['graphiques', 'Graphiques']]
    .map(([id, n]) => `<button data-act="onglet" data-id="${id}"${id === onglet ? ' aria-current="page"' : ''}>${ico(id)}${n}</button>`).join('');
}

// ---------- Formulaires ----------
const champ = (nom, libelle, valeur, o = {}) => `<label>${h(libelle)}<input name="${nom}" value="${h(o.montant && valeur != null ? String(valeur).replace('.', ',') : valeur)}" ${o.montant ? 'inputmode="decimal" data-montant' : ''} type="${o.type ?? 'text'}" ${o.requis ? 'required' : ''} ${o.indice ? `placeholder="${h(o.indice)}"` : ''} autocomplete="off"></label>`;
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
    + champ('libelle', 'Libellé (facultatif)', d?.libelle) + champ('date', 'Date', d?.date ?? (moisVu && onglet === 'budget' ? `${moisVu}-01` : aujourdhui()), { type: 'date', requis: true }), 'Enregistrer',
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
    + choix('type', 'Type', [['fixe', 'Charge fixe'], ['variable', 'Dépense courante'], ['loisirs', 'Loisirs (surplus versé à l\'épargne)']], c?.type ?? 'variable')
    + champ('groupe', 'Groupe dans le graphique (facultatif)', c?.groupe, { indice: 'Logement, Transport…' }), 'Enregistrer',
    v => modifier(e => { v.groupe = v.groupe.trim(); if (c) Object.assign(e.budget.categories.find(x => x.id === id), v); else e.budget.categories.push({ id: nouvelId(), ...v }); }, 'Enveloppe enregistrée'),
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
  if (a?.type === 'salaire') return feuilleSalaire(a.mois);
  if (a?.type === 'modifierProjet') return feuilleProjet(a.projet);
  if (a?.type === 'epargneMois') return feuille(r.titre, champ('montant', 'Épargne pour ce mois seulement', r.montant, { montant: true, requis: true }), 'Enregistrer',
    v => enregistrer(M.appliquer(etat, r, aujourdhui(), v.montant), 'Épargne du mois modifiée'));
  if (!a) return modifier(e => { e.recos[r.id] = { statut: 'fait', date: aujourdhui() }; }, 'Noté');
  feuille(r.titre, `<p style="margin-bottom:14px">Fais d'abord le virement dans l'appli de ta banque, puis confirme ici le montant réel.</p>${champ('montant', 'Montant viré', r.montant, { montant: true, requis: true })}`, 'C\'est fait',
    v => {
      if (!v.montant) throw new Error('Le montant doit être supérieur à zéro.');
      if (a.type === 'transfert' && v.montant > M.soldeDe(etat, a.de)) throw new Error('Ce montant dépasse le solde du compte de départ.');
      enregistrer(M.appliquer(etat, r, aujourdhui(), v.montant), 'Solde mis à jour');
    });
}
function feuilleSalaire(mois) {
  const s = etat.revenus.salaires[mois], ep = etat.budget.epargnesMois[mois];
  feuille(majuscule(M.libelleMois(mois)), (etat.revenus.paieFin ? `<p style="margin-bottom:14px">Note ici la paie reçue fin ${h(M.libelleMois(M.moisPlus(mois, -1)))} : elle finance ${h(M.libelleMois(mois))}.</p>` : '') + champ('salaire', 'Salaire net reçu', s, { montant: true, indice: euroCourt(etat.revenus.netMensuel) })
    + champ('epargne', 'Épargne visée pour ce mois (facultatif)', ep, { montant: true, indice: euroCourt(etat.budget.epargneVisee) })
    + '<p class="doux" style="margin-bottom:14px">Un champ vide garde ton montant habituel. Une prime versée à part se note dans les Réglages.</p>', 'Enregistrer',
    v => modifier(e => { poser(e.revenus.salaires, mois, v.salaire); poser(e.budget.epargnesMois, mois, v.epargne); e.recos[`salaire-${mois}`] = { statut: 'fait', date: aujourdhui() }; }, 'Mois enregistré'));
}
const poser = (objet, cle, valeur) => { if (valeur == null) delete objet[cle]; else objet[cle] = valeur; };
function feuilleSalaires(annee = (moisVu ?? aujourdhui()).slice(0, 4)) {
  const a = Number(annee), mois = Array.from({ length: 12 }, (_, i) => M.moisPlus(`${a}-01`, i));
  feuille(`Salaires ${a}`, `<div class="rangee" style="margin:0 0 14px"><button type="button" data-act="salaires" data-id="${a - 1}">${a - 1}</button><button type="button" data-act="salaires" data-id="${a + 1}">${a + 1}</button></div>
    <p class="doux" style="margin-bottom:14px">${etat.revenus.paieFin ? 'Chaque case est le mois financé : la paie de fin décembre va dans janvier. ' : ''}Enregistre avant de changer d'année. Un mois vide utilise ton net habituel de ${euroCourt(etat.revenus.netMensuel)}.</p><div class="duo">${mois.map(m => champ(m, majuscule(moisCourt(m)), etat.revenus.salaires[m], { montant: true })).join('')}</div>`, 'Enregistrer',
    v => modifier(e => { for (const m of mois) poser(e.revenus.salaires, m, v[m]); }, 'Salaires enregistrés'));
}
function feuilleProjet(id) {
  const p = etat.projets.find(x => x.id === id), livrets = etat.comptes.filter(c => ['livretA', 'ldds'].includes(c.type) || c.id === p?.compte);
  feuille(p ? p.nom : 'Nouveau projet', champ('nom', 'Nom', p?.nom, { requis: true }) + `<div class="duo">${champ('emoji', 'Symbole (emoji)', p?.emoji ?? '🎯')}${choix('couleur', 'Couleur', [['0', 'Bleu'], ['1', 'Orange'], ['2', 'Vert'], ['3', 'Jaune']], String(p?.couleur ?? etat.projets.length % 4))}</div>`
    + champ('cible', 'Objectif en euros (vide : sans limite)', p?.cible, { montant: true }) + champ('echeance', 'Pour quel mois ? (AAAA-MM, facultatif)', p?.echeance, { type: 'month' })
    + champ('mensuel', 'Versement par mois (vide : calculé avec la date)', p?.mensuel, { montant: true })
    + champ('solde', 'Déjà mis de côté', p?.solde ?? 0, { montant: true })
    + choix('compte', 'Où est cet argent ?', [...livrets.map(c => [c.id, `Sur ${c.nom}`]), ['', 'À part (autre compte, cagnotte)']], p ? M.compteDuProjet(etat, p)?.id ?? '' : (livrets.find(c => c.type === 'livretA') ?? livrets[0])?.id ?? '')
    + '<p class="doux" style="margin-bottom:14px">Sur un de tes livrets, cet argent fait déjà partie de son solde : il n\'est pas compté deux fois. À part, il s\'ajoute à ton patrimoine.</p>', 'Enregistrer',
    v => {
      if (v.echeance && !/^\d{4}-(0[1-9]|1[0-2])$/.test(v.echeance)) throw new Error('Écris le mois sous la forme 2027-07.');
      const n = { nom: v.nom.trim(), emoji: v.emoji.trim(), couleur: Number(v.couleur), cible: v.cible || null, echeance: v.echeance || null, mensuel: v.mensuel, solde: v.solde ?? 0, compte: v.compte || null };
      modifier(e => { if (p) Object.assign(e.projets.find(x => x.id === id), n); else e.projets.push({ id: nouvelId(), ...n }); }, 'Projet enregistré');
    }, p && (() => modifier(e => { e.projets = e.projets.filter(x => x.id !== id); }, 'Projet supprimé')));
}
function feuilleMouvement(id, sens) {
  const p = etat.projets.find(x => x.id === id), c = M.compteDuProjet(etat, p), retrait = sens < 0;
  const reste = M.projetsDuMois(etat, M.moisEpargne(etat, aujourdhui())).find(x => x.projet.id === id).aVerser;
  feuille(`${retrait ? 'Retirer de' : 'Verser dans'} « ${p.nom} »`, `<p style="margin-bottom:14px">${retrait ? `Pour payer une dépense du projet : elle ne touche pas ton reste à vivre. ${euroCourt(p.solde)} disponibles.` : 'Fais d\'abord le virement dans l\'appli de ta banque, puis note ici le montant réel.'}${c ? ` Le solde de ${h(c.nom)} sera mis à jour.` : ''}</p>
    ${champ('montant', 'Montant', retrait ? null : reste || null, { montant: true, requis: true })}`, retrait ? 'Retirer' : 'Verser',
    v => {
      if (!v.montant) throw new Error('Le montant doit être supérieur à zéro.');
      enregistrer(M.mouvementProjet(etat, id, sens * v.montant, aujourdhui(), nouvelId()), retrait ? 'Retrait noté' : 'Versement noté');
    });
}
const COULEUR_NIVEAU = { disponible: 0, stable: 2, risque: 1 };
const PROFILS = [[0, 'Aucun risque'], [30, 'Prudent'], [60, 'Équilibré'], [80, 'Dynamique'], [100, 'Tout en bourse']];
function feuilleRisque() {
  feuille('Niveau de risque', '<p style="margin-bottom:14px">Il partage ton épargne long terme, une fois ta précaution complète. Tes livrets et tes projets restent sans risque.</p>'
    + choix('part', 'Mon profil', PROFILS.map(([p, n]) => [String(p), `${n} : ${p} % risqué, ${100 - p} % stable`]), String(etat.regles.partRisque))
    + `<p class="doux" style="margin-bottom:14px">Pour choisir, imagine une chute de moitié de la bourse, comme c'est déjà arrivé. Sur 1 000 € placés, tu perdrais environ ${PROFILS.filter(([p]) => p).map(([p, n]) => `${euroRond(p * 5)} (${n.toLowerCase()})`).join(', ')}. Prends un niveau où tu ne vendrais pas dans la panique.</p>`, 'Enregistrer',
    v => modifier(e => { e.regles.partRisque = Number(v.part); }, 'Niveau de risque enregistré'));
}
function feuillePersonnaliser() {
  feuille('Personnaliser', choix('couleur', 'Couleur de l\'app', COULEURS, etat.apparence.couleur) + `<h3>Accueil</h3><p class="doux" style="margin:4px 0 10px">Coche ce que tu veux voir et change l'ordre avec les flèches.</p>
    <ul class="liste ordre">${ordreBlocs().map(id => `<li data-bloc="${id}"><label class="case"><input type="checkbox" name="b-${id}"${etat.apparence.masques.includes(id) ? '' : ' checked'}><span>${h(blocs[id].nom)}</span></label>
      <button type="button" class="rond" data-act="monter" data-id="${id}" aria-label="Monter ${h(blocs[id].nom)}">↑</button><button type="button" class="rond" data-act="descendre" data-id="${id}" aria-label="Descendre ${h(blocs[id].nom)}">↓</button></li>`).join('')}</ul>`, 'Enregistrer',
    (v, form) => {
      const ordre = [...form.querySelectorAll('[data-bloc]')].map(l => l.dataset.bloc);
      modifier(e => { e.apparence = { ...e.apparence, couleur: v.couleur, ordre, masques: ordre.filter(id => !v[`b-${id}`]) }; }, 'Affichage enregistré');
    });
}
function deplacer(id, sens) {
  const l = document.querySelector(`[data-bloc="${id}"]`), autre = sens < 0 ? l.previousElementSibling : l.nextElementSibling;
  if (autre) sens < 0 ? autre.before(l) : autre.after(l);
}
function feuilleReporter(r) {
  const j = aujourdhui();
  feuille('Reporter', choix('jusqua', 'Me le rappeler', [[M.jourPlus(j, 3), 'Dans 3 jours'], [M.jourPlus(j, 7), 'Dans une semaine'], [`${M.moisPlus(M.moisDe(j), 1)}-01`, 'Le mois prochain']], M.jourPlus(j, 7)), 'Reporter',
    v => modifier(e => { e.recos[r.id] = { statut: 'reporte', jusqua: v.jusqua }; }, `Reporté au ${dateFr(v.jusqua)}`));
}
function feuilleReglages() {
  const e = etat, m = { montant: true };
  feuille('Réglages', `<h3>Revenus et épargne</h3><br>${champ('netMensuel', 'Net payé par mois, d\'habitude', e.revenus.netMensuel, m)}<label class="case">Je suis payé en fin de mois<input type="checkbox" name="paieFin"${e.revenus.paieFin ? ' checked' : ''}></label>${champ('jourPaie', 'Jour de paie, si tu as coché la case', e.revenus.jourPaie, m)}<p class="doux" style="margin:-6px 0 14px">À partir de ce jour, ta paie, tes virements et tes projets comptent pour le mois suivant.</p>${champ('epargneVisee', 'Épargne visée par mois', e.budget.epargneVisee, m)}
    ${champ('loyerNet', 'Loyer net de charges et de prêt, par mois', e.revenus.loyerNet, m)}
    <h3>Foyer fiscal (facultatif)</h3><p class="doux" style="margin:6px 0 14px">À recopier de ton avis d'impôt. Les parts et le revenu fiscal de référence disent si tu as droit au LEP. Le revenu net imposable dit si un PER peut réduire ton impôt.</p><div class="duo">${champ('parts', 'Parts', e.profil.parts, m)}${champ('rfr', 'Revenu fiscal de réf.', e.profil.rfr, m)}</div>${champ('revenuImposable', 'Revenu net imposable du foyer', e.profil.revenuImposable, m)}
    <h3>Règles</h3><br><div class="duo">${champ('precaution', 'Précaution', e.regles.precaution, m)}${champ('projets', 'Projets et vacances', e.regles.projets, m)}</div>${champ('amorceAV', 'Ouverture de l\'assurance-vie', e.regles.amorceAV, m)}
    <h3>Projections</h3><br><div class="duo">${champ('hausse', 'Hausse épargne, %', e.projection.hausse, m)}${champ('inflation', 'Inflation, %', e.projection.inflation, m)}</div>
    <h3>Primes et 13e mois</h3><ul class="liste" style="margin:10px 0">${e.revenus.ponctuels.map(p => `<li><button type="button" class="ligne" data-act="ponctuel" data-id="${h(p.id)}"><span class="entre"><span>${h(p.libelle)}</span><span class="num">${euroCourt(p.montant)}</span></span><span class="doux">${h(M.libelleMois(p.mois))}${p.annuel ? ', puis chaque année' : ''}</span></button></li>`).join('') || '<li class="doux">Aucune prime.</li>'}</ul>
    <button type="button" class="lien" data-act="ponctuel">Ajouter une prime</button><br><br>
    <h3>Autres</h3><div class="rangee"><button type="button" data-act="personnaliser">Personnaliser l'app</button><button type="button" data-act="salaires">Salaires par mois</button><button type="button" data-act="risque">Niveau de risque</button><button type="button" data-act="taux">Taux et plafonds</button><button type="button" data-act="exporter">Exporter une sauvegarde</button><button type="button" data-act="restaurer">Restaurer</button></div>
    <p class="doux" style="margin-top:12px">Tes données ne sont que sur cet appareil. Exporte une sauvegarde de temps en temps.</p>`, 'Enregistrer',
    v => {
      if (!v.parts || v.parts < 1) throw new Error('Il faut au moins 1 part.');
      if (v.paieFin && !(Number.isInteger(v.jourPaie) && v.jourPaie >= 15 && v.jourPaie <= 31)) throw new Error('Le jour de paie doit être entre 15 et 31.');
      modifier(x => {
        const n = k => v[k] ?? 0;
        Object.assign(x.revenus, { netMensuel: n('netMensuel'), loyerNet: n('loyerNet'), paieFin: !!v.paieFin, jourPaie: v.paieFin ? v.jourPaie : x.revenus.jourPaie });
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
  onglet: id => { onglet = id; moisVu = null; moisFlux = null; afficher(); scrollTo(0, 0); $('#ecran').focus({ preventScroll: true }); },
  mois: n => { const m = M.moisPlus(moisVu ?? M.moisDe(aujourdhui()), Number(n)); moisVu = m < M.moisDe(aujourdhui()) ? m : null; afficher(); },
  moisFlux: n => { const c = M.moisDe(aujourdhui()), m = M.moisPlus(moisFlux ?? c, Number(n)); moisFlux = m === c ? null : m; afficher(); },
  grandFlux: id => { const [mois, reel] = id.split('|'); grand = { mois, reel: !!reel }; $('#grand').showModal(); afficherGrand(); },
  grandMois: n => { grand.mois = M.moisPlus(grand.mois, Number(n)); afficherGrand(); },
  zoom: f => zoomFlux(Number(f)), fermerGrand: () => $('#grand').close(),
  fluxReel: v => { fluxReel = !!v; afficher(); },
  vue: id => { vueGraph = id; afficher(); },
  salaire: feuilleSalaire, salaires: feuilleSalaires, projet: feuilleProjet, verser: id => feuilleMouvement(id, 1), retirer: id => feuilleMouvement(id, -1),
  risque: feuilleRisque, personnaliser: feuillePersonnaliser, monter: id => deplacer(id, -1), descendre: id => deplacer(id, 1),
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
  if ('duree' in (ev.target.dataset ?? {})) { dureeSuivi = Number(ev.target.value); return afficher(); }
  const k = ev.target.dataset?.proj; if (!k) return;
  modifier(e => { e.projection[k] = k === 'annees' ? Number(ev.target.value) : ev.target.checked; });
});
// Au retour sur l'app un autre jour, les conseils sont recalculés.
let jourAffiche = aujourdhui();
document.addEventListener('visibilitychange', () => { if (!document.hidden && aujourdhui() !== jourAffiche && !$('#feuille').open) { jourAffiche = aujourdhui(); if (etat) enregistrer(etat); } });

gestesFlux();
if (etat) enregistrer(etat); else afficher();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
