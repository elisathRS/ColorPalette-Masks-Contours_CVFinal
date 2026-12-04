import { execFileSync } from 'node:child_process';
import { serve, browser, check, done, opencvPath } from '../../../_verify/lib.mjs';
import { rgbToLabOpenCV, lab8, unlab8, deltaE76, deltaE2000, rgbToHex } from '../color.mjs';

// 1) CIEDE2000 against published test pairs (Sharma, Wu & Dalal 2005, Table 1: pairs 1, 17, 25)
const pairs = [[[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425], [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644]];
check(pairs.every(([p, q, e]) => Math.abs(deltaE2000(p, q) - e) < 1e-4), 'deltaE2000 matches the published Sharma test pairs to 4 decimals');
check(Math.abs(deltaE76([50, 0, 0], [53, 4, 0]) - 5) < 1e-12, 'deltaE76 is Euclidean distance in Lab');

// 2) Our JS Lab vs real cv.cvtColor (opencv.js 4.13.0)
const fixture = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128], [231, 111, 81], [38, 70, 83], [42, 157, 143], [233, 196, 106], [10, 10, 10], [255, 255, 255]];
const cv = JSON.parse(execFileSync(process.execPath, ['cv-lab.cjs', opencvPath(), JSON.stringify(fixture)], { encoding: 'utf8' }).trim().split('\n').pop());
let max8 = 0, maxF = 0, maxBack = 0, maxBackPalette = 0, maxBackF = 0;
for (const c of cv) {
  const js = rgbToLabOpenCV(c.rgb);
  max8 = Math.max(max8, ...lab8(js).map((v, i) => Math.abs(v - c.lab8[i])));
  maxF = Math.max(maxF, ...js.map((v, i) => Math.abs(v - c.labF[i])));
  const e8 = Math.max(...c.back.map((v, i) => Math.abs(v - c.rgb[i])));
  maxBack = Math.max(maxBack, e8);
  if (!c.rgb.every(v => v === 0 || v === 255)) maxBackPalette = Math.max(maxBackPalette, e8);   // non-primary colors
  maxBackF = Math.max(maxBackF, ...c.backF.map((v, i) => Math.abs(v - c.rgb[i])));
}
const gray = cv.find(c => c.rgb[0] === 128);
console.log(JSON.stringify({ max8, maxF: +maxF.toFixed(3), maxBack, maxBackPalette, maxBackF, gray8: gray.lab8, grayF: gray.labF.map(v => +v.toFixed(2)) }));
check(max8 <= 1, `JS rgbToLabOpenCV + 8-bit scaling matches cv.cvtColor CV_8UC3 within ±1 (max ${max8})`);
check(maxF < 0.2, `JS Lab matches cv.cvtColor CV_32FC3 (inputs 0..1) within 0.2 ΔE (max ${maxF.toFixed(3)}; small implementation differences)`);
check(Math.abs(gray.labF[0] - 53.59) < 0.1, 'OpenCV linearizes sRGB first: mid gray 128 → L* ≈ 53.6 (not 76 as without gamma)');
check(maxBackPalette <= 2, `8-bit Lab → RGB round trip loses ≤ 2 levels for ordinary palette colors (max ${maxBackPalette})`);
check(maxBack >= 5, `…but up to ${maxBack} levels at the gamut edge (pure green), so 8-bit Lab is lossy`);
check(maxBackF === 0, 'float Lab (CV_32FC3) → RGB round trip is exact after rounding → convert centers back in float');

// 3) OpenCV Lab is D65-based; CSS lab() is D50 (CSS Color 4). Pasting OpenCV numbers into lab() shifts colors.
const srv = await serve({ root: '.' });
const b = await browser(); const page = await b.newPage(); await page.goto(srv.url + '/');
const probe = fixture.slice(4, 8).map(rgb => ({ rgb, hex: rgbToHex(rgb), lab: rgbToLabOpenCV(rgb) }));
const rendered = await page.evaluate((probe) => {
  const c = new OffscreenCanvas(1, 1), g = c.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
  const px = (css) => { g.clearRect(0, 0, 1, 1); g.fillStyle = css; g.fillRect(0, 0, 1, 1); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); };
  return probe.map(p => ({ viaHex: px(p.hex), viaCssLab: px(`lab(${p.lab[0]} ${p.lab[1]} ${p.lab[2]})`) }));
}, probe);
const errHex = Math.max(...rendered.flatMap((r, i) => r.viaHex.map((v, j) => Math.abs(v - probe[i].rgb[j]))));
const errLab = Math.max(...rendered.flatMap((r, i) => r.viaCssLab.map((v, j) => Math.abs(v - probe[i].rgb[j]))));
console.log(JSON.stringify({ errHex, errLab, sample: { want: probe[0].rgb, viaCssLab: rendered[0].viaCssLab } }));
check(errHex === 0, 'rendering the HEX string reproduces the exact RGB');
check(errLab >= 3, `rendering OpenCV (D65) Lab values with CSS lab() (D50) is off by up to ${errLab} levels → always output hex/rgb to CSS`);
await b.close(); await srv.close(); done();
