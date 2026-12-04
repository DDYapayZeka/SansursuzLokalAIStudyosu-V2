/* Komut şeridi (sohbet kutusunun üstü): uçtan uca, gerçek tarayıcı; ağa çıkılmaz.
   Çalıştırma:  node --test tests/e2e/cmdrail.e2e.mjs      Telefon:  E2E_DEVICE=phone node --test tests/e2e/cmdrail.e2e.mjs
   - Örnek komutlar boş sohbetin ortasında değil, Konular şeridiyle aynı görünümde kaydırmalı şeritte (simge + yazı)
   - Dokununca komut yazılmış gibi gönderilir: aynı yol (onay kartı), kutu boş kalır
   - Kutuya yazmaya başlayınca / telefonda klavye açıkken gizlenir; taslak ezilmez; iş sürerken gönderilmez */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pw, serve, appContext } from './helpers.mjs';

test('Komut şeridi: kaydırmalı komutlar, dokununca sohbete gider', { skip: !pw && 'playwright yok', timeout: 120000 }, async (t) => {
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
  await page.evaluate(() => window.defterApp.createNb('Komut defteri'));
  await page.waitForSelector('#srcDlg[open]');
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat'));
  const shown = () => page.evaluate(() => getComputedStyle(document.getElementById('cmdRail')).display !== 'none');

  await t.test('şerit: 14 komut, simge + yazı; boş sohbetin ortasında eski çip bulutu yok', async () => {
    const r = await page.evaluate(() => {
      const c = document.getElementById('cmdRail'); const b = [...c.querySelectorAll('button')];
      return { n: b.length, texts: b.map((x) => x.textContent.trim()), icons: b.every((x) => x.querySelector('svg')), cls: c.classList.contains('chRail'), cloud: document.querySelectorAll('#msgs .wExB, #msgs .wEx').length, welcome: document.querySelector('#msgs .welcome')?.textContent || '' };
    });
    assert.equal(r.n, 14); assert.ok(r.icons, 'her komutta simge'); assert.ok(r.cls, 'Konular şeridiyle aynı görünüm (.chRail)');
    assert.deepEqual(r.texts.slice(0, 3), ['zihin haritası çıkar', 'sesli özet hazırla', 'bilgi kartları yap']);
    assert.equal(r.cloud, 0, 'ortadaki çip bulutu kaldırıldı');
    assert.match(r.welcome, /Alttaki komut şeridine dokununca komut sohbete gönderilir/);
    assert.ok(await shown());
  });

  await t.test('düzen: tek sıra, yatay kayar; panel ve sayfa taşmaz; sohbet kutusunun hemen üstünde', async () => {
    const r = await page.evaluate(() => {
      const c = document.getElementById('cmdRail'), f = document.getElementById('composer'), p = document.getElementById('panelChat');
      const cb = c.getBoundingClientRect(), fb = f.getBoundingClientRect();
      const tops = new Set([...c.children].map((x) => Math.round(x.getBoundingClientRect().top)));
      return { rows: tops.size, scrolls: c.scrollWidth > c.clientWidth, over: p.scrollWidth - p.clientWidth, docOver: document.documentElement.scrollWidth - innerWidth, gap: fb.top - cb.bottom, left: Math.abs(cb.left - fb.left), right: cb.right <= fb.right + 1 };
    });
    assert.equal(r.rows, 1, 'tek sıra'); assert.ok(r.scrolls, 'yatay kayar');
    assert.ok(r.over <= 0 && r.docOver <= 0, `taşma yok (${r.over}, ${r.docOver})`);
    assert.ok(r.gap >= 0 && r.gap < 24, `kutunun hemen üstünde (${r.gap})`); assert.ok(r.left <= 1 && r.right, 'kutuyla aynı hizada');
  });

  await t.test('yazmaya başlayınca ve klavye açıkken gizlenir; taslak ezilmez', async () => {
    await page.fill('#q', 'kendi taslağım');
    assert.equal(await shown(), false, 'yazarken gizli');
    await page.evaluate(() => document.querySelector('#cmdRail button').click());
    assert.equal(await page.inputValue('#q'), 'kendi taslağım', 'taslak yerinde');
    assert.equal(await page.locator('#msgs .msg').count(), 0, 'bir şey gönderilmedi');
    await page.fill('#q', '');
    assert.ok(await shown(), 'kutu boşalınca geri gelir');
    await page.evaluate(() => document.documentElement.classList.add('kbOpen'));
    assert.equal(await shown(), false, 'telefonda klavye açıkken gizli');
    await page.evaluate(() => document.documentElement.classList.remove('kbOpen'));
  });

  await t.test('iş sürerken: soluk, dokununca gönderilmez ve uyarır', async () => {
    await page.evaluate(() => { window.__tk = window.defterApp.beginTask('deneme'); });
    assert.ok(await page.evaluate(() => document.getElementById('cmdRail').hasAttribute('aria-busy')));
    await page.click('#cmdRail button:has-text("quiz hazırla")');
    await page.waitForFunction(() => /Yanıt sürüyor/.test(document.body.textContent));
    assert.equal(await page.inputValue('#q'), ''); assert.equal(await page.locator('#msgs .msg').count(), 0);
    await page.evaluate(() => window.defterApp.endTask(window.__tk));
    assert.equal(await page.evaluate(() => document.getElementById('cmdRail').hasAttribute('aria-busy')), false);
  });

  await t.test('dokununca yazılmış gibi gönderilir: onay kartı komutu gösterir, kutu boş kalır', async () => {
    await page.click('#cmdRail button:has-text("zihin haritası çıkar")');
    await page.waitForSelector('.ccAsk .ccTitle');
    assert.match(await page.textContent('.ccAsk'), /zihin haritası çıkar/);
    assert.match(await page.textContent('.ccAsk .ccTitle'), /Zihin haritası/);
    assert.equal(await page.inputValue('#q'), '');
    await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/cmdrail-${phone ? 'phone' : 'pc'}.png` : '/dev/null' }).catch(() => {});
  });

  assert.deepEqual(errors, [], 'sayfa / konsol hatası olmamalı');
});
