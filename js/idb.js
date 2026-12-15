// Key-value backend for vault.js on top of IndexedDB (object store "kv").
export function idbBackend(dbName = 'wardround') {
  const db = new Promise((res, rej) => {
    const r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const run = (mode, fn) => db.then(d => new Promise((res, rej) => {
    const tx = d.transaction('kv', mode), req = fn(tx.objectStore('kv'));
    tx.oncomplete = () => res(req.result);
    tx.onerror = tx.onabort = () => rej(tx.error);
  }));
  return {
    get: k => run('readonly', s => s.get(k)),
    put: (k, v) => run('readwrite', s => s.put(v, k)).then(() => {}),
    del: k => run('readwrite', s => s.delete(k)).then(() => {}),
  };
}
