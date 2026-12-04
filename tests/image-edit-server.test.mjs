import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/* Yerel sunucunun fotoğraf düzenleme uç noktası: model yokken sahte sonuç yerine açık hata kodu döner,
   görsel üretme yolu da bozulmaz. Gerçek img2img (görsel modeliyle) burada denenmez. */
const SERVE = fileURLToPath(new URL('../scripts/server/serve.cjs', import.meta.url));
const port = 20000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${port}`;

async function up(proc) {
  for (let i = 0; i < 60; i++) {
    if (proc.exitCode != null) throw new Error(`sunucu kapandı (${proc.exitCode})`);
    try { await fetch(base + '/'); return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('sunucu açılmadı');
}
const post = async (url, body) => { const r = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json() }; };

test('sunucu /api/images/edit: geçersiz fotoğraf 400, model yokken 503 (sahte görsel yok)', { timeout: 30000 }, async (t) => {
  const env = { ...process.env, PORT: String(port) };
  for (const k of Object.keys(env)) if (/^CLASS_IMAGE|_API_KEY$/.test(k)) delete env[k]; /* bulut anahtarı varsa test anlamsızlaşır */
  const proc = spawn(process.execPath, [SERVE], { env, stdio: 'ignore' });
  t.after(() => proc.kill());
  await up(proc);

  const bad = await post('/api/images/edit', { prompt: 'arka planı deniz yap', image: '!!!' });
  assert.equal(bad.status, 400); assert.equal(bad.j.code, 'BAD_IMAGE');

  const empty = await post('/api/images/edit', { prompt: 'arka planı deniz yap' });
  assert.equal(empty.status, 400); assert.equal(empty.j.code, 'BAD_IMAGE');

  const badMask = await post('/api/images/edit', { prompt: 'yazıyı sil', image: 'data:image/png;base64,iVBORw0KGgo=', mask: '<<<' });
  assert.equal(badMask.status, 400); assert.equal(badMask.j.code, 'BAD_MASK');

  const none = await post('/api/images/edit', { prompt: 'arka plani deniz yap', image: 'data:image/png;base64,iVBORw0KGgo=', width: 512, height: 512 });
  if (none.j.code !== 'NO_LOCAL_IMAGE_MODEL') { t.skip(`bu makinede yerel görsel modeli var (${none.j.code || none.status})`); return; }
  assert.equal(none.status, 503); assert.equal(none.j.ok, false); assert.match(none.j.error, /SD-Turbo/);

  const gen = await post('/api/images/generate', { prompt: 'kedi', width: 512, height: 512 });
  assert.notEqual(gen.status, 200, 'model ve anahtar yokken üretim başarılı görünmemeli');
  assert.equal(gen.j.ok, false);
});
