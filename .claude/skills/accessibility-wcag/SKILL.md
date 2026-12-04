---
name: accessibility-wcag
description: "Accessibility to WCAG 2.2 AA for the palette app: keyboard operation, focus order and visibility, ARIA live status, accessible names for swatches (HEX + color description), contrast on translucent glass surfaces, prefers-reduced-motion/-transparency/-contrast fallbacks. Use when designing, building or testing any UI."
---

# Accessibility, WCAG 2.2 AA (skill S13)

## Rules
- Everything works by **keyboard**: upload, capture, extract, copy HEX, save, rename, delete/undo, settings, repair.
  Focus order is logical and the focus ring is always visible (≥ 3:1 against its background).
- Use real `<button>`, `<input type=file>` and `<dialog>` elements, with labels on all controls.
- Swatches: accessible name like `"#E76F51, coral, 31 percent"`. Never convey information by color alone (always show HEX text).
- Status: one `aria-live="polite"` region announces "Finding colors…", "Palette ready, 6 colors", "Saved" and errors.
- Contrast: text ≥ 4.5:1 (large ≥ 3:1). On glass surfaces, measure against the **worst-case** backdrop (a bright and a dark photo).
  If the material can't guarantee contrast, raise its opacity.
- Motion and transparency: honor `prefers-reduced-motion` (no parallax or springy animation) and
  `prefers-reduced-transparency` / `prefers-contrast: more` (solid surfaces) where the browser supports them. Also provide a solid fallback.
- Target size ≥ 24×24 CSS px (44×44 recommended for touch).
- Camera: announce permission problems in text, not only through an icon.

## Test
Keyboard-only walkthrough, an axe or Lighthouse a11y check in Playwright, and contrast checks over the two fixture photos.
