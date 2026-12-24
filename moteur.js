// Moteur de calcul et de conseil : fonctions pures, sans écran ni stockage.
// Tout dépend uniquement de l'état, des paramètres et de la date reçus.

export const arrondi = n => Math.round((n + Number.EPSILON) * 100) / 100;
const somme = (liste, f = x => x) => arrondi(liste.reduce((t, x) => t + f(x), 0));

const fmtEuro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const fmtEuroRond = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const euro = n => fmtEuro.format(n);
export const euroRond = n => fmtEuroRond.format(n);
/** Sans centimes quand le montant est rond. */
export const euroCourt = n => Number.isInteger(arrondi(n)) ? euroRond(n) : euro(n);

export const TYPES = {
  livretA: { nom: 'Livret A', groupe: 'livret', taux: 'livretA_taux', plafond: 'livretA_plafond' },
  ldds: { nom: 'LDDS', groupe: 'livret', taux: 'ldds_taux', plafond: 'ldds_plafond' },
  lep: { nom: 'LEP', groupe: 'livret', taux: 'lep_taux', plafond: 'lep_plafond' },
  pea: { nom: 'PEA', groupe: 'invest', plafond: 'pea_plafond', ansFiscaux: 5 },
  av: { nom: 'Assurance-vie', groupe: 'invest', ansFiscaux: 8 },
  per: { nom: 'PER', groupe: 'invest' },
  cto: { nom: 'Compte-titres', groupe: 'invest' },
};

// ---------- Dates (AAAA-MM-JJ et AAAA-MM) ----------
const deux = n => String(n).padStart(2, '0');
export const isoJour = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const moisDe = jour => jour.slice(0, 7);
export function moisPlus(mois, n) {
  const [a, m] = mois.split('-').map(Number);
  const t = a * 12 + m - 1 + n;
  return `${Math.floor(t / 12)}-${deux((t % 12) + 1)}`;
}
export const joursDansMois = mois => { const [a, m] = mois.split('-').map(Number); return new Date(a, m, 0).getDate(); };
export function jourPlus(jour, n) { const [a, m, j] = jour.split('-').map(Number); return isoJour(new Date(a, m - 1, j + n)); }
export function anneesPlus(jour, n) {
  const [a, m, j] = jour.split('-').map(Number);
  return `${a + n}-${deux(m)}-${deux(Math.min(j, new Date(a + n, m, 0).getDate()))}`;
}

// ---------- État ----------
export function etatVide() {
  return {
    version: 1,
    profil: { parts: 1, rfr: null, revenuImposable: null },
    revenus: { netMensuel: 0, loyerNet: 0, tauxPas: 0, ponctuels: [] },
    budget: { epargneVisee: 0, categories: [
      { id: 'fixes', nom: 'Charges fixes', montant: 0, type: 'fixe' },
      { id: 'abonnements', nom: 'Abonnements', montant: 0, type: 'fixe' },
      { id: 'nourriture', nom: 'Nourriture', montant: 0, type: 'variable' },
      { id: 'loisirs', nom: 'Loisirs', montant: 0, type: 'loisirs' },
    ] },
    comptes: [], depenses: [], mouvements: [], prevus: {}, recos: {}, parametres: {},
    regles: { precaution: 8000, precautionAtteinte: false, amorceAV: 500, projets: 0 },
    projection: { hausse: 2, inflation: 2, frais: 0.2, annees: 30, reel: false, avecHausse: false },
  };
}

/** Valeur d'un paramètre : celle des Réglages si elle existe, sinon celle du fichier. */
export const param = (etat, params, cle) => etat.parametres?.[cle]?.valeur ?? params.valeurs[cle].valeur;

const comptesDe = (etat, type) => etat.comptes.filter(c => c.type === type);
export const soldeDe = (etat, type) => somme(comptesDe(etat, type), c => c.solde);
export const versementsDe = (etat, type) => somme(comptesDe(etat, type), c => c.versements ?? c.solde);
export const patrimoine = etat => somme(etat.comptes, c => c.solde);

