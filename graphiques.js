// Graphiques en SVG, sans bibliothèque. Chaque graphique a une bulle au toucher ; un tableau l'accompagne à l'écran.
const G = { l: 340, h: 220, g: 44, d: 14, t: 10, b: 24 };
const registre = {};
const court = v => v >= 1e6 ? `${String(+(v / 1e6).toFixed(2)).replace('.', ',')} M€` : v >= 1000 ? `${String(+(v / 1000).toFixed(1)).replace('.', ',')} k€` : `${String(v).replace('.', ',')} €`;

function echelle(valeurs) {
  const brut = Math.max(4, ...valeurs), puiss = 10 ** Math.floor(Math.log10(brut / 4));
  const pas = [1, 1.5, 2, 2.5, 3, 4, 5, 10].map(k => k * puiss).find(k => k * 4 >= brut);
  return { pas, y: v => G.h - G.b - v / (pas * 4) * (G.h - G.t - G.b) };
}
const grille = ({ pas, y }, d) => [0, 1, 2, 3, 4].map(k => `<line x1="${G.g}" x2="${G.l - d}" y1="${y(k * pas)}" y2="${y(k * pas)}" stroke="var(--${k ? 'grille' : 'axe'})"/><text x="${G.g - 6}" y="${y(k * pas) + 4}" text-anchor="end">${court(k * pas)}</text>`).join('');
const cadre = (id, aria, contenu) => `<div class="graphe" data-graphe="${id}"><svg viewBox="0 0 ${G.l} ${G.h}" role="img" aria-label="${aria}">${contenu}
  <line class="curseur" y1="${G.t}" y2="${G.h - G.b}" stroke="var(--axe)" visibility="hidden"/></svg><div class="bulle"></div></div>`;

export const legende = series => `<div class="legende">${series.map(s => `<span><i class="cle" style="background:var(--s${s.i})"></i>${s.nom}</span>`).join('')}</div>`;

/** Courbes. series : [{ i (couleur), nom, valeurs }] ; `bouts` affiche le nom au bout de chaque courbe. */
export function courbes(id, { series, etiquettes, titres = etiquettes, format, aria, bouts = false }) {
  const n = etiquettes.length - 1, d = bouts ? 30 : G.d, e = echelle(series.flatMap(s => s.valeurs));
  const x = i => G.g + i / n * (G.l - G.g - d);
  registre[id] = { series, titres, format, x, n, indice: px => Math.round((px - G.g) / (G.l - G.g - d) * n) };
  let dernier = -Infinity;
  const noms = bouts ? [...series].reverse().map(s => { dernier = Math.max(e.y(s.valeurs.at(-1)), dernier + 12); return { s, pos: dernier }; }) : [];
  const trop = bouts ? Math.max(0, noms.at(-1).pos - (G.h - G.b)) : 0;
  return cadre(id, aria, `${grille(e, d)}
    ${[...new Set([0, Math.round(n / 2), n])].map(i => `<text x="${x(i)}" y="${G.h - 6}" text-anchor="middle">${etiquettes[i]}</text>`).join('')}
    ${series.map(s => `<polyline fill="none" stroke="var(--s${s.i})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${s.valeurs.map((v, i) => `${x(i).toFixed(1)},${e.y(v).toFixed(1)}`).join(' ')}"/>${bouts ? '' : `<circle cx="${x(n)}" cy="${e.y(s.valeurs[n])}" r="4" fill="var(--s${s.i})" stroke="var(--carte)" stroke-width="2"/>`}`).join('')}
    ${noms.map(b => `<text x="${G.l - d + 5}" y="${b.pos - trop + 4}">${b.s.nom}</text>`).join('')}`);
}

/** Colonnes groupées par mois. */
export function colonnes(id, { series, etiquettes, titres = etiquettes, format, aria }) {
  const nb = etiquettes.length, bande = (G.l - G.g - 6) / nb, e = echelle(series.flatMap(s => s.valeurs)), base = e.y(0);
  const larg = Math.min(24, (bande - 6 - 2 * (series.length - 1)) / series.length), groupe = larg * series.length + 2 * (series.length - 1);
  const x = i => G.g + (i + .5) * bande;
  registre[id] = { series, titres, format, x, n: nb - 1, indice: px => Math.floor((px - G.g) / bande) };
  const barre = (v, X, i) => {
    if (v <= 0) return '';
    const haut = base - e.y(v), r = Math.min(4, larg / 2, haut);
    return `<path fill="var(--s${i})" d="M${X.toFixed(1)} ${base}v${(r - haut).toFixed(1)}q0 ${-r} ${r} ${-r}h${(larg - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}v${(haut - r).toFixed(1)}z"/>`;
  };
  const saut = nb > 6 ? 2 : 1;
  return cadre(id, aria, `${grille(e, 6)}${etiquettes.map((t, i) => (nb - 1 - i) % saut ? '' : `<text x="${x(i)}" y="${G.h - 6}" text-anchor="middle">${t}</text>`).join('')}
    ${series.map((s, k) => s.valeurs.map((v, i) => barre(v, x(i) - groupe / 2 + k * (larg + 2), s.i)).join('')).join('')}`);
}

