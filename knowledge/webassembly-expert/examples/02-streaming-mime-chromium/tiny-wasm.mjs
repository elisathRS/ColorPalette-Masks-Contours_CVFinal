// Builds a tiny, valid Wasm module byte by byte (no toolchain), equivalent to this text format:
// (module
//   (memory (export "memory") 1 4)                       ;; 1 page (64 KiB) initial, 4 pages max
//   (func (export "add") (param i32 i32) (result i32) local.get 0 local.get 1 i32.add)
//   (func (export "store") (param i32 i32) local.get 0 local.get 1 i32.store))
const uleb = (n) => { const out = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return out; };
const str = (s) => [...uleb(s.length), ...new TextEncoder().encode(s)];
const section = (id, bytes) => [id, ...uleb(bytes.length), ...bytes];
const vec = (items) => [...uleb(items.length), ...items.flat()];
const I32 = 0x7f;

export function tinyWasmBytes() {
  const types = section(1, vec([[0x60, 2, I32, I32, 1, I32], [0x60, 2, I32, I32, 0]]));
  const funcs = section(3, vec([[0], [1]]));                         // func 0 → type 0, func 1 → type 1
  const memory = section(5, vec([[0x01, ...uleb(1), ...uleb(4)]]));  // limits flag 1 = has max
  const exports = section(7, vec([[...str('add'), 0x00, 0], [...str('store'), 0x00, 1], [...str('memory'), 0x02, 0]]));
  const body = (code) => [...uleb(code.length + 1), 0x00, ...code];  // 0 local declarations
  const code = section(10, vec([
    body([0x20, 0, 0x20, 1, 0x6a, 0x0b]),                            // local.get 0, local.get 1, i32.add, end
    body([0x20, 0, 0x20, 1, 0x36, 0x02, 0x00, 0x0b]),                // i32.store align=2^2 offset=0, end
  ]));
  return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...types, ...funcs, ...memory, ...exports, ...code]);
}
