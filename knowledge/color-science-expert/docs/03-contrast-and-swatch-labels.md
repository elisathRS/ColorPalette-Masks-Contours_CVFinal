# Contrast: relative luminance, contrast ratio, and swatch label color

**Sources**
- WCAG 2.2, definitions *relative luminance* and *contrast ratio*: https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
- *Understanding SC 1.4.3 Contrast (Minimum)*: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- *Understanding SC 1.4.11 Non-text Contrast*: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
- *Understanding SC 1.4.1 Use of Color*: https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html

## What WCAG says
- Relative luminance: "the relative brightness of any point in a colorspace, normalized to 0 for darkest black and 1 for lightest white". For sRGB,
  "L = 0.2126 * R + 0.7152 * G + 0.0722 * B" where each channel is linearized: "if RsRGB <= 0.04045 then R = RsRGB/12.92 else
  R = ((RsRGB+0.055)/1.055) ^ 2.4".
- Contrast ratio: "(L1 + 0.05) / (L2 + 0.05), where L1 is the relative luminance of the lighter of the colors … Contrast ratios can range from 1 to 21".
- SC 1.4.3: text needs "a contrast ratio of at least **4.5:1**", large text **3:1**.
- SC 1.4.11: UI components and graphical objects need **3:1** against adjacent colors.
- SC 1.4.1: color must not be "the only visual means of conveying information".

## Rules for this project
- Swatch labels (HEX text on the swatch): black or white, whichever contrasts more. That's never below ~4.58:1 for any sRGB color (verified in
  example 01), so every label passes 4.5:1 without needing a text shadow.
- A swatch is a graphical object: give it a 1px hairline (e.g. `rgba(0,0,0,.12)` light, `rgba(255,255,255,.18)` dark) so white or near-background
  swatches stay visible (SC 1.4.11).
- Always show the HEX text. Color alone never carries the information (SC 1.4.1); screen readers get the HEX and share in the accessible name.