function survol(ev) {
  const g = ev.target.closest?.('[data-graphe]'); if (!g) return;
  const r = g.getBoundingClientRect(), a = registre[g.dataset.graphe];
  const i = Math.max(0, Math.min(a.n, a.indice((ev.clientX - r.left) / r.width * G.l)));
  const X = a.x(i), c = g.querySelector('.curseur'), b = g.querySelector('.bulle');
  c.setAttribute('x1', X); c.setAttribute('x2', X); c.setAttribute('visibility', 'visible');
  b.innerHTML = `<strong>${a.titres[i]}</strong>${a.series.map(s => `<div class="entre"><span><i class="cle" style="background:var(--s${s.i})"></i>${s.nom}</span><span class="num">${a.format(s.valeurs[i])}</span></div>`).join('')}`;
  b.style.display = 'block';
  const px = X / G.l * r.width;
  b.style.left = `${px > r.width / 2 ? Math.max(0, px - b.offsetWidth - 10) : px + 10}px`;
}
const finSurvol = () => document.querySelectorAll('[data-graphe]').forEach(g => { g.querySelector('.bulle').style.display = 'none'; g.querySelector('.curseur').setAttribute('visibility', 'hidden'); });
document.addEventListener('pointermove', survol);
document.addEventListener('pointerdown', ev => { finSurvol(); survol(ev); });
document.addEventListener('pointerout', ev => { if (ev.pointerType === 'mouse' && ev.target.closest?.('[data-graphe]') && !ev.relatedTarget?.closest?.('[data-graphe]')) finSurvol(); });

// ---------- Flux du mois ----------
const F = { noeud: 5, ecart: 8 };
const PETIT = { l: 340, x: [0, 62, 176], noms: [9, 17, 16], haut: 0 };
const ech = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coupe = (s, n) => { const c = [...s]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : s; };
/**
 * Revenus, budget, groupes puis détail, reliés par des bandes proportionnelles aux montants.
 * sources : [{ nom, montant }] ; groupes : [{ nom, montant, couleur (variable CSS), items }].
 * `haut` : hauteur à ne pas dépasser si possible, 0 pour laisser le graphique prendre sa place.
 */
