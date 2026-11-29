import test from 'node:test';
import assert from 'node:assert/strict';

import { createClassStorage, safeName } from '../docs/storage.js';

const memory = () => {
  const rows = new Map();
  return { get: async (k) => rows.get(k), put: async (k, v) => rows.set(k, v), del: async (k) => rows.delete(k) };
};
const fakeLs = () => {
  const rows = new Map();
  return { getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: (k) => rows.delete(k) };
};
const dirHandle = (name, files) => ({
  kind: 'directory',
  name,
  queryPermission: async () => 'granted',
  getFileHandle: async (key, opts) => {
    if (!files.has(key) && !opts?.create) throw new Error('Dosya yok.');
    if (!files.has(key)) files.set(key, '');
    return {
      kind: 'file',
      name: key,
      getFile: async () => ({ text: async () => files.get(key) || '' }),
      createWritable: async () => ({ write: async (text) => files.set(key, String(text)), close: async () => {} }),
    };
  },
  values: async function* () { for (const key of files.keys()) yield { kind: 'file', name: key }; },
});
const storage = (opfs) => ({ persist: async () => true, persisted: async () => true, getDirectory: opfs ? async () => ({ getDirectoryHandle: async (name) => dirHandle(name, opfs) }) : undefined });

test('dosya adları güvenli hâle getirilir', () => {
  assert.equal(safeName('../gizli/yedek.json'), 'gizli_yedek.json');
  assert.equal(safeName('class-yedek.json'), 'class-yedek.json');
});

test('klasör seçimi kalıcı alan olur ve yedek yazılır/okunur', async () => {
  const files = new Map();
  const dir = dirHandle('Belgeler', files);
  const st = createClassStorage({ handles: memory(), localStorage: fakeLs(), storage: storage(null), pickDirectory: async () => dir });
  const state = await st.pickFolder();
  assert.equal(state.mode, 'folder');
  assert.equal(state.name, 'Belgeler');
  assert.equal(state.persistent, true);
  await st.write(st.BACKUP_NAME, '{"notlar":1}');
  assert.equal(await st.read(st.BACKUP_NAME), '{"notlar":1}');
  assert.deepEqual(await st.names(), [st.BACKUP_NAME]);
  assert.equal((await st.clear()).mode, 'none');
});

test('OPFS yedeği class klasörüne yazılır', async () => {
  const files = new Map();
  const st = createClassStorage({ handles: memory(), localStorage: fakeLs(), storage: storage(files), pickDirectory: null });
  const state = await st.useOpfs();
  assert.equal(state.mode, 'opfs');
  await st.write(st.BACKUP_NAME, '[]');
  assert.equal(await st.read(st.BACKUP_NAME), '[]');
});

test('klasör seçilmeden yazma net hata verir', async () => {
  const st = createClassStorage({ handles: memory(), localStorage: fakeLs(), storage: storage(null), pickDirectory: null });
  await assert.rejects(() => st.write('yedek.json', '{}'), /depolama alanı seç/);
});
