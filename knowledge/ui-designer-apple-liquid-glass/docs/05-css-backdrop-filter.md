# Building glass on the web: `backdrop-filter` and fallbacks

**Sources**
- MDN `backdrop-filter`: https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter
- MDN `color-mix()`: https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix
- MDN `@supports`: https://developer.mozilla.org/en-US/docs/Web/CSS/@supports

## What MDN says
- "`backdrop-filter` … lets you apply graphical effects such as blurring or color shifting to the area behind an element. Because it applies to everything
  behind the element, to see the effect **the element or its background needs to be transparent or partially transparent**." It's Baseline 2024
  (newly available), so keep a solid fallback.

## Recipe (tokens from `design-tokens-components`)
```css
.glass {
  background: color-mix(in oklab, var(--glass-tint) var(--glass-tint-strength), transparent);
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  border: 1px solid var(--glass-edge);
  box-shadow: inset 0 1px 0 var(--glass-highlight), var(--shadow-float);
}
.glass--clear { --glass-tint-strength: 18%; }
.glass--clear.is-over-bright { background-image: linear-gradient(rgb(0 0 0 / .35), rgb(0 0 0 / .35)); } /* HIG 35% dim */
@supports not (backdrop-filter: blur(1px)) { .glass { background: var(--surface-solid); } }
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) { .glass { background: var(--surface-solid); backdrop-filter: none; } }
```
- Legibility is measured, not eyeballed. `examples/01` screenshots the toolbar over a white and a black photo and checks label contrast ≥ 4.5:1 at the
  pixels behind the text.
