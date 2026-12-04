# Example 02: the swatch component (Chromium)

What good looks like (`swatch.css`, `swatch.js`, tokens from `../tokens.css`):
- **Content stays true:** the swatch is solid. `verify.mjs` reads screen pixels and requires the **exact** RGB of each color.
- The HEX label is black or white, whichever contrasts more, so it's ≥ 4.5:1 on every color (white, gray, pure blue included).
- Each chip is a real `<button>` with the accessible name "#E76F51, 40 percent. Copy", so color is never the only cue. It's ≥ 44 px tall, has a focus
  ring, and Enter copies and announces "Copied …" in an `aria-live` region.
- A 1 px hairline keeps a white swatch visible on a light background. Reduced motion removes the transition. Dark mode changes the chrome only.

Run: `node verify.mjs` (writes `screenshot-dark.png`). Sources: HIG *Color*, *Buttons*, *Accessibility*; WCAG 1.4.1/1.4.3/1.4.11.