// ---------- Revenus et budget ----------
export const ponctuelsDuMois = (etat, mois) => etat.revenus.ponctuels.filter(p =>
  p.annuel ? p.mois.slice(5) === mois.slice(5) && p.mois <= mois : p.mois === mois);
export const revenuCourant = etat => arrondi(etat.revenus.netMensuel + (etat.revenus.loyerNet || 0));

/**
 * Reste à vivre : revenu courant − épargne prévue − charges fixes − dépenses saisies.
 * Les charges fixes comptent pour leur budget même non saisies, ou pour le réel s'il est plus élevé.
 * Les primes n'y entrent pas : elles suivent le plan d'épargne.
 */
export function budgetDuMois(etat, jour) {
  const mois = moisDe(jour);
  const dep = etat.depenses.filter(d => moisDe(d.date) === mois);
  const categories = etat.budget.categories.map(c => {
    const depense = somme(dep.filter(d => d.categorie === c.id), d => d.montant);
    return { ...c, depense, reste: arrondi(c.montant - depense) };
  });
  const fixes = categories.filter(c => c.type === 'fixe');
  const variables = categories.filter(c => c.type !== 'fixe');
  const engage = somme(fixes, c => Math.max(c.montant, c.depense));
  const disponible = arrondi(revenuCourant(etat) - etat.budget.epargneVisee - engage);
  const depenseVariable = somme(variables, c => c.depense);
  const joursRestants = joursDansMois(mois) - Number(jour.slice(8)) + 1;
  const reste = arrondi(disponible - depenseVariable);
  return {
    mois, categories, engage, disponible, depenseVariable, reste, joursRestants,
    budgetVariable: somme(variables, c => c.montant),
    parJour: arrondi(Math.max(0, reste) / joursRestants),
    nbSaisies: dep.length,
  };
}

// ---------- Impôt ----------
export function impotBrut(revenu, parts, bareme) {
  const q = revenu / parts;
  let bas = 0, t = 0;
  for (const tr of bareme.tranches) {
    const haut = tr.jusqua ?? Infinity;
    if (q > bas) t += (Math.min(q, haut) - bas) * tr.taux / 100;
    bas = haut;
  }
  return arrondi(t * parts);
}
export const trancheMarginale = (revenu, parts, bareme) =>
  bareme.tranches.find(t => t.jusqua === null || revenu / parts <= t.jusqua).taux;
export const baremeConfirme = params =>
  params.baremes.filter(b => b.statut === 'confirmé').sort((a, b) => b.revenus - a.revenus)[0];
/** Part du revenu imposable du foyer taxée à 30 % ou plus. */
export function depassement11(revenu, parts, bareme) {
  const limite = bareme.tranches.find(t => t.taux === 11).jusqua * parts;
  return arrondi(Math.max(0, revenu - limite));
}

export const plafondRfrLep = (etat, params) =>
  param(etat, params, 'lep_rfr_1part') + param(etat, params, 'lep_rfr_partSupp') * (etat.profil.parts - 1);
/** true, false, ou null si le revenu fiscal de référence est inconnu. */
export const eligibleLep = (etat, params) =>
  etat.profil.rfr == null ? null : etat.profil.rfr <= plafondRfrLep(etat, params);

// ---------- Plan d'épargne ----------
const ORDRE_REPARTITION = ['precaution', 'amorceAV', 'projets', 'pea', 'av'];

function repartir(montant, s, etat, params) {
  const r = etat.regles;
  let reste = montant;
  const lignes = [];
  const verser = (type, motif, max) => {
    const m = arrondi(Math.min(reste, Math.max(0, max)));
    if (m <= 0) return;
    lignes.push({ type, motif, montant: m });
    s.solde[type] = arrondi((s.solde[type] || 0) + m);
    s.verse[type] = arrondi((s.verse[type] || 0) + m);
    reste = arrondi(reste - m);
  };
  const place = type => param(etat, params, TYPES[type].plafond) - s.solde[type];
  const etapes = {
    precaution: () => verser('ldds', 'précaution', Math.min(r.precaution - s.solde.ldds, place('ldds'))),
    amorceAV: () => verser('av', 'lancer les 8 ans', r.amorceAV - s.verse.av),
    projets: () => verser('livretA', 'projets', Math.min(r.projets - s.solde.livretA, place('livretA'))),
    pea: () => verser('pea', 'long terme', param(etat, params, 'pea_plafond') - s.verse.pea),
    av: () => verser('av', 'long terme', Infinity),
  };
  for (const e of ORDRE_REPARTITION) { if (reste <= 0) break; etapes[e](); }
  return lignes;
}

