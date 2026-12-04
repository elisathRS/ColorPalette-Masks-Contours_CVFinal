// Tiny stand-in for the real app: async "extraction" (in a worker), then save to IndexedDB, render the library.
import { V } from './protocol.js';
const $ = (id) => document.getElementById(id);
const db = await new Promise((res, rej) => {
  const r = indexedDB.open('palette-extractor', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('palettes', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const all = () => new Promise(r => { const q = db.transaction('palettes').objectStore('palettes').getAll(); q.onsuccess = () => r(q.result); });
async function renderLibrary() {
  const items = (await all()).sort((a, b) => b.createdAt - a.createdAt);
  $('library').replaceChildren(...items.map(p => Object.assign(document.createElement('li'), { textContent: p.colors.map(c => c.hex).join(' ') })));
}
const worker = new Worker('./engine.worker.js');
$('extract').addEventListener('click', () => {
  $('status').textContent = 'Extracting colors…';
  worker.postMessage({ v: V, type: 'extract', id: crypto.randomUUID() });
});
worker.onmessage = async ({ data }) => {
  $('swatches').replaceChildren(...data.colors.map(c => Object.assign(document.createElement('li'), { textContent: c.hex, ariaLabel: `${c.hex}, ${Math.round(c.share * 100)} percent` })));
  const tx = db.transaction('palettes', 'readwrite');
  tx.objectStore('palettes').put({ id: data.id, createdAt: Date.now(), colors: data.colors });
  await new Promise(r => (tx.oncomplete = r));
  $('status').textContent = 'Palette saved';
  renderLibrary();
};
renderLibrary();
