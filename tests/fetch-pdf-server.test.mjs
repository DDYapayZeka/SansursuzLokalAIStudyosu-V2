import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/* Yerel sunucunun PDF getirme ucu: yerel/özel ağ adresleri ve geçersiz adresler reddedilir.
   Gerçek yayıncıdan PDF indirme burada denenmez (bu makinenin ağı dış sitelere kapalı). */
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
const post = async (body) => { const r = await fetch(base + '/api/fetch-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };

test('sunucu /api/fetch-pdf: geçersiz adres 400, yerel ve özel ağ engelli', { timeout: 30000 }, async (t) => {
  const proc = spawn(process.execPath, [SERVE], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  t.after(() => proc.kill());
  await up(proc);
  const bad = await post({ url: 'file:///etc/passwd' });
  assert.equal(bad.status, 400); assert.equal(bad.j.code, 'BAD_URL');
  for (const url of [`http://127.0.0.1:${port}/api/health`, 'http://localhost/x.pdf', 'http://192.168.1.1/a.pdf', 'http://10.0.0.5/a.pdf', 'http://[::1]/a.pdf']) {
    const r = await post({ url });
    assert.equal(r.status, 400, url); assert.equal(r.j.code, 'BLOCKED_URL', url);
  }
});