export const versementsDuMois = (etat, mois) =>
  somme(etat.mouvements.filter(m => m.nature === 'versement' && moisDe(m.date) === mois), m => m.montant);
export const prevuDuMois = (etat, mois) =>
  arrondi(etat.budget.epargneVisee + somme(ponctuelsDuMois(etat, mois), p => p.montant));

/**
 * Simule mois par mois. `rendement` (% par an, frais déduits à part) ne touche que les placements ;
 * les livrets gardent leur taux actuel. Sans rendement, on obtient le plan de versements seul.
 */
export function simuler(etat, params, { jour, mois: nb, rendement = null, hausse = 0, frais = 0 }) {
  const depart = moisDe(jour);
  const s = { solde: {}, verse: {} };
  for (const t of Object.keys(TYPES)) { s.solde[t] = soldeDe(etat, t); s.verse[t] = versementsDe(etat, t); }
  const facteur = {};
  if (rendement !== null) for (const [t, d] of Object.entries(TYPES)) {
    const taux = d.groupe === 'livret' ? param(etat, params, d.taux) : rendement - frais;
    facteur[t] = Math.pow(1 + taux / 100, 1 / 12);
  }
  // Un LEP devenu inéligible rejoint la précaution.
  let transfertLep = 0;
  if (eligibleLep(etat, params) === false && s.solde.lep > 0) {
    transfertLep = arrondi(Math.min(s.solde.lep, param(etat, params, 'ldds_plafond') - s.solde.ldds));
    s.solde.lep = arrondi(s.solde.lep - transfertLep);
    s.solde.ldds = arrondi(s.solde.ldds + transfertLep);
  }
  const mois = [];
  for (let i = 0; i < nb; i++) {
    const m = moisPlus(depart, i);
    if (i > 0 && rendement !== null) for (const t in facteur) s.solde[t] = arrondi(s.solde[t] * facteur[t]);
    const base = etat.budget.epargneVisee * Math.pow(1 + hausse / 100, Math.floor(i / 12));
    const prevu = arrondi(base + somme(ponctuelsDuMois(etat, m), p => p.montant));
    const dejaVerse = i === 0 ? versementsDuMois(etat, m) : 0;
    const lignes = repartir(Math.max(0, arrondi(prevu - dejaVerse)), s, etat, params);
    mois.push({ mois: m, prevu, dejaVerse, lignes, transfertLep: i === 0 ? transfertLep : 0,
      precaution: s.solde.ldds, total: somme(Object.values(s.solde)) });
  }
  return mois;
}

export const datePrecaution = (etat, params, jour) =>
  simuler(etat, params, { jour, mois: 240 }).find(m => m.precaution >= etat.regles.precaution)?.mois ?? null;

// ---------- Projections ----------
export const SCENARIOS = [0, 3, 5, 7];
export function projeter(etat, params, jour, { annees, rendement, hausse = 0, inflation = 0, frais = 0 }) {
  const mois = simuler(etat, params, { jour, mois: annees * 12 + 1, rendement, hausse, frais });
  return mois.filter((_, i) => i % 12 === 0).map((m, an) => ({
    annee: Number(m.mois.slice(0, 4)), an, total: arrondi(m.total / Math.pow(1 + inflation / 100, an)) }));
}
/** Premier mois où le patrimoine atteint l'objectif, ou null au-delà de 60 ans. */
export function dateObjectif(etat, params, jour, objectif, { rendement, hausse = 0, inflation = 0, frais = 0 }) {
  const mois = simuler(etat, params, { jour, mois: 721, rendement, hausse, frais });
  return mois.find((m, i) => m.total / Math.pow(1 + inflation / 100, i / 12) >= objectif)?.mois ?? null;
}