function tracerFlux({ sources, groupes, format }, { l, x, noms, haut }) {
  const total = sources.reduce((t, s) => t + s.montant, 0), X = [...x, l - F.noeud];
  let k = (haut ? haut * .95 : 270) / total;
  // Chaque nœud réserve au moins la place de son étiquette ; la bande garde sa vraie épaisseur, centrée.
  const colonne = (l, min) => { let y = 0; const r = l.map(x => { const e = x.montant * k, place = Math.max(e, min), n = { ...x, e, y: y + (place - e) / 2, place }; y += place + F.ecart; return n; }); return { l: r, h: y - F.ecart }; };
  const colonnesFlux = () => [colonne(sources, 30), colonne([{ montant: total }], 0), colonne(groupes, 30), colonne(groupes.flatMap(g => g.items.map(i => ({ ...i, couleur: g.couleur, groupe: g.nom }))), 19)];
  const hauteur = c => Math.max(...c.map(x => x.h)) + 4;
  let cols = colonnesFlux();
  for (let i = 0; haut && i < 24 && hauteur(cols) > haut; i++) { k *= .92; cols = colonnesFlux(); }
  const h = hauteur(cols);
  for (const c of cols) for (const n of c.l) n.y += (h - c.h) / 2;
  const [src, [bud], grp, det] = cols.map(c => c.l), bandes = [];
  const bande = (x1, y1, x2, y2, e, couleur, nom, montant) => {
    const m = (x1 + x2) / 2, b = Math.max(e, 1);
    bandes.push(`<path data-nom="${ech(nom)}" data-montant="${montant}" fill="${couleur}" fill-opacity=".32" d="M${x1} ${y1.toFixed(1)}C${m} ${y1.toFixed(1)} ${m} ${y2.toFixed(1)} ${x2} ${y2.toFixed(1)}v${b.toFixed(1)}C${m} ${(y2 + b).toFixed(1)} ${m} ${(y1 + b).toFixed(1)} ${x1} ${(y1 + b).toFixed(1)}z"/>`);
  };
  let y = bud.y;
  for (const s of src) { bande(X[0] + F.noeud, s.y, X[1], y, s.e, 'var(--axe)', s.nom, s.montant); y += s.e; }
  y = bud.y; let i = 0;
  for (const g of grp) {
    bande(X[1] + F.noeud, y, X[2], g.y, g.e, g.couleur, g.nom, g.montant); y += g.e;
    let yg = g.y;
    for (const _ of g.items) { const d = det[i++]; bande(X[2] + F.noeud, yg, X[3], d.y, d.e, g.couleur, `${g.nom} : ${d.nom}`, d.montant); yg += d.e; }
  }
  const noeud = (x, n, c) => `<rect x="${x}" y="${n.y.toFixed(1)}" width="${F.noeud}" height="${Math.max(n.e, 2).toFixed(1)}" rx="2" fill="${c}"/>`;
  const deuxLignes = (x, n, ancre, max) => { const c = n.y + n.e / 2; return `<text x="${x}" y="${(c - 2).toFixed(1)}" text-anchor="${ancre}">${ech(coupe(n.nom, max))}<tspan class="fort" x="${x}" dy="13">${format(n.montant)}</tspan></text>`; };
  return { h, total, contenu: `${bandes.join('')}
    ${src.map(n => noeud(X[0], n, 'var(--encre2)')).join('')}${noeud(X[1], bud, 'var(--encre2)')}${grp.map(n => noeud(X[2], n, n.couleur)).join('')}${det.map(n => noeud(X[3], n, n.couleur)).join('')}
    ${src.map(n => deuxLignes(F.noeud + 4, n, 'start', noms[0])).join('')}${grp.map(n => deuxLignes(X[2] - 5, n, 'end', noms[1])).join('')}
    ${det.map(n => `<text x="${X[3] - 5}" y="${(n.y + n.e / 2 + 4).toFixed(1)}" text-anchor="end">${ech(coupe(n.nom, noms[2]))} <tspan class="fort">${format(n.montant)}</tspan></text>`).join('')}` };
}
export function flux(donnees) {
  const { h, contenu } = tracerFlux(donnees, PETIT);
  return `<div class="graphe flux"><svg viewBox="0 0 ${PETIT.l} ${h.toFixed(0)}" role="img" aria-label="${ech(donnees.aria)}">${contenu}</svg></div>`;
}

