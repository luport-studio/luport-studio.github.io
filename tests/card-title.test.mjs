// Kartentitel reservieren immer zwei Zeilen (Regel des Nutzers, 21.12.2026), damit Beschreibung und „Öffnen“ aller Karten auf gleicher Höhe beginnen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'css/style.css'), 'utf8');

test('Kartentitel: zwei Zeilen reserviert, nach zwei Zeilen gekürzt', () => {
  const rule = (css.match(/\.card \.body h3\{[^}]*\}/) || [''])[0];
  assert.ok(rule, 'Regel .card .body h3 fehlt');
  assert.match(rule, /line-height:1\.35/);
  assert.match(rule, /min-height:calc\(2\*1\.35em\)/);
  assert.match(rule, /-webkit-line-clamp:2/);
  assert.match(rule, /overflow:hidden/);
});
