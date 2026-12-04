# Typography, layout and buttons (Apple HIG)

**Sources**
- HIG *Typography*: https://developer.apple.com/design/human-interface-guidelines/typography
- HIG *Layout*: https://developer.apple.com/design/human-interface-guidelines/layout
- HIG *Buttons*: https://developer.apple.com/design/human-interface-guidelines/buttons

## What the HIG says
- Default/minimum text sizes: iOS/iPadOS **17 pt / 11 pt**, macOS **13 pt / 10 pt**. "In general, avoid light font weights … prefer Regular, Medium,
  Semibold, or Bold". "Minimize the number of typefaces you use".
- Layout: "Order content by relative importance … place the most important items near the top and leading side". "Group related items". "Use progressive
  disclosure". "**Differentiate controls from content.** Take advantage of the Liquid Glass material … to provide a distinct appearance for your controls."
- Buttons: "a button needs a hit region of at least **44x44 pt**". "**Always include a press state** for a custom button." "Keep the number of
  prominent buttons to **one or two per view**." "Use style — not size — to visually distinguish the preferred choice".

## Rules for this project
- `--font-ui: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`. That uses the platform's own font, and we ship no
  Apple font files. One typeface, weights 400/600/700. Body 17 px, never below 12 px (the HEX label uses 13 px semibold, tabular numerals).
- One prominent button per view ("Extract palette" or "Save"). Everything else is secondary or plain.
- Every control is at least 44×44 CSS px and has `:active` (press), `:hover` and `:focus-visible` states.
