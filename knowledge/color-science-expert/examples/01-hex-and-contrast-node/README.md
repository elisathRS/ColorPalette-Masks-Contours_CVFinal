# Example 01: HEX formatting, WCAG contrast, and swatch label color (Node)

What good looks like (`../color.mjs`):
- `rgbToHex` clamps and rounds float centers and always returns uppercase `#RRGGBB` (the frozen color object format). `hexToRgb` validates input.
- `relativeLuminance` and `contrastRatio` follow the WCAG 2.2 definitions exactly (sRGB linearization, 0.2126/0.7152/0.0722, (L1+0.05)/(L2+0.05)).
- `labelColor` picks black or white text for a swatch, whichever has more contrast. That is never below ~4.58:1, so swatch labels always meet
  SC 1.4.3 (4.5:1).
- Known answers: 21:1 for black on white; `#767676` on white passes (4.54); `#777777` fails (4.48).

Run: `node verify.mjs`. Sources: WCAG 2.2 *relative luminance* and *contrast ratio* definitions, *Understanding SC 1.4.3*.
