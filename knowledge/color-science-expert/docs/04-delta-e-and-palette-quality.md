# ΔE (color difference) and palette quality

**Sources**
- CSS Color 4, §9.1 *CIE Lab and LCH* and §20 *Color difference* (ΔE76, ΔE2000, ΔEOK): https://www.w3.org/TR/css-color-4/#color-difference
- G. Sharma, W. Wu, E. Dalal, *The CIEDE2000 Color-Difference Formula: Implementation Notes, Supplementary Test Data, and Mathematical
  Observations* (2005), test data page: https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/ (not fetched in this session; pairs 1, 17, 25
  of its Table 1 are used in example 02)
- OpenCV *Understanding K-Means Clustering*: https://docs.opencv.org/4.13.0/de/d4d/tutorial_py_kmeans_understanding.html

## What the sources say
- CSS Color 4: "Historically, the general class of color difference formulae is called ΔE (delta E) … The simplest color difference metric, ΔE76,
  is simply the Euclidean distance in CIE Lab color space". "The current industry standard formula, delta E 2000, works well to mitigate some of the
  Lab and LCH problems."
- CSS `lab()` and CIE Lab in CSS use a **D50** white ("The illuminant is D50 white"), while sRGB is D65, so CSS converts with a Bradford
  chromatic adaptation.
- The Sharma paper gives test pairs. Implementations that skip its hue-angle rules fail some of them.

## Rules for this project
- Merge clusters whose centers are within **ΔE2000 < 3** (barely distinguishable side by side), weighted by pixel count.
- Drop clusters under 0.5% share, then renormalize.
- **Never write OpenCV Lab numbers into CSS `lab()`:** OpenCV's Lab is D65-based, CSS's is D50. Verified in Chromium: up to 7 levels off.
  Send `hex` to CSS.
- Known-answer tests use ±4 per channel for RGB and ±0.01 for shares (see `knowledge/opencvjs-expert/examples/02`).
