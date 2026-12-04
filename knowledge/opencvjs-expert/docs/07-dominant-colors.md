# Extracting dominant colors (color quantization with k-means)

**Source**
- *K-Means Clustering in OpenCV*, section "3. Color Quantization":
  https://github.com/opencv/opencv/blob/4.13.0/doc/py_tutorials/py_ml/py_kmeans/py_kmeans_opencv/py_kmeans_opencv.markdown

## What the docs say
- "Color Quantization is the process of reducing number of colors in an image … Here we use k-means clustering for color quantization."
- "There are 3 features, say, R,G,B. So we need to reshape the image to an array of Mx3 size (M is number of pixels in image).
  And after the clustering, we apply centroid values (it is also R,G,B) to all pixels."
- The official code: `Z = img.reshape((-1,3))`, `Z = np.float32(Z)`,
  `criteria = (cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 10, 1.0)`, `K = 8`,
  `ret,label,center = cv.kmeans(Z,K,None,criteria,10,cv.KMEANS_RANDOM_CENTERS)`.

## The same in OpenCV.js 4.13.0 for a palette (our adaptation)
1. `cv.matFromImageData(imageData)` (RGBA, `CV_8UC4`). Optionally `cv.resize` to ≤ 200 px with `INTER_AREA`.
2. `cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB)`. Optionally `cv.COLOR_RGB2Lab`.
3. Build the Mx3 float array **without `reshape`** (not available in OpenCV.js 4.13.0):
   `samples = new cv.Mat(rgb.rows * rgb.cols, 3, cv.CV_32F); samples.data32F.set(rgb.data);` (`rgb` must be continuous).
4. `cv.kmeans(samples, K, labels, new cv.TermCriteria(cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER, 20, 1.0), 3, cv.KMEANS_PP_CENTERS, centers)`.
5. The palette is the K centers. Each color's **share** = count of its label / M. Sort by share, descending.
6. Copy the results out, then delete every Mat.

The full runnable version is `../examples/02-dominant-colors-worker` (verified: 4 flat colors in, 4 exact colors and shares out).
