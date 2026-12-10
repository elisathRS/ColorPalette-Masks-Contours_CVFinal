// Generates the "How well it works" section of public/how-it-works.html and public/css/eval-colors.css from public/eval/results.json.
// Static output, no timestamps: running it twice gives identical files. Run by hand: npm run build:eval-page (not part of any deploy).
// Copy and structure: docs/ux-spec.md section 11.3. Class names: public/css/app.css section 19.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RESULTS = join(ROOT, 'public/eval/results.json');
const PAGE = join(ROOT, 'public/how-it-works.html');
const CSS = join(ROOT, 'public/css/eval-colors.css');
const START = '<!-- eval:start -->';
const END = '<!-- eval:end -->';
const REPO_DOC = 'https://github.com/elisathRS/ColorPalette-Masks-Contours_CVFinal/blob/main/docs/evaluation.md';
const LINK_TAG = '<link rel="stylesheet" href="/css/eval-colors.css">';

// format.js is an ES module in a package without "type": silence Node's one-line reparse warning.
process.removeAllListeners('warning');
const { labelTextFor, parseHex } = await import('../../public/js/color/format.js');

// ---- formatting (the e2e test repeats these rules on purpose; keep both in step) ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dec1 = (n) => String(Math.round(n * 10) / 10);                       // 0.4692 -> "0.5", 2 -> "2"
const pct0 = (n) => String(Math.round(n));
const patches = (n) => { const t = dec1(n); return t === '1' ? '1 patch' : `${t} patches`; };
const sharePct = (s) => { const p = Math.round(s * 100); return p === 0 && s > 0 ? '<1%' : `${p}%`; };
const numOf = (id) => String(parseInt(id, 10));
const SPACE_NAMES = { lab: 'Natural', rgb: 'Simple' };

function resultLabel(img) {
  const n = img.missedColors;
  let missed = `Missed ${n} ${n === 1 ? 'color' : 'colors'}`;
  if (img.found % 1 !== 0) {   // found is a mean over runs, not a whole number
    const about = Math.round(img.total - img.found);
    missed = img.found >= img.total - 0.5 ? 'Missed a color in some runs' : `Missed about ${about} ${about === 1 ? 'color' : 'colors'}`;
  }
  switch (img.status) {
    case 'ok': return 'All colors found, counts right';
    case 'counts-off': return 'All colors found, patch counts off';
    case 'missed': return missed;
    case 'missed-and-counts-off': return `${missed}, counts off`;
    default: throw new Error(`unknown status ${img.status} for ${img.id}`);
  }
}

const usedHex = new Set();
function swatch(hex, name, share) {
  const up = hex.toUpperCase();
  usedHex.add(up);
  const text = labelTextFor(parseHex(up));
  const pct = sharePct(share);
  const spoken = pct.replace('%', ' percent').replace('<1', 'less than 1');
  const label = name ? `${up}, ${name}, ${spoken}` : `${up}, ${spoken}`;
  const meta = name ? `<span>${esc(name)}</span><span>${pct}</span>` : `<span>${pct}</span>`;
  return `<li class="swatch sw-${up.slice(1)}" data-text="${text}" aria-label="${esc(label)}"><span class="swatch__chip"><span class="swatch__hex">${up}</span></span>` +
    `<span class="swatch__meta"><span class="swatch__share">${meta}</span></span></li>`;
}

function patchRange(runs) {
  const lo = Math.min(...runs), hi = Math.max(...runs);
  return lo === hi ? patches(lo) : `${lo} to ${patches(hi)}`;
}

