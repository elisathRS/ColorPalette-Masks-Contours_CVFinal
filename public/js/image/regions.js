// "Where this color appears": pure data helpers (no DOM). Input is the engine's labelMap and per-color regions (docs/00-architecture.md 5.3).
// Everything is in label-map pixels; the view scales it to the displayed photo.
export const NO_LABEL = 255;   // PROTOCOL.REGIONS.NO_LABEL: pixel below alphaThreshold, not sampled

/** Words for a share, for names read aloud: 'less than 1 percent' or '7 percent'. */
export function percentWords(share) {
  const pct = Math.max(0, Math.min(1, Number(share) || 0)) * 100;
  return pct > 0 && pct < 0.5 ? 'less than 1 percent' : `${Math.round(pct)} percent`;
}

/**
 * What the status line says about one color.
 * regionList = regions[index] (sorted by area, largest first). colorShare = the swatch share.
 * The covered share is the plain sum of the areas' shares (never renormalized, color-rules C1).
 * @returns {{state:'one'|'many'|'many-capped'|'small', count:number, shown:Array, covered:number, scattered:number, hasScattered:boolean, capped:number}}
 */
export function summarize(regionList, colorShare, { maxOutlined, scatteredMinShare }) {
  const list = Array.isArray(regionList) ? regionList : [];
  const count = list.length;
  const covered = list.reduce((sum, r) => sum + (Number(r.share) || 0), 0);
  const scattered = Math.max(0, (Number(colorShare) || 0) - covered);
  const shown = list.slice(0, maxOutlined).map((r, i) => ({ n: i + 1, share: r.share, area: r.area, bbox: r.bbox, points: r.points }));
  const state = count === 0 ? 'small' : count === 1 ? 'one' : count > maxOutlined ? 'many-capped' : 'many';
  return { state, count, shown, covered, scattered, hasScattered: count > 0 && scattered >= scatteredMinShare, capped: count > maxOutlined ? maxOutlined : 0 };
}

/**
 * RGBA dim for the overlay canvas: pixels of `index` fully transparent, everything else `dim` = [r,g,b,a] (0..255, the --region-dim token).
 * Reuses `into` (a Uint8ClampedArray of width*height*4) when given. selected = number of pixels of that color.
 */
export function maskPixels(labelMap, index, dim, into) {
  const n = labelMap.length;
  const data = into && into.length === n * 4 ? into : new Uint8ClampedArray(n * 4);
  const [dr, dg, db, da] = dim;
  let selected = 0;
  for (let i = 0, j = 3; i < n; i++, j += 4) {
    if (labelMap[i] === index) { data[j - 3] = 0; data[j - 2] = 0; data[j - 1] = 0; data[j] = 0; selected++; }
    else { data[j - 3] = dr; data[j - 2] = dg; data[j - 1] = db; data[j] = da; }
  }
  return { data, selected };
}

/** SVG path data through pixel centers (+0.5) for a flat [x0,y0,x1,y1,...] list. '' when fewer than 2 points. */
export function polygonPath(points) {
  if (!Array.isArray(points) || points.length < 4) return '';
  let d = '';
  for (let i = 0; i + 1 < points.length; i += 2) d += `${i ? 'L' : 'M'}${points[i] + 0.5} ${points[i + 1] + 0.5}`;
  return d + 'Z';
}

function inside(px, py, pts) {            // even-odd rule on pixel-center coordinates
  let c = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function edgeDist(px, py, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const ax = pts[j], ay = pts[j + 1], bx = pts[i], by = pts[i + 1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

/** A point inside the outline, far from its edges (coarse grid, then a finer one around the best cell). In label pixels, not +0.5-shifted. */
export function anchorFor(points, bbox) {
  const [cx, cy, cw, ch] = bbox;
  if (!Array.isArray(points) || points.length < 6) return [cx + cw / 2, cy + ch / 2];   // no outline (e.g. the background frame): bbox center
  const pts = points.map((v) => v + 0.5);
  const [bx, by, bw, bh] = bbox;
  let best = null, bestD = -1;
  const scan = (x0, y0, w, h, N) => {
    for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
      const px = x0 + ((ix + 0.5) / N) * w, py = y0 + ((iy + 0.5) / N) * h;
      if (!inside(px, py, pts)) continue;
      const d = edgeDist(px, py, pts);
      if (d > bestD) { bestD = d; best = [px, py]; }
    }
  };
  scan(bx, by, bw + 1, bh + 1, 14);
  if (best) scan(best[0] - bw / 14, best[1] - bh / 14, (2 * bw) / 14, (2 * bh) / 14, 8);
  if (!best) {                                   // a sliver with no grid cell inside: use the average of its points
    let sx = 0, sy = 0; const n = pts.length / 2;
    for (let i = 0; i < pts.length; i += 2) { sx += pts[i]; sy += pts[i + 1]; }
    best = [sx / n, sy / n];
  }
  return best;
}

/**
 * Keep badges apart. anchors = [[x,y]...] in label pixels, w/h = label size, boxW/boxH = displayed size in CSS px, size = badge diameter in CSS px.
 * Returns [{x,y}] in percent of the photo (0..100), moved at most a few badge sizes and never outside the photo.
 */
export function placeBadges(anchors, w, h, boxW, boxH, size) {
  const gap = size + 4, half = size / 2;
  const placed = [];
  const steps = [[0, 0]];
  for (let r = 1; r <= 4; r++) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) steps.push([dx * r * gap, dy * r * gap]);
  for (const [ax, ay] of anchors) {
    const px = (ax / w) * boxW, py = (ay / h) * boxH;
    let pick = null;
    for (const [dx, dy] of steps) {
      const x = Math.max(half, Math.min(boxW - half, px + dx)), y = Math.max(half, Math.min(boxH - half, py + dy));
      if (placed.every((p) => Math.hypot(p.px - x, p.py - y) >= gap)) { pick = { px: x, py: y }; break; }
    }
    pick = pick || { px: Math.max(half, Math.min(boxW - half, px)), py: Math.max(half, Math.min(boxH - half, py)) };
    placed.push(pick);
  }
  return placed.map((p) => ({ x: (p.px / boxW) * 100, y: (p.py / boxH) * 100 }));
}
