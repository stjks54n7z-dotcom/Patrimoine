import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const site = new URL('../site/', import.meta.url);
const lire = f => readFileSync(new URL(f, site), 'utf8');
const js = readdirSync(new URL('js/', site)).map(f => 'js/' + f);

test('hors ligne : tous les fichiers sont dans la liste du service worker', () => {
  const sw = lire('sw.js');
  for (const f of ['index.html', 'style.css', 'manifest.webmanifest', ...readdirSync(new URL('icones/', site)).map(f => 'icones/' + f), ...js]) assert.ok(sw.includes(`'${f}'`), f);
});
test('confidentialité : aucune adresse externe, sécurité de contenu en place', () => {
  for (const f of ['index.html', 'style.css', 'sw.js', 'manifest.webmanifest', ...js]) assert.doesNotMatch(lire(f), /https?:\/\/|XMLHttpRequest|WebSocket|sendBeacon/, f);
  const h = lire('index.html');
  assert.match(h, /default-src 'none'/);
  assert.match(h, /connect-src 'none'/);
  assert.doesNotMatch(h, /(src|href)="\//);
  const m = JSON.parse(lire('manifest.webmanifest'));
  assert.deepEqual([m.name, m.display, m.start_url, m.scope], ['Coach hybride', 'standalone', './', './']);
});
