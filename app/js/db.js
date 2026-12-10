// Minimal IndexedDB wrapper. All data stays on the teacher's device.

const DB_NAME = "buniyaad";
const DB_VERSION = 2; // v2 adds "assignments" (teacher -> student tasks)
const STORES = {
  children: { keyPath: "id" },
  diagnostics: { keyPath: "id", index: "childId" },
  practice: { keyPath: "id", index: "childId" },
  assignments: { keyPath: "id", index: "childId" },
  meta: { keyPath: "key" },
};

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, cfg] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: cfg.keyPath });
          if (cfg.index) store.createIndex(cfg.index, cfg.index);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        const req = fn(s);
        t.oncomplete = () => resolve(req && req.result);
        t.onerror = () => reject(t.error);
      })
  );
}

export const db = {
  put: (store, value) => tx(store, "readwrite", (s) => s.put(value)),
  get: (store, key) => tx(store, "readonly", (s) => s.get(key)),
  del: (store, key) => tx(store, "readwrite", (s) => s.delete(key)),
  all: (store) => tx(store, "readonly", (s) => s.getAll()),
  byIndex: (store, index, value) =>
    tx(store, "readonly", (s) => s.index(index).getAll(value)),
  clear: (store) => tx(store, "readwrite", (s) => s.clear()),
  async getMeta(key, fallback = null) {
    const row = await this.get("meta", key);
    return row ? row.value : fallback;
  },
  setMeta: (key, value) => tx("meta", "readwrite", (s) => s.put({ key, value })),
};

export function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
