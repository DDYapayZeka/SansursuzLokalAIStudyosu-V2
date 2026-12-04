/* Uçtan uca testler için ortak: docs/ klasörünü sunan küçük statik sunucu ve Playwright (kurulu değilse null). */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = fileURLToPath(new URL('../../docs/', import.meta.url));
export let pw = null; try { pw = createRequire(import.meta.url)('playwright'); } catch {}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.ico': 'image/x-icon' };
export function serve() {
  const srv = http.createServer(async (req, res) => {
    try {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = path.join(ROOT, path.normalize(u).replace(/^([/\\])+/, '') || 'index.html');
      if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      const st = await stat(f).catch(() => null);
      const file = st?.isDirectory() ? path.join(f, 'index.html') : f;
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end('yok'); }
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}
/** Uygulamayı açılış ekranları (çerez, kurulum, yükleme önerisi) olmadan açan bağlam. */
export async function appContext(browser, { phone = false } = {}) {
  const ctx = await browser.newContext({ ...(phone ? pw.devices['Pixel 7'] : { viewport: { width: 1366, height: 860 } }), permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { localStorage.setItem('defter_cookie_ok_v1', '1'); localStorage.setItem('defter-install-no', String(Date.now())); localStorage.setItem('class-setup-done', '"25"'); });
  return ctx;
}
