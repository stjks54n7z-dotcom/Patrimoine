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
