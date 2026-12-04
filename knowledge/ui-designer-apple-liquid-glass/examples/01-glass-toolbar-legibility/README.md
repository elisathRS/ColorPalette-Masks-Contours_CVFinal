# Example 01: glass toolbar: tokens, light/dark, accessibility settings, measured legibility (Chromium)

What good looks like:
- `../tokens.css` defines every token name from `design-tokens-components`. Light values live in `:root`, dark ones in `prefers-color-scheme: dark`,
  and stronger edges in `prefers-contrast: more`. The `.glass` recipe has `@supports` and reduce-transparency/contrast fallbacks.
- Only the **controls layer** (the toolbar) is glass. The photo, which is content, is untouched (HIG: don't use Liquid Glass in the content layer).
- Legibility is **measured**: `verify.mjs` screenshots the pixel behind the "Library" label over a white and a black photo, in light and dark,
  and requires ≥ 4.5:1 (WCAG 1.4.3).
- Uses CDP `Emulation.setEmulatedMedia` for `prefers-color-scheme`, `prefers-reduced-transparency` and `prefers-contrast`. Buttons are ≥ 44×44
  and keyboard focus is visible.

Run: `node verify.mjs` (writes `screenshot-light.png` for a visual check). Sources: HIG *Materials*, *Color*, *Dark Mode*, *Buttons*; MDN
`backdrop-filter`, `prefers-*`.
