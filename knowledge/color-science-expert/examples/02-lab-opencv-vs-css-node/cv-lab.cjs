// Runs real opencv.js 4.13.0 in Node: cvtColor RGB→Lab for a list of colors, 8-bit and float32.
const colors = JSON.parse(process.argv[3]);
globalThis.Module = {
  onRuntimeInitialized() {
    const out = [];
    for (const rgb of colors) {
      const m8 = new cv.Mat(1, 1, cv.CV_8UC3), l8 = new cv.Mat(), mf = new cv.Mat(1, 1, cv.CV_32FC3), lf = new cv.Mat(), back = new cv.Mat(), backF = new cv.Mat();
      try {
        m8.data.set(rgb); cv.cvtColor(m8, l8, cv.COLOR_RGB2Lab);
        mf.data32F.set(rgb.map(v => v / 255)); cv.cvtColor(mf, lf, cv.COLOR_RGB2Lab);
        cv.cvtColor(l8, back, cv.COLOR_Lab2RGB);                 // 8-bit Lab → 8-bit RGB
        cv.cvtColor(lf, backF, cv.COLOR_Lab2RGB);                // float Lab → float RGB (0..1)
        out.push({ rgb, lab8: Array.from(l8.data), labF: Array.from(lf.data32F), back: Array.from(back.data), backF: Array.from(backF.data32F).map(v => Math.round(v * 255)) });
      } finally { for (const m of [m8, l8, mf, lf, back, backF]) m.delete(); }
    }
    console.log(JSON.stringify(out)); process.exit(0);
  },
};
globalThis.cv = require(process.argv[2]);
