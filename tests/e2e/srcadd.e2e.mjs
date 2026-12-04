/* Kaynak ekle ↔ sohbet eş zamanlama: uçtan uca (gerçek tarayıcı, gerçek IndexedDB; Crossref ve Vikipedi taklit, ağa çıkılmaz).
   Çalıştırma:  node --test tests/e2e/srcadd.e2e.mjs      Telefon:  E2E_DEVICE=phone node --test tests/e2e/srcadd.e2e.mjs
   - Penceredeki tek akıllı kutu: yazdıkça ne olduğunu söyler; DOI, magnet, künye satırı, konu (keşif), boş giriş
   - Pencereden / dosyayla eklenen her kaynak sohbete tek satır düşer (art arda eklenenler tek mesajda)
   - Sohbetten: "DOI kaynak ekle", "magnet… kaynaklara ekle", magnet bilgisinin altındaki "Kaynaklara ekle", .torrent + "kaynaklara ekle"
   - "Kaynakları torrent olarak paylaş": .torrent + klasör ZIP sohbete düşer; .torrent içindekiler kaynaklarla aynı
   - DOI servisi yoksa: künye satırı yazıldıysa satırdan eklenir (not düşülür), yalın DOI'de anlaşılır hata
   - "künye" → onaysız yardım, "künyeyi elle gir" → form (kaydı sohbete yazılır), okunamayan "künye: …" → dolu form; panelde DOI düğmesi yok */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pw, serve, appContext } from './helpers.mjs';
import { createTorrent, parseTorrent } from '../../docs/torrent.js';

const CR = { status: 'ok', message: { DOI: '10.1038/s41586-020-2649-2', type: 'journal-article', title: ['Array programming with NumPy'], author: [{ given: 'Charles R.', family: 'Harris' }, { given: 'K. Jarrod', family: 'Millman' }], 'container-title': ['Nature'], volume: '585', issue: '7825', page: '357-362', issued: { 'date-parts': [[2020, 9, 16]] } } };
const CR2 = { status: 'ok', message: { DOI: '10.1103/physrevlett.116.061102', type: 'journal-article', title: ['Observation of Gravitational Waves from a Binary Black Hole Merger'], author: [{ name: 'LIGO Scientific Collaboration and Virgo Collaboration' }], 'container-title': ['Physical Review Letters'], volume: '116', issue: '6', issued: { 'date-parts': [[2016, 2, 11]] } } };
const HASH = 'c12fe1c06bba254a9dc9f519b335aa7c1367a88a';
const MAG = `magnet:?xt=urn:btih:${HASH}&dn=Ders%20kay%C4%B1tlar%C4%B1&tr=udp%3A%2F%2Ftracker.example.org%3A1337`;
const WIKI = { query: { pages: {
  1: { index: 1, title: 'Fotosentez', fullurl: 'https://tr.wikipedia.org/wiki/Fotosentez', extract: 'Fotosentez, bitkilerin ve bazı bakterilerin ışık enerjisini kimyasal enerjiye dönüştürdüğü süreçtir. Klorofil bu süreçte ışığı soğurur.' },
  2: { index: 2, title: 'Klorofil', fullurl: 'https://tr.wikipedia.org/wiki/Klorofil', extract: 'Klorofil, bitkilere yeşil rengini veren ve fotosentezde ışığı soğuran pigmenttir. Kloroplastlarda bulunur.' },
  3: { index: 3, title: 'Kloroplast', fullurl: 'https://tr.wikipedia.org/wiki/Kloroplast', extract: 'Kloroplast, bitki hücrelerinde fotosentezin gerçekleştiği organeldir. Kendi DNA’sı vardır.' },
} } };

function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); const out = {}; let p = 0; const td = new TextDecoder();
  while (p + 30 <= u8.length && dv.getUint32(p, true) === 0x04034b50) {
    const size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
    const name = td.decode(u8.subarray(p + 30, p + 30 + nl)); const start = p + 30 + nl + xl;
    out[name] = td.decode(u8.subarray(start, start + size)); p = start + size;
  }
  return out;
}

