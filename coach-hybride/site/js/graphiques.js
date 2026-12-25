// Graphiques SVG sobres. Toucher une semaine affiche sa valeur ; un tableau donne tous les chiffres.
import { html } from './ui.js';
import { nombre, dateCourte } from './calculs.js';

const L = 340, HT = 150, G = 30, D = 6, H = 10, B = 24;
function echelle(max, min = 0) {
  const brut = (max - min || 1) / 3, p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= brut);
  const bas = Math.floor(min / pas) * pas, l = [];
  for (let v = bas; l.push(v), v < max; v += pas);
  return l;
}
// lignes : [{ lundi, semaine, valeur }] ; genre : 'barres' ou 'courbe'
export function graphique({ id, titre, unite, dec = 1, genre, couleur, lignes, max }) {
  const connus = lignes.filter(l => l.valeur != null && l.valeur > 0);
  const nom = l => l.semaine ? `Semaine ${l.semaine}` : `Semaine du ${dateCourte(l.lundi)}`;
  if (!connus.length) return html`<section class="carte"><h2>${titre}</h2><p class="doux">Pas encore de données.</p></section>`;
  const vals = connus.map(l => l.valeur);
  const g = max ? [0, max / 2, max] : genre === 'courbe' ? echelle(Math.max(...vals) + 5, Math.min(...vals) - 5) : echelle(Math.max(...vals));
  const y = v => H + (HT - H - B) * (1 - (v - g[0]) / (g.at(-1) - g[0]));
  const pas = (L - G - D) / lignes.length, x = i => G + pas * (i + .5), larg = Math.min(18, pas - 4);
  const pts = lignes.map((l, i) => ({ l, i })).filter(p => p.l.valeur > 0);
  const colonne = ({ l, i }) => { const h = y(0) - y(l.valeur), r = Math.min(4, h), a = x(i) - larg / 2, b = a + larg, t = y(l.valeur);
    return html`<path class="m-${couleur}" d="M${a} ${y(0)}V${t + r}Q${a} ${t} ${a + r} ${t}H${b - r}Q${b} ${t} ${b} ${t + r}V${y(0)}Z"/>`; };
  const dernier = pts.at(-1).l;
  return html`<section class="carte"><h2>${titre}</h2>
    <p class="valeur" id="val-${id}" aria-live="polite">${nom(dernier)} : <strong>${nombre(dernier.valeur, dec)} ${unite}</strong></p>
    <svg class="graphe" viewBox="0 0 ${L} ${HT}" role="group" aria-label="${titre}, par semaine">
      ${g.map((v, k) => html`<line class="${k ? 'grille' : 'base'}" x1="${G}" x2="${L - D}" y1="${y(v)}" y2="${y(v)}"/><text x="${G - 5}" y="${y(v) + 4}" text-anchor="end">${nombre(v, 1)}</text>`)}
      ${lignes.map((l, i) => html`<text x="${x(i)}" y="${HT - 7}" text-anchor="middle">${l.semaine ?? '-'}</text>`)}
      ${genre === 'barres' ? pts.map(colonne) : html`<polyline class="t t-${couleur}" points="${pts.map(p => `${x(p.i)},${y(p.l.valeur)}`).join(' ')}"/>${pts.map(p => html`<circle class="p p-${couleur}" cx="${x(p.i)}" cy="${y(p.l.valeur)}" r="5"/>`)}`}
      ${lignes.map((l, i) => html`<rect class="zone" x="${G + pas * i}" y="${H}" width="${pas}" height="${HT - H - 2}" data-act="valeur" data-v="${id}|${nom(l)}|${l.valeur > 0 ? `${nombre(l.valeur, dec)} ${unite}` : 'rien de noté'}" aria-hidden="true"/>`)}
    </svg>
    <details><summary>Voir les chiffres</summary><table><thead><tr><th scope="col">Semaine</th><th scope="col">${titre}</th></tr></thead><tbody>${connus.map(l => html`<tr><td>${nom(l)}</td><td>${nombre(l.valeur, dec)} ${unite}</td></tr>`)}</tbody></table></details></section>`;
}
export function montrerValeur(v, _, zone) {
  const [id, nom, valeur] = v.split('|');
  document.getElementById('val-' + id).innerHTML = html`${nom} : <strong>${valeur}</strong>`;
  zone.parentNode.querySelectorAll('.actif').forEach(z => z.classList.remove('actif'));
  zone.classList.add('actif');
}
