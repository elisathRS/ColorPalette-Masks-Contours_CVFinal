# HEX/RGB formatting and the frozen color object

**Sources**
- CSS Color 4, *Hex color notation*: https://www.w3.org/TR/css-color-4/#hex-notation
- OpenCV *K-Means Clustering in OpenCV* (centers are float): https://docs.opencv.org/4.13.0/d1/d5c/tutorial_py_kmeans_opencv.html

## What the sources say
- CSS Color 4: "The number of hex digits given determines how to decode the hex notation into an RGB color": with 6 digits "The first pair of digits,
  interpreted as a hexadecimal number, specifies the red component"; 3 digits is the shorthand (each digit doubled); 4 and 8 digits add alpha.
- OpenCV k-means returns `centers` as `CV_32F`: the Python tutorial says "# Now convert back into uint8, and make original image" and does `center = np.uint8(center)`.
  Note `np.uint8` truncates; we **round and clamp** instead.

## The frozen interface (owner: Alex)
`{ rgb: [r, g, b], hex: '#RRGGBB', share }`, with:
- `rgb`: integers 0–255, rounded and clamped from float centers.
- `hex`: **uppercase**, 6 digits, derived from `rgb` (never computed separately, so they can't disagree).
- `share`: fraction of sampled pixels, 0–1, sum = 1 after filtering, rounded to 4 decimals.
- The list is sorted by `share` descending; ties are broken by `hex` for determinism.
Verified by running: `examples/01-hex-and-contrast-node`, `examples/03-palette-postprocess-node`.
