// IndexedDB. Toutes les données sont gardées en mémoire dans « etat » et écrites à chaque changement.
import { COLLECTIONS, NORMALISER, VERSION_SCHEMA, migrer, normaliserReglages, reglagesDefaut } from './sauvegarde.js';

const NOM = 'coach-hybride';
let base;
export const etat = { reglages: reglagesDefaut(), seances: [], courses: [], bilans: [], importees: [], meta: {} };

const demande = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
function ecrire(magasins, action) {
  return new Promise((ok, ko) => {
    const t = base.transaction(magasins, 'readwrite', { durability: 'strict' });
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => ko(t.error ?? new Error('Écriture interrompue'));
    action(n => t.objectStore(n));
  });
}

export async function ouvrir() {
  const r = indexedDB.open(NOM, 1);
  r.onupgradeneeded = () => {
    for (const c of COLLECTIONS) r.result.createObjectStore(c, { keyPath: 'id' });
    r.result.createObjectStore('meta', { keyPath: 'cle' });
  };
  base = await demande(r);
  base.onversionchange = () => base.close();
  await charger();
  navigator.storage?.persist?.().catch(() => {});
}

async function charger() {
  const t = base.transaction([...COLLECTIONS, 'meta']);
  const lus = await Promise.all([...COLLECTIONS, 'meta'].map(n => demande(t.objectStore(n).getAll())));
  const meta = Object.fromEntries(lus.pop().map(m => [m.cle, m.valeur]));
  let d = { reglages: meta.reglages };
  COLLECTIONS.forEach((c, i) => { d[c] = lus[i]; });
  const version = meta.schema ?? VERSION_SCHEMA;
  if (version < VERSION_SCHEMA) {
    d = migrer(d, version);
    await remplacerTout({ ...d, reglages: normaliserReglages(d.reglages) });
  }
  delete meta.reglages;
  etat.meta = meta;
  etat.reglages = d.reglages ? normaliserReglages(d.reglages) : reglagesDefaut();
  for (const c of COLLECTIONS) etat[c] = d[c].map(NORMALISER[c]).filter(Boolean);
  if (meta.schema !== VERSION_SCHEMA) await noterMeta('schema', VERSION_SCHEMA);
}

export function enregistrer(collection, ...objets) {
  const propres = objets.map(o => NORMALISER[collection]({ ...o, modifieLe: Date.now() }));
  if (propres.includes(null)) return Promise.reject(new Error('Donnée incomplète'));
  const ids = new Set(propres.map(o => o.id));
  etat[collection] = [...etat[collection].filter(x => !ids.has(x.id)), ...propres];
  return ecrire([collection], m => propres.forEach(o => m(collection).put(o)));
}
export function supprimer(collection, id) {
  etat[collection] = etat[collection].filter(x => x.id !== id);
  return ecrire([collection], m => m(collection).delete(id));
}
export function changerReglages(modifs) {
  etat.reglages = normaliserReglages({ ...etat.reglages, ...modifs, modifieLe: Date.now() });
  return ecrire(['meta'], m => m('meta').put({ cle: 'reglages', valeur: etat.reglages }));
}
export function noterMeta(cle, valeur) {
  etat.meta[cle] = valeur;
  return ecrire(['meta'], m => valeur == null ? m('meta').delete(cle) : m('meta').put({ cle, valeur }));
}
// Une seule transaction : soit tout est remplacé, soit rien ne change.
export async function remplacerTout(d) {
  await ecrire([...COLLECTIONS, 'meta'], m => {
    for (const c of COLLECTIONS) { m(c).clear(); d[c].forEach(o => m(c).put(o)); }
    m('meta').put({ cle: 'reglages', valeur: d.reglages });
    m('meta').put({ cle: 'schema', valeur: VERSION_SCHEMA });
  });
  etat.reglages = d.reglages;
  for (const c of COLLECTIONS) etat[c] = d[c];
}
export async function effacerTout() {
  await ecrire([...COLLECTIONS, 'meta'], m => [...COLLECTIONS, 'meta'].forEach(c => m(c).clear()));
  Object.assign(etat, { reglages: reglagesDefaut(), seances: [], courses: [], bilans: [], importees: [], meta: {} });
}
