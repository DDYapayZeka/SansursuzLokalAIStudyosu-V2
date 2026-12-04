/* Kaynak ekleme akışının uçtan uca testi (gerçek tarayıcı, gerçek IndexedDB).
   Çalıştırma:  node --test tests/e2e/sources.e2e.mjs   (Playwright ve Chromium gerekir; yoksa test atlanır)
   Telefon düzeni için:  E2E_DEVICE=phone node --test tests/e2e/sources.e2e.mjs
   - Başarılı kayıt: metin, dosya, DOI (Crossref yanıtı taklit), yeniden yüklemede kalıcılık
   - API / veri hatası: IndexedDB yazma hatası (kota), DOI servisi 503 / ağ hatası / 404, boş metin ve geçersiz alan doğrulaması
   - Düzenleme, arama, silme + geri al, kaynakça (APA, BibTeX), klavye (Esc ile kaydedilmemiş değişiklik sorusu)
   Dış servis çağrıları (Crossref, OpenAlex, yerel sunucu) taklit edilir; testte gerçek ağa çıkılmaz. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = fileURLToPath(new URL('../../docs/', import.meta.url));
let pw = null; try { pw = createRequire(import.meta.url)('playwright'); } catch {}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.ico': 'image/x-icon' };
function serve() {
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
/* Crossref "work" yanıtı (NumPy makalesinin gerçek künyesi; biçim Crossref REST API belgesinden) */
const CR = { status: 'ok', message: { DOI: '10.1038/s41586-020-2649-2', type: 'journal-article', title: ['Array programming with NumPy'], author: [{ given: 'Charles R.', family: 'Harris' }, { given: 'K. Jarrod', family: 'Millman' }, { given: 'Stéfan J.', family: 'van der Walt' }], 'container-title': ['Nature'], volume: '585', issue: '7825', page: '357-362', publisher: 'Springer Science and Business Media LLC', issued: { 'date-parts': [[2020, 9, 16]] }, abstract: '<jats:p>Array programming provides a powerful, compact and expressive syntax.</jats:p>' } };

