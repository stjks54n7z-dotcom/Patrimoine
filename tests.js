// Tests du moteur. Personnage fictif : aucun chiffre réel ici.
import * as M from './moteur.js';
const P = await (await fetch('./parametres.json')).json();

const resultats = [];
const test = (nom, f) => { try { f(); resultats.push({ nom, ok: true }); } catch (e) { resultats.push({ nom, ok: false, erreur: e.message }); } };
const egal = (a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`obtenu ${x}, attendu ${y}`); };
const vrai = (v, msg) => { if (!v) throw new Error(msg || 'condition fausse'); };

function camille(modif = () => {}) {
  const e = M.etatVide();
  e.profil = { parts: 2, rfr: 60000, revenuImposable: 50000 };
  e.revenus.netMensuel = 2500;
  e.budget.epargneVisee = 700;
  e.regles.partRisque = 100;
  for (const c of e.budget.categories) c.montant = { fixes: 1000, abonnements: 50, nourriture: 250, loisirs: 400 }[c.id];
  e.comptes = [
    { id: 'l', type: 'ldds', nom: 'LDDS', solde: 0, versements: 0 },
    { id: 'p', type: 'pea', nom: 'PEA', solde: 100, versements: 100, ouverture: '2024-02-29' },
  ];
  modif(e);
  return e;
}
const JOUR = '2027-03-10';
const ids = (e, j = JOUR) => M.conseiller(e, P, j).map(r => r.id);
const trouve = (e, debut, j = JOUR) => M.conseiller(e, P, j).find(r => r.id.startsWith(debut));
const pleine = e => { e.comptes[0].solde = e.comptes[0].versements = 8000; };
const avecAv = e => e.comptes.push({ id: 'a', type: 'av', nom: 'AV', solde: 500, versements: 500, ouverture: '2026-01-01' });

// Dates
test('mois suivant au passage d\'année', () => egal([M.moisPlus('2026-12', 1), M.moisPlus('2027-01', -1)], ['2027-01', '2026-12']));
test('5 ans après un 29 février', () => egal(M.anneesPlus('2024-02-29', 5), '2029-02-28'));

// Impôt
const b25 = P.baremes.find(b => b.revenus === 2025);
test('impôt nul sous le premier seuil', () => egal(M.impotBrut(11600, 1, b25), 0));
test('impôt à la limite de la tranche à 11 %', () => egal(M.impotBrut(29579, 1, b25), 1977.69));
test('impôt dans la tranche à 30 %', () => egal(M.impotBrut(40000, 1, b25), 5103.99));
test('quotient familial', () => egal(M.impotBrut(59158, 2, b25), 3955.38));
test('tranche marginale de part et d\'autre du seuil', () => egal([M.trancheMarginale(59158, 2, b25), M.trancheMarginale(59160, 2, b25)], [11, 30]));
test('le barème en projet n\'est pas utilisé', () => egal(M.baremeConfirme(P).revenus, 2025));

// Budget
test('reste à vivre de départ', () => egal(M.budgetDuMois(camille(), JOUR).reste, 750));
test('les charges fixes saisies ne comptent pas deux fois', () => {
  const e = camille(e => e.depenses.push({ date: '2027-03-02', montant: 900, categorie: 'fixes' }));
  egal(M.budgetDuMois(e, JOUR).reste, 750);
});
test('un dépassement de charges fixes réduit le reste', () => {
  const e = camille(e => e.depenses.push({ date: '2027-03-02', montant: 1100, categorie: 'fixes' }));
  egal(M.budgetDuMois(e, JOUR).reste, 650);
});
test('les dépenses d\'un autre mois sont ignorées', () => {
  const e = camille(e => e.depenses.push({ date: '2027-02-28', montant: 100, categorie: 'loisirs' }));
  egal(M.budgetDuMois(e, JOUR).reste, 750);
});
test('la prime n\'entre pas dans le reste à vivre', () => {
  const e = camille(e => e.revenus.ponctuels.push({ libelle: 'Prime', mois: '2027-03', montant: 3000 }));
  egal(M.budgetDuMois(e, JOUR).reste, 750);
});

