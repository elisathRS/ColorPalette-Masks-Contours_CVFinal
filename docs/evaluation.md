# Evaluation: test set, ground truth and score (owner: Alex)

Course rubric: "a test set of at least 20 images with known right answers", the app's score on the How it works page, and two images where it gets it wrong, with the reason.
This doc defines the set and the two measures. Vera implements the scorer (`tests/eval/`), Loom/Wren show the numbers.

## 1. Files
| File | What |
|---|---|
| `tests/eval/make-eval-set.mjs` | Deterministic generator (seeded PRNG per image, plain Node, no npm deps). `node tests/eval/make-eval-set.mjs` |
| `public/eval/images/NN-slug.png` | 26 images, 300 to 400 px on the long side (public so the How it works page can show them) |
| `public/eval/truth.json` | Ground truth, frozen contract below |

Determinism: running the generator twice gives byte-identical PNGs and JSON (checked with `sha256sum` over `public/eval`). The PNG bytes also depend on the
zlib deflate output of the Node version (tested on Node 22); if a different Node changes only the PNG bytes, the pixels are still identical.

## 2. How the images are made (so the score means something)
Each image is a stack of shapes painted with **base paint colors**, then made to look like a casual photo: soft anti-aliased and slightly wavy edges,
vignette, a lighting gradient, cast shadows and highlights, blotchy low-frequency texture, weave or wood grain, a small Gaussian blur (0.7 to 1.2 px) and per-pixel
noise (sigma 2.5 to 4.2 levels). Nothing is flat. The set was **not** tuned to make the app fail: hard cases are ordinary photo situations, and the scorer finds the failures.

Variety: fabrics (stripes, polka dots, gingham, nine-patch, triangle and brick quilts, denim patchwork, floral print, a folded stack), objects on a background
(mug, lemons, apples, buttons, jelly beans, plate, glossy balls), landscapes (coast bands, sunset, trees, leaves, daisies) and hard cases (listed in section 7).

| id | size | true colors | target color | areas | closest true pair, ΔE2000 | photo |
|---|---|---|---|---|---|---|
| 01-ticking-stripes | 360x270 | 3 | navy blue | 3 | 25.1 | Navy and mustard striped fabric |
| 02-polka-dots | 360x270 | 3 | white | 6 | 36.9 | Teal fabric with white and coral dots |
| 03-gingham | 360x270 | 3 | red | 12 | 28.4 | Red gingham check |
| 04-nine-patch-quilt | 360x360 | 5 | rust | 4 | 22.8 | Nine-patch quilt block |
| 05-half-square-triangles | 360x270 | 3 | rust | 6 | 42.0 | Quilt of rust and indigo triangles |
| 06-brick-patchwork | 360x270 | 6 | sage green | 4 | 7.9 | Brick patchwork of five fabrics |
| 07-red-mug-on-wood | 360x270 | 4 | mug red | 1 | 18.5 | Red mug on a wooden table |
| 08-lemons-in-bowl | 360x270 | 4 | lemon yellow | 3 | 25.7 | Three lemons above a blue bowl |
| 09-apples-on-green-cloth | 360x270 | 3 | apple red | 4 | 26.3 | Four red apples and one green apple |
| 10-buttons-on-linen | 360x270 | 4 | coral | 5 | 31.5 | Coral and teal buttons on linen |
| 11-coast-bands | 360x270 | 5 | sand | 1 | 17.4 | Coast with sky, hills, sea and sand |
| 12-sunset-mountains | 400x300 | 4 | sun yellow | 1 | 18.4 | Sunset over two mountain ridges |
| 13-trees-and-meadow | 360x270 | 4 | fir green | 4 | 30.0 | Four fir trees on a meadow |
| 14-autumn-leaves | 360x270 | 4 | orange leaf | 5 | 21.6 | Orange, red and yellow leaves on soil |
| 15-daisies | 360x270 | 3 | center yellow | 3 | 29.1 | Three daisies in grass |
| 16-shadow-across-stripes | 360x270 | 3 | red | 2 | 42.1 | Blue cloth with red stripes, diagonal shadow |
| 17-two-close-beiges | 360x270 | 3 | ecru beige | 4 | 4.1 | Two nearly matching beige fabrics |
| 18-thin-lines-and-squares | 360x270 | 4 | blue square | 1 | 28.6 | Paper grid with thin red lines and two squares |
| 19-tiny-buttons-and-ribbon | 360x270 | 3 | orange | 3 | 28.5 | Three small orange buttons on gray cloth |
| 20-white-plate-on-gray | 360x270 | 3 | blue rim | 1 | 6.7 | White plate with a blue rim on a light table |
| 21-folded-fabric-stack | 300x400 | 5 | mustard | 1 | 24.9 | Stack of five folded fabrics |
| 22-jelly-beans | 360x270 | 4 | pink | 4 | 30.9 | Pink, green and purple jelly beans |
| 23-denim-patchwork | 360x270 | 6 | dark denim | 1 | 4.1 | Patchwork of six denim blues |
| 24-floral-print | 360x270 | 4 | cream | 6 | 24.1 | Pink floral print with cream blooms |
| 25-glossy-balls | 360x270 | 3 | ball red | 1 | 35.5 | Red and blue glossy balls on a gray floor |
| 26-quilt-in-window-light | 360x360 | 4 | cream | 3 | 23.5 | Four-fabric quilt with sun and shadow |

