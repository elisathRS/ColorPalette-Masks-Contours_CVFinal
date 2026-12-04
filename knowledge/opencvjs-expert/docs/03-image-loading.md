# Getting images into OpenCV.js

**Sources**
- *Getting Started with Images*: https://docs.opencv.org/4.13.0/df/d24/tutorial_js_image_display.html
  (source: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_gui/js_image_display/js_image_display.markdown)
- *Getting Started with Videos*: https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html
- Implementation of `cv.imread` (4.13.0): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js

## What the docs say
- "OpenCV.js saves images as cv.Mat type. We use HTML canvas element to transfer cv.Mat to the web or in reverse."
- `let imgData = ctx.getImageData(0, 0, canvas.width, canvas.height); let src = cv.matFromImageData(imgData);`
- "Because canvas only support 8-bit RGBA image with continuous storage, the cv.Mat type is cv.CV_8UC4. It is different from native
  OpenCV because images returned and shown by the native **imread** and **imshow** have the channels stored in BGR order."
- `cv.imread(imageSource)`: "imageSource canvas element or id, or img element or id. @return mat with channels stored in RGBA order."
- `cv.imshow(canvasSource, mat)`: 8-bit shown as is. 16U/32S divided by 256. 32F multiplied by 255.
- Video: `cap = new cv.VideoCapture(videoSource)`, `cap.read(src)` where src is `CV_8UC4` and the same size as the video.

## From the 4.13.0 implementation (`helpers.js`)
`imread` uses `document.getElementById`, `document.createElement('canvas')` and `img instanceof HTMLImageElement`.
In a Web Worker `HTMLImageElement` is not defined, so `imread` **throws a ReferenceError there**. It also sizes the canvas from
`img.width/height` (rendered size).

## Rules for this project
- The worker receives an `ImageData` (already downscaled on the main thread) and calls **`cv.matFromImageData`**.
- Channel order is **RGBA**. Drop alpha with `cv.COLOR_RGBA2RGB`.
- Image decoding (JPEG/PNG) is done by the browser, because the 4.13.0 build disables `imgcodecs`.
