// Shows the Module/Instance split and why views on Wasm memory go stale after grow().
import { tinyWasmBytes } from './tiny-wasm.mjs';

export async function run() {
  const bytes = tinyWasmBytes();
  const valid = WebAssembly.validate(bytes);
  const module = await WebAssembly.compile(bytes);                       // stateless, shareable with workers
  const exportsDesc = WebAssembly.Module.exports(module).map(e => `${e.name}:${e.kind}`);
  const instance = await WebAssembly.instantiate(module);                 // module + state (its own memory)
  const { add, store, memory } = instance.exports;

  const before = memory.buffer;                     // like cv.HEAPU8.buffer
  const oldView = new Uint32Array(before);          // like a saved mat.data32F view
  store(8, 0xC0FFEE);                               // Wasm writes into linear memory
  const readBeforeGrow = oldView[2];
  const le = new DataView(memory.buffer).getUint8(8); // little-endian: low byte first (0xEE)

  const oldPages = memory.grow(1);                  // returns previous size in pages
  const after = memory.buffer;
  let growBeyondMax = null;
  try { memory.grow(10); } catch (e) { growBeyondMax = e.constructor.name; }

  return {
    valid, exportsDesc, sum: add(40, 2), readBeforeGrow, littleEndianLowByte: le,
    oldPages, bytesBefore: oldPages * 65536, bytesAfter: after.byteLength,
    sameBuffer: before === after, oldBufferByteLength: before.byteLength, oldViewLength: oldView.length,
    oldViewRead: oldView[2], freshViewRead: new Uint32Array(memory.buffer)[2], growBeyondMax,
  };
}
if (import.meta.url === `file://${process.argv[1]}`) console.log(await run());
