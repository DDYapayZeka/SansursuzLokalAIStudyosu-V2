/* Class kalıcı depolama: Chromium'da kullanıcının seçtiği klasör, diğerlerinde OPFS. */
const DB_NAME = 'class-storage';
const STORE = 'handles';
const KEY = 'root';
const MODE_KEY = 'class-storage-mode';
export const BACKUP_NAME = 'class-yedek.json';

export function safeName(name) {
  return String(name || 'class.txt')
    .replace(/[^\p{L}\p{N}._ -]+/gu, '_')
    .replace(/^[._-]+/, '')
    .slice(0, 120) || 'class.txt';
}

function idbHandles(idb) {
  const open = () => new Promise((resolve, reject) => {
    if (!idb) return reject(new Error('IndexedDB yok.'));
    const req = idb.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Depolama açılamadı.'));
  });
  const call = async (mode, fn) => {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Depolama işlemi başarısız.'));
      });
    } finally { db.close(); }
  };
  return {
    get: (key) => call('readonly', (s) => s.get(key)),
    put: (key, value) => call('readwrite', (s) => s.put(value, key)),
    del: (key) => call('readwrite', (s) => s.delete(key)),
  };
}

export function createClassStorage(options = {}) {
  const kv = options.handles || idbHandles(options.idb ?? globalThis.indexedDB);
  const storage = options.storage ?? globalThis.navigator?.storage;
  const ls = options.localStorage ?? globalThis.localStorage;
  const pick = options.pickDirectory ?? (() => globalThis.showDirectoryPicker?.({ mode: 'readwrite' }));
  const getMode = () => { try { return ls?.getItem(MODE_KEY) || ''; } catch { return ''; } };
  const setMode = (m) => { try { m ? ls?.setItem(MODE_KEY, m) : ls?.removeItem(MODE_KEY); } catch {} };

  const permission = async (handle) => {
    if (typeof handle?.queryPermission !== 'function') return 'granted';
    const state = await handle.queryPermission({ mode: 'readwrite' });
    if (state === 'prompt' && typeof handle.requestPermission === 'function') return handle.requestPermission({ mode: 'readwrite' });
    return state;
  };
  const persistent = async () => Boolean(storage?.persisted ? await storage.persisted() : false);
  const requestPersistent = async () => Boolean(storage?.persist ? await storage.persist() : false);

  const status = async () => {
    const mode = getMode();
    const out = { mode: 'none', name: '', permission: '', persistent: await persistent(), canPick: typeof pick === 'function', canOpfs: typeof storage?.getDirectory === 'function' };
    if (mode === 'folder') {
      const handle = await kv.get(KEY).catch(() => null);
      if (handle) return { ...out, mode: 'folder', name: handle.name || 'Klasör', permission: await permission(handle).catch(() => 'denied') };
      setMode('');
    }
    if (mode === 'opfs' && out.canOpfs) return { ...out, mode: 'opfs', name: 'Tarayıcı depolaması' };
    return out;
  };

  const pickFolder = async () => {
    if (typeof pick !== 'function') throw new Error('Bu tarayıcı klasör seçmeyi desteklemiyor. OPFS ya da yerel uygulama kullan.');
    const handle = await pick();
    if (!handle) throw new Error('Klasör seçilmedi.');
    if (await permission(handle) !== 'granted') throw new Error('Seçilen klasör için yazma izni verilmedi.');
    await kv.put(KEY, handle);
    setMode('folder');
    await requestPersistent();
    return status();
  };

  const useOpfs = async () => {
    if (typeof storage?.getDirectory !== 'function') throw new Error('Bu tarayıcı OPFS desteklemiyor.');
    setMode('opfs');
    await requestPersistent();
    return status();
  };

  const root = async () => {
    const mode = getMode();
    if (mode === 'folder') {
      const handle = await kv.get(KEY).catch(() => null);
      if (handle && await permission(handle).catch(() => 'denied') === 'granted') return handle;
    }
    if (mode === 'opfs' && typeof storage?.getDirectory === 'function') return storage.getDirectory().then((r) => r.getDirectoryHandle('class', { create: true }));
    return null;
  };

  const write = async (name, text) => {
    const dir = await root();
    if (!dir) throw new Error('Önce bir depolama alanı seç.');
    const file = await dir.getFileHandle(safeName(name), { create: true });
    const stream = await file.createWritable();
    try { await stream.write(String(text ?? '')); }
    finally { await stream.close().catch(() => {}); }
    return { name: file.name || safeName(name), mode: getMode() };
  };

  const read = async (name) => {
    const dir = await root();
    if (!dir) throw new Error('Önce bir depolama alanı seç.');
    const file = await dir.getFileHandle(safeName(name));
    return (await file.getFile()).text();
  };

  const names = async () => {
    const dir = await root();
    if (!dir) return [];
    const out = [];
    if (typeof dir.values !== 'function') return out;
    for await (const entry of dir.values()) if (entry?.kind === 'file') out.push(entry.name);
    return out;
  };

  const clear = async () => { await kv.del(KEY).catch(() => {}); setMode(''); return status(); };

  return { status, requestPersistent, pickFolder, useOpfs, write, read, names, clear, BACKUP_NAME };
}

export const classStorage = createClassStorage();
if (typeof window !== 'undefined') window.defterStorage = classStorage;
