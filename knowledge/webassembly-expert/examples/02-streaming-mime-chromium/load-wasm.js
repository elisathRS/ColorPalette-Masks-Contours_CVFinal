// Production-shaped loader: stream when possible, fall back to ArrayBuffer when the server sends the wrong MIME type.
export async function loadWasm(url, imports = {}) {
  try {
    const { instance } = await WebAssembly.instantiateStreaming(fetch(url), imports);
    return { instance, path: 'streaming' };
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;            // CompileError/LinkError are real bugs: don't hide them
    console.warn('instantiateStreaming failed (' + e.message + '); falling back to arrayBuffer()');
    const bytes = await (await fetch(url)).arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, imports);
    return { instance, path: 'arraybuffer-fallback' };
  }
}
