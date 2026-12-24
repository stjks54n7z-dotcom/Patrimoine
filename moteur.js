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

/**
 * Mois que l'épargne du jour concerne. Payé en fin de mois, l'argent reçu à partir du jour de paie sert au mois suivant.
 * Les dépenses, elles, restent toujours dans leur mois.
 */
export function moisEpargne(etat, jour) {
  const mois = moisDe(jour), { paieFin, jourPaie } = etat.revenus;
  return paieFin && Number(jour.slice(8)) >= Math.min(jourPaie || 25, joursDansMois(mois)) ? moisPlus(mois, 1) : mois;
}
const moisMvt = m => m.mois ?? moisDe(m.date);
/** Étiquette d'un versement qui compte pour un autre mois que celui de sa date. */
const etiquette = (etat, jour) => { const mois = moisEpargne(etat, jour); return mois === moisDe(jour) ? {} : { mois }; };

// ---------- État ----------
export function etatVide() {
  return {
    version: 1,
    profil: { parts: 1, rfr: null, revenuImposable: null },
    revenus: { netMensuel: 0, loyerNet: 0, tauxPas: 0, ponctuels: [], salaires: {}, paieFin: false, jourPaie: 25 },
    budget: { epargneVisee: 0, epargnesMois: {}, categories: [
      { id: 'fixes', nom: 'Charges fixes', montant: 0, type: 'fixe' },
      { id: 'abonnements', nom: 'Abonnements', montant: 0, type: 'fixe' },
      { id: 'nourriture', nom: 'Nourriture', montant: 0, type: 'variable' },
      { id: 'loisirs', nom: 'Loisirs', montant: 0, type: 'loisirs' },
    ] },
    comptes: [], depenses: [], mouvements: [], prevus: {}, recos: {}, parametres: {}, projets: [], historique: {},
    apparence: { couleur: 'vert', ordre: [], masques: [] },
    regles: { precaution: 8000, precautionAtteinte: false, amorceAV: 500, projets: 0, partRisque: 60 },
    projection: { hausse: 2, inflation: 2, frais: 0.2, annees: 30, reel: false, avecHausse: false },
  };
}

/** Valeur d'un paramètre : celle des Réglages si elle existe, sinon celle du fichier. */
export const param = (etat, params, cle) => etat.parametres?.[cle]?.valeur ?? params.valeurs[cle].valeur;

const comptesDe = (etat, type) => etat.comptes.filter(c => c.type === type);
export const soldeDe = (etat, type) => somme(comptesDe(etat, type), c => c.solde);
export const versementsDe = (etat, type) => somme(comptesDe(etat, type), c => c.versements ?? c.solde);

// ---------- Projets : cagnottes séparées ----------
// Un projet lié à un compte est une part de son solde ; sinon son argent est « à part » et s'ajoute au patrimoine.
const projetsDe = etat => etat.projets ?? [];
export const compteDuProjet = (etat, p) => etat.comptes.find(c => c.id === p.compte) ?? null;
/** Argent réservé aux projets sur les comptes d'un type donné. */
export const reserveDe = (etat, type) => somme(projetsDe(etat).filter(p => compteDuProjet(etat, p)?.type === type), p => p.solde);
/** Solde d'un type de compte, sans l'argent des projets. */
export const soldeLibre = (etat, type) => arrondi(Math.max(0, soldeDe(etat, type) - reserveDe(etat, type)));
export const totalProjets = etat => somme(projetsDe(etat), p => p.solde);
export const patrimoine = etat => arrondi(somme(etat.comptes, c => c.solde) + somme(projetsDe(etat).filter(p => !compteDuProjet(etat, p)), p => p.solde));

const ecartMois = (a, b) => { const n = m => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)); return n(b) - n(a); };
export const verseProjet = (etat, id, mois) =>
  somme(etat.mouvements.filter(m => m.nature === 'projet' && m.projet === id && moisMvt(m) === mois), m => m.montant);
/** Argent du projet au début d'un mois : sans les versements de ce mois ni ceux des suivants. */
const soldeDebut = (etat, p, mois) =>
  arrondi(p.solde - somme(etat.mouvements.filter(m => m.nature === 'projet' && m.projet === p.id && moisMvt(m) >= mois), m => m.montant));

