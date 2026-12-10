# Test fixtures

## four-colors.png / four-colors.json
200x200 PNG, four flat 100x100 blocks (2x2). `four-colors.json` is the known answer for k=4: each color is expected within
+-4 per RGB channel (or deltaE76 < 3), shares 0.25 +- 0.02. Match each expected color to its nearest result (or sort both by hex)
before comparing, because k-means order is random. Minimum pair distance is checked in `tests/unit/color-format.test.mjs`.

Regenerate: the PNG is written with plain Node (`zlib`), colors from the JSON. Rules: `docs/color-rules.md`.

## discs-on-brown / discs-with-yellow (regions, "Where this color appears")
200x200 PNGs written by `node tests/fixtures/make-region-fixtures.mjs` (seeded, deterministic). Three orange discs (r30, r24, r18), one green disc (r26) on brown, Gaussian noise
sigma 6, 40 isolated orange speckle pixels and one tiny orange disc (r5). In `discs-with-yellow` the r18 disc is banana yellow and merges into orange at k=3.
The `.json` next to each PNG holds the expected colors, shares, region counts (exact), region shares (+-0.003), centroids (+-2 px) and what must be dropped.
Rules and numbers: `docs/color-rules.md` ("Where this color appears"). Sort colors and regions before comparing.
