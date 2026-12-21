// Karten der Studio-Startseite (data/projects.js). Ohne Abhängigkeiten: `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = {};
vm.runInNewContext(readFileSync(join(ROOT, 'data/projects.js'), 'utf8') + ';this.P=PROJECTS;', ctx);
const PROJECTS = ctx.P;

/* Pixelmaße eines Baseline-/Progressive-JPEG aus dem SOF-Segment */
function jpegSize(path) {
  const b = readFileSync(path);
  assert.equal(b.readUInt16BE(0), 0xffd8, `${path} ist kein JPEG`);
  let i = 2;
  while (i < b.length) {
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error(`keine Maße in ${path}`);
}

test('jede Karte hat Bild, Datei, alt und desc in DE und EN', () => {
  for (const p of PROJECTS) {
    assert.ok(p.file && p.file.startsWith('/') && p.file.endsWith('/'), `${p.id}: file`);
    assert.ok(existsSync(join(ROOT, p.thumb)), `${p.id}: ${p.thumb} fehlt`);
    for (const l of ['de', 'en']) {
      assert.ok(p.alt?.[l]?.trim(), `${p.id}: alt.${l}`);
      assert.ok(p.desc?.[l]?.trim(), `${p.id}: desc.${l}`);
    }
  }
});

test('Max Margin ist als Karte eingetragen und öffnet /max-margin/', () => {
  const mm = PROJECTS.find((p) => p.id === 'max-margin');
  assert.ok(mm, 'Eintrag max-margin fehlt');
  assert.equal(mm.file, '/max-margin/');
  assert.equal(mm.thumb, 'media/max-margin.jpg');
});

test('alle Kartenbilder haben dieselben Pixelmaße wie das Archiv-Bild', () => {
  const ref = jpegSize(join(ROOT, 'media/archiv-der-letzten-geraeusche.jpg'));
  for (const p of PROJECTS) assert.deepEqual(jpegSize(join(ROOT, p.thumb)), ref, `${p.thumb}`);
});

test('Kartenfarben = Akzentfarben der Detailseiten (aus dem Branding der Kanäle)', () => {
  const want = { 'archiv-der-letzten-geraeusche': ['#ea3d42', '#f7b5b7'], 'max-margin': ['#ffc63a', '#f0ede3'] };
  for (const [id, [a, b]] of Object.entries(want)) {
    const p = PROJECTS.find((x) => x.id === id);
    assert.equal(p.accent, a, `${id}: accent`);
    assert.equal(p.accent2, b, `${id}: accent2`);
  }
});
