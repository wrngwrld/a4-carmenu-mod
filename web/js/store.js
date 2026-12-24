// The originals stay in the browser (IndexedDB) so a reload does not ask for them again. Nothing leaves it.
const DB = 'a4carmenu', STORE = 'files';
function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); ok(req.result); };
    t.onabort = () => { db.close(); no(t.error); };              // also when the browser's storage is full
  });
}
export const saveFile = (name, bytes) => tx('readwrite', (s) => s.put(bytes, name));
export const loadFile = (name) => tx('readonly', (s) => s.get(name));
export const clearFiles = () => tx('readwrite', (s) => s.clear());