// ---------- Conseiller ----------
const nomMois = m => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1)
  .toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
export const libelleMois = nomMois;

const REGLES = [
  function resteAVivre({ etat, jour, mois }) {
    const b = budgetDuMois(etat, jour);
    if (b.reste < 0) return { id: `reste-${mois}`, priorite: 1, titre: 'Budget du mois dépassé',
      texte: `Il manque ${euro(-b.reste)} pour tenir ton épargne prévue. Réduis les loisirs avant de toucher à la précaution.` };
    const attendu = b.budgetVariable * Number(jour.slice(8)) / joursDansMois(mois);
    if (b.budgetVariable > 0 && b.depenseVariable > attendu + b.budgetVariable * 0.1)
      return { id: `rythme-${mois}`, priorite: 2, titre: 'Tu dépenses plus vite que prévu',
        texte: `${euro(b.depenseVariable)} dépensés, contre ${euro(attendu)} attendus à cette date. Il reste ${euro(b.parJour)} par jour.` };
  },
  function epargneEnRetard({ etat, mois }) {
    const m1 = moisPlus(mois, -1), m2 = moisPlus(mois, -2);
    const manque = m => etat.prevus[m] == null ? 0 : arrondi(etat.prevus[m] - versementsDuMois(etat, m));
    if (manque(m1) > 0 && manque(m2) > 0) return { id: `retard-${mois}`, priorite: 1, titre: 'Épargne sous le plan depuis 2 mois',
      texte: `Il manque ${euro(manque(m1) + manque(m2))} sur les deux derniers mois. Revois l'épargne visée ou les loisirs.` };
  },
  function lepIneligible({ etat, params }) {
    const solde = soldeDe(etat, 'lep');
    if (solde <= 0 || eligibleLep(etat, params) !== false) return;
    const montant = arrondi(Math.min(solde, param(etat, params, 'ldds_plafond') - soldeDe(etat, 'ldds')));
    if (montant <= 0) return;
    return { id: 'lep-transfert', priorite: 2, titre: `Transfère ${euroCourt(montant)} du LEP vers le LDDS`,
      texte: `Revenu fiscal de référence de ${euroRond(etat.profil.rfr)}, au-dessus du plafond de ${euroRond(plafondRfrLep(etat, params))} pour ${etat.profil.parts} part${etat.profil.parts > 1 ? 's' : ''}. N'y verse plus rien.`,
      montant, action: { type: 'transfert', de: 'lep', vers: 'ldds' } };
  },
  function versements({ etat, params, jour, mois }) {
    const m = simuler(etat, params, { jour, mois: 1 })[0];
    const cible = etat.regles.precaution;
    const primes = ponctuelsDuMois(etat, mois);
    const dontPrimes = primes.length ? ` Comprend : ${primes.map(p => `${p.libelle} (${euroCourt(p.montant)})`).join(', ')}.` : '';
    return m.lignes.map((l, i) => {
      const nom = TYPES[l.type].nom;
      let texte;
      if (l.motif === 'précaution') {
        const manque = arrondi(cible - soldeDe(etat, 'ldds'));
        if (etat.regles.precautionAtteinte) {
          const duree = etat.budget.epargneVisee > 0 ? Math.ceil(manque / etat.budget.epargneVisee) : Infinity;
          texte = `Ta précaution a été entamée : il manque ${euroCourt(manque)}. Suspends le PEA et reconstitue-la` +
            (duree <= 6 ? ` en ${Math.max(3, duree)} mois au plus.` : ` ; pour y arriver en 6 mois, il faudrait ${euro(manque / 6)} par mois.`);
        } else texte = `Précaution : ${euroCourt(soldeDe(etat, 'ldds'))} sur ${euroCourt(cible)}. Tant qu'elle n'est pas complète, toute l'épargne va ici.`;
      } else if (l.motif === 'lancer les 8 ans') texte = 'Ta précaution est complète. Ouvrir un contrat à frais bas maintenant fait démarrer le délai fiscal de 8 ans.';
      else if (l.motif === 'projets') texte = `Pour tes projets et vacances, objectif ${euroCourt(etat.regles.projets)}.`;
      else if (l.type === 'pea') texte = 'Ta précaution est complète : place au long terme, sur un ETF MSCI World éligible au PEA à frais bas. Sa valeur peut baisser fortement, rien n\'est garanti.';
      else texte = 'Le plafond de versements du PEA est atteint : l\'assurance-vie prend le relais. Le capital en unités de compte n\'est pas garanti.';
      return { id: `versement-${mois}-${l.type}-${l.motif}`, priorite: 2, titre: `Vire ${euroCourt(l.montant)} sur ${l.type === 'av' ? 'une assurance-vie' : `le ${nom}`}`,
        texte: texte + (i === 0 ? dontPrimes : ''), montant: l.montant, action: { type: 'versement', vers: l.type } };
    });
  },
  function plafondPea({ etat, params }) {
    const p = param(etat, params, 'pea_plafond'), v = versementsDe(etat, 'pea');
    if (v >= p * 0.9 && v < p) return { id: 'pea-plafond', priorite: 3, titre: 'Ton PEA approche de son plafond',
      texte: `${euroRond(v)} versés sur ${euroRond(p)}. Prépare le relais sur l'assurance-vie.` };
  },
  function balayageLoisirs({ etat, params, jour, mois }) {
    const b = budgetDuMois(etat, jour);
    if (b.joursRestants > 3 || b.nbSaisies === 0) return;
    const loisirs = somme(b.categories.filter(c => c.type === 'loisirs'), c => Math.max(0, c.reste));
    const montant = Math.floor(Math.min(loisirs, b.reste));
    if (montant < 5) return;
    // Le surplus suit les mêmes priorités, une fois le versement du mois pris en compte.
    const plus = simuler({ ...etat, budget: { ...etat.budget, epargneVisee: etat.budget.epargneVisee + montant } }, params, { jour, mois: 1 })[0];
    const vers = plus.lignes.at(-1)?.type;
    if (!vers) return;
    return { id: `balayage-${mois}`, priorite: 3, titre: `Balaie ${euroCourt(montant)} de loisirs vers l'épargne`,
      texte: `Le mois se termine et cette somme n'est pas dépensée. Destination : ${TYPES[vers].nom}.`, montant,
      action: { type: 'balayage', vers } };
  },
  function per({ etat, params, jour }) {
    const annee = jour.slice(0, 4), novembre = jour.slice(5, 7) === '11';
    const { revenuImposable: rev, parts } = etat.profil;
    if (rev == null) return { id: `per-info-${annee}`, priorite: novembre ? 2 : 4, titre: 'Ajoute le revenu net imposable de ton foyer',
      texte: 'Il figure sur l\'avis d\'impôt. Le revenu fiscal de référence ne suffit pas : il inclut les heures sup exonérées. Sans lui, impossible de dire si un PER a un intérêt.',
      action: { type: 'reglages' } };
    const bareme = baremeConfirme(params), exces = depassement11(rev, parts, bareme);
    if (exces > 0) {
      const montant = Math.min(exces, param(etat, params, 'per_plancher'));
      return { id: `per-${annee}`, priorite: novembre ? 2 : 4, titre: `PER : ${euroCourt(montant)} au plus à étudier`,
        texte: `${euroCourt(exces)} de revenus dépassent la tranche à 11 % (barème des revenus ${bareme.revenus}). Simule ton impôt sur impots.gouv.fr avant de décider : l'argent est bloqué jusqu'à la retraite, sauf exceptions.` };
    }
    if (novembre) return { id: `per-${annee}`, priorite: 3, titre: 'Simule ton impôt avant la fin de l\'année',
      texte: 'D\'après tes derniers chiffres, aucun revenu ne dépasse la tranche à 11 % : pas de PER à prévoir. Vérifie sur impots.gouv.fr si tes revenus ont changé.' };
  },
  function revisionTaux({ etat, params, jour }) {
    const annee = jour.slice(0, 4);
    const derniere = jour >= `${annee}-08-01` ? `${annee}-08-01` : jour >= `${annee}-02-01` ? `${annee}-02-01` : `${annee - 1}-08-01`;
    const connu = etat.parametres?.livretA_taux?.effet ?? params.valeurs.livretA_taux.effet;
    if (connu < derniere) return { id: `taux-${derniere}`, priorite: 3, titre: 'Vérifie les taux des livrets',
      texte: 'Les taux ont pu être révisés. Mets-les à jour dans les Réglages.', action: { type: 'reglages' } };
  },
  function prelevementSource({ jour }) {
    if (jour.slice(5, 7) === '09') return { id: `pas-${jour.slice(0, 4)}`, priorite: 3, titre: 'Nouveau taux de prélèvement à la source',
      texte: 'Le taux change en septembre : mets à jour ton net mensuel dans les Réglages.', action: { type: 'reglages' } };
  },
  function datePea({ etat }) {
    const pea = comptesDe(etat, 'pea').find(c => !c.ouverture);
    if (pea) return { id: 'pea-date', priorite: 4, titre: 'Indique la date d\'ouverture de ton PEA',
      texte: 'Elle fixe l\'anniversaire des 5 ans, à partir duquel les gains ne supportent plus que les prélèvements sociaux. Un transfert vers un autre courtier la conserve.',
      action: { type: 'compte', id: pea.id } };
  },
];

