# Color rules (owner: Alex)

Sources: `knowledge/color-science-expert/docs/01..04`, OpenCV `colors.markdown` (4.13.0), WCAG 2.2 (relative luminance, SC 1.4.3), CSS Color 4 §20.
Code: `public/js/color/format.js`. Tests: `tests/unit/color-format.test.mjs`. Fixture: `tests/fixtures/four-colors.*`.

## Defaults (proposed through Atlas for `js/app/config.js`)
| Setting | Default | Allowed | Why |
|---|---|---|---|
| `k` | **6** | 2-12 (clamp) | Six covers a typical photo's dominant colors; 12 starts to make near-duplicates. |
| `colorSpace` | **`lab`** | `lab` \| `rgb` | Euclidean distance in Lab tracks perceived difference better than in RGB; cost is one extra `cvtColor`. `rgb` is the fallback/simple mode. Stored in `params`. |
| `maxSide` | **200** | 100-400 | Downscale with `INTER_AREA` before k-means (speed; shares stay stable). |
| `attempts` | **3** | 1-5 (clamp) | k-means is random; 3 restarts give stable results at small cost. |
| `alphaThreshold` | **128** | 0-255 | Pixels with alpha < 128 are skipped before clustering. If none remain, `BAD_INPUT`. |

## Color object (frozen)
`{ rgb:[int 0-255 x3], hex:'#RRGGBB' uppercase, share:0-1 }`. `rgb` is rounded and clamped from float centers; `hex` is always derived from `rgb`.
Sorted by `share` descending, ties by `hex`. Shares sum to 1 (+-0.0005 from rounding to 4 decimals). Display via `formatShare` (whole percent;
use `formatShares` when the labels must add up to exactly 100%).

## Lab handling (for Iris, with `color-convert.js`)
- OpenCV Lab is D65 and linearizes sRGB first. 8-bit scaling: `L*255/100`, `a+128`, `b+128`. 8-bit round trips lose up to 7 levels
  ((0,255,0) -> (7,255,3)), so convert k-means centers back **in float** (`unlab8` then a 1x1 `CV_32FC3` Mat + `COLOR_Lab2RGB`, x255, round, clamp).
- CSS `lab()` is D50: never put OpenCV Lab numbers in CSS. Send `hex`.

