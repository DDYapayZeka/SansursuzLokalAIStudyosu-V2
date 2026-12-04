/* Wayback indiricinin uçtan uca testi (gerçek tarayıcı, sahte arşiv — web.archive.org'a çıkılmaz).
   Çalıştırma:  node --test tests/e2e/wayback.e2e.mjs      Telefon:  E2E_DEVICE=phone node --test tests/e2e/wayback.e2e.mjs
   - Sohbet: "example.com'u wayback'ten indir" → onay kartı → ZIP sohbete düşer; içinde sayfalar, düzeltilmiş bağlantılar, WAYBACK-BILGI.txt
   - Sohbet: web.archive.org bağlantısı + "kaynak ekle" → arşiv kopyası künyesiyle Kaynaklar'a eklenir
   - Her şey yazıyla: "wayback" → yardım; "hangi tarihler var" → yıllara göre kopya listesi; "2010 halini indir" (adres yazmadan, son site);
     "en fazla 1 dosya", "bağlantıları düzeltme"; indirilen ana sayfa "Kaynaklara ekle" düğmesiyle künyeli kaynak; yerel adres / arşivde yok dürüst ileti
   - Arşive ulaşılamazsa (CORS/ağ, yerel sunucu yok) uydurma sonuç yok, ne yapılacağı söylenir */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pw, serve, appContext } from './helpers.mjs';

/* sıkıştırmasız ZIP okuyucu (convert.js zip() çıktısı için yeter) */
function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const out = {}; let p = 0; const td = new TextDecoder();
  while (p + 30 <= u8.length && dv.getUint32(p, true) === 0x04034b50) {
    const size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
    const name = td.decode(u8.subarray(p + 30, p + 30 + nl)); const start = p + 30 + nl + xl;
    out[name] = td.decode(u8.subarray(start, start + size)); p = start + size;
  }
  return out;
}
const CDX_HEAD = ['timestamp', 'original', 'mimetype', 'statuscode', 'digest', 'length'];
const SITE = [
  ['20100101000000', 'http://example.com/', 'text/html', '200', 'A', '1'],
  ['20150301000000', 'http://www.example.com/', 'text/html', '200', 'B', '1'],
  ['20150302000000', 'http://example.com/about', 'text/html', '200', 'C', '1'],
  ['20150302000000', 'http://example.com/style.css', 'text/css', '200', 'D', '1'],
];
const PAGES = {
  'http://www.example.com/': '<html><head><title>Örnek</title><link rel="stylesheet" href="/style.css"></head><body><a href="/about">Hakkında</a> <a href="/eski">Eski</a></body></html>',
  'http://example.com/': '<html><body>2010 sürümü</body></html>',
  'http://example.com/about': '<html><body><h1>Hakkında</h1></body></html>',
  'http://example.com/style.css': 'body{color:#333}',
  'http://example.com/makale': '<html><head><title>Fotosentez yazısı</title></head><body><nav>menü</nav><article><h1>Fotosentez</h1><p>Bitkiler ışıkla şeker üretir.</p></article></body></html>',
};

