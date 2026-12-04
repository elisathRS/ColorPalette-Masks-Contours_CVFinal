// Shared color helpers for the examples (pure functions, no dependencies). Copied into the app as js/color/*.js.
export const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
export const rgbToHex = ([r, g, b]) => '#' + [r, g, b].map(v => clamp255(v).toString(16).padStart(2, '0')).join('').toUpperCase();
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim()); if (!m) throw new TypeError('Bad hex: ' + hex);
  const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}
// sRGB transfer function (IEC 61966-2-1). WCAG 2.2 quotes the 0.04045 threshold.
export const srgbToLinear = (c8) => { const c = c8 / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
// WCAG 2.2 "relative luminance" and "contrast ratio"
export const relativeLuminance = ([r, g, b]) => 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
export function contrastRatio(a, b) {
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
/** Label color for a swatch: whichever of black/white has the higher contrast (always ≥ 4.58:1 for any sRGB color). */
export function labelColor(rgb) {
  const black = contrastRatio(rgb, [0, 0, 0]), white = contrastRatio(rgb, [255, 255, 255]);
  return black >= white ? { hex: '#000000', ratio: black } : { hex: '#FFFFFF', ratio: white };
}
// RGB → CIE Lab exactly as OpenCV documents it (colors.markdown, tag 4.13.0): D65 white Xn=0.950456, Zn=1.088754.
// OpenCV's implementation linearizes sRGB first (verified against cv.cvtColor in example 02).
const M = [[0.412453, 0.357580, 0.180423], [0.212671, 0.715160, 0.072169], [0.019334, 0.119193, 0.950227]];
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
export function rgbToLabOpenCV(rgb) {
  const lin = rgb.map(srgbToLinear);
  const [X, Y, Z] = M.map(row => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]);
  const x = X / 0.950456, y = Y, z = Z / 1.088754;
  const L = y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
  return [L, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
/** OpenCV 8-bit Lab encoding: L*255/100, a+128, b+128 (what cv.kmeans sees when clustering CV_8UC3 Lab). */
export const lab8 = ([L, a, b]) => [Math.round(L * 255 / 100), Math.round(a + 128), Math.round(b + 128)];
export const unlab8 = ([L8, a8, b8]) => [L8 * 100 / 255, a8 - 128, b8 - 128];
/** ΔE76 = Euclidean distance in Lab (CSS Color 4 §20.1). JND ≈ 2.3. */
export const deltaE76 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/** CIEDE2000 (Sharma, Wu, Dalal 2005), the formula CSS Color 4 §20.2 recommends. */
export function deltaE2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (b, a) => { if (b === 0 && a === 0) return 0; const v = Math.atan2(b, a) * deg; return v < 0 ? v + 360 : v; };
  const h1p = h(b1, a1p), h2p = h(b2, a2p);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0; if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) { hbp = Math.abs(h1p - h2p) <= 180 ? hbp / 2 : (h1p + h2p < 360 ? (hbp + 360) / 2 : (hbp - 360) / 2); }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2), Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}
