# Example 03: from k-means output to the frozen color list (Node)

What good looks like (`palette.mjs`):
- Input: K float RGB centers and the N labels, copied out of the Wasm heap. Output: exactly `{ rgb, hex, share }[]`, sorted by `share` descending.
- Drops **empty clusters** (k-means can return them) and specks below `minShare` (0.5%), then **renormalizes** so shares sum to 1.
- Merges **perceptual near-duplicates** (ΔE2000 < 3) with a count-weighted average, so a k=6 request on a two-color photo doesn't show four
  oranges.
- Integer RGB, uppercase HEX, and a deterministic tie-break (by hex), so tests and saved palettes are stable.

Run: `node verify.mjs`. Sources: OpenCV *K-Means Clustering in OpenCV* (labels/centers), CSS Color 4 §20 (ΔE).
