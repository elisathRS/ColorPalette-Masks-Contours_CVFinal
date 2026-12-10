// Pure data helpers behind "Show in photo" (public/js/image/regions.js). Owner: Loom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, maskPixels, polygonPath, anchorFor, placeBadges, percentWords } from '../../public/js/image/regions.js';

const O = { maxOutlined: 9, scatteredMinShare: 0.01 };
const reg = (share) => ({ area: 1, share, bbox: [0, 0, 1, 1], points: [] });

test('summarize: states, covered share is the plain sum, scattered line rule', () => {
  assert.equal(summarize([], 0.1, O).state, 'small');
  const one = summarize([reg(0.2)], 0.2, O);
  assert.equal(one.state, 'one'); assert.equal(one.hasScattered, false);
  const many = summarize([reg(0.07), reg(0.045), reg(0.025)], 0.144, O);
  assert.equal(many.state, 'many'); assert.ok(Math.abs(many.covered - 0.14) < 1e-9); assert.equal(many.hasScattered, false);
  assert.equal(summarize([reg(0.05)], 0.09, O).hasScattered, true);
  const capped = summarize(Array.from({ length: 12 }, () => reg(0.01)), 0.2, O);
  assert.equal(capped.state, 'many-capped'); assert.equal(capped.count, 12); assert.equal(capped.shown.length, 9); assert.equal(capped.capped, 9);
  assert.ok(Math.abs(capped.covered - 0.12) < 1e-9);       // the count and the total include every area
});

test('maskPixels: chosen color transparent, the rest dimmed', () => {
  const { data, selected } = maskPixels(new Uint8Array([0, 1, 255, 1]), 1, [0, 0, 0, 140]);
  assert.equal(selected, 2);
  assert.deepEqual([data[3], data[7], data[11], data[15]], [140, 0, 140, 0]);
});

test('polygonPath goes through pixel centers; empty points give no path', () => {
  assert.equal(polygonPath([0, 0, 2, 0, 2, 2]), 'M0.5 0.5L2.5 0.5L2.5 2.5Z');
  assert.equal(polygonPath([]), '');
});

test('anchorFor lies inside the outline; empty points fall back to the bbox center', () => {
  const [x, y] = anchorFor([0, 0, 10, 0, 10, 10, 0, 10], [0, 0, 10, 10]);
  assert.ok(x > 3 && x < 8 && y > 3 && y < 8);
  assert.deepEqual(anchorFor([], [10, 20, 4, 6]), [12, 23]);
});

test('placeBadges keeps badges apart and inside the photo', () => {
  const out = placeBadges([[5, 5], [5, 5], [5, 5]], 100, 100, 200, 200, 24);
  for (const p of out) assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(Math.hypot((out[i].x - out[j].x) * 2, (out[i].y - out[j].y) * 2) >= 24);
});

test('percentWords', () => { assert.equal(percentWords(0.07), '7 percent'); assert.equal(percentWords(0.002), 'less than 1 percent'); });
