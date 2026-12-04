# Color space conversion: cv.cvtColor

**Sources**
- *Changing Colorspaces*: https://docs.opencv.org/4.13.0/db/d64/tutorial_js_colorspaces.html
  (source: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_colorspaces/js_colorspaces.markdown)
- Color conversion formulas: https://github.com/opencv/opencv/blob/4.13.0/modules/imgproc/doc/colors.markdown
  (rendered in the imgproc "Color conversions" page on docs.opencv.org/4.13.0)

## What the docs say
- "There are more than 150 color-space conversion methods available in OpenCV."
- `cv.cvtColor (src, dst, code, dstCn = 0)`. dst is "output image of the same size and depth as src". code is from `cv.ColorConversionCodes`.
  dstCn of 0 means "the number of the channels is derived automatically from src and code".
- RGB → CIE L\*a\*b\* (colors.markdown): R, G, B are scaled to 0..1 for 8-bit images, then converted via XYZ (D65 white:
  Xn = 0.950456, Zn = 1.088754). This "outputs 0 ≤ L ≤ 100, −127 ≤ a ≤ 127, −127 ≤ b ≤ 127". Then:
  - **8-bit images:** `L ← L*255/100, a ← a + 128, b ← b + 128`
  - **32-bit images:** "L, a, and b are left as is"

## Codes used by the palette pipeline
`cv.COLOR_RGBA2RGB`, `cv.COLOR_RGB2Lab`, `cv.COLOR_Lab2RGB`, `cv.COLOR_RGBA2GRAY` (all present in the 4.13.0 build).

## Rules for this project
- Clustering in Lab: either 8-bit Lab (convert centers back with a 1×1 `CV_8UC3` Mat and `COLOR_Lab2RGB`) or float Lab. Don't mix them.
- Verified: `../examples/03-mat-basics-node` converts pure red with `COLOR_RGB2Lab` and checks the 8-bit scaling above.
