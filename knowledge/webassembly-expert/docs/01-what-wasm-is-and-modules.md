# What WebAssembly is, and the Module / Instance model

**Sources**
- webassembly.org home: https://webassembly.org/
- MDN *WebAssembly* overview: https://developer.mozilla.org/en-US/docs/WebAssembly
- MDN *WebAssembly concepts*: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts
- MDN `WebAssembly.Module`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Module
- MDN *Understanding WebAssembly text format*: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Understanding_the_text_format

## What the sources say
- webassembly.org: "WebAssembly (abbreviated Wasm) is a **binary instruction format for a stack-based virtual machine**. Wasm is designed as a
  portable compilation target for programming languages."
- "The Wasm stack machine is designed to be encoded in a **size- and load-time-efficient binary format**. WebAssembly aims to execute at
  **native speed** by taking advantage of common hardware capabilities."
- "WebAssembly describes a memory-safe, **sandboxed** execution environment … When embedded in the web, WebAssembly will enforce the
  **same-origin and permissions security policies** of the browser."
- "WebAssembly modules will be able to call into and out of the JavaScript context and access browser functionality through the same Web
  APIs accessible from JavaScript."
- MDN concepts: **Module** = "a WebAssembly binary that has been compiled by the browser into executable machine code"; "A Module is stateless and thus, like a Blob,
  can be explicitly shared between windows and workers (via `postMessage()`)"; **Memory** = "A growable buffer that contains the linear array of
  bytes read and written by WebAssembly's low-level memory access instructions"; **Table** = "A growable array of references (e.g., to
  functions)"; **Instance** = "A Module paired with all the state it uses at runtime".
- MDN `WebAssembly.Module`: "contains **stateless** WebAssembly code that has already been compiled by the browser — this can be efficiently
  **shared with Workers**, and instantiated multiple times."
- MDN, same page: "**The `WebAssembly.Module` object is unrelated to the `Module` object used in Emscripten.**"
- `WebAssembly.Module.exports(mod)` / `.imports(mod)` return descriptions of the declared exports/imports.
- Text format (`.wat`): a module is an S-expression `(module (func $add (param $a i32) (param $b i32) (result i32) local.get $a local.get $b i32.add)
  (export "add" (func $add)))`. Every binary starts with the magic `\0asm` and version `1`.

## What it means for this project
- OpenCV's C++ was compiled to Wasm by **Emscripten**. In opencv.js 4.13.0 the wasm (8,053,876 bytes) is embedded as base64 in one JS file
  (`SINGLE_FILE=1`), so our code never calls `WebAssembly.instantiateStreaming` itself: Emscripten's glue does the instantiation.
- The global `Module` we set before `importScripts` (`self.Module = { onRuntimeInitialized }`) is **Emscripten's** config object, not
  `WebAssembly.Module`. Don't confuse them in code review.
- A compiled `WebAssembly.Module` can be posted to workers, but Emscripten's single-file build compiles inside each realm.
  → **Load opencv.js in one worker only**, never on the main thread too.
- Verified by running: `examples/01-memory-grow-node` builds a tiny module byte by byte and calls its exports.
