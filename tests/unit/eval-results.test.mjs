// Invariants of public/eval/results.json (docs/ux-spec.md 11.3.8, docs/evaluation.md). Written by tests/eval/score.cjs.
// Owner: Vera. Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pub = (p) => path.join(root, 'public', p.replace(/^\//, ''));
const R = JSON.parse(fs.readFileSync(pub('eval/results.json'), 'utf8'));
const truth = JSON.parse(fs.readFileSync(pub('eval/truth.json'), 'utf8'));
const sum = (f) => R.images.reduce((s, e) => s + f(e), 0);
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-3, `${m}: ${a} vs ${b}`);

test('schema, settings and limit', () => {
  assert.equal(R.schema, 1);
  assert.equal(R.deltaELimit, 10);
  assert.deepEqual([R.settings.k, R.settings.space, R.settings.photoSize, R.settings.attempts], [6, 'lab', 200, 3]);
  assert.ok(R.settings.runsPerImage >= 5);
});

test('at least 24 images, same set as truth.json, ids unique', () => {
  assert.ok(R.images.length >= 24);
  assert.equal(R.summary.imageCount, R.images.length);
  assert.deepEqual(R.images.map((e) => e.id), truth.images.map((e) => e.id));
});

test('summary equals sums over images', () => {
  const s = R.summary;
  assert.equal(s.trueColors, sum((e) => e.total));
  near(s.foundColors, sum((e) => e.found), 'foundColors');
  near(s.paletteAccuracyPct, 100 * s.foundColors / s.trueColors, 'paletteAccuracyPct');
  assert.equal(s.countedColors, sum((e) => e.countedColors));
  near(s.countExactN, sum((e) => e.countExactN), 'countExactN');
  near(s.countExactPct, 100 * s.countExactN / s.countedColors, 'countExactPct');
  near(s.countMae, sum((e) => e.countMae * e.countedColors) / s.countedColors, 'countMae');
});

test('per image: truth totals, run values, status and missedColors agree', () => {
  for (const e of R.images) {
    const t = truth.images.find((x) => x.id === e.id);
    assert.equal(e.total, t.colors.length, e.id);
    assert.equal(e.trueColors.length, e.total, e.id);
    assert.equal(e.runs.length, R.settings.runsPerImage, e.id);
    near(e.found, e.runs.reduce((s, r) => s + r.found, 0) / e.runs.length, e.id + ' found = mean of runs');
    near(e.countMae, e.runs.reduce((s, r) => s + r.countError, 0) / e.runs.length, e.id + ' countMae = mean of runs');
    assert.ok(e.found >= 0 && e.found <= e.total, e.id);
    assert.ok(e.alt.length > 0 && e.alt.length <= 125, e.id + ' alt');
    const missed = e.found < e.total, off = e.countMae > 0;
    assert.equal(e.status, missed ? (off ? 'missed-and-counts-off' : 'missed') : (off ? 'counts-off' : 'ok'), e.id);
    assert.equal(e.missedColors > 0, missed, e.id);
    for (const c of e.appColors) assert.match(c.hex, /^#[0-9A-F]{6}$/, e.id);
    assert.ok(e.thumbWidth <= 192, e.id);
  }
});

test('failures: two, different images and kinds, real images, files exist', () => {
  assert.equal(R.failures.length, 2);
  const [a, b] = R.failures;
  assert.notEqual(a.imageId, b.imageId);
  assert.deepEqual([a.kind, b.kind], ['palette', 'count']);
  for (const f of R.failures) {
    assert.ok(R.images.some((e) => e.id === f.imageId), f.imageId);
    for (const k of ['title', 'rightAnswer', 'appSaid', 'why']) assert.ok(typeof f[k] === 'string' && f[k].length > 0, k);
    assert.ok(fs.existsSync(pub(f.overlayFile)), f.overlayFile);
  }
  const worstMiss = Math.max(...R.images.map((e) => e.total - e.found));
  const pal = R.images.find((e) => e.id === a.imageId);
  near(pal.total - pal.found, worstMiss, 'palette failure is the largest miss');
  const worstCount = Math.max(...R.images.filter((e) => e.id !== a.imageId).map((e) => e.countMae));
  near(R.images.find((e) => e.id === b.imageId).countMae, worstCount, 'count failure is the largest count error');
});

test('image, thumbnail files exist and thumbnails are small', () => {
  let bytes = 0;
  for (const e of R.images) {
    assert.ok(fs.existsSync(pub(e.file)), e.file);
    assert.ok(fs.existsSync(pub(e.thumb)), e.thumb);
    bytes += fs.statSync(pub(e.thumb)).size;
  }
  assert.ok(bytes < 3 * 1024 * 1024, `thumbnails total ${bytes} bytes`);
});

test('no machine notes left: every title and why is hand-written', () => {
  assert.ok(!JSON.stringify(R).includes('MACHINE NOTE'), 'results.json still contains a MACHINE NOTE (add the failure image to tests/eval/failure-texts.json)');
});
