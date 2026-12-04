---
name: design-tokens-components
description: "Design tokens as CSS custom properties and component specs for the palette app (swatch, palette strip, library tile, sheet, toolbar, toast, buttons). Use when adding or changing visual styles, creating a component, or handing designs from Sable/Wren to the frontend."
---

# Design tokens & component specs (skill S15)

All tokens live at the top of `public/css/app.css` in `:root` (light) and `@media (prefers-color-scheme: dark)` (dark).

## Token groups (names are the contract; values are Sable's)
- Color: `--bg`, `--surface-solid`, `--text-primary`, `--text-secondary`, `--accent`, `--danger`, `--focus-ring`
- Glass: `--glass-tint`, `--glass-tint-strength`, `--glass-blur`, `--glass-saturate`, `--glass-edge`, `--glass-highlight`
- Shape: `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-pill`
- Space: `--space-1` … `--space-8` (4 px scale)
- Type: `--font-ui`, `--text-xs` … `--text-3xl`, `--weight-regular|semibold|bold`
- Elevation and motion: `--shadow-float`, `--ease-standard`, `--dur-fast`, `--dur-normal`

## Components (each spec covers anatomy, states, a11y name, tokens used)
| Component | Notes |
|---|---|
| `swatch` | Solid true color. HEX label in auto black/white text. Share bar. States: default/hover/focus/copied |
| `palette-strip` | Proportional widths by `share`, used in library tiles |
| `library-tile` | Thumbnail + palette strip + name + date. Favorite and delete (with undo) |
| `sheet` | Glass bottom/side sheet for Settings and Repair. Focus trapped while open |
| `toolbar` | Glass, sticky. Holds the primary actions |
| `toast` | Glass, `aria-live`. Auto-dismiss 4 s, with Undo where relevant |
| `button` | Primary / secondary / destructive. ≥ 44 px touch target |

## Rules
- Components use tokens only (no raw hex or px except 1 px hairlines).
- A token rename is an interface change. Update this skill and tell the orchestrator.