/** Versement prévu un mois donné, selon l'argent déjà là au début de ce mois. */
function versementProjet(p, solde, mois) {
  const manque = p.cible == null ? Infinity : arrondi(Math.max(0, p.cible - solde));
  if (p.mensuel != null) return Math.min(p.mensuel, manque);
  if (p.cible == null || !p.echeance || p.echeance < mois) return 0;
  return Math.min(manque, Math.ceil(manque / Math.max(1, ecartMois(mois, p.echeance)) * 100 - 1e-6) / 100);
}
/** Pour chaque projet : versement prévu, déjà versé et reste à verser ce mois-ci. */
export function projetsDuMois(etat, mois) {
  return projetsDe(etat).map(p => {
    const verse = verseProjet(etat, p.id, mois);
    const prevu = versementProjet(p, soldeDebut(etat, p, mois), mois);
    return { projet: p, prevu, verse, aVerser: arrondi(Math.max(0, prevu - verse)) };
  });
}
/** Versements des projets sur les prochains mois ; le premier est ce qu'il reste à verser ce mois-ci. */
export function calendrierProjets(etat, jour, nb) {
  const depart = moisEpargne(etat, jour), premiers = projetsDuMois(etat, depart);
  const s = premiers.map(x => ({ ...x, solde: x.projet.solde }));
  return Array.from({ length: nb }, (_, i) => {
    const mois = moisPlus(depart, i);
    const lignes = s.map(x => {
      const montant = i === 0 ? x.aVerser : versementProjet(x.projet, x.solde, mois);
      x.solde = arrondi(x.solde + montant);
      return { id: x.projet.id, nom: x.projet.nom, montant, solde: x.solde };
    });
    return { mois, lignes };
  });
}
/** Mois où la cible est atteinte, le mois en cours si elle l'est déjà, ou null. */
export function dateProjet(etat, p, jour) {
  if (p.cible == null) return null;
  if (p.solde >= p.cible) return moisDe(jour);
  return calendrierProjets({ ...etat, projets: [p] }, jour, 600).find(m => m.lignes[0].solde >= p.cible)?.mois ?? null;
}
/** Montant à prévoir chaque mois pour être prêt au mois de l'échéance. */
export function mensuelConseille(etat, p, jour) {
  const mois = moisEpargne(etat, jour);
  if (p.cible == null || !p.echeance || p.echeance < mois) return null;
  return versementProjet({ ...p, mensuel: null }, soldeDebut(etat, p, mois), mois);
}
/** Type de placement adapté au délai du projet. */
export function supportProjet(etat, params, p, jour) {
  const ans = p.echeance ? ecartMois(moisDe(jour), p.echeance) / 12 : 0;
  if (ans > 8) return 'Projet à plus de 8 ans : une partie peut aller sur une assurance-vie ou un PEA. En bourse, la valeur peut baisser fortement, rien n\'est garanti.';
  if (ans > 3) return 'Projet à plus de 3 ans : un livret, ou un fonds en euros d\'assurance-vie si tes livrets sont pleins. Évite la bourse pour cette somme.';
  const libre = ['livretA', 'ldds'].find(t => soldeDe(etat, t) < param(etat, params, TYPES[t].plafond));
  return libre ? `${p.echeance ? 'Projet proche' : 'Projet sans date'} : garde l'argent disponible sur le ${TYPES[libre].nom}, pas en bourse.`
    : 'Projet proche et livrets pleins : garde l\'argent disponible, par exemple sur un fonds en euros, pas en bourse.';
}
/** Verse dans un projet, ou en retire si le montant est négatif. Le compte lié suit. */
export function mouvementProjet(etat, id, montant, jour, mvt = `m${Date.now()}`) {
  const e = structuredClone(etat), p = e.projets.find(x => x.id === id);
  if (montant < 0 && -montant > p.solde) throw new Error('Ce montant dépasse l\'argent du projet.');
  p.solde = arrondi(p.solde + montant);
  const c = compteDuProjet(e, p);
  if (c) {
    c.versements = arrondi(Math.max(0, (c.versements ?? c.solde) + montant));
    c.solde = arrondi(Math.max(0, c.solde + montant));
  }
  e.mouvements.push({ id: mvt, date: jour, compte: c?.type ?? null, projet: id, montant: Math.abs(montant), nature: montant < 0 ? 'retraitProjet' : 'projet', ...(montant > 0 && etiquette(etat, jour)) });
  return majPrecaution(e);
}

// ---------- Revenus et budget ----------
export const ponctuelsDuMois = (etat, mois) => etat.revenus.ponctuels.filter(p =>
  p.annuel ? p.mois.slice(5) === mois.slice(5) && p.mois <= mois : p.mois === mois);
/** Salaire saisi pour ce mois, sinon le net habituel ; plus le loyer. */
export const revenuCourant = (etat, mois) => arrondi((etat.revenus.salaires?.[mois] ?? etat.revenus.netMensuel) + (etat.revenus.loyerNet || 0));
/** Épargne visée pour ce mois : montant propre au mois s'il existe, sinon l'habituel. */
export const epargneDuMois = (etat, mois) => etat.budget.epargnesMois?.[mois] ?? etat.budget.epargneVisee;