// Plan
test('règle 1 : tout va au LDDS avant la précaution', () => egal(M.simuler(camille(), P, { jour: JOUR, mois: 1 })[0].lignes, [{ type: 'ldds', motif: 'précaution', montant: 700 }]));
test('date de la précaution', () => egal(M.datePrecaution(camille(), P, JOUR), '2028-02'));
test('règles 3 et 4 : bascule assurance-vie puis PEA', () => {
  const m = M.simuler(camille(e => { e.comptes[0].solde = 7900; }), P, { jour: JOUR, mois: 1 })[0];
  egal(m.lignes.map(l => [l.type, l.montant]), [['ldds', 100], ['av', 500], ['pea', 100]]);
});
test('règle 7 : une prime suit les priorités, projets compris', () => {
  const e = camille(e => { pleine(e); avecAv(e); e.regles.projets = 1000; e.revenus.ponctuels.push({ libelle: 'Prime', mois: '2027-03', montant: 3000 }); });
  egal(M.simuler(e, P, { jour: JOUR, mois: 1 })[0].lignes.map(l => [l.type, l.montant]), [['livretA', 1000], ['pea', 2700]]);
});
test('le 13e mois revient chaque année, la prime une fois', () => {
  const e = camille(e => e.revenus.ponctuels.push({ libelle: '13e', mois: '2026-12', montant: 1000, annuel: true }, { libelle: 'Prime', mois: '2027-02', montant: 3000 }));
  egal([M.prevuDuMois(e, '2027-12'), M.prevuDuMois(e, '2028-02'), M.prevuDuMois(e, '2025-12')], [1700, 700, 700]);
});
test('plafond du PEA sur les versements, pas sur le solde', () => {
  const e = camille(e => { pleine(e); avecAv(e); e.comptes[1].solde = 200000; e.comptes[1].versements = 149900; });
  egal(M.simuler(e, P, { jour: JOUR, mois: 1 })[0].lignes.map(l => [l.type, l.montant]), [['pea', 100], ['av', 600]]);
});
test('chaque mois, la répartition égale le montant prévu', () => {
  const e = camille(e => { e.regles.projets = 2000; });
  for (const m of M.simuler(e, P, { jour: JOUR, mois: 400 })) egal(M.arrondi(m.lignes.reduce((t, l) => t + l.montant, 0)), m.prevu);
});