/** Recommandations à afficher, les plus urgentes d'abord. */
export function conseiller(etat, params, jour) {
  const ctx = { etat, params, jour, mois: moisDe(jour) };
  return REGLES.flatMap(r => r(ctx) ?? [])
    .filter(r => {
      const s = etat.recos[r.id];
      if (!s) return true;
      if (s.statut === 'reporte') return jour >= s.jusqua;
      return !!r.montant && r.action; // un virement partiel laisse apparaître le solde à verser
    })
    .sort((a, b) => a.priorite - b.priorite);
}

/** Applique une recommandation et renvoie un nouvel état. */
export function appliquer(etat, reco, jour, montant, id = `m${Date.now()}`) {
  const e = structuredClone(etat);
  e.recos[reco.id] = { statut: 'fait', date: jour };
  const { type, de, vers } = reco.action ?? {};
  if (!montant || !vers) return e;
  const crediter = (t, m) => {
    let c = e.comptes.find(x => x.type === t);
    if (!c) { c = { id: `c-${t}-${id}`, type: t, nom: TYPES[t].nom, solde: 0, versements: 0, ouverture: jour }; e.comptes.push(c); }
    c.versements = arrondi((c.versements ?? c.solde) + m);
    c.solde = arrondi(c.solde + m);
  };
  if (type === 'transfert') {
    let reste = montant;
    for (const c of e.comptes.filter(x => x.type === de)) {
      const m = Math.min(reste, c.solde);
      c.solde = arrondi(c.solde - m); c.versements = arrondi(Math.max(0, (c.versements ?? 0) - m)); reste = arrondi(reste - m);
    }
    montant = arrondi(montant - reste);
  }
  crediter(vers, montant);
  // Le balayage consomme l'enveloppe loisirs, pour ne pas être proposé deux fois.
  if (type === 'balayage') {
    const loisirs = e.budget.categories.find(c => c.type === 'loisirs');
    e.depenses.push({ id: `d${id}`, date: jour, montant, categorie: loisirs.id, libelle: 'Balayage vers l\'épargne' });
  }
  e.mouvements.push({ id, date: jour, compte: vers, montant, nature: type });
  return majPrecaution(e);
}
export function majPrecaution(e) {
  if (e.regles.precaution > 0 && soldeDe(e, 'ldds') >= e.regles.precaution) e.regles.precautionAtteinte = true;
  return e;
}