/**
 * Reste à vivre : revenu du mois − épargne prévue − projets − charges fixes − dépenses saisies.
 * Les charges fixes comptent pour leur budget même non saisies, ou pour le réel s'il est plus élevé.
 * Les primes n'y entrent pas : elles suivent le plan d'épargne.
 * `passe` : mois terminé, seuls les versements réellement faits aux projets comptent.
 */
export function budgetDuMois(etat, jour, { passe = false } = {}) {
  const mois = moisDe(jour);
  const dep = etat.depenses.filter(d => moisDe(d.date) === mois);
  const categories = etat.budget.categories.map(c => {
    const depense = somme(dep.filter(d => d.categorie === c.id), d => d.montant);
    return { ...c, depense, reste: arrondi(c.montant - depense) };
  });
  const fixes = categories.filter(c => c.type === 'fixe');
  const variables = categories.filter(c => c.type !== 'fixe');
  const engage = somme(fixes, c => Math.max(c.montant, c.depense));
  const projets = somme(projetsDuMois(etat, mois), x => passe ? x.verse : Math.max(x.prevu, x.verse));
  const revenu = revenuCourant(etat, mois), epargne = epargneDuMois(etat, mois);
  const disponible = arrondi(revenu - epargne - projets - engage);
  const depenseVariable = somme(variables, c => c.depense);
  const joursRestants = joursDansMois(mois) - Number(jour.slice(8)) + 1;
  const reste = arrondi(disponible - depenseVariable);
  return {
    mois, categories, revenu, epargne, projets, engage, disponible, depenseVariable, reste, joursRestants,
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
const ORDRE_REPARTITION = ['precaution', 'amorceAV', 'projets', 'longTerme'];

/** `deja` : versements long terme déjà faits ce mois-ci, pour garder la bonne proportion sur le mois entier. */
function repartir(montant, s, etat, params, deja = { risque: 0, stable: 0 }) {
  const r = etat.regles;
  let reste = montant;
  const lignes = [];
  const verser = (type, motif, max, poche = type) => {
    const m = arrondi(Math.min(reste, Math.max(0, max)));
    if (m <= 0) return;
    lignes.push({ type, motif, montant: m });
    s.solde[poche] = arrondi((s.solde[poche] || 0) + m);
    s.verse[type] = arrondi((s.verse[type] || 0) + m);
    reste = arrondi(reste - m);
  };
  const libre = type => Math.max(0, s.solde[type] - s.reserve[type]);
  const place = type => param(etat, params, TYPES[type].plafond) - s.solde[type];
  const etapes = {
    precaution: () => verser('ldds', 'précaution', Math.min(r.precaution - libre('ldds'), place('ldds'))),
    amorceAV: () => verser('av', 'lancer les 8 ans', r.amorceAV - s.verse.av),
    projets: () => verser('livretA', 'projets', Math.min(r.projets - libre('livretA'), place('livretA'))),
    longTerme: () => {
      const total = reste + deja.risque + deja.stable;
      const risque = Math.min(reste, Math.max(0, Math.round(total * (r.partRisque ?? 100) / 100) - deja.risque));
      const stable = (r.partRisque ?? 100) >= 100 ? 0 : arrondi(reste - risque);
      verser('pea', 'long terme', Math.min(arrondi(reste - stable), param(etat, params, 'pea_plafond') - s.verse.pea));
      verser('av', 'long terme', arrondi(reste - stable)); // plafond du PEA atteint
      verser('av', 'part stable', Infinity, 'stable');
    },
  };
  for (const e of ORDRE_REPARTITION) { if (reste <= 0) break; etapes[e](); }
  return lignes;
}

export const versementsDuMois = (etat, mois) =>
  somme(etat.mouvements.filter(m => m.nature === 'versement' && moisMvt(m) === mois), m => m.montant);
/** Payé en fin de mois : une prime reçue avec la paie et pas encore placée passe au mois suivant. */
function primeReportee(etat, mois) {
  if (!etat.revenus.paieFin) return 0;
  const avant = moisPlus(mois, -1), primes = somme(ponctuelsDuMois(etat, avant), p => p.montant);
  return arrondi(Math.max(0, Math.min(primes, epargneDuMois(etat, avant) + primes - versementsDuMois(etat, avant))));
}
/** Primes à placer avec l'épargne du mois. */
export function primesDuMois(etat, mois) {
  const report = primeReportee(etat, mois);
  return [...ponctuelsDuMois(etat, mois), ...(report ? [{ libelle: `Prime de ${nomMois(moisPlus(mois, -1))}`, montant: report }] : [])];
}
export const prevuDuMois = (etat, mois) =>
  arrondi(epargneDuMois(etat, mois) + somme(primesDuMois(etat, mois), p => p.montant));

/**
 * Simule mois par mois. `rendement` (% par an, frais déduits à part) ne touche que les placements ;
 * les livrets gardent leur taux actuel. Sans rendement, on obtient le plan de versements seul.
 * L'argent des projets, destiné à être dépensé, est exclu de la précaution et du total.
 */
export function simuler(etat, params, { jour, mois: nb, rendement = null, hausse = 0, frais = 0 }) {
  const depart = moisEpargne(etat, jour);
  const s = { solde: {}, verse: {}, reserve: {} };
  for (const t of Object.keys(TYPES)) { s.solde[t] = soldeDe(etat, t); s.verse[t] = versementsDe(etat, t); s.reserve[t] = reserveDe(etat, t); }
  const reserve = somme(Object.values(s.reserve));
  const facteur = {};
  if (rendement !== null) for (const [t, d] of Object.entries(TYPES)) {
    const taux = d.groupe === 'livret' ? param(etat, params, d.taux) : rendement - frais;
    facteur[t] = Math.pow(1 + taux / 100, 1 / 12);
  }
  // Part stable (fonds en euros) : pas de taux connu, celui du Livret A sert de repère.
  s.solde.stable = 0;
  if (rendement !== null) facteur.stable = facteur.livretA;
  // Un LEP devenu inéligible rejoint la précaution.
  let transfertLep = 0;
  if (eligibleLep(etat, params) === false && s.solde.lep > 0) {
    transfertLep = arrondi(Math.min(s.solde.lep, param(etat, params, 'ldds_plafond') - s.solde.ldds));
    s.solde.lep = arrondi(s.solde.lep - transfertLep);
    s.solde.ldds = arrondi(s.solde.ldds + transfertLep);
  }
  const faits = etat.mouvements.filter(m => m.nature === 'versement' && moisMvt(m) === depart);
  const deja = { risque: somme(faits.filter(m => m.compte === 'pea' || m.motif === 'long terme'), m => m.montant), stable: somme(faits.filter(m => m.motif === 'part stable'), m => m.montant) };
  const mois = [];
  for (let i = 0; i < nb; i++) {
    const m = moisPlus(depart, i);
    if (i > 0 && rendement !== null) for (const t in facteur) s.solde[t] = arrondi(s.solde[t] * facteur[t]);
    const base = etat.budget.epargnesMois?.[m] ?? etat.budget.epargneVisee * Math.pow(1 + hausse / 100, Math.floor(i / 12));
    const prevu = arrondi(base + somme((i ? ponctuelsDuMois : primesDuMois)(etat, m), p => p.montant));
    const dejaVerse = i === 0 ? versementsDuMois(etat, m) : 0;
    const lignes = repartir(Math.max(0, arrondi(prevu - dejaVerse)), s, etat, params, i === 0 ? deja : undefined);
    mois.push({ mois: m, prevu, dejaVerse, lignes, transfertLep: i === 0 ? transfertLep : 0,
      precaution: arrondi(Math.max(0, s.solde.ldds - s.reserve.ldds)), total: arrondi(Math.max(0, somme(Object.values(s.solde)) - reserve)) });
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

// ---------- Répartition par niveau de risque ----------
export const NIVEAUX = {
  disponible: { nom: 'Sans risque', detail: 'livrets et projets, disponible à tout moment' },
  stable: { nom: 'Stable', detail: 'fonds en euros d\'assurance-vie, peu risqué' },
  risque: { nom: 'Risqué', detail: 'actions sur le PEA, à garder au moins 8 ans' },
};
const niveauDe = (type, motif) => TYPES[type].groupe === 'livret' ? 'disponible' : type === 'av' && motif !== 'long terme' ? 'stable' : 'risque';
/** Répartition de tout l'argent placé pour le mois, déjà versé ou non. Les pourcentages font toujours 100. */
export function repartitionRisque(etat, params, jour) {
  const mois = moisEpargne(etat, jour), t = { disponible: 0, stable: 0, risque: 0 };
  for (const l of simuler(etat, params, { jour, mois: 1 })[0].lignes) t[niveauDe(l.type, l.motif)] += l.montant;
  for (const m of etat.mouvements) if (m.nature === 'versement' && moisMvt(m) === mois) t[niveauDe(m.compte, m.motif)] += m.montant;
  for (const x of projetsDuMois(etat, mois)) t.disponible += Math.max(x.prevu, x.verse);
  const total = arrondi(t.disponible + t.stable + t.risque);
  if (total <= 0) return [];
  const l = Object.entries(t).map(([niveau, m]) => ({ niveau, montant: arrondi(m), pct: Math.floor(m / total * 100), r: m / total * 100 % 1 }));
  const manque = 100 - l.reduce((s, x) => s + x.pct, 0);
  [...l].sort((a, b) => b.r - a.r).slice(0, manque).forEach(x => { x.pct++; });
  return l.map(({ r, ...x }) => x);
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
  function salaire({ etat, moisE: mois }) {
    const s = etat.revenus.salaires ?? {}, habituel = etat.revenus.netMensuel;
    if (s[mois] == null) {
      if (Object.keys(s).length || etat.revenus.paieFin) return { id: `salaire-${mois}`, priorite: 3, titre: etat.revenus.paieFin ? `Note ta paie de fin ${nomMois(moisPlus(mois, -1))}` : `Saisis ton salaire de ${nomMois(mois)}`,
        texte: `${etat.revenus.paieFin ? `Elle finance ${nomMois(mois)}. ` : ''}En attendant, le calcul utilise ton net habituel de ${euroCourt(habituel)}.`, action: { type: 'salaire', mois } };
      return;
    }
    const ecart = arrondi(s[mois] - habituel);
    if (habituel <= 0 || Math.abs(ecart) < 20 || etat.budget.epargnesMois?.[mois] != null) return;
    const base = etat.budget.epargneVisee, montant = arrondi(Math.max(0, base + ecart));
    if (montant === base) return;
    return { id: `ecart-${mois}`, priorite: 2, montant, action: { type: 'epargneMois', mois },
      titre: ecart > 0 ? `Salaire plus élevé : épargne ${euroCourt(ecart)} de plus` : `Salaire plus bas : épargne ${euroCourt(montant)} ce mois-ci`,
      texte: `Ton salaire a ${ecart > 0 ? 'augmenté' : 'baissé'} de ${euroCourt(Math.abs(ecart))} par rapport à d'habitude. ${ecart > 0
        ? `En passant l'épargne du mois de ${euroCourt(base)} à ${euroCourt(montant)}, ton reste à vivre ne change pas.`
        : `Passer l'épargne du mois de ${euroCourt(base)} à ${euroCourt(montant)} ${base + ecart >= 0 ? 'garde ton reste à vivre habituel' : 'limite la baisse de ton reste à vivre'}.`} Tu peux choisir un autre montant.` };
  },
  function projets({ etat, params, jour, mois: courant, moisE: mois }) {
    const complete = soldeLibre(etat, 'ldds') >= etat.regles.precaution;
    return projetsDuMois(etat, mois).flatMap(({ projet: p, aVerser }) => {
      if (p.cible != null && p.solde >= p.cible) return p.cible > 0 ? { id: `projet-atteint-${p.id}`, priorite: 4, titre: `${p.nom} : objectif atteint`,
        texte: `${euroCourt(p.solde)} de côté. Tu peux garder cet argent pour le projet et répartir tes prochains versements ailleurs.` } : [];
      const l = [];
      if (p.echeance && p.echeance < courant && p.cible != null) l.push({ id: `projet-date-${p.id}-${p.echeance}`, priorite: 3, titre: `${p.nom} : la date est passée`,
        texte: `Il manque ${euroCourt(p.cible - p.solde)}. Choisis une nouvelle date ou un autre montant.`, action: { type: 'modifierProjet', projet: p.id } });
      const conseil = mensuelConseille(etat, p, jour);
      if (p.mensuel != null && conseil > p.mensuel) l.push({ id: `projet-rythme-${mois}-${p.id}`, priorite: 3, titre: `${p.nom} : versement trop faible`,
        texte: `Pour être prêt en ${nomMois(p.echeance)}, il faudrait ${euroCourt(conseil)} par mois au lieu de ${euroCourt(p.mensuel)}. Sinon, repousse la date ou baisse l'objectif.`, action: { type: 'modifierProjet', projet: p.id } });
      if (aVerser > 0) l.push({ id: `projet-${mois}-${p.id}`, priorite: 3, titre: `Mets ${euroCourt(aVerser)} de côté pour ${p.nom}`, montant: aVerser,
        texte: supportProjet(etat, params, p, jour) + (complete ? '' : ' Ta précaution n\'est pas encore complète : elle reste prioritaire si le mois est serré.'), action: { type: 'projet', projet: p.id } });
      return l;
    });
  },
  function reserveTropGrande({ etat }) {
    return etat.comptes.flatMap(c => {
      const reserve = somme(projetsDe(etat).filter(p => p.compte === c.id), p => p.solde);
      return reserve > c.solde ? { id: `reserve-${c.id}-${reserve}-${c.solde}`, priorite: 2, titre: `${c.nom} : moins d'argent que prévu pour tes projets`,
        texte: `Tes projets y réservent ${euroCourt(reserve)}, mais le solde est de ${euroCourt(c.solde)}. Mets à jour le compte ou les projets.`, action: { type: 'compte', id: c.id } } : [];
    });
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
  function versements({ etat, params, jour, moisE: mois }) {
    const m = simuler(etat, params, { jour, mois: 1 })[0];
    const cible = etat.regles.precaution;
    const primes = primesDuMois(etat, mois);
    const dontPrimes = primes.length ? ` Comprend : ${primes.map(p => `${p.libelle} (${euroCourt(p.montant)})`).join(', ')}.` : '';
    return m.lignes.map((l, i) => {
      const nom = TYPES[l.type].nom;
      let texte;
      if (l.motif === 'précaution') {
        const manque = arrondi(cible - soldeLibre(etat, 'ldds'));
        if (etat.regles.precautionAtteinte) {
          const duree = etat.budget.epargneVisee > 0 ? Math.ceil(manque / etat.budget.epargneVisee) : Infinity;
          texte = `Ta précaution a été entamée : il manque ${euroCourt(manque)}. Suspends le PEA et reconstitue-la` +
            (duree <= 6 ? ` en ${Math.max(3, duree)} mois au plus.` : ` ; pour y arriver en 6 mois, il faudrait ${euro(manque / 6)} par mois.`);
        } else texte = `Précaution : ${euroCourt(soldeLibre(etat, 'ldds'))} sur ${euroCourt(cible)}. Tant qu'elle n'est pas complète, toute l'épargne va ici.`;
      } else if (l.motif === 'lancer les 8 ans') texte = 'Ta précaution est complète. Ouvrir un contrat à frais bas maintenant fait démarrer le délai fiscal de 8 ans.';
      else if (l.motif === 'projets') texte = `Pour tes projets et vacances, objectif ${euroCourt(etat.regles.projets)}.`;
      else if (l.type === 'pea') texte = 'C\'est ta part risquée, pour le long terme : des actions très diversifiées, sur le PEA. Sa valeur peut baisser fortement, rien n\'est garanti.';
      else if (l.motif === 'part stable') texte = 'C\'est ta part stable : choisis le fonds en euros du contrat, peu risqué. Son rendement change chaque année et n\'est pas garanti.';
      else texte = 'Le plafond de versements du PEA est atteint : l\'assurance-vie prend le relais. Le capital en unités de compte n\'est pas garanti.';
      return { id: `versement-${mois}-${l.type}-${l.motif}`, priorite: 2, titre: `Vire ${euroCourt(l.montant)} sur ${l.type === 'av' ? 'une assurance-vie' : `le ${nom}`}`,
        texte: texte + (i === 0 ? dontPrimes : ''), montant: l.montant, action: { type: 'versement', vers: l.type, motif: l.motif } };
    });
  },
  function plafondPea({ etat, params }) {
    const p = param(etat, params, 'pea_plafond'), v = versementsDe(etat, 'pea');
    if (v >= p * 0.9 && v < p) return { id: 'pea-plafond', priorite: 3, titre: 'Ton PEA approche de son plafond',
      texte: `${euroRond(v)} versés sur ${euroRond(p)}. Prépare le relais sur l'assurance-vie.` };
  },
  function balayageLoisirs({ etat, params, jour, mois, moisE }) {
    const b = budgetDuMois(etat, jour);
    if (b.joursRestants > 3 || b.nbSaisies === 0) return;
    const loisirs = somme(b.categories.filter(c => c.type === 'loisirs'), c => Math.max(0, c.reste));
    const montant = Math.floor(Math.min(loisirs, b.reste));
    if (montant < 5) return;
    // Le surplus suit les mêmes priorités, une fois le versement du mois pris en compte.
    const plus = simuler({ ...etat, budget: { ...etat.budget, epargnesMois: { ...etat.budget.epargnesMois, [moisE]: epargneDuMois(etat, moisE) + montant } } }, params, { jour, mois: 1 })[0];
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
  const ctx = { etat, params, jour, mois: moisDe(jour), moisE: moisEpargne(etat, jour) };
  return REGLES.flatMap(r => r(ctx) ?? [])
    .filter(r => {
      const s = etat.recos[r.id];
      if (!s) return true;
      if (s.statut === 'reporte') return jour >= s.jusqua;
      return !!r.montant && r.action; // un virement partiel laisse apparaître le solde à verser
    })
    .sort((a, b) => a.priorite - b.priorite);
}

const BALAYAGE = 'Balayage vers l\'épargne';
/** Applique une recommandation et renvoie un nouvel état. */
export function appliquer(etat, reco, jour, montant, id = `m${Date.now()}`) {
  const e = structuredClone(etat);
  e.recos[reco.id] = { statut: 'fait', date: jour };
  const { type, de, vers } = reco.action ?? {};
  if (type === 'projet') return mouvementProjet(e, reco.action.projet, montant, jour, id);
  if (type === 'epargneMois') { e.budget.epargnesMois = { ...e.budget.epargnesMois, [reco.action.mois]: montant }; return e; }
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
    e.depenses.push({ id: `d${id}`, date: jour, montant, categorie: loisirs.id, libelle: BALAYAGE });
  }
  e.mouvements.push({ id, date: jour, compte: vers, montant, nature: type, ...(type === 'versement' && { motif: reco.action.motif, ...etiquette(etat, jour) }) });
  return majPrecaution(e);
}
export function majPrecaution(e) {
  if (e.regles.precaution > 0 && soldeLibre(e, 'ldds') >= e.regles.precaution) e.regles.precautionAtteinte = true;
  return e;
}

export function echeances(etat, params, jour) {
  const an = Number(jour.slice(0, 4)), l = [];
  for (const a of [an, an + 1]) l.push(
    { date: `${a}-02-01`, titre: 'Révision des taux des livrets' }, { date: `${a}-08-01`, titre: 'Révision des taux des livrets' },
    { date: `${a}-09-01`, titre: 'Nouveau taux de prélèvement à la source' }, { date: `${a}-11-15`, titre: 'Simuler l\'impôt avant de décider du PER' });
  for (const c of etat.comptes) if (c.ouverture && TYPES[c.type].ansFiscaux)
    l.push({ date: anneesPlus(c.ouverture, TYPES[c.type].ansFiscaux), titre: `${c.nom} : ${TYPES[c.type].ansFiscaux} ans` });
  for (const p of projetsDe(etat)) if (p.echeance) l.push({ date: `${p.echeance}-01`, titre: `Projet : ${p.nom}` });
  return l.filter(e => e.date >= jour).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Repères du mois et suivi ----------
/** Informations utiles pour placer l'argent, selon la date. */
export function reperesDuMois(jour) {
  const l = [Number(jour.slice(8)) <= 15
    ? 'Sur les livrets, les intérêts se comptent par quinzaine : verse au plus tard le 15 pour qu\'ils courent dès le 16.'
    : 'Sur les livrets, les intérêts se comptent par quinzaine : verse avant la fin du mois pour qu\'ils courent dès le 1er.'];
  const parMois = {
    '01': 'Les intérêts de l\'année passée ont été ajoutés à tes livrets : mets à jour tes soldes.',
    '02': 'Le taux des livrets peut changer au 1er février : vérifie-le dans les Réglages.',
    '04': 'La déclaration de revenus ouvre en général ce mois-ci : garde un œil sur ton revenu net imposable.',
    '05': 'Déclaration de revenus : note ton revenu net imposable dans les Réglages, il sert aux conseils sur le PER.',
    '07': 'Avant les vacances, retire du projet concerné plutôt que de la précaution.',
    '08': 'Le taux des livrets peut changer au 1er août : vérifie-le dans les Réglages.',
    '09': 'Ton avis d\'impôt est disponible : mets à jour ton revenu fiscal de référence, il décide du droit au LEP.',
    '10': 'Si tu es propriétaire, la taxe foncière tombe en général ce mois-ci : prévois-la avant d\'épargner plus.',
    '11': 'C\'est le moment de simuler ton impôt avant de décider d\'un versement sur un PER.',
    '12': 'Un versement sur un PER doit être fait avant le 31 décembre pour compter cette année.',
  };
  const m = parMois[jour.slice(5, 7)];
  return m ? [...l, m] : l;
}
const GROUPES_TYPE = { fixe: 'Charges fixes', variable: 'Vie quotidienne', loisirs: 'Loisirs' };
export const groupeDe = c => c.groupe || GROUPES_TYPE[c.type];
/**
 * D'où vient l'argent d'un mois et où il va. `reel` : dépenses et versements notés ; sinon, le budget et le plan.
 * Dans les deux cas : sources + manque = groupes + disponible.
 */
export function fluxDuMois(etat, params, jour, mois, reel = false) {
  const actif = moisEpargne(etat, jour), i = ecartMois(actif, mois), positifs = l => l.filter(x => x.montant > 0);
  const primes = (i === 0 ? primesDuMois : ponctuelsDuMois)(etat, mois).map(p => ({ nom: p.libelle, montant: p.montant }));
  // Une prime reportée au mois suivant ne compte pas deux fois.
  let report = i === -1 ? primeReportee(etat, actif) : 0;
  for (const p of primes) { const m = Math.min(p.montant, report); p.montant = arrondi(p.montant - m); report = arrondi(report - m); }
  const loyer = etat.revenus.loyerNet || 0;
  const sources = positifs([{ nom: 'Salaire', montant: arrondi(revenuCourant(etat, mois) - loyer) }, { nom: 'Loyer reçu', montant: loyer }, ...primes]);

  const groupes = new Map();
  const ajouter = (cle, nom, item, montant) => {
    if (!(montant > 0)) return;
    if (!groupes.has(cle)) groupes.set(cle, { cle, nom, items: new Map() });
    const g = groupes.get(cle).items; g.set(item, arrondi((g.get(item) || 0) + montant));
  };
  const nomCompte = type => TYPES[type]?.nom ?? 'Autre';
  for (const m of etat.mouvements) if (['versement', 'balayage'].includes(m.nature) && moisMvt(m) === mois) ajouter('epargne', 'Épargne', nomCompte(m.compte), m.montant);
  if (!reel && i >= 0) for (const l of simuler(etat, params, { jour, mois: i + 1 })[i].lignes) ajouter('epargne', 'Épargne', nomCompte(l.type), l.montant);
  if (!reel && i < 0) ajouter('epargne', 'Épargne', 'Pas encore versée', arrondi(epargneDuMois(etat, mois) + somme(primes, p => p.montant) - versementsDuMois(etat, mois)));
  for (const p of projetsDe(etat)) ajouter('projets', 'Projets', p.nom, verseProjet(etat, p.id, mois));
  if (!reel) {
    const prevus = i > 0 ? calendrierProjets(etat, jour, i + 1)[i].lignes : projetsDuMois(etat, mois).map(x => ({ nom: x.projet.nom, montant: x.aVerser }));
    for (const l of prevus) ajouter('projets', 'Projets', l.nom, l.montant);
  }
  const dep = etat.depenses.filter(d => moisDe(d.date) === mois && d.libelle !== BALAYAGE);
  for (const c of etat.budget.categories) {
    const depense = somme(dep.filter(d => d.categorie === c.id), d => d.montant), nom = groupeDe(c);
    ajouter(`g:${nom}`, nom, c.nom, !reel ? c.montant : c.type === 'fixe' ? Math.max(c.montant, depense) : depense);
  }
  const l = [...groupes.values()].map(g => { const items = [...g.items].map(([nom, montant]) => ({ nom, montant })); return { cle: g.cle, nom: g.nom, items, montant: somme(items, x => x.montant) }; });
  const total = somme(sources, x => x.montant), sorties = somme(l, g => g.montant);
  const cote = somme(l.filter(g => ['epargne', 'projets'].includes(g.cle)), g => g.montant);
  return { sources, groupes: l, total, cote, depenses: arrondi(sorties - cote), disponible: arrondi(Math.max(0, total - sorties)), manque: arrondi(Math.max(0, sorties - total)) };
}
/** Photo du mois, enregistrée à chaque changement pour tracer l'évolution. */
export const photo = (etat, mois) => ({ revenu: revenuCourant(etat, mois), total: patrimoine(etat), projets: totalProjets(etat) });
/** Revenus, dépenses saisies et versements des `nb` derniers mois. */
export function suivi(etat, jour, nb) {
  const fin = moisDe(jour);
  return Array.from({ length: nb }, (_, i) => {
    const mois = moisPlus(fin, i - nb + 1);
    return { mois,
      revenu: etat.revenus.salaires?.[mois] != null || mois === fin ? revenuCourant(etat, mois) : etat.historique?.[mois]?.revenu ?? 0,
      depenses: somme(etat.depenses.filter(d => moisDe(d.date) === mois && d.libelle !== BALAYAGE), d => d.montant),
      epargne: somme(etat.mouvements.filter(m => ['versement', 'balayage', 'projet'].includes(m.nature) && moisMvt(m) === mois), m => m.montant) };
  });
}
/** Patrimoine de chaque mois depuis la première photo ; un mois sans photo garde la valeur précédente. */
export function evolution(etat, jour, nb) {
  const fin = moisDe(jour), connus = Object.keys(etat.historique ?? {}).filter(m => m <= fin).sort();
  if (!connus.length) return [];
  const l = []; let v;
  for (let m = connus[0]; m <= fin; m = moisPlus(m, 1)) { v = etat.historique[m] ?? v; l.push({ mois: m, total: v.total, projets: v.projets }); }
  return l.slice(-nb);
}
/** Où est l'argent : comptes (hors projets) puis projets, du plus gros au plus petit. */
export function repartitionPatrimoine(etat) {
  const l = etat.comptes.map(c => ({ nom: c.nom, groupe: TYPES[c.type].groupe,
    montant: arrondi(Math.max(0, c.solde - somme(projetsDe(etat).filter(p => p.compte === c.id), p => p.solde))) }));
  for (const p of projetsDe(etat)) l.push({ nom: p.nom, groupe: 'projet', montant: p.solde });
  return l.filter(x => x.montant > 0).sort((a, b) => b.montant - a.montant);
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