- **Decision (review of Iris's pipeline, round 1): float CIE Lab clustering is accepted.** The worker converts `RGB/255` to `CV_32FC3` Lab, clusters there, and
  `lab8ToRgb(L*255/100, a+128, b+128)` keeps the 8-bit signature but inverts in float. This is better than 8-bit Lab (which weights L 2.55x). The 8-bit
  scaling is only the interface convention, applied consistently both ways. Shares are exact `count/n` (the 4-decimal rounding is for display/storage only).

## Near-duplicate centers (advisory for Iris)
Knowledge note 04 says "merge at ΔE2000 < 3"; the color-science skill says "hint, don't merge". **Decision: the worker does not merge.**
Reasons: the contract and the smoke test promise k colors for k; silent merging changes the meaning of the user's k and hides the cause.
Instead the main thread calls `nearDuplicates(colors, 3)` (ΔE76 < 3) and shows "Two colors look almost the same. Try fewer colors."
The worker should still drop empty clusters (count 0) and renormalize shares. A later, opt-in merge is possible but is a new decision.

## Tests
Smoke (k=4 on `four-colors.png`): sort both lists, each color within **ΔE76 < 3 or +-4 per channel** of the expected one, share **0.25 +- 0.02**.
Never compare unsorted (k-means order is random).

## Labels on swatches
Text is black or white, whichever has the higher WCAG contrast (`labelTextFor` returns `'dark'|'light'`, for CSS `data-text`). Worst case over
sRGB is about 4.58:1, so >= 4.5:1 always holds (unit test samples the whole cube). Swatches get a 1px hairline (SC 1.4.11); HEX is always visible
(SC 1.4.1). Accessible name: `swatchAccessibleName` (ux-spec 6.4: "Color 1 of 5, #264653, dark teal, 31 percent"; shares under 0.5% say "less than 1 percent"). `describeColor` treats hue 10-40 deg as orange (so #E76F51 reads "orange", not "red").

## Identical swatches (decision, round 1 review)
Rule: after rounding centers to RGB and dropping empty clusters, the worker **merges centers with the exact same HEX** (sum their shares, keep one entry), then sorts.
"k in <= k out" stays honest, no duplicate swatches or duplicate HEX in stored palettes. This is lossless (the colors are identical), so it does not conflict with the
no-merge rule, which still applies to *near* duplicates (different HEX, ΔE76 < 3): those stay separate and the main thread shows the hint.

## Where this color appears (regions) — color rules
Feature: for a selected swatch, show the connected patches of the photo whose k-means label is that color. Everything below was measured with real
opencv.js 4.13.0 in Node on `tests/fixtures/discs-on-brown.*` and `discs-with-yellow.*` (generator: `tests/fixtures/make-region-fixtures.mjs`).
Pipeline for Iris: per label, build a `CV_8U` mask -> `MORPH_OPEN` 3x3 `MORPH_RECT` -> `connectedComponentsWithStats` (8-connectivity) -> keep components
with `area >= minPx` -> contours of the kept components for outlines. Never re-assign the pixels the open removed to another color.

### 1. Defaults (proposed through Atlas for `js/app/config.js`)
| Setting | Default | Range | Why |
|---|---|---|---|
| `regionMinShare` | **0.005** (Atlas proposal accepted) | 0.002-0.02 | Fraction of **sampled pixels `n`** (not of raw image area, so transparent pixels don't shrink the bar; equal when nothing is transparent). 200 px at 200x200, 600 px at 400x300: both about 7 % of the image width squared, so the same on-screen size at any maxSide. It matches the swatch rule (shares under 0.5 % already read "<1 %"), so a region never appears that the palette would call "less than 1 percent". |
| `minPx` (derived) | `max(9, ceil(regionMinShare * n))` | – | The 9 px floor (= the 3x3 kernel) only matters for tiny inputs (< 1800 px sampled). |
| `regionOpen` | **3** (3x3 `MORPH_RECT`, one iteration) | 3 only | Salt-and-pepper from noisy JPEGs is 1-2 px wide at any scale, and the image is already `INTER_AREA`-downscaled, so a fixed 3x3 is right at 200 and at 400 px. A 3x3 open removes anything thinner than 3 px and keeps discs down to r = 2. 5x5 would erase 4 px features (thin stems, text, hairlines) that a user may want to see, so don't go bigger. |

Evidence (k=3, Lab, `discs-on-brown`, 40 000 px):
- Fixture noise sigma 6 (+ 40 speckles): raw orange mask = **44 contours**; after open = 4 (3 discs + the r5 disc, 77 px); after `minPx` (200) = **3**.
- Extra noise (total sigma about 13): same result. At total sigma about 21 k-means itself splits the brown, so the open can't help: that is a palette
  problem, not a region problem (the raw mask of the noisy brown cluster had 1531 contours; after open 4; after `minPx` 1).
- Open shaves 4-12 px off a disc (0.1-0.4 % of its area). Region shares are therefore stored from the **opened** mask and are 0.0003 lower than analytic.
- Use the component **pixel count** (`CC_STAT_AREA`) for region share, not `cv.contourArea`. With `RETR_EXTERNAL` the brown background "has" area
  39 601 (99 % of the image) because holes are ignored, while it really holds 32 135 px (80.3 %). `contourArea` also underestimates solid discs by about 3 %.
  Use contours only to draw the outline (`RETR_EXTERNAL`; skip the outline of a region that is the whole-image frame).
- **Highlight vs outline (Atlas ruling, 2026-12-10).** The highlight (what stays undimmed) is **all** pixels with `labelMap == i`, scattered spots included. Outlines, badges
  and the area count come only from the kept areas (opened, >= `minPx`). Loom builds the highlight from `labelMap`, not from `regions`. The gap between the two is the
  "scattered" share (color share minus covered share), so the status text stays honest. The dim is an overlay canvas drawn from the label map; the photo `<img>` is never filtered.

### 2. What to tell users (do not mislead)
Two different numbers exist and must not share a label:
- **Color share** (palette, frozen): pixels whose nearest swatch is this color / all sampled pixels. Includes scattered pixels and small areas. Shown as today.
- **Region share** (new): pixels of one connected patch / all sampled pixels. Shares of the kept regions add up to at most the color share; the rest is "scattered".
  Fixture: orange color share 14.4 %, three regions 7.1 + 4.5 + 2.5 = 14.1 %, scattered 0.3 % (speckles + the tiny disc). Do not renormalize, and do not rescale the palette shares.

Copy rules (for Wren/Loom through Atlas):
- Say "closest to this color", never "this is the color of that object". k-means assigns every pixel to its nearest swatch; the swatch is a cluster **mean**.
- Header: "3 areas, 14% of the photo" (sum of kept regions, whole percent via `formatShares`-style rounding). Per region (optional): "7% of the photo". Under
  0.5 % say "less than 1 percent" (existing `formatShare`).
- If scattered share is >= 1 % show one quiet line: "Plus small scattered spots (1%) not outlined." If no region survives: "No larger area for this color. It appears as small scattered spots."
- Never show a region share as a share **of that color** unless the label says so ("this area is 49 % of the orange"). Default is share of the photo.
- Accessible name for a region (a11y): "Orange area 1 of 3, 7 percent of the photo".

Merged hues (the banana case). `discs-with-yellow`: with k=3 the yellow disc (#F2C82E, 2.5 %) has no cluster and joins orange. The orange swatch becomes
#F29729 (cluster mean: dE76 6.5 from true orange #F28C28, **29.4 from the yellow**). The banana is outlined as an "orange" area and its swatch is not its color.
- This is correct k-means behavior, not a bug. Don't merge or re-split silently (same stance as near duplicates).
- Recommended, cheap, optional: per kept region, compute the mean Lab of its pixels and the dE76 to the swatch center. If dE76 >= **15** (proposal;
  fixture: merged yellow 29, ordinary orange regions about 6.5, clean fixture < 1; *unverified* on real photos), mark the region "different shade" and show once:
  "This area is a different shade from the swatch. Try more colors." The same hint family as near duplicates (`nearDuplicates`, dE76 < 3): advise, don't alter the palette.
- Test expectation (fixture): `discs-with-yellow` returns the merged swatch within ±4 per channel / dE76 < 3 of #F29729 **or** (if k-means lands differently) any
  3-swatch palette; the assertion that matters is "3 orange-ish regions, none for a separate yellow".

### 3. Fixtures (exact expectations)
Both are 200x200, seeded, Gaussian noise sigma 6 per channel, 40 isolated orange speckle pixels, one tiny orange disc (r5, 81 px). Params `k=3, lab, attempts=3, regionMinShare=0.005, regionOpen=3`. Expectations live in the `.json` next to each PNG.
| Fixture | Colors (sorted) | Regions kept | Dropped |
|---|---|---|---|
| `discs-on-brown` | #6B4A2F 0.8034, #F28C28 0.1436, #3FA34D 0.0530 | brown 1 (0.8034), orange **3** (0.0705, 0.0448, 0.0252), green 1 (0.0530) | tiny disc (77 px, 0.0019) and 40 speckles: in the orange color share, not in any region |
| `discs-with-yellow` | #6B4A2F 0.8034, **#F29729** 0.1436, #3FA34D 0.0530 | same counts and shares; the 0.0252 region is the yellow disc | same |
Tolerances: color within ±4 per channel or dE76 < 3; color share ±0.01; region share ±0.003; region count **exact**; region centroid ±2 px
(discs at (52,52) r30, (150,48) r24, (48,150) r18; green (148,148) r26). Sort colors by hex and regions by share before comparing.
Total region count is 5 (1 + 3 + 1). A pipeline without the open yields 44 orange components; without `minPx` it yields 4.

### 4. Outlines over arbitrary photos (for Sable, via Atlas)
A single outline color fails on some photo (white vanishes on snow, black on night shots), and a palette-colored outline vanishes on its own region.
- Use a **two-tone casing**: draw a **black** stroke 4 px wide first, then a **white** stroke 2 px on top, same path, both **opaque**, round joins. Visible result: 2 px white with 1 px black on each side.
  At least one of the two always contrasts with the pixels next to it, so the outline is a graphical object that meets SC 1.4.11 (3:1). Measured worst case over the sampled sRGB cube
  (and the gray ramp): **4.58:1** (opaque), 4.32:1 if the black casing is 85 % alpha. Never go below alpha 0.85, never make the white translucent.
- **Fade (measured, gray ramp, worst case over backgrounds).** If the whole outline layer fades at opacity a (both tones scale together), best-tone contrast is
  4.61:1 at a=1, 3.97:1 at 0.85, 3.30:1 at 0.70, about 3:1 at 0.64, 2.42:1 at 0.5. (The 4.32:1 above is for a translucent casing under an opaque core.) SC 1.4.11 judges the
  resting state, so a fade would not fail, but **decision: outlines and badges never animate** (they appear at opacity 1 at once). Only the dim fades (150 ms, instant under reduced motion).
  Resting outline opacity must be exactly 1.
- Single color alternatives don't work: white alone is 1.0:1 on white, black alone 1.0:1 on black.
- Never use the swatch color or a tint for the stroke, and never tint or recolor the highlighted region. The photo stays true-color (CLAUDE.md). To emphasize, dim the **other** pixels (black overlay) and leave the selected pixels untouched.
- Widths are CSS px at the displayed size (scale the 200-400 px worker contours up to the image box). Don't scale the stroke with the image; keep it constant, with `vector-effect: non-scaling-stroke` if SVG is used.
- Pair the outline with a non-color cue (SC 1.4.1): the area count and share text in the panel, plus the HEX of the selected swatch.
- For several outlined colors at once, distinguish them by the selected swatch only (one color at a time); don't introduce a second hue.