// Conseiller
test('règle 5 : LEP inéligible, transfert proposé', () => egal(trouve(camille(e => e.comptes.push({ id: 'e', type: 'lep', solde: 300 })), 'lep-').montant, 300));
test('règle 5 : LEP éligible, rien à signaler', () => vrai(!trouve(camille(e => { e.profil.rfr = 30000; e.comptes.push({ id: 'e', type: 'lep', solde: 300 }); }), 'lep-')));
test('plafond du LEP pour 1 et 2 parts', () => egal([1, 2].map(parts => M.plafondRfrLep({ profil: { parts } }, P)), [23028, 35326]));
test('règle 6 : pas de PER sous la tranche à 30 %', () => vrai(!trouve(camille(), 'per-')));
test('règle 6 : PER limité au dépassement', () => egal(trouve(camille(e => { e.profil.revenuImposable = 60158; }), 'per-').titre.replace(/\s/g, ' '), 'PER : 1 000 € au plus à étudier'));
test('règle 6 : rappel en novembre même sous le seuil', () => vrai(trouve(camille(), 'per-', '2027-11-10')));
test('règle 6 : revenu imposable inconnu, aucun conseil chiffré', () => egal(trouve(camille(e => { e.profil.revenuImposable = null; }), 'per-').id, 'per-info-2027'));
test('règle 2 : précaution entamée, reconstitution sans PEA', () => {
  const e = camille(e => { e.comptes[0].solde = 5900; e.regles.precautionAtteinte = true; });
  const r = trouve(e, 'versement-');
  egal(r.action.vers, 'ldds'); vrai(/3 mois/.test(r.texte) && /Suspends le PEA/.test(r.texte), r.texte);
  vrai(!ids(e).some(i => i.includes('-pea-')));
});
test('règle 8 : budget dépassé, en tête de liste', () => egal(ids(camille(e => e.depenses.push({ date: '2027-03-05', montant: 800, categorie: 'loisirs' })))[0], 'reste-2027-03'));
test('règle 8 : dépenses trop rapides', () => vrai(trouve(camille(e => e.depenses.push({ date: '2027-03-05', montant: 400, categorie: 'loisirs' })), 'rythme-')));
test('règle 8 : deux mois de retard, pas un seul', () => {
  const e = camille(e => { e.prevus = { '2027-01': 700, '2027-02': 700 }; });
  vrai(trouve(e, 'retard-'));
  e.mouvements.push({ date: '2027-02-05', montant: 700, nature: 'versement' });
  vrai(!trouve(e, 'retard-'));
});
test('règle 9 : le conseil PEA prévient du risque', () => vrai(/rien n'est garanti/.test(trouve(camille(e => { pleine(e); avecAv(e); }), 'versement-').texte)));
test('balayage des loisirs en fin de mois seulement', () => {
  const e = camille(e => e.depenses.push({ date: '2027-03-05', montant: 100, categorie: 'loisirs' }));
  vrai(!trouve(e, 'balayage-')); egal(trouve(e, 'balayage-', '2027-03-30').montant, 300);
});
test('balayage : appliqué une seule fois', () => {
  const e = camille(e => e.depenses.push({ date: '2027-03-05', montant: 100, categorie: 'loisirs' }));
  const r = trouve(e, 'balayage-', '2027-03-30');
  const s = M.appliquer(e, r, '2027-03-30', 300, 'x');
  egal(M.soldeDe(s, 'ldds'), 300); vrai(!trouve(s, 'balayage-', '2027-03-30'));
  egal(trouve(s, 'versement-', '2027-03-30').montant, 700);
});
test('taux périmés signalés après la révision', () => { vrai(!trouve(camille(), 'taux-', '2027-01-31')); vrai(trouve(camille(), 'taux-', '2027-02-01')); });

// Actions
test('marquer comme fait : solde à jour et conseil retiré', () => {
  const e = camille(), r = trouve(e, 'versement-'), s = M.appliquer(e, r, JOUR, 700, 'x');
  egal([M.soldeDe(s, 'ldds'), M.soldeDe(e, 'ldds')], [700, 0]); vrai(!trouve(s, 'versement-'));
});
test('virement partiel : le solde reste proposé', () => {
  const e = camille(); egal(trouve(M.appliquer(e, trouve(e, 'versement-'), JOUR, 500, 'x'), 'versement-').montant, 200);
});
test('transfert du LEP : patrimoine inchangé', () => {
  const e = camille(e => e.comptes.push({ id: 'e', type: 'lep', solde: 300, versements: 300 }));
  const s = M.appliquer(e, trouve(e, 'lep-'), JOUR, 300, 'x');
  egal([M.patrimoine(s), M.soldeDe(s, 'lep'), M.soldeDe(s, 'ldds')], [M.patrimoine(e), 0, 300]);
  egal(M.versementsDuMois(s, '2027-03'), 0);
});
test('reporter masque jusqu\'à la date', () => {
  const e = camille(); const id = trouve(e, 'versement-').id; e.recos[id] = { statut: 'reporte', jusqua: '2027-03-17' };
  vrai(!ids(e).includes(id)); vrai(ids(e, '2027-03-17').includes(id));
});
test('assurance-vie créée au premier versement, avec sa date', () => {
  const e = camille(pleine); const s = M.appliquer(e, trouve(e, 'versement-'), JOUR, 500, 'x');
  egal(s.comptes.find(c => c.type === 'av').ouverture, JOUR);
});

// Projections
const proj = o => M.projeter(camille(), P, JOUR, { annees: 20, ...o }).at(-1).total;
test('les scénarios sont ordonnés', () => vrai(proj({ rendement: 0 }) < proj({ rendement: 3 }) && proj({ rendement: 3 }) < proj({ rendement: 7 })));
test('l\'inflation réduit, la hausse d\'épargne augmente', () => vrai(proj({ rendement: 5, inflation: 2 }) < proj({ rendement: 5 }) && proj({ rendement: 5, hausse: 2 }) > proj({ rendement: 5 })));
test('intérêts composés sur un an', () => {
  const e = camille(e => { e.budget.epargneVisee = 0; e.comptes = [{ id: 'p', type: 'pea', solde: 10000, versements: 10000 }]; });
  vrai(Math.abs(M.projeter(e, P, JOUR, { annees: 1, rendement: 5 }).at(-1).total - 10500) < 0.1);
});
test('date d\'un objectif', () => {
  const d = r => M.dateObjectif(camille(), P, JOUR, 100000, { rendement: r });
  vrai(d(7) < d(0)); egal(M.dateObjectif(camille(), P, JOUR, 1e9, { rendement: 7 }), null);
});

// CSV
test('montants français', () => egal(['1 234,56 €', '-12,50', '1.234,56', '12.5', '', 'abc'].map(M.lireMontant), [1234.56, -12.5, 1234.56, 12.5, null, null]));
test('relevé avec en-tête décalé, débit et guillemets', () => {
  const r = M.lireReleve('Compte;123\n\nDate;Libellé;Débit euros;Crédit euros;\n05/03/2027;"CARREFOUR\nLYON";45,20;;\n06/03/2027;SALAIRE;;2500,00;\n', camille());
  egal(r, { depenses: [{ date: '2027-03-05', montant: 45.2, libelle: 'CARREFOUR LYON', categorie: 'nourriture', doublon: false }], ignorees: 1 });
});
test('doublons repérés, deux achats identiques conservés', () => {
  const csv = 'Date,Description,Amount\n2027-03-05,CAFE,-2.50\n2027-03-05,CAFE,-2.50\n';
  const e = camille(e => e.depenses.push({ date: '2027-03-05', montant: 2.5, libelle: 'CAFE', categorie: 'loisirs' }));
  egal(M.lireReleve(csv, e).depenses.map(d => d.doublon), [true, false]);
});
test('fichier sans colonnes reconnues : erreur claire', () => {
  let m; try { M.lireReleve('a;b\n1;2', camille()); } catch (e) { m = e.message; } vrai(/introuvables/.test(m));
});

// Salaires du mois
test('le salaire saisi remplace le net habituel, ce mois seulement', () => {
  const e = camille(e => { e.revenus.salaires['2027-03'] = 2700; });
  egal([M.budgetDuMois(e, JOUR).reste, M.budgetDuMois(e, '2027-04-10').reste], [950, 750]);
});
test('salaire plus élevé : le surplus est proposé à l\'épargne, reste à vivre inchangé', () => {
  const e = camille(e => { e.revenus.salaires['2027-03'] = 2700; }), r = trouve(e, 'ecart-');
  egal(r.montant, 900);
  const s = M.appliquer(e, r, JOUR, 900, 'x');
  egal([M.budgetDuMois(s, JOUR).reste, trouve(s, 'versement-').montant, M.prevuDuMois(s, '2027-04')], [750, 900, 700]); vrai(!trouve(s, 'ecart-'));
});
test('salaire plus bas : épargne réduite, jamais négative', () => egal([2300, 1000].map(n => trouve(camille(e => { e.revenus.salaires['2027-03'] = n; }), 'ecart-').montant), [500, 0]));
test('rappel de saisie seulement si les salaires sont déjà utilisés', () => {
  vrai(!trouve(camille(), 'salaire-')); vrai(trouve(camille(e => { e.revenus.salaires['2027-02'] = 2500; }), 'salaire-'));
});

// Projets
const voyage = (o = {}) => e => e.projets.push({ id: 'v', nom: 'Voyage', cible: 1200, solde: 0, mensuel: null, echeance: '2027-07', compte: null, ...o });
test('versement calculé d\'après la date', () => egal(M.projetsDuMois(camille(voyage()), '2027-03')[0].prevu, 300));
test('le versement calculé atteint exactement la cible', () => {
  const e = camille(voyage({ cible: 1000, echeance: '2027-06' }));
  egal(M.calendrierProjets(e, JOUR, 4).map(m => m.lignes[0].montant), [333.34, 333.33, 333.33, 0]); egal(M.dateProjet(e, e.projets[0], JOUR), '2027-05');
});
test('un projet réduit le reste à vivre, une seule fois', () => {
  const e = camille(voyage()); egal(M.budgetDuMois(e, JOUR).reste, 450);
  const s = M.appliquer(e, trouve(e, 'projet-2027'), JOUR, 300, 'x');
  egal([M.budgetDuMois(s, JOUR).reste, s.projets[0].solde], [450, 300]); vrai(!trouve(s, 'projet-2027'));
});
test('versement partiel : le solde du projet reste proposé', () => {
  const e = camille(voyage()); egal(trouve(M.appliquer(e, trouve(e, 'projet-2027'), JOUR, 100, 'x'), 'projet-2027').montant, 200);
});
test('projet à part : compté dans le patrimoine, pas dans l\'épargne du plan', () => {
  const e = camille(voyage()), s = M.mouvementProjet(e, 'v', 300, JOUR, 'x');
  egal([M.patrimoine(s) - M.patrimoine(e), M.versementsDuMois(s, '2027-03'), trouve(s, 'versement-').montant], [300, 0, 700]);
});
test('projet sur le LDDS : pas compté deux fois, ni dans la précaution', () => {
  const e = camille(e => { voyage({ compte: 'l', solde: 500 })(e); e.comptes[0].solde = 8200; });
  egal([M.patrimoine(e), M.soldeLibre(e, 'ldds'), trouve(e, 'versement-').montant], [8300, 7700, 300]);
  const s = M.mouvementProjet(e, 'v', 200, JOUR, 'x'); egal([M.soldeDe(s, 'ldds'), M.soldeLibre(s, 'ldds')], [8400, 7700]);
});
test('dépenser un projet : le compte lié baisse, la précaution et le reste à vivre non', () => {
  const e = camille(e => { voyage({ compte: 'l', solde: 500 })(e); e.comptes[0].solde = 8500; }), s = M.mouvementProjet(e, 'v', -500, JOUR, 'x');
  egal([M.soldeDe(s, 'ldds'), M.soldeLibre(s, 'ldds'), M.budgetDuMois(s, JOUR, { passe: true }).reste], [8000, 8000, 750]);
  let ko = false; try { M.mouvementProjet(s, 'v', -1, JOUR); } catch { ko = true; } vrai(ko);
});
test('versement trop faible signalé, objectif atteint aussi', () => {
  vrai(trouve(camille(voyage({ mensuel: 100 })), 'projet-rythme-')); vrai(!trouve(camille(voyage({ mensuel: 300 })), 'projet-rythme-'));
  vrai(trouve(camille(voyage({ solde: 1200 })), 'projet-atteint-'));
});
test('compte lié supprimé : l\'argent du projet est à part', () => egal(M.patrimoine(camille(voyage({ compte: 'inconnu', solde: 50 }))), 150));
test('compte trop bas pour ses projets : signalé', () => vrai(trouve(camille(voyage({ compte: 'l', solde: 50 })), 'reserve-')));

// Payé en fin de mois
const finMois = (f = () => {}) => camille(e => { e.revenus.paieFin = true; f(e); });
const PAIE = '2027-03-26';
test('paie en fin de mois : bascule le jour de paie, même en février et en décembre', () => {
  const e = finMois(); egal(['2027-03-24', '2027-03-25', '2027-12-31'].map(j => M.moisEpargne(e, j)), ['2027-03', '2027-04', '2028-01']);
  e.revenus.jourPaie = 31; egal([M.moisEpargne(e, '2027-02-28'), M.moisEpargne(camille(), PAIE)], ['2027-03', '2027-03']);
});
test('virement fait le jour de paie : compté le mois suivant, pas redemandé le 1er', () => {
  const e = finMois(), s = M.appliquer(e, trouve(e, 'versement-', PAIE), PAIE, 700, 'x');
  egal([M.versementsDuMois(s, '2027-03'), M.versementsDuMois(s, '2027-04')], [0, 700]);
  vrai(!trouve(s, 'versement-', PAIE)); vrai(!trouve(s, 'versement-', '2027-04-02')); vrai(trouve(s, 'versement-', '2027-04-25'));
});
test('projet versé le jour de paie : le reste à vivre du mois en cours ne bouge pas', () => {
  const e = finMois(voyage()), avant = M.budgetDuMois(e, PAIE).reste;
  const m = M.appliquer(e, trouve(e, 'projet-2027', JOUR), JOUR, 300, 'a'), s = M.appliquer(m, trouve(m, 'projet-2027', PAIE), PAIE, 300, 'b');
  egal([avant, M.budgetDuMois(s, PAIE).reste, M.budgetDuMois(s, '2027-04-02').reste, s.projets[0].solde], [450, 450, 450, 600]);
  vrai(!trouve(s, 'projet-2027', '2027-04-02'));
});
test('prime reçue avec la paie : reportée une seule fois si elle n\'est pas placée', () => {
  const e = finMois(e => { e.revenus.ponctuels.push({ libelle: 'Prime', mois: '2027-03', montant: 1000 }); e.mouvements.push({ date: '2027-03-02', montant: 700, nature: 'versement' }); });
  egal([trouve(e, 'versement-', JOUR).montant, trouve(e, 'versement-', PAIE).montant], [1000, 1700]);
  egal(trouve(M.appliquer(e, trouve(e, 'versement-', JOUR), JOUR, 1000, 'x'), 'versement-', PAIE).montant, 700);
});
test('rappel de paie : pour le mois suivant, retiré une fois noté', () => {
  const e = finMois(); egal(trouve(e, 'salaire-', PAIE).action.mois, '2027-04');
  e.revenus.salaires['2027-04'] = 2600; vrai(!trouve(e, 'salaire-', PAIE)); egal(trouve(e, 'ecart-', PAIE).action.mois, '2027-04');
  egal(M.budgetDuMois(e, PAIE).revenu, 2500);
});

// Niveau de risque
const mixte = (part = 60, f = () => {}) => camille(e => { pleine(e); avecAv(e); e.regles.partRisque = part; f(e); });
const rep = (e, j = JOUR) => M.repartitionRisque(e, P, j).map(x => [x.montant, x.pct]);
test('part risquée et part stable', () => egal(M.simuler(mixte(), P, { jour: JOUR, mois: 1 })[0].lignes.map(l => [l.type, l.motif, l.montant]), [['pea', 'long terme', 420], ['av', 'part stable', 280]]));
test('aucun risque : rien sur le PEA', () => egal(rep(mixte(0)), [[0, 0], [700, 100], [0, 0]]));
test('la proportion tient quand un seul virement est fait, dans les deux sens', () => {
  const e = mixte(), l = M.conseiller(e, P, JOUR).filter(r => r.id.startsWith('versement-'));
  for (const [fait, reste] of [[0, 280], [1, 420]]) {
    const s = M.appliquer(e, l[fait], JOUR, l[fait].montant, 'x');
    egal(M.conseiller(s, P, JOUR).filter(r => r.id.startsWith('versement-')).map(r => r.montant), [reste]); egal(rep(s), [[0, 0], [280, 40], [420, 60]]);
  }
});
test('ouverture de l\'assurance-vie : n\'entame pas la proportion du reste', () => {
  const e = mixte(60, e => { e.comptes = e.comptes.filter(c => c.type !== 'av'); }), s = M.appliquer(e, trouve(e, 'versement-'), JOUR, 500, 'x');
  egal([rep(e), rep(s)], [[[0, 0], [580, 83], [120, 17]], [[0, 0], [580, 83], [120, 17]]]);
});
test('précaution incomplète : tout sans risque', () => egal(rep(camille(e => { e.regles.partRisque = 60; })), [[700, 100], [0, 0], [0, 0]]));
test('les projets comptent dans la part sans risque', () => egal(rep(mixte(60, voyage())), [[300, 30], [280, 28], [420, 42]]));
test('plafond du PEA atteint : la part risquée passe à l\'assurance-vie', () =>
  egal(rep(mixte(60, e => { e.comptes[1].versements = 149900; })), [[0, 0], [280, 40], [420, 60]]));
test('la part stable ne suit pas le rendement de la bourse', () => {
  const fin = (p, r) => M.projeter(mixte(p), P, JOUR, { annees: 20, rendement: r }).at(-1).total;
  vrai(fin(0, 7) < fin(60, 7) && fin(60, 7) < fin(100, 7)); vrai(fin(0, 0) > fin(100, 0));
});

// Flux du mois
const fl = (e, mois = '2027-03', reel = false, j = JOUR) => { const f = M.fluxDuMois(e, P, j, mois, reel); return { ...f, g: Object.fromEntries(f.groupes.map(g => [g.nom, g.montant])) }; };
const equilibre = f => egal(M.arrondi(f.total + f.manque), M.arrondi(f.cote + f.depenses + f.disponible));
test('flux prévu : budget, plan et projets', () => {
  const f = fl(camille(voyage())); equilibre(f);
  egal([f.total, f.g, f.disponible, f.manque], [2500, { 'Épargne': 700, 'Projets': 300, 'Charges fixes': 1050, 'Vie quotidienne': 250, 'Loisirs': 400 }, 0, 200]);
});
test('flux prévu : un versement fait ne change pas le total', () => {
  const e = camille(voyage()), s = M.appliquer(M.appliquer(e, trouve(e, 'versement-'), JOUR, 700, 'a'), trouve(e, 'projet-2027'), JOUR, 100, 'b'); egal(fl(s).g, fl(e).g);
});
test('flux réel : seulement ce qui est noté, charges fixes comprises', () => {
  const e = camille(e => { e.depenses.push({ date: '2027-03-05', montant: 60, categorie: 'nourriture' }); e.mouvements.push({ date: '2027-03-05', montant: 500, compte: 'ldds', nature: 'versement' }); }), f = fl(e, '2027-03', true);
  equilibre(f); egal([f.g, f.disponible], [{ 'Épargne': 500, 'Charges fixes': 1050, 'Vie quotidienne': 60 }, 890]);
});
test('flux : groupe personnalisé', () => egal(fl(camille(e => { e.budget.categories[0].groupe = 'Logement'; })).g.Logement, 1000));
test('flux : équilibré chaque mois, primes et paie de fin de mois comprises', () => {
  const e = finMois(e => { voyage()(e); pleine(e); e.regles.partRisque = 60; e.revenus.ponctuels.push({ libelle: '13e', mois: '2027-03', montant: 1000, annuel: true }); });
  for (const j of [JOUR, PAIE]) for (let i = -2; i <= 13; i++) for (const r of [true, false]) equilibre(fl(e, M.moisPlus('2027-03', i), r, j));
  egal([fl(e, '2027-03').total, fl(e, '2027-03', false, PAIE).total, fl(e, '2027-04', false, PAIE).total], [3500, 2500, 3500]);
});
test('flux : le balayage est de l\'épargne, pas une dépense', () => {
  const e = camille(e => e.depenses.push({ date: '2027-03-05', montant: 100, categorie: 'loisirs' })), f = fl(M.appliquer(e, trouve(e, 'balayage-', '2027-03-30'), '2027-03-30', 300, 'x'), '2027-03', true, '2027-03-30');
  egal([f.g.Loisirs, f.g['Épargne']], [100, 300]);
});

// Suivi et anciennes données
test('suivi mensuel : revenus, dépenses, versements', () => {
  const e = camille(e => { e.revenus.salaires['2027-02'] = 2600; e.depenses.push({ date: '2027-02-05', montant: 40, categorie: 'loisirs' }); e.mouvements.push({ date: '2027-02-05', montant: 700, nature: 'versement' }); });
  egal(M.suivi(e, JOUR, 3), [{ mois: '2027-01', revenu: 0, depenses: 0, epargne: 0 }, { mois: '2027-02', revenu: 2600, depenses: 40, epargne: 700 }, { mois: '2027-03', revenu: 2500, depenses: 0, epargne: 0 }]);
});
test('évolution : un mois sans photo garde la valeur précédente', () => {
  const e = camille(e => { e.historique = { '2027-01': { total: 10, projets: 0 }, '2027-03': { total: 30, projets: 5 } }; });
  egal(M.evolution(e, JOUR, 12).map(x => x.total), [10, 10, 30]);
});
test('la répartition retrouve le patrimoine', () => {
  const e = camille(e => { voyage({ compte: 'l', solde: 500 })(e); e.comptes[0].solde = 900; });
  egal(M.arrondi(M.repartitionPatrimoine(e).reduce((t, x) => t + x.montant, 0)), M.patrimoine(e));
});
test('données d\'avant les projets : mêmes calculs', () => {
  const e = camille(), v = camille();
  delete v.projets; delete v.historique; delete v.apparence; delete v.revenus.salaires; delete v.budget.epargnesMois;
  egal([M.budgetDuMois(v, JOUR), M.conseiller(v, P, JOUR), M.patrimoine(v), M.simuler(v, P, { jour: JOUR, mois: 24 })], [M.budgetDuMois(e, JOUR), M.conseiller(e, P, JOUR), M.patrimoine(e), M.simuler(e, P, { jour: JOUR, mois: 24 })]);
});
test('chaque mois a ses repères', () => { for (let m = 1; m <= 12; m++) vrai(M.reperesDuMois(`2027-${String(m).padStart(2, '0')}-10`).length >= 1); });

const ko = resultats.filter(r => !r.ok);
document.getElementById('sortie').textContent =
  `${resultats.length - ko.length} réussis, ${ko.length} en échec\n\n` + [...ko, ...resultats.filter(r => r.ok)].map(r => `${r.ok ? 'OK ' : 'KO '} ${r.nom}${r.erreur ? ' : ' + r.erreur : ''}`).join('\n');
