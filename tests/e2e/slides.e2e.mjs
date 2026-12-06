/* Komutlar ve Konular sohbetin içinde: uçtan uca, gerçek tarayıcı; ağa çıkılmaz.
   Çalıştırma:  node --test tests/e2e/slides.e2e.mjs      Telefon:  E2E_DEVICE=phone node --test tests/e2e/slides.e2e.mjs
   - Sabit komut şeridi yok; boş sohbette komutlar karşılamanın içinde kaydırmalı şeritte
   - "komutlar" yazınca, üstteki Konular'a dokununca ya da "konular" yazınca sohbete şerit mesajı düşer (üstte Komutlar sekmesi yok)
   - Komuta dokununca yazılmış gibi gönderilir (onay kartı); konuya dokununca o sohbet açılır
   - Taslak ezilmez; iş sürerken gönderilmez */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pw, serve, appContext } from './helpers.mjs';

test('Komutlar ve Konular sohbetin içinde kaydırmalı şerit', { skip: !pw && 'playwright yok', timeout: 150000 }, async (t) => {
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
  await page.waitForFunction(() => window.defterApp?.createNb);
  await page.evaluate(() => window.defterApp.createNb('Şerit defteri'));
  await page.waitForSelector('#srcDlg[open]');
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat'));
  const send = async (text) => { await page.fill('#q', text); await page.press('#q', 'Enter'); };
  const slides = () => page.locator('#msgs .msg .slideMsg');
  const hist = () => page.evaluate(async () => (await window.defterApp.db.get('chats:' + window.defterApp.current().id)) || []);

  await t.test('boş sohbet: komutlar karşılamanın içinde; sabit şerit yok; üst şeritte Komutlar yok', async () => {
    const r = await page.evaluate(() => {
      const s = document.querySelector('#msgs .welcome .mSlide'); const b = [...(s?.querySelectorAll('button') || [])];
      const tops = new Set(b.map((x) => Math.round(x.getBoundingClientRect().top)));
      const p = document.getElementById('panelChat');
      return { fixed: !!document.getElementById('cmdRail'), n: b.length, first: b[0]?.textContent, icons: b.every((x) => x.querySelector('svg')), rows: tops.size, scrolls: s && s.scrollWidth > s.clientWidth,
        over: p.scrollWidth - p.clientWidth, top: [...document.querySelectorAll('#chRail button[data-act]')].map((x) => x.dataset.t) };
    });
    assert.equal(r.fixed, false, 'sabit komut şeridi yok');
    assert.equal(r.n, 14); assert.equal(r.first, 'zihin haritası çıkar'); assert.ok(r.icons);
    assert.equal(r.rows, 1, 'tek sıra'); assert.ok(r.scrolls, 'yatay kayar'); assert.ok(r.over <= 0, 'panel taşmaz');
    assert.deepEqual(r.top, ['Yeni', 'Konular', 'GodMode'], 'üstte Komutlar sekmesi yok');
  });

  await t.test('taslak ezilmez; iş sürerken komut gönderilmez', async () => {
    await page.fill('#q', 'kendi taslağım');
    await page.click('#msgs .welcome .mSlide button:has-text("quiz hazırla")');
    await page.waitForFunction(() => /Kutuda yazdığın bir şey var/.test(document.body.textContent));
    assert.equal(await page.inputValue('#q'), 'kendi taslağım'); assert.equal(await page.locator('#msgs .msg').count(), 0);
    await page.fill('#q', '');
    await page.evaluate(() => { window.__tk = window.defterApp.beginTask('deneme'); });
    await page.click('#msgs .welcome .mSlide button:has-text("quiz hazırla")');
    await page.waitForFunction(() => /Yanıt sürüyor/.test(document.body.textContent));
    assert.equal(await page.locator('#msgs .msg').count(), 0);
    await page.evaluate(() => window.defterApp.endTask(window.__tk));
  });

  await t.test('“komutlar” yazmak: sohbete komut şeridi düşer (modele gitmez, onay yok)', async () => {
    await send('komutlar');
    await page.waitForFunction(() => document.querySelectorAll('#msgs .msg .slideMsg').length === 1);
    await send('komutları göster');
    await page.waitForFunction(() => document.querySelectorAll('#msgs .msg .slideMsg').length === 2);
    assert.equal(await page.locator('.ccAsk').count(), 0, 'onay kartı yok');
    const r = await page.evaluate(() => ({ user: [...document.querySelectorAll('#msgs .msg.me')].map((m) => m.querySelector('.mTx')?.textContent), n: [...document.querySelectorAll('#msgs .slideMsg')].map((x) => x.querySelectorAll('button').length), head: document.querySelector('#msgs .slideMsg').textContent }));
    assert.deepEqual(r.user, ['komutlar', 'komutları göster'], 'istekler sohbette görünür');
    assert.deepEqual(r.n, [14, 14]); assert.match(r.head, /Komutlar · dokununca komut sohbete gönderilir/);
    assert.equal(await page.inputValue('#q'), '');
  });

  await t.test('üstteki Konular ve “konular” yazmak: önceki sohbetler sohbete şerit olarak düşer; dokununca o sohbet açılır', async () => {
    await page.evaluate(() => window.defterApp.newChat());
    await page.evaluate(() => window.defterApp.say('Fotosentez hakkında notlar'));
    await page.evaluate(() => window.defterApp.newChat());
    await page.waitForFunction(async () => ((await window.defterApp.db.get('chats:' + window.defterApp.current().id)) || []).length === 2);
    await page.click('#chRail button[data-act="hist"]');
    await page.waitForSelector('#msgs .slideMsg');
    const labels = await page.$$eval('#msgs .slideMsg button', (b) => b.map((x) => x.textContent));
    assert.deepEqual(labels, ['Yeni sohbet', 'Fotosentez hakkında notlar', 'komutlar', 'Düzenle']);
    assert.match(await page.textContent('#msgs .slideMsg'), /Konular · 2 eski sohbet/);
    assert.equal(await page.locator('#histDlg[open]').count(), 0, 'pencere açılmaz; şerit sohbette');
    await page.click('#msgs .slideMsg button:has-text("Fotosentez hakkında notlar")');
    await page.waitForFunction(() => /Fotosentez hakkında notlar/.test(document.querySelector('#msgs').textContent) && !document.querySelector('#msgs .slideMsg'));
    const h = await hist();
    assert.deepEqual(h.map((x) => x.title), ['konular', 'komutlar'], 'açılan konu listeden çıkar, önceki sohbet Konular’a taşınır');
    await send('konular');
    await page.waitForSelector('#msgs .slideMsg');
    assert.deepEqual(await page.$$eval('#msgs .slideMsg button', (b) => b.map((x) => x.textContent)), ['Yeni sohbet', 'konular', 'komutlar', 'Düzenle']);
    await page.click('#msgs .slideMsg button:has-text("Düzenle")');
    await page.waitForSelector('#histDlg[open]');
    await page.evaluate(() => document.getElementById('histDlg').close());
  });

  await t.test('sohbetteki şeritten komuta dokununca yazılmış gibi gönderilir (onay kartı), kutu boş kalır', async () => {
    await send('komutlar');
    await page.waitForFunction(() => [...document.querySelectorAll('#msgs .slideMsg')].some((x) => x.querySelectorAll('button').length === 14));
    const s = page.locator('#msgs .slideMsg').last();
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/slides-${phone ? 'phone' : 'pc'}.png` }).catch(() => {});
    await s.locator('button:has-text("zihin haritası çıkar")').click();
    await page.waitForSelector('.ccAsk .ccTitle');
    assert.match(await page.textContent('.ccAsk'), /zihin haritası çıkar/);
    assert.equal(await page.inputValue('#q'), '');
    const over = await page.evaluate(() => { const p = document.getElementById('panelChat'); return [p.scrollWidth - p.clientWidth, document.documentElement.scrollWidth - innerWidth]; });
    assert.ok(over[0] <= 0 && over[1] <= 0, `taşma yok (${over})`);
  });

  await t.test('Class başlığı: saniye adın yanında, “Yanıt” sağda; sayaç araç işinde de ilerler', async () => {
    await page.evaluate(() => window.defterApp.newChat());
    await page.evaluate(() => { window.__done = null; window.__p = window.defterApp.chatTask({ cmd: 'saniye dene', via: 'Yanıt', label: 'Çalışıyor', run: () => new Promise((res) => { window.__done = res; }) }); });
    await page.waitForFunction(() => /^[2-9] sn$/.test(document.querySelector('#msgs .msg:last-child .mLiveSec')?.textContent || ''), null, { timeout: 8000 });
    const live = await page.evaluate(() => {
      const hd = document.querySelector('#msgs .msg:last-child .mHd');
      return { inName: !!hd.querySelector('.mNm .mLive'), badgeOut: hd.querySelector(':scope > .mBadge')?.textContent, badgeInName: !!hd.querySelector('.mNm .mBadge'),
        order: [...hd.children].map((c) => c.className.split(' ')[0]) };
    });
    assert.ok(live.inName, 'saniye “Class” yazısının yanında');
    assert.equal(live.badgeOut, 'Yanıt', '“Yanıt” sağda'); assert.equal(live.badgeInName, false);
    assert.deepEqual(live.order, ['mAv', 'mWho', 'mBadge', 'mMore']);
    await page.evaluate(async () => { window.__done({ text: 'Bitti.' }); await window.__p; });
    const done = await page.evaluate(() => [...document.querySelectorAll('#msgs .msg .mHd')].slice(-2).map((h) => ({ live: !!h.querySelector('.mLive'), nm: h.querySelector('.mNm .mBadge')?.textContent || null, right: h.querySelector(':scope > .mBadge')?.textContent || null })));
    assert.deepEqual(done, [{ live: false, nm: 'Komut', right: null }, { live: false, nm: null, right: 'Yanıt' }], 'Sen mesajı değişmez; bitince sayaç kalkar');
  });

  assert.deepEqual(errors, [], 'sayfa / konsol hatası olmamalı');
});
