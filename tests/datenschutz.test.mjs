// Studio nutzt die zentrale Datenschutzerklärung https://luport.de/privacy.html (Nutzer, 21.12.2026). Ohne Abhängigkeiten: `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const hrefs = (html) => [...html.replace(/<!--[\s\S]*?-->/g, ' ').matchAll(/\shref="([^"]*)"/g)].map((m) => m[1]);

test('keine eigene Datenschutzseite mehr (zusammengeführt, ohne Weiterleitung)', () => {
  for (const p of ['privacy', 'datenschutz', 'css/detail-base.css']) assert.ok(!existsSync(join(ROOT, p)), `${p} existiert noch`);
});

test('Startseite verlinkt Impressum und zentrale Datenschutzerklärung auf luport.de', () => {
  const f = (read('index.html').match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
  assert.ok(hrefs(f).includes('https://luport.de/impressum.html'), 'Impressum-Link fehlt');
  assert.ok(hrefs(f).includes('https://luport.de/privacy.html'), 'Datenschutz-Link fehlt');
  assert.ok(!hrefs(f).some((h) => /privacy\/|datenschutz/.test(h)), 'alter Datenschutz-Link');
});

test('README nennt die zentrale Datenschutzerklärung', () => {
  const r = read('README.md');
  assert.ok(r.includes('https://luport.de/privacy.html'));
  assert.ok(!r.includes('studio.luport.de/privacy'));
});