100 true colors in 26 images. Every image has at most 6 true colors (the fixed k).

## 3. How truth is defined
Truth is read from the **class map** (which paint each pixel really is, before lighting, blur and noise), never from the final pixels.
- `colors[]`: the base (unlit) paint colors with their exact pixel share. A paint is listed only if its share is **at least 0.5 %** (the engine's own limit and the "less than 1 percent" line in the UI); smaller paints are named in `notes` and not scored. Sorted by share descending.
- The lit pixels of a paint differ from its base color (vignette, shade, shadow, highlight). That gap is part of what the test measures.
- `target`: the color a user would pick for "Show in photo". `target.areas` is the number of separate blobs drawn. The generator **checks** it: it labels the class map (8-connectivity) and requires exactly that many components that are at least 0.6 % of the image and survive two 3x3 erosions (the engine limits are 0.5 % and an opening 3x3, with margin). It stops with an error if the drawing disagrees.
- Sub-limit specks of the target color (tiny holes, sequins, thin leaves) are **not counted** and `notes` says how many (generated text).
- `notes` also states the closest pair of true colors in ΔE2000, so you can see how hard the palette task is.

### Contract (frozen after hand-off, change only through Atlas)
```
{ "version":1, "generator":"tests/eval/make-eval-set.mjs", "params":{ "k":6, "colorSpace":"lab" },
  "images":[ { "id":"01-slug", "file":"images/01-slug.png", "title":"plain words",
    "colors":[ { "name":"...", "rgb":[r,g,b], "share":0..1 } ],
    "target":{ "name":"...", "rgb":[r,g,b], "areas":int }, "notes":"..." } ] }
```
`file` is relative to `public/eval/`. Colors are sorted by share. `areas` is an integer from 1 to 12.

## 4. Choosing k: fixed k = 6
Every image is run with **k = 6**, the shipped default (`DEFAULT_SETTINGS.k`), `colorSpace: lab`, `maxSide: 200`, `attempts: 3`, `regionMinShare: 0.005`.
Why fixed: the score then describes the app a user gets by pressing Extract, and k is not leaked from the answer key (using k = number of true colors would tell the engine the answer).
Why 6 is fair: no image has more than 6 true colors, so a perfect clustering fits; lighting, shadow and noise compete for the spare slots, which is the real-photo difficulty.
Two images (06, 23) use all six slots on purpose, so one extra cluster for a shadow costs them a color.

## 5. The two measures
Run each image **5 times** (k-means is random) and report the mean over runs; for the page also show the worst image.

### Measure 1: palette accuracy (colors found)
1. For one run, compute ΔE2000 (Sharma 2005, D65 sRGB to Lab, the same code as the generator) between every true color and every palette color.
2. **One-to-one matching:** sort all pairs by ΔE ascending and take a pair if neither color is used yet and ΔE <= **T = 10**. Each palette color can explain only one true color.
3. A true color is **found** if it was matched.
4. Per image: found / true colors. Over the set (headline): total found / **100** true colors. Also report the macro mean of the per-image fractions.

Why T = 10: the palette color is a cluster **mean of lit pixels**, so it is not the base paint. Vignette (up to 40 %), gradients and noise move a mean by roughly ΔE2000 3 to 7 (estimate from the lighting settings, not measured against the engine yet); a shadow that
cuts light to 40 % moves it far beyond. ΔE2000 near 2 is just visible side by side, 10 is "clearly a different color but the same family" (a person would call it the same fabric under uneven light). Smaller T would score lighting, not clustering;
larger T would let blue pass for teal. Why one-to-one: without it, one palette color would match both of a close pair (images 17 and 23 have true pairs at ΔE 4.1, 6.7 and 7.9), and a shortage of colors would look like a success.

### Measure 2: area count for Show in photo
1. Take the palette color nearest to `target.rgb` by ΔE2000 (any distance; no T here, so a missing color is a real failure).
2. `count` = number of regions the engine returns for that color (`computeRegions`: opening 3x3, minimum 0.5 % of sampled pixels and 9 px, 8-connectivity, at most 12).
3. Error = `|count - target.areas|`.
4. Report **mean absolute error** (MAE) over the 26 images and **% exact** (error 0). Also print, per image, whether the nearest palette color was within T of the target (so "wrong color" and "wrong count" can be told apart).

### Tolerances
| What | Tolerance |
|---|---|
| Palette color matches a true color | ΔE2000 <= 10, one-to-one |
| Area count | exact (0) is a pass; MAE shows partial credit |
| Shares | not scored here (lit pixels move shares across boundaries); shares are in the truth for display and sanity checks |

## 6. Regenerating and checking
```bash
node tests/eval/make-eval-set.mjs                       # writes public/eval/
find public/eval -type f | sort | xargs sha256sum       # run twice and compare
```
If a scene or the engine limits change, regenerate, review the diff of `truth.json`, and ask Atlas before changing the contract.

## 7. Hard cases in the set (what to expect, not yet measured)
These are **predictions to check with the scorer**; none were run against the engine when this was written.
| Image | Situation | What may go wrong |
|---|---|---|
| 16 shadow across stripes | Shadow cuts light to about 40 % across blue, red, cream | Shadowed blue (and red) may become their own clusters, using slots and leaving a true color unfound; the red count may change |
| 17 two close beiges | Cream and ecru differ by ΔE2000 4.1 | One cluster may serve both beiges, so the circles are not found as areas |
| 23 denim patchwork | Six blues, closest pair ΔE 4.1, uses all of k | Neighbouring denims merge or one patch is split by lighting |
| 20 white plate | Near-neutral plate and table (ΔE 6.7) | White and gray table merge |
| 18 thin lines | 3 px lines, under 2 px after downscale | Line color disappears from the palette |
| 19 tiny buttons | Each button is about 0.7 % of the image | The 0.5 % limit plus the opening may drop a button |
| 10 buttons on linen | Button holes are 28 px each | Hole color is not found (listed in truth on purpose, about 0.9 %) |
| 09 apples | Light green apple close to the green cloth | Apple merges into the cloth |

The two "gets it wrong and why" images for the rubric must come from the actual scorer output. Pick the two with the largest error, look at the palette and region outlines, and write the reason from what is seen (for example "shadow became its own cluster").

## 8. Limits of this test set
- Synthetic: shapes are simple and noise is Gaussian. It tests clustering and region logic under lighting, not JPEG artifacts, lens effects or real fabric weave.
- 26 images and 100 colors: a change of one color moves the headline by 1 point; do not read differences under 2 to 3 points.
- Truth colors are paint colors a person would name; a shadowed half of a color is "the same color" here, which is a design choice (see the table above).
