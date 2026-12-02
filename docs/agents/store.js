import { clone } from './util.js';

export const DB_NAME = 'class-agents';
export const DB_VERSION = 1;
export const STORES = ['jobs', 'events', 'plugins', 'approvals', 'meta'];
/* Görevler ayrı veritabanında: ajan veritabanının sürümü yükseltilmez (açık eski sekmeler yükseltmeyi kilitleyebilir) */
export const TASK_DB = { name: 'class-tasks', version: 1, stores: ['tasks'] };

function memoryTable() {
  const rows = new Map();
  return {
    get: async (key) => clone(rows.get(key)),
    put: async (value, key) => { rows.set(key, clone(value)); return clone(value); },
    del: async (key) => rows.delete(key),
    all: async () => [...rows.values()].map(clone),
  };
}

export function createMemoryStore(stores = STORES) {
  const tables = new Map(stores.map((name) => [name, memoryTable()]));
  const table = (name) => {
    if (!tables.has(name)) throw new Error(`Bilinmeyen depo: ${name}`);
    return tables.get(name);
  };
  return {
    kind: 'memory',
    get: (name, key) => table(name).get(key),
    put: (name, value, key) => table(name).put(value, key ?? value?.id ?? value?.key ?? value?.jobId),
    del: (name, key) => table(name).del(key),
    all: (name) => table(name).all(),
    query: async (name, match) => (await table(name).all()).filter((row) => Object.entries(match).every(([k, v]) => row?.[k] === v)),
    clear: async (name) => { if (name) { tables.set(name, memoryTable()); return; } for (const s of stores) tables.set(s, memoryTable()); },
  };
}

export async function createIndexedDbStore(idb = globalThis.indexedDB, { name: dbName = DB_NAME, version = DB_VERSION, stores = STORES } = {}) {
  if (!idb) throw new Error('IndexedDB bu ortamda yok.');
  const db = await new Promise((resolve, reject) => {
    const req = idb.open(dbName, version);
    req.onupgradeneeded = () => {
      const database = req.result;
      for (const name of stores) {
        if (!database.objectStoreNames.contains(name)) database.createObjectStore(name, { keyPath: name === 'meta' ? 'key' : 'id' });
      }
      const events = stores.includes('events') ? req.transaction?.objectStore('events') : null;
      if (events && !events.indexNames.contains('byJobId')) events.createIndex('byJobId', 'jobId', { unique: false });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const run = (name, mode, fn) => new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const store = tx.objectStore(name);
    let out;
    try { out = fn(store); } catch (err) { reject(err); return; }
    tx.oncomplete = () => resolve(out?.result ?? out);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return {
    kind: 'indexeddb',
    get: (name, key) => run(name, 'readonly', (s) => s.get(key)),
    put: (name, value) => run(name, 'readwrite', (s) => s.put(clone(value))),
    del: (name, key) => run(name, 'readwrite', (s) => s.delete(key)),
    all: (name) => run(name, 'readonly', (s) => s.getAll()),
    query: (name, match) => run(name, 'readonly', (s) => {
      const [key, value] = Object.entries(match)[0] || [];
      if (!key) return s.getAll();
      const index = s.indexNames.contains('by' + key[0].toUpperCase() + key.slice(1)) ? s.index('by' + key[0].toUpperCase() + key.slice(1)) : null;
      if (index) return index.getAll(value);
      return s.getAll();
    }).then((rows) => rows.filter((row) => Object.entries(match).every(([k, v]) => row?.[k] === v))),
    clear: (name) => run(name, 'readwrite', (s) => s.clear()),
  };
}

export async function createStore(options = {}) {
  if (options.store) return options.store;
  if (options.indexedDB === null) return createMemoryStore();
  try { return await createIndexedDbStore(options.indexedDB || globalThis.indexedDB); }
  catch { return createMemoryStore(); }
}
