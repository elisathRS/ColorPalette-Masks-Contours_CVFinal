import { check, done } from '../../../_verify/lib.mjs';
import { buildPalette } from './palette.mjs';
// Simulated cv.kmeans output, K=5: two near-identical oranges (ΔE < 3), one empty cluster, one 0.2% speck.
const centers = [231.4, 110.8, 81.2,   38, 70, 83,   230, 112, 82,   0, 0, 0,   250, 250, 250];
const labels = [...Array(4000).fill(0), ...Array(3000).fill(1), ...Array(2980).fill(2), ...Array(20).fill(4)];   // cluster 3 empty
const p = buildPalette(centers, labels); console.log(JSON.stringify(p));
check(p.length === 2, 'near-duplicate oranges merged, empty cluster dropped, 0.2% speck filtered → 2 colors');
check(p[0].hex === '#E76F51', 'dominant (merged) orange first: count-weighted average of the two centers');
check(p[0].share > p[1].share, 'sorted by share, descending');
check(Math.abs(p.reduce((s, c) => s + c.share, 0) - 1) < 1e-3, 'shares sum to 1 after filtering');
check(p.every(c => /^#[0-9A-F]{6}$/.test(c.hex) && c.rgb.every(v => Number.isInteger(v) && v >= 0 && v <= 255)), 'frozen color object shape: integer rgb, uppercase #RRGGBB');
check(Object.keys(p[0]).join() === 'rgb,hex,share', 'exactly { rgb, hex, share }');
const tie = buildPalette([10, 10, 10, 200, 30, 30], [0, 1]);
check(tie.map(c => c.hex).join() === '#0A0A0A,#C81E1E', 'equal shares are ordered by hex (deterministic output for tests)');
check(buildPalette([255, 0, 0, 0, 0, 255], [0, 0, 1, 1], { mergeDeltaE: 3 }).length === 2, 'distinct colors are never merged');
done();
