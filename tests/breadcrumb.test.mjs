// Grundgerüst (Nutzer, 21.12.2026): Brotkrumen „Luport / Bereich / Projekt“
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const AREA = 'Studio';
const PAGE = 'index.html';
const CSS = 'css/style.css';
const JS = 'js/app.js';
const txt = (s) => s.replace(/<[^>]+>/g, '').trim();

test('Brotkrumen der Hülle: Luport (luport.de) / Bereich (Startseite) / Projekt (aktuelle Karte)', () => {
  const html = read(PAGE);
  const nav = html.match(/<nav class="crumb" id="crumb" aria-label="Breadcrumb">([\s\S]*?)<\/nav>/);
  assert.ok(nav, 'nav.crumb fehlt');
  const ol = nav[1].match(/<ol class="trail">([\s\S]*?)<\/ol>/);
  assert.ok(ol, 'ol.trail fehlt');
  const items = [...ol[1].matchAll(/<li( class="[^"]*")?>([\s\S]*?)<\/li>/g)].map((m) => m[2].trim());
  assert.equal(items.length, 3);
  assert.equal(items[0], '<a class="root" href="https://luport.de/">Luport</a>');
  assert.equal(items[1], `<a class="area" id="crumb-area" href="/" aria-current="page">${AREA}</a>`);
  assert.equal(items[2], '<span class="here" id="crumb-here" aria-current="page"></span>');
  assert.doesNotMatch(nav[1], /class="sep/, 'Trenner kommen aus CSS');
  assert.equal(txt(items[1]), AREA);
});

test('Brotkrumen: Stil und aria-current beim Öffnen und Schließen einer Karte', () => {
  const css = read(CSS);
  assert.match(css, /\.crumb \.trail li\+li::before\{content:"\/"/);
  assert.match(css, /\.crumb\.open \.trail \.here-item\{display:inline-flex\}/);
  const js = read(JS);
  assert.match(js, /\$\('crumb-area'\)\.removeAttribute\('aria-current'\)/);
  assert.match(js, /\$\('crumb-area'\)\.setAttribute\('aria-current','page'\)/);
});
