// Petits outils d'affichage.
const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const echapper = t => String(t).replace(/[&<>"']/g, c => ENTITES[c]);

// Gabarit html`...` : toute valeur insérée est échappée, sauf un autre html`...`.
class Html { constructor(t) { this.t = t; } toString() { return this.t; } }
const inserer = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(inserer).join('') : v instanceof Html ? v.t : echapper(v);
export const html = (parties, ...valeurs) => new Html(parties.reduce((r, p, i) => r + inserer(valeurs[i - 1]) + p));

export const aller = (...p) => { location.hash = '#' + p.join('/'); };

let minuteurAvis;
export function avis(texte) {
  const e = document.getElementById('avis');
  e.textContent = texte; e.classList.add('visible');
  clearTimeout(minuteurAvis);
  minuteurAvis = setTimeout(() => { e.classList.remove('visible'); e.textContent = ''; }, 4000);
}

// Fenêtre de choix. Renvoie la valeur du bouton, ou null si on annule.
export function demander(titre, corps, boutons, annuler = 'Annuler') {
  const d = document.getElementById('fenetre');
  d.innerHTML = html`<h2 id="fenetre-titre">${titre.replace(/ \?/, '\u00a0?')}</h2><div class="corps">${corps}</div>
    <div class="pile">${boutons.map(b => html`<button class="bouton ${b.classe ?? ''}" data-choix="${b.valeur}">${b.texte}</button>`)}
    <button class="bouton secondaire" data-choix="">${annuler}</button></div>`;
  d.returnValue = '';
  d.showModal();
  return new Promise(ok => {
    d.onclick = e => { const b = e.target.closest('[data-choix]'); if (b) d.close(b.dataset.choix); };
    d.onclose = () => { d.onclick = d.onclose = null; ok(d.returnValue || null); };
  });
}

export const icone = nom => html`<svg viewBox="0 0 24 24" aria-hidden="true" class="icone"><use href="#i-${nom}"/></svg>`;
export const coche = (faite, act, valeur, libelle) => html`<button class="coche ${faite ? 'oui' : ''}" role="checkbox" aria-checked="${faite ? 'true' : 'false'}" aria-label="${libelle}" data-act="${act}" data-v="${valeur}" id="coche-${valeur}">${icone('coche')}</button>`;
