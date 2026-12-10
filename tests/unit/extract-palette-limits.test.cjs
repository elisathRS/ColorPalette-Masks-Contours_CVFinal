// public/worker/extract-palette.js reads its region limits from self.PROTOCOL.REGIONS (worker/protocol.js, loaded before it
// by cv.worker.js) and keeps a fallback for Node unit tests. This asserts both paths give the same values, so they can't drift.
// No OpenCV needed: the script only touches `cv` when extractPalette() is called.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function load(files, preset) {
  const self = { ...preset };
  const ctx = vm.createContext({ self, globalThis: self, console });
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return self;
}

test('extract-palette.js uses PROTOCOL.REGIONS when worker/protocol.js is loaded first (worker order)', () => {
  const s = load(['public/worker/protocol.js', 'public/worker/extract-palette.js']);
  const R = s.PROTOCOL.REGIONS, ep = s.extractPalette;
  assert.equal(ep.REGIONS_SOURCE, 'protocol');
  assert.equal(ep.REGIONS, R);
  assert.equal(ep.DEFAULTS.regionMinShare, R.MIN_SHARE);
  assert.equal(ep.LIMITS.maxRegionsPerColor, R.MAX_PER_COLOR);
  assert.equal(ep.LIMITS.maxRegionPoints, R.MAX_POINTS);
});

test('the fallback (no protocol.js, as in the Node OpenCV tests) equals PROTOCOL.REGIONS', () => {
  const withProto = load(['public/worker/protocol.js']).PROTOCOL.REGIONS;
  const ep = load(['public/worker/extract-palette.js']).extractPalette;
  assert.equal(ep.REGIONS_SOURCE, 'fallback');
  assert.deepEqual({ ...ep.REGIONS }, { ...withProto });
});

test('cv.worker.js loads protocol.js before extract-palette.js', () => {
  const src = read('public/cv.worker.js');
  const m = src.match(/importScripts\(([^)]*)\)/);
  assert.ok(m, 'importScripts(...) call not found');
  const i = m[1].indexOf('/worker/protocol.js'), j = m[1].indexOf('/worker/extract-palette.js');
  assert.ok(i >= 0 && j > i, 'protocol.js must be imported before extract-palette.js: ' + m[1]);
});

test('a malformed PROTOCOL.REGIONS fails at load instead of being used', () => {
  const bad = { PROTOCOL: { REGIONS: { MIN_SHARE: 0.005, MAX_PER_COLOR: 12, MAX_POINTS: 200, NO_LABEL: 5 } } };
  assert.throws(() => load(['public/worker/extract-palette.js'], bad), /PROTOCOL\.REGIONS is malformed/);
});
