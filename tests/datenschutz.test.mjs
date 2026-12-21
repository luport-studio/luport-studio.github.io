// Prüfungen der Datenschutzerklärung von Luport Studio. Ohne Abhängigkeiten: `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = 'privacy/index.html';
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const strip = (html) => html.replace(/<!--[\s\S]*?-->/g, ' ');
const textOf = (html) => strip(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const hrefs = (html) => [...strip(html).matchAll(/\shref="([^"]*)"/g)].map((m) => m[1]);
const section = (html, id) => (strip(html).match(new RegExp(`<section[^>]*\\sid="${id}"[\\s\\S]*?<\\/section>`)) || [''])[0];

test('Datenschutzerklärung existiert', () => assert.ok(existsSync(join(ROOT, PAGE))));

test('vollständig: Verantwortlicher, Geltung, Hosting, Cookies, YouTube, Kontakt, Rechte, Widerspruch (DE)', () => {
  const t = textOf(read(PAGE));
  for (const s of ['Verantwortlicher', 'Fabrizio La Verde', 'Leuschnerstraße 23', 'luport.games@gmail.com',
    'Geltungsbereich', 'studio.luport.de', 'Hosting bei GitHub Pages', 'Keine Cookies, kein Tracking',
    'Zwei-Klick-Lösung', 'Kontaktaufnahme', 'Deine Rechte', 'Widerspruchsrecht nach Art. 21 DSGVO'])
    assert.ok(t.includes(s), `„${s}“ fehlt`);
});

test('Abschnitt #social-media: Kanäle des Studios, Plattformen, gemeinsame Verantwortung', () => {
  const s = section(read(PAGE), 'social-media');
  assert.ok(s, 'Abschnitt id="social-media" fehlt');
  const t = textOf(s);
  for (const x of ['Max Margin', 'Google Ireland Limited', 'Meta Platforms Ireland Limited', 'Art. 26 DSGVO',
    'Art. 6 Abs. 1 lit. f DSGVO', 'nur zusammengefasste Statistiken'])
    assert.ok(t.includes(x), `„${x}“ fehlt`);
  assert.ok(hrefs(s).includes('https://www.facebook.com/legal/terms/page_controller_addendum'));
  assert.ok(hrefs(s).includes('https://www.youtube.com/@maxmarginexplains'));
});

test('Abschnitt #meta-app: App „Max Margin Publisher“ mit Datenlöschung', () => {
  const s = section(read(PAGE), 'meta-app');
  assert.ok(s, 'Abschnitt id="meta-app" fehlt');
  const t = textOf(s);
  for (const x of ['Max Margin Publisher', 'internes Werkzeug', 'keine personenbezogenen Daten', 'Datenlöschung',
    'Die App speichert keine Nutzerdaten.'])
    assert.ok(t.includes(x), `„${x}“ fehlt`);
  assert.ok(hrefs(s).includes('mailto:luport.games@gmail.com'));
});

test('kein Max-Margin-Anker (Max Margin ist nur ein Studio-Projekt)', () => {
  assert.doesNotMatch(read(PAGE), /id="max-margin/);
});

test('zweisprachig: gleich viele DE- und EN-Elemente', () => {
  const h = strip(read(PAGE));
  const de = (h.match(/data-lang="de"/g) || []).length, en = (h.match(/data-lang="en"/g) || []).length;
  assert.ok(de > 10 && de === en, `DE ${de} / EN ${en}`);
});

test('keine Platzhalter, keine externen Requests', () => {
  const h = strip(read(PAGE));
  assert.equal(textOf(h).match(/\[[^\]]*\]/), null);
  assert.doesNotMatch(h, /<(script|img|iframe)\b[^>]*\ssrc="(https?:)?\/\//i);
  assert.doesNotMatch(h, /<link\b[^>]*href="(https?:)?\/\//i);
  assert.ok(existsSync(join(ROOT, 'css/detail-base.css')), 'css/detail-base.css fehlt');
});

test('Startseite verlinkt die eigene Datenschutzerklärung, Impressum bleibt auf luport.de', () => {
  const f = (read('index.html').match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
  assert.ok(hrefs(f).includes('privacy/'), 'Link auf privacy/ fehlt');
  assert.ok(hrefs(f).includes('https://luport.de/impressum.html'), 'Impressum-Link fehlt');
  assert.ok(!hrefs(f).includes('https://luport.de/datenschutz.html'), 'alter Datenschutz-Link');
});

test('englischer Pfad: /privacy/, kein /datenschutz/', () => {
  assert.ok(!existsSync(join(ROOT, 'datenschutz')), 'datenschutz/ gibt es noch');
});

test('Navigation der Erklärung: Impressum auf luport.de, zurück zur Studio-Startseite', () => {
  const h = read(PAGE);
  assert.ok(hrefs(h).includes('https://luport.de/impressum.html'));
  assert.ok(!hrefs(h).includes('impressum.html'), 'relativer Impressum-Link ins Leere');
});

test('Rechtsseiten zeigen den Inhalt in einer Karte mit Rahmen wie die Viewer-Box (Border, Radius 16px, Hintergrund, Innenabstand)', () => {
  for (const p of ['privacy/index.html']) {
    const html = readFileSync(join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), p), 'utf8');
    assert.match(html, /<div class="legal">/, `${p}: Container .legal fehlt`);
    const rule = (html.match(/\.legal\{[^}]*\}/) || [''])[0];
    for (const d of ['border:1px solid color-mix(in srgb,var(--neon) 75%,transparent)', 'border-radius:16px', 'background:#020306', 'padding:'])
      assert.ok(rule.includes(d), `${p}: ${d} fehlt`);
  }
});
