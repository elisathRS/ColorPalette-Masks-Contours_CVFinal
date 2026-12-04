// From raw k-means output to the frozen color object list: [{ rgb:[r,g,b], hex:'#RRGGBB', share }], sorted by share desc.
import { rgbToHex, rgbToLabOpenCV, deltaE2000, clamp255 } from '../color.mjs';

/**
 * @param {number[]} centersRgb  K×3 floats (already converted back to RGB 0..255)
 * @param {Int32Array|number[]} labels  N cluster indices (cv.kmeans labels, copied out of the heap)
 * @param {{ mergeDeltaE?: number, minShare?: number }} opts
 */
export function buildPalette(centersRgb, labels, { mergeDeltaE = 3, minShare = 0.005 } = {}) {
  const k = centersRgb.length / 3, counts = new Array(k).fill(0);
  for (const l of labels) counts[l]++;
  const n = labels.length;
  let colors = [];
  for (let i = 0; i < k; i++) {
    if (!counts[i]) continue;                                  // empty cluster (k-means can produce them)
    const rgb = [0, 1, 2].map(j => clamp255(centersRgb[i * 3 + j]));
    colors.push({ rgb, count: counts[i] });
  }
  // Merge perceptual near-duplicates (ΔE2000 < mergeDeltaE): weighted average in RGB, counts add up.
  colors.sort((a, b) => b.count - a.count);
  const merged = [];
  for (const c of colors) {
    const lab = rgbToLabOpenCV(c.rgb);
    const twin = merged.find(m => deltaE2000(m.lab, lab) < mergeDeltaE);
    if (!twin) { merged.push({ ...c, lab }); continue; }
    const w = twin.count + c.count;
    twin.rgb = twin.rgb.map((v, j) => clamp255((v * twin.count + c.rgb[j] * c.count) / w));
    twin.count = w; twin.lab = rgbToLabOpenCV(twin.rgb);
  }
  const out = merged
    .map(m => ({ rgb: m.rgb, hex: rgbToHex(m.rgb), share: m.count / n }))
    .filter(c => c.share >= minShare)
    .sort((a, b) => b.share - a.share || a.hex.localeCompare(b.hex));   // deterministic tie-break
  const total = out.reduce((s, c) => s + c.share, 0);                  // renormalize after dropping specks
  return out.map(c => ({ ...c, share: Math.round((c.share / total) * 10000) / 10000 }));
}
