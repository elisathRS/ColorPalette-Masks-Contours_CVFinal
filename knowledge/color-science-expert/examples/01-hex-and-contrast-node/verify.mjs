import { check, done } from '../../../_verify/lib.mjs';
import { rgbToHex, hexToRgb, relativeLuminance, contrastRatio, labelColor } from '../color.mjs';
check(rgbToHex([231, 111, 81]) === '#E76F51' && rgbToHex([0, 0, 0]) === '#000000', 'rgbToHex: uppercase, zero-padded, #RRGGBB');
check(rgbToHex([255.6, -3, 12.4]) === '#FF000C', 'rgbToHex clamps and rounds float k-means centers');
check(hexToRgb('#e76f51').join() === '231,111,81' && hexToRgb('#abc').join() === '170,187,204', 'hexToRgb accepts #RRGGBB and #RGB');
let threw = false; try { hexToRgb('red'); } catch { threw = true; } check(threw, 'hexToRgb rejects non-hex input');
const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
check(relativeLuminance([255, 255, 255]) === 1 && relativeLuminance([0, 0, 0]) === 0, 'relative luminance: white 1, black 0 (WCAG definition)');
check(round(contrastRatio([0, 0, 0], [255, 255, 255])) === 21, 'black on white = 21:1 (WCAG maximum)');
check(round(contrastRatio([0x76, 0x76, 0x76], [255, 255, 255])) === 4.54 && round(contrastRatio([0x77, 0x77, 0x77], [255, 255, 255])) === 4.48,
  '#767676 on white passes 4.5:1 (4.54), #777777 fails (4.48)');
check(contrastRatio([10, 20, 30], [200, 100, 50]) === contrastRatio([200, 100, 50], [10, 20, 30]), 'contrast ratio is symmetric');
const palette = ['#E76F51', '#264653', '#2A9D8F', '#E9C46A', '#808080', '#FFFF00', '#0000FF'];
const labels = palette.map(h => ({ h, ...labelColor(hexToRgb(h)) })); console.log(JSON.stringify(labels.map(l => `${l.h}→${l.hex} ${l.ratio.toFixed(2)}`)));
check(labels.every(l => l.ratio >= 4.5), 'black/white label choice gives ≥ 4.5:1 on every swatch of the fixture palette');
let worst = 21; for (let v = 0; v < 256; v += 1) for (const rgb of [[v, v, v], [v, 255 - v, 0], [0, v, 255 - v], [255 - v, 0, v]]) worst = Math.min(worst, labelColor(rgb).ratio);
console.log('worst label contrast over sampled sRGB colors:', worst.toFixed(3));
check(worst >= 4.58 - 0.01, 'for any sRGB color, the better of black/white is ≥ ~4.58:1 (mid-luminance worst case)');
done();