function card(f, img, n) {
  const id = `wrong-${n}`;
  const num = numOf(img.id);
  let right, said;
  if (f.kind === 'palette') {
    right = `<ul class="fail-card__swatches" role="list">${img.trueColors.map((c) => swatch(c.hex, c.name, c.share)).join('')}</ul>`;
    said = `<ul class="fail-card__swatches" role="list">${img.appColors.map((c) => swatch(c.hex, null, c.share)).join('')}</ul>`;
  } else {
    right = `${esc(img.target.name)}: ${patches(img.target.truePatches)}`;
    const runs = img.target.appAreasRuns;
    said = `${esc(img.target.name)}: ${patchRange(runs)}${Math.min(...runs) === Math.max(...runs) ? '' : ' (it varied between runs)'}`;
  }
  const overlay = f.overlayFile
    ? `\n        <figure><img src="${esc(f.overlayFile)}" alt="The same image with the app’s outlines drawn on it" width="${img.width}" height="${img.height}" loading="lazy"><figcaption>The app’s outlines</figcaption></figure>`
    : '';
  return `    <article class="fail-card" id="${id}" aria-labelledby="${id}-title">
      <h4 id="${id}-title">${esc(f.title)}</h4>
      <div class="fail-card__figures">
        <figure><img src="${esc(img.file)}" alt="${esc(img.alt)}" width="${img.width}" height="${img.height}" loading="lazy"><figcaption>Test image ${num}: ${esc(img.name)}</figcaption></figure>${overlay}
      </div>
      <dl class="fail-card__facts">
        <dt>The right answer</dt>
        <dd>${right}</dd>
        <dt>What the app said</dt>
        <dd>${said}</dd>
        <dt>Why</dt>
        <dd>${esc(f.why)}</dd>
      </dl>
      <a class="fail-card__back" href="#results-table">Back to the results table</a>
    </article>`;
}

