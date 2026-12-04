import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/* Yerel sunucu (serve.cjs) bozuk ya da yanlış türde isteklerde asılı kalmamalı, çökmemeli, anlamlı kod dönmeli.
   Eskiden: gövdesi `null` olan POST'lar yanıtsız kalıyordu (34 uç), dizi dosya adı yakalanmayan hata atıp isteği asılı
   bırakıyordu, olmayan .js dosyasına 200 + index.html dönüyordu. */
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
async function call(path, body, method = 'POST') {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(base + path, { method, body, headers: body != null ? { 'Content-Type': 'application/json' } : {}, signal: ctl.signal });
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch {}
    return { status: r.status, type: r.headers.get('content-type') || '', j, text };
  } catch (e) { return { status: e.name === 'AbortError' ? 'ASILI' : 'HATA', error: String(e) }; }
  finally { clearTimeout(to); }
}

test('sunucu sağlamlığı: bozuk gövde, yanlış tür, eksik dosya', { timeout: 60000 }, async (t) => {
  const proc = spawn(process.execPath, [SERVE], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  t.after(() => proc.kill());
  await up(proc);

  for (const path of ['/api/fetch-url', '/api/web-search', '/api/llm/chat', '/api/tts/speak', '/api/delete-model', '/api/save-output']) {
    for (const body of ['null', '[1,2]', '42', '"metin"']) {
      const r = await call(path, body);
      assert.equal(r.status, 400, `${path} ${body} → ${r.status} ${r.error || ''}`);
      assert.equal(r.j?.ok, false);
    }
    const broken = await call(path, '{"a":');
    assert.equal(broken.status, 400, `${path} bozuk JSON`);
  }

  const del = await call('/api/delete-model', JSON.stringify({ filename: ['x'] }));
  assert.equal(del.status, 400, 'dizi dosya adı 400 (eskiden asılı kalıyordu)');
  const aud = await call('/api/audio/delete', JSON.stringify({ filename: { a: 1 } }));
  assert.equal(aud.status, 400);
  const ws = await call('/api/web-search', JSON.stringify({ query: { x: 1 } }));
  assert.equal(ws.status, 400); assert.match(ws.j.error, /Aranacak/);
  const tts = await call('/api/tts/download-model', JSON.stringify({ model: { x: 1 } }));
  assert.equal(tts.status, 400); assert.doesNotMatch(tts.j.error, /object Object/);
  const speak = await call('/api/tts/speak', '{}');
  assert.equal(speak.status, 400, 'boş metin kullanıcı hatası (500 değil)');
  const conv = await call('/api/llm/delete-conversation', '{}');
  assert.equal(conv.status, 400);

  const huge = await call('/api/fetch-url', '"' + 'a'.repeat(65 * 1024 * 1024) + '"');
  assert.equal(huge.status, 413, `64 MB üstü gövde 413 (bağlantı kopmadan) → ${huge.status}`);

  const js = await call('/yok-boyle-bir-dosya.js', null, 'GET');
  assert.equal(js.status, 404, 'olmayan .js 404 (index.html değil)');
  const spa = await call('/bir/sayfa', null, 'GET');
  assert.equal(spa.status, 200); assert.match(spa.type, /text\/html/);
  const trav = await call('/..%2f..%2fpackage.json', null, 'GET');
  assert.ok(trav.status === 404 || /text\/html/.test(trav.type), 'yol aşma: depo dışı dosya verilmez');
  const app = await call('/app.js', null, 'GET');
  assert.equal(app.status, 200); assert.match(app.type, /javascript/);

  /* ağ kapalıysa (bu test makinesinde öyle) teknik kod yerine okunur mesaj; ağ açıksa 200 de olabilir */
  const net = await call('/api/web-search', JSON.stringify({ query: 'fotosentez', resultLimit: 9999 }));
  if (net.status !== 200) { assert.equal(net.status, 502); assert.doesNotMatch(net.j.error, /getaddrinfo/); }

  const health = await call('/api/health', null, 'GET');
  assert.equal(health.status, 200, 'bütün bunlardan sonra sunucu hâlâ ayakta');
});
