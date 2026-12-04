// palette-extractor v1: open with fall-through migrations + a small palettes repo. Plain ES module, no library.
export const DB_NAME = 'palette-extractor';
export const DB_VERSION = 1;

const req2p = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const txDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
  tx.onerror = () => {};                                           // the abort handler reports; keep one rejection path
});

export function openDB({ name = DB_NAME, version = DB_VERSION, timeoutMs = 10000, onBlocked, onVersionChange } = {}) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    const t = setTimeout(() => reject(Object.assign(new Error('Database did not open in time'), { code: 'DB_TIMEOUT' })), timeoutMs);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      switch (e.oldVersion) {        // fall through on purpose: v0 → v1 → … ; never edit an existing case
        case 0: {
          const p = db.createObjectStore('palettes', { keyPath: 'id' });
          p.createIndex('createdAt', 'createdAt');
          p.createIndex('favorite', 'favorite');                   // values 0 | 1 (booleans are not valid keys)
          p.createIndex('tags', 'tags', { multiEntry: true });
          db.createObjectStore('thumbnails', { keyPath: 'paletteId' });
          db.createObjectStore('settings', { keyPath: 'key' });
          db.createObjectStore('history', { autoIncrement: true }).createIndex('at', 'at');
        }
      }
    };
    req.onblocked = () => onBlocked?.();
    req.onsuccess = () => {
      clearTimeout(t);
      const db = req.result;
      db.onversionchange = () => { db.close(); onVersionChange?.(); };
      resolve(db);
    };
    req.onerror = () => { clearTimeout(t); reject(req.error); };
  });
}

/** Palette + thumbnail + history event in ONE readwrite transaction. All async prep (Blob, UUID) happens before. */
export async function savePalette(db, { palette, thumbnail }) {
  const record = { schema: 1, favorite: 0, tags: [], ...palette, id: palette.id ?? crypto.randomUUID(),
    createdAt: palette.createdAt ?? Date.now(), updatedAt: Date.now() };
  const tx = db.transaction(['palettes', 'thumbnails', 'history'], 'readwrite', { durability: 'strict' });
  tx.objectStore('palettes').put(record);
  if (thumbnail) tx.objectStore('thumbnails').put({ paletteId: record.id, blob: thumbnail });
  tx.objectStore('history').add({ at: Date.now(), type: 'extract', paletteId: record.id });
  await txDone(tx);                                                // resolve on COMMIT, not on request success
  return record;
}

/** Newest first, one page at a time, via a cursor on the createdAt index. */
export function listPalettes(db, { limit = 50 } = {}) {
  return new Promise((resolve, reject) => {
    const out = [];
    const req = db.transaction('palettes').objectStore('palettes').index('createdAt').openCursor(null, 'prev');
    req.onsuccess = () => { const c = req.result; if (c && out.length < limit) { out.push(c.value); c.continue(); } else resolve(out); };
    req.onerror = () => reject(req.error);
  });
}
export const byTag = (db, tag) => req2p(db.transaction('palettes').objectStore('palettes').index('tags').getAll(tag));
export const favorites = (db) => req2p(db.transaction('palettes').objectStore('palettes').index('favorite').getAll(1));
export const getThumbnail = (db, id) => req2p(db.transaction('thumbnails').objectStore('thumbnails').get(id)).then(r => r?.blob ?? null);
export const countHistory = (db) => req2p(db.transaction('history').objectStore('history').count());