test('Wayback: her şey sohbetten — indir, tarihler, seçenekler, kaynak ekle; hatalar anlaşılır', { skip: !pw && 'playwright yok', timeout: 180000 }, async (t) => {
  const srv = await serve(); t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await pw.chromium.launch(); t.after(() => browser.close());
  const phone = process.env.E2E_DEVICE === 'phone';
  const ctx = await appContext(browser, { phone });
  await ctx.route('**/api/**', (r) => r.abort());
  let archiveDown = false; const asked = [];
  await ctx.route('https://web.archive.org/**', async (route) => {
    const u = new URL(route.request().url()); asked.push(u.pathname + u.search);
    if (archiveDown) return route.abort('failed');
    const cors = { 'access-control-allow-origin': '*' };
    if (u.pathname === '/cdx/search/cdx') {
      const q = u.searchParams.get('url'); const from = u.searchParams.get('from');
      let rows = [];
      const exact = u.searchParams.get('matchType') === 'exact';
      if (q === 'example.com/' && exact) rows = SITE.filter((r) => /^http:\/\/(?:www\.)?example\.com\/$/.test(r[1]) && (!from || r[0].startsWith(from)));
      else if (q === 'example.com/') rows = SITE.filter((r) => !from || r[0].startsWith(from));
      else if (q === 'example.com/makale') rows = [['20150301000000', 'http://example.com/makale', 'text/html', '200', 'M', '1']];
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: rows.length ? JSON.stringify([CDX_HEAD, ...rows]) : '' });
    }
    const m = u.href.match(/\/web\/(\d+)id_\/(.+)$/);
    if (m && PAGES[m[2]] != null) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': m[2].endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' }, body: PAGES[m[2]] });
    return route.fulfill({ status: 404, headers: cors, body: 'yok' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|\/api\/|web\.archive\.org/i.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(`${base}/index.html?nocoi`);
  await page.waitForFunction(() => window.defterApp?.createNb && window.defterHub);
  await page.evaluate(() => window.defterApp.createNb('Arşiv defteri'));
  await page.waitForSelector('#srcDlg[open]'); await page.evaluate(() => document.getElementById('srcDlg').close());
  const send = async (text) => { if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat')); await page.fill('#q', text); await page.press('#q', 'Enter'); };
  const ok = async () => { await page.waitForSelector('.ccAsk .ccTitle'); assert.match(await page.textContent('.ccAsk .ccTitle'), /Wayback ajan/); await page.click('.ccAsk button:has-text("Tamam")'); };
  const zipOf = async (sel) => unzip(Uint8Array.from(await page.evaluate(async (s) => [...new Uint8Array(await (await fetch([...document.querySelectorAll(s)].at(-1).href)).arrayBuffer())], sel))); /* aynı adlı birden çok ZIP varsa en sonuncusu */

  await t.test('sohbet: “example.com’u wayback’ten indir” → ZIP sohbete düşer; bağlantılar çevrimdışı çalışır', async () => {
    await send("example.com'u wayback'ten indir"); await ok();
    const sel = '#msgs .fileRow a[download="example.com-wayback-son.zip"]';
    await page.waitForSelector(sel, { timeout: 20000 });
    const txt = await page.textContent('#msgs');
    assert.match(txt, /Wayback arşivi · example\.com/); assert.match(txt, /3 dosya indirildi/);
    const z = await zipOf(sel);
    assert.deepEqual(Object.keys(z).sort(), ['WAYBACK-BILGI.txt', 'example.com/about/index.html', 'example.com/index.html', 'example.com/style.css', 'wayback-liste.csv']);
    assert.match(z['example.com/index.html'], /href="style\.css"/); assert.match(z['example.com/index.html'], /href="about\/index\.html"/);
    assert.match(z['example.com/index.html'], /href="https:\/\/web\.archive\.org\/web\/20150301000000\/http:\/\/www\.example\.com\/eski"/, 'indirilmeyen sayfa arşive gider');
    assert.match(z['WAYBACK-BILGI.txt'], /Internet Archive, Wayback Machine/); assert.match(z['WAYBACK-BILGI.txt'], /Arşiv tarihi: 1 Mart 2015/);
  });

  await t.test('sohbet: web.archive.org bağlantısı + “kaynak ekle” → arşiv kopyası künyesiyle kaynak olur', async () => {
    await send('https://web.archive.org/web/20150301000000/http://example.com/makale kaynak ekle'); await ok();
    await page.waitForFunction(() => /Kaynak eklendi · Fotosentez yazısı \(arşiv, 2015-03-01\)/.test(document.querySelector('#msgs').textContent), null, { timeout: 15000 });
    const s = await page.evaluate(async () => (await window.defterApp.searchData()).sources.find((x) => /arşiv, 2015-03-01/.test(x.title)));
    assert.ok(s, 'kaynak kaydedildi');
    assert.match(s.text, /^Kaynak: http:\/\/example\.com\/makale\nArşiv kopyası: https:\/\/web\.archive\.org\/web\/20150301000000\/http:\/\/example\.com\/makale/);
    assert.match(s.text, /Bitkiler ışıkla şeker üretir/); assert.doesNotMatch(s.text, /menü/, 'gezinme menüsü metne girmez');
    assert.equal(s.cite.type, 'web'); assert.equal(s.cite.url, 'https://web.archive.org/web/20150301000000/http://example.com/makale'); assert.equal(s.cite.container, 'example.com');
  });

  const lastMsg = () => page.evaluate(() => [...document.querySelectorAll('#msgs .msg')].at(-1)?.textContent || '');
  await t.test('yazıyla: “wayback” → onaysız yardım; Web stüdyosunda ayrı form yok', async () => {
    await send('wayback');
    await page.waitForFunction(() => /Wayback \(Internet Archive\) sohbetten çalışır/.test(document.querySelector('#msgs').textContent));
    assert.equal(await page.locator('.ccAsk').count(), 0, 'yardım için onay kartı çıkmaz');
    assert.match(await lastMsg(), /hangi tarihler var/); assert.match(await lastMsg(), /en fazla 500 dosya/);
    assert.equal(await page.locator('.wbBox').count(), 0, 'eski form yok');
  });

  await t.test('yazıyla: “hangi tarihler var” → yıllara göre kopya listesi', async () => {
    await send("example.com wayback'te hangi tarihler var"); await ok();
    await page.waitForFunction(() => /Wayback kopyaları · example\.com\//.test(document.querySelector('#msgs').textContent), null, { timeout: 15000 });
    const m = await lastMsg();
    assert.match(m, /2 gün kopyalanmış · ilk: 1 Ocak 2010 · son: 1 Mart 2015/);
    assert.match(m, /2015 · 1 gün \(1 Mart 2015\)/); assert.match(m, /2010 · 1 gün/);
    assert.ok(m.indexOf('2015 · 1 gün') < m.indexOf('2010 · 1 gün'), 'yeniden eskiye');
    assert.ok(asked.some((a) => /collapse=timestamp%3A8/.test(a) && /matchType=exact/.test(a)), 'günde bir kopya sayılır');
  });

  await t.test('yazıyla: adres yazmadan “2010 halini indir” → son site; “2001” → arşivde yok', async () => {
    await send('2010 halini indir'); await ok();
    const sel = '#msgs .fileRow a[download="example.com-wayback-2010.zip"]';
    await page.waitForSelector(sel, { timeout: 15000 });
    const z = await zipOf(sel);
    assert.match(z['example.com/index.html'], /2010 sürümü/); assert.match(z['WAYBACK-BILGI.txt'], /Dönem: 2010/);
    assert.match(await lastMsg(), /Seçenekler: sayfalar.*1 Ocak 2010|Seçenekler: .*2010/);
    await send("example.com'un 2001 halini indir"); await ok();
    await page.waitForFunction(() => /2001 döneminde arşiv kopyası bulunamadı/.test(document.querySelector('#msgs').textContent), null, { timeout: 15000 });
  });

  await t.test('yazıyla: “en fazla 1 dosya, bağlantıları düzeltme”; ana sayfa “Kaynaklara ekle” ile künyeli kaynak', async () => {
    await send("example.com'u wayback'ten en fazla 1 dosya indir, bağlantıları düzeltme"); await ok();
    const sel = '#msgs .fileRow a[download="example.com-wayback-son.zip"]';
    await page.waitForFunction((s) => document.querySelectorAll(s).length >= 2, sel, { timeout: 15000 });
    const m = await lastMsg();
    assert.match(m, /1 dosya indirildi/); assert.match(m, /en çok 1 dosya · bağlantılar olduğu gibi/); assert.match(m, /en fazla 1000 dosya/);
    const z = await zipOf(sel);
    assert.deepEqual(Object.keys(z).filter((k) => k.startsWith('example.com/')), ['example.com/index.html']);
    assert.match(z['example.com/index.html'], /href="\/style\.css"/, 'bağlantılar olduğu gibi kaldı');
    const btn = page.locator('#msgs .msg').last().locator('.offerRow button');
    assert.equal((await btn.textContent()).trim(), 'Sayfayı kaynaklara ekle');
    await btn.click();
    await page.waitForFunction(() => [...document.querySelectorAll('#msgs .offerRow button')].some((b) => /Kaynaklarda ✓/.test(b.textContent)));
    const src = await page.evaluate(async () => (await window.defterApp.searchData()).sources.find((x) => x.title === 'Örnek (arşiv, 2015-03-01)'));
    assert.ok(src, 'kaynak eklendi'); assert.equal(src.cite.type, 'web'); assert.equal(src.cite.url, 'https://web.archive.org/web/20150301000000/http://www.example.com/');
    assert.match(src.text, /^Kaynak: http:\/\/www\.example\.com\/\nArşiv kopyası:/); assert.match(src.text, /Hakkında/);
  });

  await t.test('yazıyla: yerel ağ adresi reddedilir (uydurma sonuç yok)', async () => {
    await send("192.168.1.5'i wayback'ten indir"); await ok();
    await page.waitForFunction(() => /Yerel ağ/.test([...document.querySelectorAll('#msgs .msg')].at(-1)?.textContent || ''), null, { timeout: 10000 });
  });

  await t.test('yazıyla: “example.com’un 2015 arşivini kaynak ekle” (Kaynak ekle penceresindeki örnek)', async () => {
    const n = await page.evaluate(async () => (await window.defterApp.searchData()).sources.length);
    await send('example.com’un 2015 arşivini kaynak ekle'); await ok();
    await page.waitForFunction(() => /Kaynak eklendi · Örnek \(arşiv, 2015-03-01\)/.test([...document.querySelectorAll('#msgs .msg')].at(-1)?.textContent || ''), null, { timeout: 15000 });
    assert.equal(await page.evaluate(async () => (await window.defterApp.searchData()).sources.length), n + 1);
  });

  await t.test('arşive ulaşılamazsa (yerel sunucu da yok) ne yapılacağı söylenir', async () => {
    await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); window.defterSlide?.hideHub?.(); });
    archiveDown = true;
    await send("ornek.org'u wayback'ten indir"); await ok();
    await page.waitForFunction(() => /web\.archive\.org’a doğrudan ulaşamadı/.test(document.querySelector('#msgs').textContent), null, { timeout: 15000 });
    archiveDown = false;
  });

  assert.ok(asked.some((a) => a.startsWith('/cdx/search/cdx')), 'arşiv listesi istendi');
  assert.deepEqual(errors, [], 'sayfa / konsol hatası olmamalı');
});
