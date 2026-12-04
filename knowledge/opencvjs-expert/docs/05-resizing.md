# Resizing: cv.resize

**Source**
- *Geometric Transformations of Images* (JS, 4.13.0), doc source:
  https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_imgproc/js_geometric_transformations/js_geometric_transformations.markdown
  (rendered under the Image Processing tutorials: https://docs.opencv.org/4.13.0/d2/df0/tutorial_js_table_of_contents_imgproc.html)

## What the docs say
- "Scaling is just resizing of the image. OpenCV comes with a function **cv.resize()** for this purpose."
- "Preferable interpolation methods are **cv.INTER_AREA** for shrinking and **cv.INTER_CUBIC** (slow) & **cv.INTER_LINEAR** for zooming."
- `cv.resize (src, dst, dsize, fx = 0, fy = 0, interpolation = cv.INTER_LINEAR)`. If dsize is zero, it is computed as
  `Size(round(fx*src.cols), round(fy*src.rows))`. "Either dsize or both fx and fy must be non-zero."

## Rules for this project
- Shrink before k-means: long side ≤ `maxSide` (default 200) with `cv.INTER_AREA`. Sample count drives k-means cost.
- In our app the main thread already downscales with canvas. Use `cv.resize` in the worker as a guard (when the image is still larger than `maxSide`).