test('Kaynak ekle: başarılı kayıt, API/veri hataları, düzenle, ara, sil, kaynakça', { skip: !pw && 'playwright yok', timeout: 180000 }, async (t) => {
  const srv = await serve(); t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await pw.chromium.launch(); t.after(() => browser.close());
  const phone = process.env.E2E_DEVICE === 'phone';
  const ctx = await browser.newContext({ ...(phone ? pw.devices['Pixel 7'] : { viewport: { width: 1366, height: 860 } }), permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { localStorage.setItem('defter_cookie_ok_v1', '1'); localStorage.setItem('defter-install-no', String(Date.now())); localStorage.setItem('class-setup-done', '"25"'); });
  let doiMode = 'ok';
  await ctx.route('**/api/**', (r) => r.abort());
  await ctx.route(/api\.crossref\.org/, (r) => doiMode === 'ok' ? r.fulfill({ json: CR }) : doiMode === '404' ? r.fulfill({ status: 404, body: 'Resource not found.' }) : r.fulfill({ status: 503, body: 'down' }));
  await ctx.route(/api\.openalex\.org/, (r) => doiMode === '404' ? r.fulfill({ status: 404, body: '{}' }) : r.abort('internetdisconnected'));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|\/api\/|crossref|openalex/i.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(`${base}/index.html?nocoi`);
  await page.waitForFunction(() => window.defterApp?.createNb);
  const showSources = async () => { if (phone) { await page.evaluate(() => window.defterApp.setTab?.('sources')); await page.waitForTimeout(400); } };
  const cards = () => page.$$eval('#srcList li.srcItem .sOpen b', (b) => b.map((x) => x.textContent));
  const snack = (rx) => page.waitForFunction((src) => [...document.querySelectorAll('.snack')].some((n) => new RegExp(src, 'i').test(n.textContent)), rx.source, { timeout: 8000 });

  await page.evaluate(() => window.defterApp.createNb('E2E defteri'));
  await page.waitForSelector('#srcDlg[open]');

  await t.test('Kaynak ekle penceresi: üç yol ve dosya alanı klavyeyle erişilebilir', async () => {
    const names = await page.$$eval('#srcDlg .adOpt b', (b) => b.map((x) => x.textContent));
    assert.deepEqual(names, ['Metin yapıştır', 'Web adresi', 'DOI / künye']);
    assert.equal(await page.getAttribute('#drop', 'role'), 'button');
    assert.equal(await page.getAttribute('#drop', 'tabindex'), '0');
  });

  await t.test('başarılı kayıt: metin yapıştır → listede ve veritabanında', async () => {
    await page.click('#dlgText');
    await page.waitForSelector('#textDlg[open]');
    await page.click('#textSave');
    assert.equal(await page.isVisible('#textErr'), true, 'boş metin uyarısı');
    assert.equal(await page.getAttribute('#textBody', 'aria-invalid'), 'true');
    assert.equal(await page.isVisible('#textDlg'), true, 'pencere açık kalmalı');
    await page.fill('#textTitle', 'Fotosentez notu');
    await page.press('#textTitle', 'Enter'); /* Enter pencereyi kapatmamalı */
    assert.equal(await page.isVisible('#textDlg'), true);
    await page.fill('#textBody', 'Fotosentez, ışık enerjisinin kimyasal enerjiye dönüşmesidir.');
    await page.click('#textSave');
    await page.waitForSelector('#textDlg', { state: 'hidden' });
    await snack(/kaynak olarak eklendi/);
    await showSources();
    assert.deepEqual(await cards(), ['Fotosentez notu']);
    const inDb = await page.evaluate(async () => (await window.defterApp.searchData()).sources.map((s) => s.title));
    assert.ok(inDb.includes('Fotosentez notu'));
  });

  await t.test('API / veri hatası: IndexedDB yazamazsa pencere açık kalır, metin kaybolmaz, hayalet kaynak oluşmaz', async () => {
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put; window.__restorePut = () => { IDBObjectStore.prototype.put = put; };
      IDBObjectStore.prototype.put = function (v, k) { if (this.name === 'sources') throw new DOMException('quota', 'QuotaExceededError'); return put.call(this, v, k); };
    });
    await page.evaluate(() => document.getElementById('addText').click());
    await page.waitForSelector('#textDlg[open]');
    await page.fill('#textTitle', 'Kaydedilemeyen');
    await page.fill('#textBody', 'Bu metin kaybolmamalı.');
    await page.click('#textSave');
    await page.waitForFunction(() => !document.getElementById('textErr').hidden);
    assert.match(await page.textContent('#textErr'), /depolama alanı dolu/);
    assert.equal(await page.inputValue('#textBody'), 'Bu metin kaybolmamalı.');
    assert.deepEqual(await cards(), ['Fotosentez notu'], 'listede kaydedilmemiş kaynak olmamalı');
    /* hata giderilince aynı pencereden tekrar dene */
    await page.evaluate(() => window.__restorePut());
    await page.click('#textSave');
    await page.waitForSelector('#textDlg', { state: 'hidden' });
    assert.deepEqual(await cards(), ['Fotosentez notu', 'Kaydedilemeyen']);
  });

  await t.test('DOI: Crossref başarılı → alanlar dolar, künyeli kaynak eklenir', async () => {
    doiMode = 'ok';
    await page.evaluate(() => document.getElementById('addDoi').click());
    await page.waitForSelector('#srcEditDlg[open]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'se-doi', 'odak DOI alanında');
    await page.fill('#se-doi', 'https://doi.org/10.1038/s41586-020-2649-2');
    await page.press('#se-doi', 'Enter');
    await page.waitForFunction(() => document.getElementById('se-title').value === 'Array programming with NumPy');
    assert.match(await page.textContent('#se-doi-st'), /Crossref kaydından dolduruldu \(özet de alındı\)/);
    assert.equal(await page.inputValue('#se-year'), '2020');
    assert.match(await page.inputValue('#se-authors'), /^Harris, Charles R\.\nMillman, K\. Jarrod/);
    assert.match(await page.textContent('#se-prev'), /Harris, C\. R\., Millman, K\. J\. ve van der Walt, S\. J\. \(2020\)\. Array programming with NumPy\. Nature, 585\(7825\), 357–362/);
    await page.click('#seSave');
    await page.waitForSelector('#srcEditDlg', { state: 'hidden' });
    await snack(/künyesiyle eklendi \(özetiyle\)/);
    const meta = await page.$eval('#srcList li.srcItem:last-child .sOpen small', (n) => n.textContent);
    assert.match(meta, /^Harris vd\., 2020 · Makale · /);
    const s = await page.evaluate(async () => (await window.defterApp.searchData()).sources.find((x) => x.cite?.doi));
    assert.equal(s.cite.origin, 'Crossref'); assert.match(s.text, /tam metin değildir/); assert.match(s.text, /Özet: Array programming provides/);
  });

  await t.test('DOI: servis hatası (503 + ağ yok) ve bulunamadı (404) anlaşılır yazılır; elle girip kaydetmek çalışır', async () => {
    doiMode = 'down';
    await page.evaluate(() => window.defterApp.srcEdit.create());
    await page.waitForSelector('#srcEditDlg[open]');
    await page.fill('#se-doi', '10.1000/xyz123');
    await page.click('#seFetch');
    await page.waitForFunction(() => document.getElementById('se-doi-st').classList.contains('err'));
    assert.match(await page.textContent('#se-doi-st'), /DOI servisine ulaşılamadı/);
    assert.equal(await page.isEnabled('#seFetch'), true, 'düğme yeniden kullanılabilir');
    doiMode = '404';
    await page.click('#seFetch');
    await page.waitForFunction(() => /bulunamadı/.test(document.getElementById('se-doi-st').textContent));
    /* geçersiz alanlar: kaydetmez, hatayı alanın yanında gösterir, ilk hatalı alana odaklanır */
    await page.fill('#se-title', 'Elle girilen makale');
    await page.fill('#se-year', '20x');
    await page.fill('#se-doi', '');
    await page.click('#seSave');
    assert.equal(await page.getAttribute('#se-year', 'aria-invalid'), 'true');
    assert.match(await page.textContent('#se-year-err'), /4 haneli/);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'se-year');
    await page.fill('#se-year', '2019');
    await page.fill('#se-authors', 'Yılmaz, Ayşe\nDemir, Ali');
    await page.fill('#se-container', 'Türk Biyoloji Dergisi');
    await page.click('#seSave');
    await page.waitForSelector('#srcEditDlg', { state: 'hidden' });
    assert.ok((await cards()).includes('Elle girilen makale'));
  });

  await t.test('düzenle: menüden künye düzenlenir; Esc kaydedilmemiş değişikliği sorar', async () => {
    const i = (await cards()).indexOf('Fotosentez notu');
    const more = (await page.$$('#srcList li.srcItem .sMore'))[i];
    await more.click();
    await page.click('.menu button:has-text("Künye ekle / düzenle")');
    await page.waitForSelector('#srcEditDlg[open]');
    assert.equal(await page.isVisible('#se-text'), true, 'Metin kaynağının metni düzenlenebilir');
    await page.fill('#se-year', '2024');
    let asked = 0; page.once('dialog', (d) => { asked++; d.dismiss(); });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    assert.equal(asked, 1); assert.equal(await page.isVisible('#srcEditDlg'), true, 'vazgeçilince açık kalır');
    await page.fill('#se-authors', 'Kaya, Elif');
    await page.fill('#se-text', 'Fotosentez: ışık → kimyasal enerji (düzenlendi).');
    await page.keyboard.press('Control+Enter');
    await page.waitForSelector('#srcEditDlg', { state: 'hidden' });
    await snack(/güncellendi/);
    const s = await page.evaluate(async () => (await window.defterApp.searchData()).sources.find((x) => x.title === 'Fotosentez notu'));
    assert.equal(s.cite.year, '2024'); assert.deepEqual(s.cite.authors, [{ family: 'Kaya', given: 'Elif' }]); assert.match(s.text, /düzenlendi/);
  });

  await t.test('ara: yazar / yıl / DOI ile süzer; sonuç yoksa söyler; Esc temizler', async () => {
    await page.fill('#srcQ', 'harris 2020');
    assert.deepEqual(await cards(), ['Array programming with NumPy']);
    assert.match(await page.textContent('#srcCount'), /^1\/\d+ kaynak$/);
    await page.fill('#srcQ', 's41586');
    assert.equal((await cards()).length, 1);
    await page.fill('#srcQ', 'zzzz');
    assert.match(await page.textContent('#srcList .srcNone'), /eşleşen kaynak yok/);
    await page.press('#srcQ', 'Escape');
    assert.equal(await page.inputValue('#srcQ'), '');
    assert.ok((await cards()).length >= 4);
  });

  await t.test('sil: veritabanı silemezse kart kalır ve hata bildirilir; silinince geri alınabilir', async () => {
    await page.evaluate(() => { const del = IDBObjectStore.prototype.delete; window.__restoreDel = () => { IDBObjectStore.prototype.delete = del; }; IDBObjectStore.prototype.delete = function () { throw new DOMException('x', 'InvalidStateError'); }; });
    const before = await cards();
    await (await page.$$('#srcList li.srcItem .sMore'))[0].click();
    await page.click('.menu button:has-text("Kaldır")');
    await snack(/kaldırılamadı/);
    assert.deepEqual(await cards(), before);
    await page.evaluate(() => window.__restoreDel());
    await (await page.$$('#srcList li.srcItem .sMore'))[0].click();
    await page.click('.menu button:has-text("Kaldır")');
    await page.waitForSelector('#srcList .srcUndo');
    assert.equal((await cards()).length, before.length - 1);
    await page.click('#srcList .srcUndo button');
    /* geri alma önce veritabanına yazar, sonra listeyi çizer (eşzamansız) */
    await page.waitForFunction((n) => document.querySelectorAll('#srcList li.srcItem').length === n && !document.querySelector('#srcList .srcUndo'), before.length);
    assert.deepEqual(await cards(), before);
  });

  await t.test('kaynakça: APA girdileri, künyesiz kaynak uyarısı, BibTeX, kopyala', async () => {
    await page.click('#srcBib');
    await page.waitForSelector('#bibDlg[open]');
    await page.selectOption('#bibStyle', 'apa'); await page.selectOption('#bibScope', 'all');
    const items = await page.$$eval('#bibDlg .bibList li', (l) => l.map((x) => x.textContent));
    assert.ok(items.some((x) => /^Harris, C\. R\./.test(x)));
    assert.ok(items.some((x) => /^Kaya, E\. \(2024\)\. Fotosentez notu\./.test(x)));
    assert.match(await page.innerHTML('#bibDlg .bibList'), /<i>Nature<\/i>/);
    assert.match(await page.textContent('#bibDlg .bibWarn'), /1 kaynağın künyesi yok/);
    await page.selectOption('#bibStyle', 'bibtex');
    assert.match(await page.textContent('#bibDlg .bibList pre'), /^@/);
    await page.click('#bibCopy');
    await page.waitForFunction(() => /Kopyalandı/.test(document.querySelector('#bibDlg .seSt').textContent));
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /@article\{harris2020array,/);
    await page.selectOption('#bibStyle', 'apa');
    await page.click('#bibDlg button:has-text("Kapat")');
  });

  await t.test('dosya yükleme: okunan dosya eklenir; boş dosya anlaşılır hatayla reddedilir', async () => {
    await page.setInputFiles('#fileInput', [{ name: 'deney.txt', mimeType: 'text/plain', buffer: Buffer.from('Deney sonuçları: örneklerin %80i çimlendi. doi: 10.1000/abc.1') }]);
    await page.waitForFunction(() => [...document.querySelectorAll('#srcList .sOpen b')].some((b) => b.textContent === 'deney.txt'));
    await page.setInputFiles('#fileInput', [{ name: 'bos.txt', mimeType: 'text/plain', buffer: Buffer.from('   ') }]);
    await snack(/bos\.txt eklenemedi/);
    assert.ok(!(await cards()).includes('bos.txt'));
  });

  await t.test('kalıcılık: sayfa yenilenince kaynaklar ve künyeler yerinde', async () => {
    await page.reload();
    await page.waitForFunction(() => window.defterApp?.searchData);
    const list = await page.evaluate(async () => (await window.defterApp.searchData()).sources.map((s) => `${s.title}|${s.cite?.year || ''}`));
    assert.ok(list.includes('Fotosentez notu|2024')); assert.ok(list.includes('Array programming with NumPy|2020')); assert.ok(list.includes('Elle girilen makale|2019'));
  });

  assert.deepEqual(errors, [], 'sayfa / konsol hatası olmamalı');
});
