// Usage: node mat-basics.cjs /path/to/opencv.js
// Pattern from "Using OpenCV.js In Node.js": define global Module before require.
globalThis.Module = {
  onRuntimeInitialized() {
    const out = {};
    const heap0 = cv.HEAPU8.length;

    // 1) Constructors + typed data access
    const m = new cv.Mat(2, 3, cv.CV_8UC3, new cv.Scalar(10, 20, 30));
    out.type8UC3 = m.type() === cv.CV_8UC3;
    out.firstPixel = Array.from(m.ucharPtr(0, 0));            // [10,20,30]
    out.channels = m.channels();

    // 2) cvtColor RGB -> Lab (8-bit): documented scaling L*255/100, a+128, b+128
    const red = cv.matFromArray(1, 1, cv.CV_8UC3, [255, 0, 0]);
    const lab = new cv.Mat();
    cv.cvtColor(red, lab, cv.COLOR_RGB2Lab);
    out.redLab8 = Array.from(lab.data);                        // expect ~[136, 208, 195]

    // 3) N x 3 float samples from 8-bit RGB (no reshape in 4.13.0)
    const rgb = cv.matFromArray(2, 2, cv.CV_8UC3, [1,2,3, 4,5,6, 7,8,9, 10,11,12]);
    const samples = new cv.Mat(rgb.rows * rgb.cols, 3, cv.CV_32F);
    samples.data32F.set(rgb.data);
    out.samplesShape = [samples.rows, samples.cols, samples.type() === cv.CV_32F];
    out.samplesRow3 = Array.from(samples.data32F.slice(9, 12)); // [10,11,12]
    out.hasReshape = typeof samples.reshape === 'function';

    // 4) delete() everything; isDeleted() is true; heap length unchanged
    for (const x of [m, red, lab, rgb, samples]) x.delete();
    out.allDeleted = [m, red, lab, rgb, samples].every((x) => x.isDeleted());
    out.heapStable = cv.HEAPU8.length === heap0;
    console.log(JSON.stringify(out));
  },
};
globalThis.cv = require(process.argv[2]);
