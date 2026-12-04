# cv.Mat: construction, data access, and delete()

**Sources**
- *Basic Operations on Images*: https://docs.opencv.org/4.13.0/de/d06/tutorial_js_basic_ops.html
  (source: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_core/js_basic_ops/js_basic_ops.markdown)
- *Using OpenCV.js* (memory note): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html

## What the docs say
- 4 constructors: `new cv.Mat()`, `new cv.Mat(size, type)`, `new cv.Mat(rows, cols, type)`, `new cv.Mat(rows, cols, type, new cv.Scalar())`.
- Static: `cv.Mat.zeros(rows, cols, type)`, `cv.Mat.ones(...)`, `cv.Mat.eye(...)`.
- Factories: `cv.matFromArray(rows, cols, type, array)`, `cv.matFromImageData(imgData)`.
- "**Don't forget to delete cv.Mat when you don't want to use it any more.**"
- From *Using OpenCV.js*: "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."
- MatVector: "Don't forget to delete cv.Mat, cv.MatVector and cnt (the Mat you get from MatVector) when you don't want to use them any more."
- Copy: `src.clone()`, `src.copyTo(dst, mask)`. Convert: `src.convertTo(dst, rtype, alpha = 1, beta = 0)`.
- Properties: `src.rows`, `src.cols`, `src.size()`, `src.depth()`, `src.channels()`, `src.type()`.
  "src.type() is very important while debugging because a large number of errors in OpenCV.js code are caused by invalid data type."

| Data property | C++ type | Typed array | Mat type |
|---|---|---|---|
| `data` | uchar | Uint8Array | CV_8U |
| `data8S` | char | Int8Array | CV_8S |
| `data16U` | ushort | Uint16Array | CV_16U |
| `data16S` | short | Int16Array | CV_16S |
| `data32S` | int | Int32Array | CV_32S |
| `data32F` | float | Float32Array | CV_32F |
| `data64F` | double | Float64Array | CV_64F |

- "Data manipulation is only valid for continuous Mat. You should use isContinuous() to check first."
- `ucharPtr(i, j)` returns a typed-array view of pixel (i, j). `ucharAt(row, col)` is read-only, single channel.

## Rules for this project
- Track every Mat and delete it in `finally` (see `../examples/02-dominant-colors-worker/extract-palette.js`).
- **`Mat.reshape` is not exposed in OpenCV.js 4.13.0** (verified: not on `cv.Mat.prototype`). Build an N×3 matrix with
  `new cv.Mat(n, 3, cv.CV_32F)` + `samples.data32F.set(rgb.data)` instead. `isDeleted()` lets you guard against a double delete.
- Methods present on `cv.Mat.prototype` in 4.13.0 (verified): `channels, charAt, col, colRange, cols, convertTo, copyTo, create, data*, depth, diag, dot,
  elemSize, empty, *At, *Ptr, inv, isContinuous, matSize, mul, ptr, roi, row, rowRange, rows, setTo, size, step, t, total, type`, plus
  `clone` (patched in at runtime) and `delete`/`isDeleted` (from the binding base class).
- Copy `data*` out right away. Views point into the Wasm heap and go stale if the heap grows.
