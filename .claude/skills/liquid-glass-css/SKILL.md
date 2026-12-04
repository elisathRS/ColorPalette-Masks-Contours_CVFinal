---
name: liquid-glass-css
description: "Apple-style 'Liquid Glass' visual language implemented in plain CSS for the web: translucent layered materials (backdrop-filter, tint, specular edge highlight), concentric rounded shapes, system font stack, light/dark, motion, and legibility over arbitrary photos. Use when designing or implementing the look of any surface, card, toolbar, sheet or swatch."
---

# Liquid Glass visual design in CSS (skill S14)

Apple-**style** only, inspired by the look. **No Apple logos, SF Pro font files, SF Symbols or other trademarked assets.**

## Material recipe (tokenized, see `design-tokens-components`)
```css
.glass {
  background: color-mix(in oklab, var(--glass-tint) var(--glass-tint-strength), transparent);
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  border: 1px solid var(--glass-edge);            /* thin specular edge */
  box-shadow: inset 0 1px 0 var(--glass-highlight), var(--shadow-float);
  border-radius: var(--radius-lg);
}
@supports not (backdrop-filter: blur(1px)) { .glass { background: var(--surface-solid); } }
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) { .glass { background: var(--surface-solid); backdrop-filter: none; } }
```

## Rules
- Glass goes on **controls and chrome** (toolbar, sheets, floating action bar). **Content** (the photo, the swatches) stays solid and true-color.
  Swatches must never be tinted or blurred, because color accuracy is the product.
- Use concentric radii: inner radius = outer radius − padding.
- Typography: `font-family: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif`. Large titles, clear hierarchy.
- Support light and dark via `prefers-color-scheme`. Glass tint and edge tokens differ per scheme.
- Motion: short, physical easing (`cubic-bezier(.2,.8,.2,1)`, 200–350 ms). Disable it under `prefers-reduced-motion`.
- Performance: limit the number of simultaneously blurred layers (≤ 3 on screen) and avoid animating `backdrop-filter`.
- Legibility over any photo is non-negotiable. Check against the bright and dark fixture photos (see `accessibility-wcag`).