export function echeances(etat, params, jour) {
  const an = Number(jour.slice(0, 4)), l = [];
  for (const a of [an, an + 1]) l.push(
    { date: `${a}-02-01`, titre: 'Révision des taux des livrets' }, { date: `${a}-08-01`, titre: 'Révision des taux des livrets' },
    { date: `${a}-09-01`, titre: 'Nouveau taux de prélèvement à la source' }, { date: `${a}-11-15`, titre: 'Simuler l\'impôt avant de décider du PER' });
  for (const c of etat.comptes) if (c.ouverture && TYPES[c.type].ansFiscaux)
    l.push({ date: anneesPlus(c.ouverture, TYPES[c.type].ansFiscaux), titre: `${c.nom} : ${TYPES[c.type].ansFiscaux} ans` });
  return l.filter(e => e.date >= jour).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Import CSV ----------
export function lireMontant(t) {
  const s = String(t ?? '').replace(/[\s\u00a0\u202f€"]/g, '').replace('−', '-');
  if (!s) return null;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : null;
}
export function lireDate(t) {
  const s = String(t ?? '').trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${deux(m[2])}-${deux(m[1])}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : null;
}
export function decouperCsv(texte, sep) {
  const lignes = []; let l = [], c = '', q = false;
  for (let i = 0; i < texte.length; i++) {
    const x = texte[i];
    if (q) { if (x === '"') { if (texte[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === sep) { l.push(c); c = ''; }
    else if (x === '\n') { l.push(c); lignes.push(l); l = []; c = ''; }
    else if (x !== '\r') c += x;
  }
  if (c || l.length) { l.push(c); lignes.push(l); }
  return lignes;
}
const MOTS = [
  ['nourriture', /carrefour|leclerc|lidl|aldi|auchan|intermarch|super u|monoprix|picard|boulang|biocoop/i],
  ['abonnements', /netflix|spotify|free|orange|sfr|bouygues|canal|disney|prime video|basic.?fit/i],
  ['loisirs', /restaurant|cinema|cinéma|fnac|decathlon|steam|bar |sncf|booking|airbnb/i],
  ['fixes', /pret|prêt|echeance|assurance|maif|macif|edf|engie|syndic|impot/i],
];
const sansAccent = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Renvoie les dépenses d'un relevé ; `doublon` signale celles déjà enregistrées. */
export function lireReleve(texte, etat) {
  texte = texte.replace(/^\ufeff/, '');
  const sep = [';', '\t', ','].sort((a, b) => texte.split(b).length - texte.split(a).length)[0];
  const lignes = decouperCsv(texte, sep);
  const iTete = lignes.findIndex(l => l.some(c => /^date/.test(sansAccent(c.trim()))) && l.some(c => /montant|debit|amount/.test(sansAccent(c))));
  if (iTete < 0) throw new Error('Colonnes « Date » et « Montant » ou « Débit » introuvables dans ce fichier.');
  const tete = lignes[iTete].map(c => sansAccent(c.trim()));
  const col = re => tete.findIndex(c => re.test(c));
  const cDate = col(/^date/), cLib = col(/libelle|description|intitule|label/), cDebit = col(/debit/), cMontant = col(/montant|amount/);
  const existantes = new Map();
  const cle = d => `${d.date}|${d.montant}|${d.libelle}`;
  for (const d of etat.depenses) existantes.set(cle(d), (existantes.get(cle(d)) || 0) + 1);
  const depenses = []; let ignorees = 0;
  for (const l of lignes.slice(iTete + 1)) {
    const date = lireDate(l[cDate]);
    let m = cDebit >= 0 ? lireMontant(l[cDebit]) : lireMontant(l[cMontant]);
    if (cDebit >= 0 && m !== null) m = -Math.abs(m);
    if (!date || m === null || m >= 0) { if (l.some(c => c.trim())) ignorees++; continue; }
    const libelle = (cLib >= 0 ? l[cLib] : '').replace(/\s+/g, ' ').trim() || 'Opération';
    const d = { date, montant: arrondi(-m), libelle, categorie: MOTS.find(([id, re]) => re.test(libelle) && etat.budget.categories.some(c => c.id === id))?.[0] ?? '' };
    const n = existantes.get(cle(d)) || 0;
    d.doublon = n > 0;
    if (n > 0) existantes.set(cle(d), n - 1);
    depenses.push(d);
  }
  return { depenses, ignorees };
}