// ---------- Flux en plein écran ----------
// Une page web ne peut pas faire pivoter l'iPhone : en portrait, c'est la scène qui est tournée d'un quart de tour (style.css).
const vue = { donnees: null, total: 1, h: 0, L: 0, H: 0, z: 1, x: 0, y: 0 };
const doigts = new Map();
const toile = () => document.querySelector('#toile');
const portrait = () => matchMedia('(orientation: portrait)').matches;
/** Position du doigt dans la toile, que la scène soit tournée ou non. */
function position(ev) {
  const t = toile(), r = t.getBoundingClientRect();
  return portrait() ? { x: ev.clientY - r.top, y: r.right - ev.clientX } : { x: ev.clientX - r.left, y: ev.clientY - r.top };
}
function placer() {
  vue.z = Math.min(6, Math.max(Math.min(1, vue.H / vue.h), vue.z));
  // Le graphique reste à l'écran : centré s'il est plus petit que la toile, sinon jamais au-delà de ses bords.
  const borne = (p, taille, place) => taille <= place ? (place - taille) / 2 : Math.min(0, Math.max(place - taille, p));
  vue.x = borne(vue.x, vue.L * vue.z, vue.L); vue.y = borne(vue.y, vue.h * vue.z, vue.H);
  toile().querySelector('g').setAttribute('transform', `translate(${vue.x.toFixed(2)} ${vue.y.toFixed(2)}) scale(${vue.z.toFixed(4)})`);
}
function zoomer(z, c) {
  const avant = vue.z; vue.z = Math.min(6, Math.max(Math.min(1, vue.H / vue.h), z));
  vue.x = c.x - (c.x - vue.x) * vue.z / avant; vue.y = c.y - (c.y - vue.y) * vue.z / avant;
  placer();
}
export const zoomFlux = f => { cacherBulle(); zoomer(vue.z * f, { x: vue.L / 2, y: vue.H / 2 }); };
const cacherBulle = () => { toile().querySelector('.bulle').style.display = 'none'; };
export function dessinerGrand(donnees = vue.donnees) {
  const t = toile(); vue.donnees = donnees; vue.L = t.clientWidth; vue.H = t.clientHeight;
  if (!donnees) { t.innerHTML = '<p style="padding:20px">Rien à afficher pour ce mois.</p><div class="bulle"></div><svg hidden><g></g></svg>'; vue.h = vue.H; return; }
  const L = vue.L, r = tracerFlux(donnees, { l: L, x: [0, L * .2, L * .55], noms: [18, 28, 32], haut: vue.H });
  Object.assign(vue, { total: r.total, h: r.h, z: 0, x: 0, y: 0 });
  t.innerHTML = `<svg class="flux" width="${L}" height="${vue.H}" viewBox="0 0 ${L} ${vue.H}" role="img" aria-label="${ech(donnees.aria)}"><g>${r.contenu}</g></svg><div class="bulle"></div>`;
  placer();
}
let geste = null, dernierToucher = 0;
function toucher(p, cible) {
  const maintenant = Date.now(), double = maintenant - dernierToucher < 300; dernierToucher = double ? 0 : maintenant;
  if (double) { cacherBulle(); return zoomer(vue.z > 1.05 ? 0 : 2.2, p); }
  const bande = cible.closest?.('path[data-nom]'), b = toile().querySelector('.bulle');
  if (!bande) return cacherBulle();
  const m = Number(bande.dataset.montant);
  b.textContent = `${bande.dataset.nom}, ${new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(m)}, soit ${Math.round(m / vue.total * 100)} % du total`;
  b.style.display = 'block';
  b.style.left = `${Math.max(0, Math.min(vue.L - b.offsetWidth, p.x - b.offsetWidth / 2))}px`;
  b.style.top = `${p.y - b.offsetHeight - 14 > 0 ? p.y - b.offsetHeight - 14 : p.y + 18}px`;
}
/** À appeler une fois : branche les gestes sur la toile. */
export function gestesFlux() {
  const t = toile();
  t.addEventListener('pointerdown', ev => {
    const p = position(ev); doigts.set(ev.pointerId, p); t.setPointerCapture(ev.pointerId);
    geste = doigts.size === 1 ? { depart: p, cible: ev.target, bouge: false } : { bouge: true };
  });
  t.addEventListener('pointermove', ev => {
    const avant = doigts.get(ev.pointerId); if (!avant || !vue.donnees) return;
    const p = position(ev);
    if (doigts.size === 1) {
      if (!geste.bouge && Math.hypot(p.x - geste.depart.x, p.y - geste.depart.y) < 8) return;
      if (!geste.bouge) { geste.bouge = true; cacherBulle(); }
      vue.x += p.x - avant.x; vue.y += p.y - avant.y; placer();
    } else if (doigts.size === 2) {
      const autre = [...doigts].find(([id]) => id !== ev.pointerId)[1];
      const milieu = q => ({ x: (q.x + autre.x) / 2, y: (q.y + autre.y) / 2 }), ecart = q => Math.max(1, Math.hypot(q.x - autre.x, q.y - autre.y));
      const a = milieu(avant), b = milieu(p); cacherBulle();
      vue.x += b.x - a.x; vue.y += b.y - a.y; zoomer(vue.z * ecart(p) / ecart(avant), b);
    }
    doigts.set(ev.pointerId, p);
  });
  const fin = ev => {
    if (!doigts.delete(ev.pointerId)) return;
    if (ev.type === 'pointerup' && !doigts.size && geste && !geste.bouge && vue.donnees) toucher(geste.depart, geste.cible);
  };
  t.addEventListener('pointerup', fin); t.addEventListener('pointercancel', fin);
  t.addEventListener('wheel', ev => { ev.preventDefault(); if (vue.donnees) zoomer(vue.z * (ev.deltaY < 0 ? 1.15 : 1 / 1.15), position(ev)); }, { passive: false });
  addEventListener('resize', () => { if (t.closest('dialog').open) dessinerGrand(); });
}