function build(r) {
  const s = r.summary;
  if (r.images.length !== s.imageCount) throw new Error('images.length != summary.imageCount');
  const byId = new Map(r.images.map((i) => [i.id, i]));
  const whyLink = new Map(r.failures.map((f, i) => [f.imageId, `#wrong-${i + 1}`]));
  const limit = r.deltaELimit.toFixed(1);

  const rows = r.images.map((img) => {
    const link = whyLink.get(img.id);
    return `      <tr role="row">
        <th scope="row" role="rowheader"><span class="results-table__image"><img class="results-table__thumb" src="${esc(img.thumb)}" alt="${esc(img.alt)}" width="96" height="72" loading="lazy"><span class="results-table__name">${esc(img.name)}</span></span></th>
        <td role="cell" data-label="True colors">${img.total}</td>
        <td role="cell" data-label="Colors found">${dec1(img.found)} of ${img.total}</td>
        <td role="cell" data-label="Patch count error">${patches(img.countMae)}</td>
        <td role="cell" data-label="Result"><span class="results-table__result" data-status="${img.status}">${esc(resultLabel(img))}</span>${link ? ` <a class="results-table__why" href="${link}">See why</a>` : ''}</td>
      </tr>`;
  }).join('\n');

  const cards = r.failures.map((f, i) => card(f, byId.get(f.imageId), i + 1)).join('\n');
  const k = r.settings.k, space = SPACE_NAMES[r.settings.space] || r.settings.space;

  return `${START}
  <h2 id="how-well">How well it works</h2>
  <p>To check the app, it was run on ${s.imageCount} test images. Each image was run ${s.runsPerImage} times, and the numbers are averages over those runs. A program drew each one, so the right answer is known: which colors it holds and how many patches each color forms. The images look like what a quilter might photograph: patchwork, printed fabric, soft light and shadow. They are not real photographs, so a real photo can score lower.</p>

  <h3 id="measures">What was measured</h3>
  <dl class="defs">
    <dt>Palette accuracy</dt>
    <dd>The share of the true colors that the app found. A true color counts as found when the palette holds a color within ${limit} ΔE of it. ΔE (say “delta E”) 2000 is a standard score for how different two colors look to people: the lower it is, the closer they look.</dd>
    <dt>Patch count error</dt>
    <dd>For one chosen color in each image, how far the app’s patch count is from the true count, averaged over all images (mean absolute error, in patches). “Exact” is the share of images where the count is exactly right, averaged over ${s.runsPerImage} runs.</dd>
  </dl>

  <h3 id="score">The score</h3>
  <dl class="score">
    <div class="score__item"><dt>Palette accuracy</dt><dd>${pct0(s.paletteAccuracyPct)}<span class="score__unit">%</span><small>${dec1(s.foundColors)} of ${s.trueColors} true colors found, on average over ${s.runsPerImage} runs</small></dd></div>
    <div class="score__item"><dt>Patch count error</dt><dd>${dec1(s.countMae)}<span class="score__unit"> ${dec1(s.countMae) === '1' ? 'patch' : 'patches'} on average</span><small>across ${s.countedColors} images</small></dd></div>
    <div class="score__item"><dt>Exact patch counts</dt><dd>${pct0(s.countExactPct)}<span class="score__unit">%</span><small>${dec1(s.countExactN)} of ${s.countedColors} images counted exactly, on average over ${s.runsPerImage} runs</small></dd></div>
  </dl>
  <p>The two worst images are explained in <a href="#wrong">Where it gets it wrong</a>.</p>

  <h3 id="results">Results for each image</h3>
  <table class="results-table" id="results-table" role="table" aria-labelledby="results-caption">
    <caption id="results-caption">Results for each of the ${s.imageCount} test images.</caption>
    <thead role="rowgroup">
      <tr role="row">
        <th scope="col" role="columnheader">Image</th>
        <th scope="col" role="columnheader">True colors</th>
        <th scope="col" role="columnheader">Colors found</th>
        <th scope="col" role="columnheader">Patch count error</th>
        <th scope="col" role="columnheader">Result</th>
      </tr>
    </thead>
    <tbody role="rowgroup">
${rows}
    </tbody>
  </table>
  <p class="note" id="limits">These images were drawn by a program under tidy lighting. Real photos add glare, folds, angle and printed fabric, so expect the app to find fewer colors and to miscount patches more often. The score shows how well the method works, not a promise for every photo.</p>

  <h3 id="wrong">Where it gets it wrong</h3>
  <p>These two images fared worst. For each one: the right answer, what the app said, and why in plain words.</p>
${cards}

  <p id="source">The numbers come from running the app’s own method on each test image, with the default settings: ${k} colors, ${esc(space)} matching, ${r.settings.photoSize} pixel photos. Each image was run ${r.settings.runsPerImage} times, and counts of colors found and of patches are averages over those runs. Raw results: <a href="/eval/results.json" aria-label="results.json (raw data file)">results.json</a>. How the images were made: <a href="${REPO_DOC}" rel="noopener">docs/evaluation.md</a> on GitHub.</p>
  ${END}`;
}

const r = JSON.parse(readFileSync(RESULTS, 'utf8'));
const section = build(r);

let html = readFileSync(PAGE, 'utf8');
const a = html.indexOf(START), b = html.indexOf(END);
if (a >= 0 && b > a) {
  const lineStart = html.lastIndexOf('\n', a) + 1;   // keep the marker's own indent
  html = html.slice(0, lineStart) + '  ' + section + html.slice(b + END.length);
} else {
  const anchor = '  <h2 id="opencv">';
  if (!html.includes(anchor)) throw new Error('anchor h2#opencv not found');
  html = html.replace(anchor, `  ${section}\n\n${anchor}`);
}
if (!html.includes(LINK_TAG)) html = html.replace('<link rel="stylesheet" href="/css/app.css">', `<link rel="stylesheet" href="/css/app.css">\n  ${LINK_TAG}`);
writeFileSync(PAGE, html);

const css = '/* Generated by tests/eval/build-page.mjs from public/eval/results.json. Do not edit. One rule per swatch color (no inline styles: CSP). */\n' +
  [...usedHex].sort().map((h) => `.sw-${h.slice(1)} { --c: ${h}; }`).join('\n') + '\n';
writeFileSync(CSS, css);
console.log(`eval page: ${r.images.length} rows, ${r.failures.length} cards, ${usedHex.size} swatch colors`);
