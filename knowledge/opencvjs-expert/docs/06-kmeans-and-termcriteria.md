# k-means clustering: cv.kmeans() and TermCriteria

**Sources**
- API reference (`core.hpp`, 4.13.0, rendered as "Clustering" in the core module docs): https://github.com/opencv/opencv/blob/4.13.0/modules/core/include/opencv2/core.hpp
- *K-Means Clustering in OpenCV* tutorial: https://github.com/opencv/opencv/blob/4.13.0/doc/py_tutorials/py_ml/py_kmeans/py_kmeans_opencv/py_kmeans_opencv.markdown
- *Understanding K-Means Clustering*: https://github.com/opencv/opencv/blob/4.13.0/doc/py_tutorials/py_ml/py_kmeans/py_kmeans_understanding/py_kmeans_understanding.markdown
- JS `TermCriteria` helper: https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js

## Signature (core.hpp)
```cpp
double kmeans(InputArray data, int K, InputOutputArray bestLabels, TermCriteria criteria, int attempts, int flags, OutputArray centers = noArray());
```
- data: "An array of N-Dimensional points with float coordinates is needed", e.g. `Mat points(count, 2, CV_32F)`.
- bestLabels: "Input/output integer array that stores the cluster indices for every sample."
- criteria: "the maximum number of iterations and/or the desired accuracy … As soon as each of the cluster centers moves by less
  than criteria.epsilon on some iteration, the algorithm stops."
- attempts: "the number of times the algorithm is executed using different initial labellings. The algorithm returns the labels that yield the best compactness."
- flags (`KmeansFlags`): `KMEANS_RANDOM_CENTERS = 0`, `KMEANS_PP_CENTERS = 2` ("kmeans++ center initialization by Arthur and Vassilvitskii"),
  `KMEANS_USE_INITIAL_LABELS = 1`.
- centers: "Output matrix of the cluster centers, one row per each cluster center."
- Returns compactness `Σ ‖samples_i − centers_labels_i‖²`.

## Tutorial (parameters)
- samples "should be of np.float32 data type, and each feature should be put in a single column."
- criteria is `(type, max_iter, epsilon)`. Type is EPS, MAX_ITER, or "EPS + MAX_ITER: stop the iteration when any of the above condition is met."
- "Normally two flags are used for this: cv.KMEANS_PP_CENTERS and cv.KMEANS_RANDOM_CENTERS."

## JavaScript names in the 4.13.0 build (verified by running)
- `new cv.TermCriteria(type, maxCount, epsilon)` (helpers.js).
- `cv.TermCriteria_EPS === 2`, `cv.TermCriteria_MAX_ITER === 1`, `cv.TermCriteria_COUNT === 1`.
- **`cv.TERM_CRITERIA_EPS` is `undefined`** in 4.13.0, even though the Python tutorial and an older JS tutorial use that spelling.
- JS call: `const compactness = cv.kmeans(samples /*N×3 CV_32F*/, K, labels, criteria, attempts, cv.KMEANS_PP_CENTERS, centers);`
  labels → `CV_32S` (`labels.data32S`), centers → K×3 `CV_32F` (`centers.data32F`).
