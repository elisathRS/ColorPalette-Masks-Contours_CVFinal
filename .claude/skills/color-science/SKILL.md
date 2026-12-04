---
name: color-science
description: "Color science for palette quality: RGB vs CIE Lab (OpenCV 8-bit scaling), Lab→RGB of cluster centers, HEX formatting, ΔE distance, ordering by share, alpha/background handling, readable label text. Use when choosing color space or k defaults, formatting colors, writing color tests, or styling swatches."
---

# Color science (skill S6)

Sources: `docs/01-opencvjs-api-and-loading.md` §4.3 and §5, OpenCV `colors.markdown` (tag 4.13.0).

## Facts
- OpenCV RGB→Lab (D65). For **8-bit** images OpenCV stores `L*255/100`, `a+128`, `b+128`. For **32-bit float** it stores L 0..100 and a, b ≈ −127..127.
- Clustering in Lab groups colors as people perceive them. RGB is simpler. Offer the setting `colorSpace: 'lab' | 'rgb'` (default `lab`) and store it in the palette `params`.

## Rules
- Color object contract: `{ rgb: [r,g,b] (ints 0–255, clamped), hex: '#RRGGBB' (uppercase), share: 0–1 }`.
- HEX: `'#' + rgb.map(v => v.toString(16).padStart(2,'0')).join('').toUpperCase()`.
- Sort colors by `share` descending (dominant first). Shares sum to 1 (±rounding).
- Transparency: skip pixels with alpha < `alphaThreshold` (default 128) before clustering.
- Near-duplicate centers: if ΔE76 (Euclidean distance in float Lab) < 3, the palette has a redundant color.
  Surface this as a hint ("try fewer colors"). Don't silently merge.
- Readable text on a swatch: pick black or white by WCAG relative luminance and contrast ratio, so that text is ≥ 4.5:1.
- k-means is randomized. For tests, compare with a tolerance (ΔE < 3 or ±4 per RGB channel) and sort before comparing.

## Test fixtures
`tests/fixtures/four-colors.png`: four flat blocks with known RGB, k=4, shares ≈ 0.25 each.