test('Kaynak ekle akıllı kutu + sohbet eş zamanlama + kaynakları torrent olarak paylaş', { skip: !pw && 'playwright yok', timeout: 240000 }, async (t) => {
  const srv = await serve(); t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await pw.chromium.launch(); t.after(() => browser.close());
  const phone = process.env.E2E_DEVICE === 'phone';
  const ctx = await appContext(browser, { phone });
  let doiDown = false;
  await ctx.route('**/api/**', (r) => r.abort());
  await ctx.route(/api\.crossref\.org/, (r) => {
    if (doiDown) return r.fulfill({ status: 503, body: 'down' });
    const u = decodeURIComponent(r.request().url()).toLowerCase();
    if (u.includes('10.1038/s41586-020-2649-2')) return r.fulfill({ json: CR });
    if (u.includes('10.1103/physrevlett.116.061102')) return r.fulfill({ json: CR2 });
    return r.fulfill({ status: 404, body: 'Resource not found.' });
  });
  await ctx.route(/api\.openalex\.org/, (r) => (doiDown ? r.abort('internetdisconnected') : r.fulfill({ status: 404, body: '{}' })));
  await ctx.route(/wikipedia\.org\/w\/api\.php/, (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('generator') === 'search') return r.fulfill({ json: u.hostname.startsWith('tr.') ? WIKI : { query: { pages: {} } }, headers: { 'access-control-allow-origin': '*' } });
    const title = u.searchParams.get('titles'); const pg = Object.values(WIKI.query.pages).find((p) => p.title === title);
    return r.fulfill({ json: { query: { pages: { 9: { title, extract: pg ? `${pg.extract}\n\n== Ayrıntı ==\nTam metin: ${title} hakkında uzun açıklama.` : '' } } } }, headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|\/api\/|crossref|openalex|wikipedia/i.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(`${base}/index.html?nocoi`);
  await page.waitForFunction(() => window.defterApp?.createNb && window.defterHub && window.defterSrcAdd && window.defterDiscover?.search);
  await page.evaluate(() => window.defterApp.createNb('Kaynak defteri'));
  await page.waitForSelector('#srcDlg[open]');

  const sources = () => page.evaluate(async () => { const id = window.defterApp.current().id; return (await window.defterApp.searchData()).sources.filter((s) => s.nbId === id); });
  const chatText = () => page.evaluate(() => document.querySelector('#msgs')?.textContent || '');
  const syncCount = () => page.evaluate(() => [...document.querySelectorAll('#msgs .msg')].filter((m) => /Kaynak eklendi:|\d+ kaynak eklendi/.test(m.textContent)).length);
  const waitChat = (rx, timeout = 10000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#msgs')?.textContent || ''), rx.source, { timeout });
  const status = () => page.textContent('#srcOmniSt');
  const omni = async (text) => { await page.fill('#srcOmni', text); await page.click('#srcOmniGo'); };
  const openDlg = async () => { if (!(await page.isVisible('#srcDlg'))) await page.evaluate(() => document.getElementById('srcDlg').showModal()); };
  const closeDlg = () => page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  const send = async (text) => { await closeDlg(); if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat')); await page.fill('#q', text); await page.press('#q', 'Enter'); };
  const ok = async (rx = /Kaynak ajan/) => { await page.waitForSelector('.ccAsk .ccTitle'); assert.match(await page.textContent('.ccAsk .ccTitle'), rx); await page.click('.ccAsk button:has-text("Tamam")'); };

  await t.test('akıllı kutu yazdıkça ne olduğunu söyler; boş giriş anlaşılır hata', async () => {
    await page.click('#srcOmniGo');
    assert.match(await status(), /Bir adres, DOI, magnet, künye ya da konu yaz/);
    assert.equal(await page.getAttribute('#srcOmniSt', 'data-k'), 'err');
    for (const [text, rx, btn] of [['10.1038/s41586-020-2649-2', /DOI · künye Crossref/, 'Ekle'], [MAG, /Magnet bağlantısı/, 'Ekle'], ['https://ornek.org/yazi', /Web adresi/, 'Ekle'], ['fotosentez', /Konu · web’de kaynak aranır/, 'Bul'], ['Yılmaz, A. (2020). Bitkilerde fotosentez. Dergi, 3(1), 1-9.', /Künye · bilgileri kontrol/, 'Ekle']]) {
      await page.fill('#srcOmni', text);
      assert.match(await status(), rx, text); assert.equal((await page.textContent('#srcOmniGo')).trim(), btn, text);
    }
    await page.fill('#srcOmni', '');
  });

  await t.test('pencere: DOI → künyeli kaynak; sohbete tek satır düşer', async () => {
    await omni('https://doi.org/10.1038/s41586-020-2649-2');
    await page.waitForFunction(() => document.getElementById('srcOmniSt').dataset.k === 'ok', null, { timeout: 10000 });
    assert.match(await status(), /“Array programming with NumPy” eklendi/);
    assert.equal(await page.inputValue('#srcOmni'), '', 'kutu temizlenir, pencere açık kalır');
    assert.equal(await page.isVisible('#srcDlg'), true);
    const s = (await sources()).find((x) => x.title === 'Array programming with NumPy');
    assert.equal(s.cite.doi, '10.1038/s41586-020-2649-2'); assert.equal(s.cite.container, 'Nature'); assert.equal(s.kind, 'Makale');
    await waitChat(/Kaynak eklendi: Array programming with NumPy · Makale/);
  });

  await t.test('pencere: magnet → torrent bilgisi kaynak olur (indirme yok)', async () => {
    await omni(MAG);
    await page.waitForFunction(() => document.getElementById('srcOmniSt').dataset.k === 'ok', null, { timeout: 10000 });
    const s = (await sources()).find((x) => x.kind === 'Torrent');
    assert.equal(s.title, 'Torrent · Ders kayıtları'); assert.match(s.text, new RegExp(HASH)); assert.match(s.text, /Class torrent indirmez/);
    await waitChat(/Kaynak eklendi: Torrent · Ders kayıtları · Torrent/);
  });

  await t.test('pencere: künye satırı → künye formu dolu açılır, kaydedince kaynak olur', async () => {
    await omni('Yılmaz, A., & Demir, B. (2020). Bitkilerde fotosentez verimi. Türk Biyoloji Dergisi, 12(3), 45-67.');
    await page.waitForSelector('#srcEditDlg[open]');
    assert.equal(await page.inputValue('#se-title'), 'Bitkilerde fotosentez verimi');
    assert.equal(await page.inputValue('#se-year'), '2020');
    assert.match(await page.inputValue('#se-authors'), /Yılmaz, A\.\nDemir, B\./);
    assert.equal(await page.inputValue('#se-container'), 'Türk Biyoloji Dergisi');
    assert.equal(await page.inputValue('#se-pages'), '45–67');
    assert.equal(await page.isVisible('#srcDlg'), false, 'Kaynak ekle penceresi kapanır, yerine künye formu');
    await page.click("#seSave");
    await page.waitForSelector('#srcEditDlg', { state: 'hidden' });
    const s = (await sources()).find((x) => x.title === 'Bitkilerde fotosentez verimi');
    assert.equal(s.cite.volume, '12'); assert.equal(s.cite.issue, '3');
    await waitChat(/Kaynak eklendi: Bitkilerde fotosentez verimi/);
  });

  await t.test('pencere: konu → keşif sonuçları; seçilenler tek sohbet mesajıyla eklenir', async () => {
    await openDlg();
    assert.equal(await page.isVisible('#dsc'), false, 'arama yapılmadan sonuç kutusu görünmez');
    await page.fill('#srcOmni', 'fotosentez'); await page.press('#srcOmni', 'Enter');
    await page.waitForSelector('#dsc .dscRes', { timeout: 10000 });
    assert.equal(await page.isVisible('#srcDlg'), true, 'Enter pencereyi kapatmaz');
    assert.match(await page.textContent('#dsc .dscHead'), /“fotosentez” için kaynaklar/);
    const before = await syncCount();
    const boxes = page.locator('#dsc .dscRes input.chk');
    assert.equal(await boxes.count(), 3); assert.equal(await boxes.nth(2).isChecked(), true, 'bulunanlar seçili gelir');
    await boxes.nth(2).uncheck();
    assert.equal((await page.textContent('#dscAdd')).trim(), 'Seçilenleri ekle (2)');
    await page.click('#dscAdd');
    await page.waitForFunction(() => /2 kaynak eklendi/.test(document.querySelector('#dsc .dscSt').textContent), null, { timeout: 15000 });
    await waitChat(/2 kaynak eklendi\s*Fotosentez · Web\s*Klorofil · Web/);
    assert.equal(await syncCount(), before + 1, 'art arda eklenenler tek mesaj');
    const s = (await sources()).find((x) => x.title === 'Fotosentez');
    assert.match(s.text, /Tam metin: Fotosentez/, 'Vikipedi makalesinin tamamı alınır');
    await page.click('#dsc .dscX');
    assert.equal(await page.isVisible('#dsc'), false);
  });

  await t.test('pencere: .torrent dosyası seçilince içindekiler listesi kaynak olur', async () => {
    const enc = new TextEncoder(); const a = enc.encode('bir'.repeat(500)), b = enc.encode('iki'.repeat(700));
    const made = await createTorrent([{ path: ['ders', 'a.txt'], size: a.length, read: async (x, y) => a.subarray(x, y) }, { path: ['ders', 'b.txt'], size: b.length, read: async (x, y) => b.subarray(x, y) }], { name: 'ders' });
    await openDlg();
    await page.setInputFiles('#fileInput', [{ name: 'ders.torrent', mimeType: 'application/x-bittorrent', buffer: Buffer.from(made.torrent) }]);
    await waitChat(/Kaynak eklendi: ders\.torrent · Torrent/, 15000);
    const s = (await sources()).find((x) => x.title === 'ders.torrent');
    assert.match(s.text, /Dosya sayısı: 2/); assert.match(s.text, /- ders\/a\.txt/); assert.match(s.text, new RegExp(made.infoHash));
  });

  await t.test('sohbet: “DOI kaynak ekle” → onay → künyeli kaynak; eş zamanlama notu ikinci kez yazılmaz', async () => {
    const before = await syncCount();
    await send('10.1103/PhysRevLett.116.061102 kaynak ekle'); await ok();
    await waitChat(/Kaynak eklendi · Observation of Gravitational Waves/);
    const s = (await sources()).find((x) => /Gravitational Waves/.test(x.title));
    assert.equal(s.cite.doi, '10.1103/physrevlett.116.061102'); assert.equal(s.cite.year, '2016');
    await page.waitForTimeout(900);
    assert.equal(await syncCount(), before, 'sohbet işi kendi mesajını yazar; ayrıca not düşmez');
    if (phone) await page.evaluate(() => window.defterApp.setTab?.('sources'));
    assert.ok(await page.locator('#srcList .sOpen b', { hasText: 'Observation of Gravitational Waves' }).count(), 'Kaynaklar listesinde anında görünür');
  });

  await t.test('sohbet: yalın magnet bilgisi + “Kaynaklara ekle” düğmesi; “magnet… kaynaklara ekle” doğrudan ekler', async () => {
    const MAG2 = MAG.replace(HASH, 'a'.repeat(40)).replace('Ders%20kay%C4%B1tlar%C4%B1', 'Konferans');
    await send(MAG2); await ok(/Torrent ajan/);
    const btn = page.locator('#msgs .offerRow button').last();
    await btn.waitFor({ timeout: 10000 });
    assert.equal((await btn.textContent()).trim(), 'Kaynaklara ekle');
    await btn.click();
    await page.waitForFunction(() => [...document.querySelectorAll('#msgs .offerRow button')].some((b) => /Kaynaklarda ✓/.test(b.textContent) && b.disabled));
    assert.ok((await sources()).some((x) => x.title === 'Torrent · Konferans'));
    const MAG3 = MAG.replace(HASH, 'b'.repeat(40)).replace('Ders%20kay%C4%B1tlar%C4%B1', 'Seminer');
    await send(`${MAG3} kaynaklara ekle`); await ok();
    await waitChat(/Kaynak eklendi · Torrent · Seminer/);
    assert.ok((await sources()).some((x) => x.title === 'Torrent · Seminer' && /Magnet yalnız kimliği taşır/.test(x.text)));
  });

  await t.test('sohbet: ekli .torrent + “kaynaklara ekle” → torrent kaynak olur', async () => {
    const enc = new TextEncoder(); const a = enc.encode('veri'.repeat(900));
    const made = await createTorrent([{ path: ['tek.txt'], size: a.length, read: async (x, y) => a.subarray(x, y) }], { name: 'tek.txt' });
    await closeDlg(); if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat'));
    await page.evaluate((bytes) => window.defterApp.attach([new File([new Uint8Array(bytes)], 'tek.torrent', { type: 'application/x-bittorrent' })]), [...made.torrent]);
    await page.fill('#q', 'kaynaklara ekle'); await page.press('#q', 'Enter'); await ok();
    await waitChat(/1 torrent kaynak olarak eklendi/);
    assert.ok((await sources()).some((x) => x.title === 'Torrent · tek.txt' && x.kind === 'Torrent'));
  });

  await t.test('sohbet: “kaynakları torrent olarak paylaş” → .torrent + klasör ZIP; içindekiler kaynaklarla aynı', async () => {
    const folder = `${await page.evaluate(() => window.defterApp.current().title)} kaynakları`;
    await send('kaynakları torrent olarak paylaş'); await ok();
    const tsel = `#msgs .fileRow a[download="${folder}.torrent"]`;
    await page.waitForSelector(tsel, { timeout: 20000 });
    const grab = (sel) => page.evaluate(async (s) => [...new Uint8Array(await (await fetch(document.querySelector(s).href)).arrayBuffer())], sel);
    const tor = await parseTorrent(Uint8Array.from(await grab(tsel)));
    const all = await sources();
    const names = tor.files.map((f) => `${tor.name}/${f.path.join('/')}`).sort();
    assert.equal(tor.name, folder, 'klasör olarak paylaşılır');
    assert.equal(names.length, all.length + 2, 'her kaynak bir .txt + BENIOKU.txt + KAYNAKCA.txt');
    for (const n of ['BENIOKU.txt', 'KAYNAKCA.txt', 'Array programming with NumPy.txt']) assert.ok(names.includes(`${folder}/${n}`), n);
    const z = unzip(Uint8Array.from(await grab(`#msgs .fileRow a[download="${folder}.zip"]`)));
    assert.deepEqual(Object.keys(z).sort(), names, 'ZIP ve .torrent aynı dosyaları taşır');
    assert.match(z[`${folder}/BENIOKU.txt`], new RegExp(`${all.length} kaynak:`));
    assert.match(z[`${folder}/KAYNAKCA.txt`], /Harris, C\. R\.,? (?:&|ve) Millman, K\. J\. \(2020\)\. Array programming with NumPy\. \*?Nature\*?, \*?585\*?\(7825\), 357–362/);
    const txt = await chatText();
    assert.match(txt, /Kaynaklar torrent olarak hazır · \d+ kaynak/); assert.match(txt, /Bilgi kimliği/); assert.match(txt, /Class kendisi paylaşmaz/);
  });

  await t.test('DOI servisi yokken: künye satırı varsa satırdan eklenir; yalın DOI anlaşılır hata', async () => {
    doiDown = true;
    await send('Kaya, M. (2019). Uykunun biyolojisi. Bilim Dergisi, 4(2), 10-20. https://doi.org/10.5555/uyku.2019 kaynak ekle'); await ok();
    await waitChat(/Kaynak eklendi · Uykunun biyolojisi[\s\S]*DOI servisine ulaşılamadı; künye yazdığın satırdan alındı/, 15000);
    const s = (await sources()).find((x) => x.title === 'Uykunun biyolojisi');
    assert.equal(s.cite.doi, '10.5555/uyku.2019'); assert.equal(s.cite.container, 'Bilim Dergisi');
    const n = (await sources()).length;
    await openDlg(); await omni('10.5555/yok.1');
    await page.waitForFunction(() => document.getElementById('srcOmniSt').dataset.k === 'err', null, { timeout: 15000 });
    assert.doesNotMatch(await status(), /eklendi/);
    assert.equal((await sources()).length, n, 'uydurma kaynak oluşmaz');
    doiDown = false;
  });

  await t.test('sohbet: “künye” → onaysız yardım; “künyeyi elle gir” formu açar, kaydı sohbete yazılır; okunamayan “künye:” satırı formla açılır', async () => {
    assert.equal(await page.locator('#addDoi').count(), 0, 'Kaynaklar panelinde ayrı DOI / künye düğmesi yok');
    await send('künye');
    await waitChat(/DOI ve künyeyle kaynak ekleme sohbetten yapılır/);
    assert.equal(await page.locator('.ccAsk').count(), 0, 'yardım için onay sorulmaz');
    assert.match(await chatText(), /künyeyi elle gir/);
    await send('künyeyi elle gir');
    await page.waitForSelector('#srcEditDlg[open]');
    await waitChat(/Künye formu açıldı\. DOI yazıp/);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'se-doi', 'odak DOI alanında');
    await page.fill('#se-title', 'Elle girilen kaynak'); await page.fill('#se-authors', 'Ak, Z.'); await page.fill('#se-year', '2021');
    await page.click('#seSave'); await page.waitForSelector('#srcEditDlg', { state: 'hidden' });
    await waitChat(/Kaynak eklendi: Elle girilen kaynak/);
    assert.ok((await sources()).some((x) => x.title === 'Elle girilen kaynak' && x.cite?.year === '2021'), 'künyeli kaynak kaydedildi');
    const n = (await sources()).length;
    await send('künye: Kuyucaklı Yusuf');
    await page.waitForSelector('#srcEditDlg[open]');
    assert.equal(await page.inputValue('#se-title'), 'Kuyucaklı Yusuf', 'yazılan satır başlık alanında');
    await waitChat(/“Kuyucaklı Yusuf” satırını künye olarak okuyamadım/);
    assert.equal((await sources()).length, n, 'form kaydedilmeden kaynak oluşmaz (tahmin yok)');
    if (process.env.SHOT_DIR) { await closeDlg(); await page.screenshot({ path: `${process.env.SHOT_DIR}/doi-chat-${phone ? 'phone' : 'pc'}.png` }).catch(() => {}); }
    await closeDlg();
  });

  await t.test('düzen: pencere taşmaz; çipler ve kutu görünür', async () => {
    await openDlg();
    const r = await page.evaluate(() => { const d = document.querySelector('#srcDlg form'); const o = document.querySelector('.adOmni').getBoundingClientRect(); return { sw: d.scrollWidth, cw: d.clientWidth, ow: o.width, vw: innerWidth }; });
    assert.ok(r.sw <= r.cw + 1, `yatay taşma yok (${r.sw} > ${r.cw})`);
    assert.ok(r.ow > 200 && r.ow <= r.vw, 'akıllı kutu geniş');
    await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/srcadd-${phone ? 'phone' : 'pc'}.png` : '/dev/null' }).catch(() => {});
  });

  assert.deepEqual(errors, [], 'sayfa / konsol hatası olmamalı');
});
