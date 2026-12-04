/* Torrent aracının uçtan uca testi (gerçek tarayıcı).
   Çalıştırma:  node --test tests/e2e/torrent.e2e.mjs      Telefon:  E2E_DEVICE=phone node --test tests/e2e/torrent.e2e.mjs
   - Sohbetten "torrent oluştur" → Dönüştür › Torrent açılır
   - Oluştur: boş seçim, eksik ad, geçersiz izleyici hataları; başarılı torrent; bilgi kimliği Node'daki hesapla aynı; magnet kopyala
   - Oku: üretilen .torrent okunur; torrent olmayan dosya ve geçersiz magnet anlaşılır hata verir
   - Sohbet: ekli dosyalar + "bunları torrent yap" (onay kartı) → .torrent sohbete düşer; magnet yapıştırınca bilgisi yazılır
   Ağa çıkılmaz (yerel sunucu istekleri kesilir). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pw, serve, appContext } from './helpers.mjs';
import { createTorrent, parseTorrent } from '../../docs/torrent.js';

const A = Buffer.from('Fotosentez notları: ışık, su ve karbondioksit.\n'.repeat(900));
const B = Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * 31 + 5) % 256));

test('Torrent: oluştur, oku, sohbetten kullan; hatalar anlaşılır', { skip: !pw && 'playwright yok', timeout: 180000 }, async (t) => {
  const srv = await serve(); t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await pw.chromium.launch(); t.after(() => browser.close());
  const phone = process.env.E2E_DEVICE === 'phone';
  const ctx = await appContext(browser, { phone });
  await ctx.route('**/api/**', (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|\/api\//i.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(`${base}/index.html?nocoi`);
  await page.waitForFunction(() => window.defterApp?.createNb && window.defterHub);
  await page.evaluate(() => window.defterApp.createNb('Torrent defteri'));
  await page.waitForSelector('#srcDlg[open]'); await page.evaluate(() => document.getElementById('srcDlg').close());
  const status = (scope) => page.textContent(`${scope} .hbStat`);
  const send = async (text) => { if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat')); await page.fill('#q', text); await page.press('#q', 'Enter'); };
  let made = null;

  await t.test('sohbette “torrent oluştur” Dönüştür › Torrent sekmesini açar', async () => {
    await send('torrent oluştur');
    await page.waitForSelector('.tgMake', { state: 'visible' });
    assert.equal(await page.inputValue('#q'), '');
    assert.equal(await page.getAttribute('.cvNav .hbTab[data-id="torrent"]', 'aria-selected'), 'true');
  });

  await t.test('oluştur: seçim yok, ad yok, geçersiz izleyici → alan alan hata', async () => {
    await page.click('.tgMake button:has-text("Torrent oluştur")');
    assert.match(await status('.tgMake'), /Önce paylaşmak istediğin dosyaları/);
    await page.setInputFiles('.tgMake .cvPick input[type=file]', [{ name: 'notlar.txt', mimeType: 'text/plain', buffer: A }, { name: 'veri.bin', mimeType: 'application/octet-stream', buffer: B }]);
    assert.match(await page.textContent('.tgSum'), /^2 dosya · toplam/);
    const name = page.locator('.tgMake input[id^="tg-name"]');
    assert.equal(await name.isDisabled(), false);
    await page.fill('.tgMake textarea[id^="tg-tr"]', 'ftp://yanlis.example');
    await page.click('.tgMake button:has-text("Torrent oluştur")');
    assert.equal(await name.getAttribute('aria-invalid'), 'true');
    assert.match(await page.textContent(`#${await name.getAttribute('aria-describedby')}`), /Torrent adını yaz/);
    assert.equal(await page.locator('.tgMake textarea[id^="tg-tr"]').getAttribute('aria-invalid'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.id.startsWith('tg-name')), true, 'ilk hatalı alana odaklanır');
  });

  await t.test('oluştur: başarılı; bilgi kimliği Node hesabıyla aynı; magnet kopyalanır; dosya sohbete düşer', async () => {
    await page.fill('.tgMake input[id^="tg-name"]', 'Ders notları');
    await page.fill('.tgMake textarea[id^="tg-tr"]', 'udp://tracker.example.org:1337/announce');
    await page.fill('.tgMake textarea[id^="tg-ws"]', 'https://dosya.example.org/ders/');
    await page.click('.tgMake button:has-text("Torrent oluştur")');
    await page.waitForSelector('.tgMake .tgRes:not([hidden]) h4');
    assert.match(await status('.tgMake'), /Torrent hazır/);
    const shown = await page.textContent('.tgMake .tgRes code');
    const expect = await createTorrent([
      { path: ['notlar.txt'], size: A.length, read: async (s, e) => new Uint8Array(A.subarray(s, e)) },
      { path: ['veri.bin'], size: B.length, read: async (s, e) => new Uint8Array(B.subarray(s, e)) },
    ], { name: 'Ders notları', trackers: ['udp://tracker.example.org:1337/announce'], webSeeds: ['https://dosya.example.org/ders/'] });
    assert.equal(shown, expect.infoHash);
    const bytes = await page.evaluate(async () => { const a = document.querySelector('.tgMake .cvOut a[download$=".torrent"]'); return [...new Uint8Array(await (await fetch(a.href)).arrayBuffer())]; });
    made = Uint8Array.from(bytes);
    const p = await parseTorrent(made);
    assert.equal(p.infoHash, expect.infoHash); assert.equal(p.name, 'Ders notları'); assert.equal(p.fileCount, 2);
    assert.deepEqual(p.webSeeds, ['https://dosya.example.org/ders/']);
    const magnet = await page.inputValue('.tgMake .tgRes .tgCopy input');
    assert.match(magnet, new RegExp(`^magnet:\\?xt=urn:btih:${expect.infoHash}&dn=Ders%20notlar%C4%B1`));
    await page.click('.tgMake .tgRes .tgCopy button');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), magnet);
    assert.match(await page.textContent('.tgMake .tgSteps'), /qBittorrent/);
    assert.equal(await page.evaluate(() => window.defterApp.current() && document.querySelectorAll('#msgs .fileRow a[download="Ders notları.torrent"]').length), 1);
  });

  await t.test('oluştur: tek dosyada ad dosyanın adıdır', async () => {
    await page.click('.tgMake .cvPick button[aria-label="notlar.txt listeden çıkar"]');
    assert.equal(await page.locator('.tgMake input[id^="tg-name"]').isDisabled(), true);
    assert.equal(await page.inputValue('.tgMake input[id^="tg-name"]'), 'veri.bin');
  });

  await t.test('oku: üretilen torrent okunur; torrent olmayan dosya ve geçersiz magnet anlaşılır hata verir', async () => {
    await page.click('.cvP .stSegB:has-text("Torrent / magnet oku")');
    await page.setInputFiles('.tgRead .cvPick input[type=file]', [{ name: 'ders.torrent', mimeType: 'application/x-bittorrent', buffer: Buffer.from(made) }]);
    await page.waitForSelector('.tgRead .tgRes:not([hidden])');
    const txt = await page.textContent('.tgRead .tgRes');
    assert.match(txt, /Ders notları/); assert.match(txt, /notlar\.txt/); assert.match(txt, /udp:\/\/tracker\.example\.org/);
    await page.setInputFiles('.tgRead .cvPick input[type=file]', [{ name: 'sahte.torrent', mimeType: 'application/x-bittorrent', buffer: Buffer.from('<html>değil</html>') }]);
    await page.waitForFunction(() => /sahte\.torrent: Bu bir torrent dosyası değil/.test(document.querySelector('.tgRead .hbStat').textContent));
    assert.equal(await page.isHidden('.tgRead .tgRes'), true);
    await page.fill('.tgRead textarea', 'magnet:?dn=kimliksiz');
    await page.press('.tgRead textarea', 'Enter');
    assert.equal(await page.getAttribute('.tgRead textarea', 'aria-invalid'), 'true');
    assert.match(await page.textContent('.tgRead .seErr'), /torrent kimliği/);
    await page.fill('.tgRead textarea', 'magnet:?xt=urn:btih:ZUNVINDKJ7TRK622MSC6MPLT3TTG5TFS&dn=Deneme');
    await page.click('.tgRead button:has-text("Magnet’i oku")');
    await page.waitForSelector('.tgRead .tgRes:not([hidden])');
    assert.match(await page.textContent('.tgRead .tgRes'), /cd1b54346a4fe7157b5a6485e63d73dce66eccb2/);
  });

  await t.test('sohbet: ekli dosyalar + “bunları torrent yap” → onay → .torrent sohbete düşer; magnet bilgisi yazılır', async () => {
    await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); window.defterSlide?.hideHub?.(); });
    await page.evaluate(() => window.defterApp.attach([new File(['birinci dosya '.repeat(500)], 'bir.txt', { type: 'text/plain' }), new File(['ikinci dosya '.repeat(700)], 'iki.txt', { type: 'text/plain' })]));
    await send('bunları torrent yap');
    await page.waitForSelector('.ccAsk .ccTitle');
    assert.match(await page.textContent('.ccAsk .ccTitle'), /Torrent ajan/);
    assert.match(await page.textContent('.ccAsk .ccFiles'), /2 ek: bir\.txt, iki\.txt/);
    await page.click('.ccAsk button:has-text("Tamam")');
    await page.waitForFunction(() => [...document.querySelectorAll('#msgs .fileRow a[download]')].some((a) => /^Paylaşım \d{4}-\d{2}-\d{2}\.torrent$/.test(a.getAttribute('download'))), null, { timeout: 15000 });
    assert.match(await page.textContent('#msgs'), /Torrent hazır/);
    await send('magnet:?xt=urn:btih:cd1b54346a4fe7157b5a6485e63d73dce66eccb2&dn=Deneme&tr=udp%3A%2F%2Ft.example%3A80');
    await page.waitForSelector('.ccAsk .ccTitle'); await page.click('.ccAsk button:has-text("Tamam")');
    await page.waitForFunction(() => /Magnet bağlantısı · Deneme/.test(document.querySelector('#msgs').textContent), null, { timeout: 15000 });
  });

  assert.deepEqual(errors, [], 'sayfa / konsol hatası olmamalı');
});
