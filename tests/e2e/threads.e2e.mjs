/* Konu görünümü (Blogger şablonundaki gibi): uçtan uca, gerçek tarayıcı; ağa çıkılmaz, model yok (demo cevap).
   Çalıştırma:  node --test tests/e2e/threads.e2e.mjs      Telefon:  E2E_DEVICE=phone node --test tests/e2e/threads.e2e.mjs
   - Ana akışta mesaja dokununca o mesaj + yanıtları listelenir: geri düğmesi, "Konu i / N", önceki / sonraki, "N Yanıt" ayracı
   - Yazma kutusu o konuya yanıt yazar ("@Class konusuna yanıt yazıyorsun"); soru da cevap da konuya düşer, ana akışta görünmez
   - Ana akışta kökün altında "N Yanıt · Son yanıt @…" çubuğu; Yanıtla düğmesi konuyu açar
   - Konunun içinde bir yanıta yanıt: aynı konuda kalır, alıntısı görünür; modele giden geçmiş kök + konu yanıtlarıdır
   - Solda Blogger rayı (.cmPkr): Sohbet / Son Aktiviteler / Tartışma Konuları; panellerde başlık, arama, kartlar
   - Kalıcı (yeniden yüklemede konu yanıtları yerinde); kök silinince yanıtları da silinir */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pw, serve, appContext } from './helpers.mjs';

test('Konu görünümü: mesaja dokununca mesaj ve yanıtları', { skip: !pw && 'playwright yok', timeout: 180000 }, async (t) => {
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
  await page.goto(`${base}/index.html?nocoi&demo`);
  await page.waitForFunction(() => window.defterApp?.createNb);
  await page.evaluate(() => window.defterApp.createNb('Konu defteri'));
  await page.waitForSelector('#srcDlg[open]');
  await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat'));
  const send = async (text) => { await page.fill('#q', text); await page.press('#q', 'Enter'); };
  const idle = () => page.waitForFunction(() => !document.querySelector('#msgs .mLive') && !document.querySelector('#stop:not([hidden])'), null, { timeout: 20000 });
  const view = () => page.evaluate(() => {
    const box = document.getElementById('msgs');
    return {
      topic: box.classList.contains('inTopic'), status: box.querySelector('.tpStatus')?.textContent || null,
      prev: box.querySelector('.tpDash.prev')?.disabled ?? null, next: box.querySelector('.tpDash.next')?.disabled ?? null,
      div: box.querySelector('.tpDiv')?.textContent || null,
      msgs: [...box.querySelectorAll(':scope > .msg')].map((n) => `${n.classList.contains('tpRoot') ? 'K' : n.classList.contains('tpRep') ? 'Y' : '-'}:${n.classList.contains('me') ? 'Sen' : 'Class'}`),
      head: document.querySelector('#replyBar:not([hidden]) .tpHead')?.textContent || null,
      quote: document.querySelector('#replyBar:not([hidden]) .rqRef')?.textContent || null,
    };
  });
  const over = () => page.evaluate(() => { const p = document.getElementById('panelChat'); return [p.scrollWidth - p.clientWidth, document.documentElement.scrollWidth - innerWidth]; });

  await t.test('ana akış: soru + demo cevap; mesaja dokununca konu açılır (0 Yanıt)', async () => {
    await send('fotosentez nedir?');
    await page.waitForFunction(() => document.querySelectorAll('#msgs > .msg').length === 2);
    await idle();
    await page.click('#msgs > .msg:not(.me) .mBd');
    const v = await view();
    assert.equal(v.topic, true); assert.equal(v.status, 'Konu 2 / 2');
    assert.equal(v.prev, false, 'önceki konu var'); assert.equal(v.next, true, 'sonraki yok');
    assert.match(v.div, /^0 Yanıt.*henüz yanıt yazılmamış/);
    assert.deepEqual(v.msgs, ['K:Class']);
    assert.match(v.head, /@Class konusuna yanıt yazıyorsun/);
    assert.equal(await page.locator('#chRail').isVisible(), false, 'konuda üst şerit gizli (Blogger: üst arama çubuğu gizlenir)');
    assert.equal(await page.locator('.tpBack').isVisible(), true);
  });

  await t.test('konuya yanıt: soru da cevap da konuya düşer; ayraç "2 Yanıt"; model geçmişi kök + konu', async () => {
    await send('peki geceleri ne olur?');
    await page.waitForFunction(() => document.querySelectorAll('#msgs > .msg.tpRep').length === 2);
    await idle();
    const v = await view();
    assert.equal(v.topic, true, 'konuda kalır');
    assert.deepEqual(v.msgs, ['K:Class', 'Y:Sen', 'Y:Class']);
    assert.match(v.div, /^2 Yanıt/);
    assert.match(v.head, /@Class konusuna yanıt yazıyorsun/, 'gönderince yine konuya yanıt');
    assert.equal(await page.locator('#msgs > .msg.tpRep .rqRef').count(), 0, 'köke yanıtta alıntı tekrarlanmaz');
    const c = await page.evaluate(() => window.defterApp.thread.context());
    assert.deepEqual(c.map((m) => m.role), ['user', 'assistant', 'user', 'assistant'], 'kökten önceki soru + kök + 2 yanıt');
    assert.equal(c[2].text, 'peki geceleri ne olur?'); assert.ok(c[2].th && c[3].th);
    const o = await over(); assert.ok(o[0] <= 0 && o[1] <= 0, `taşma yok (${o})`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/thread-${phone ? 'phone' : 'pc'}.png` });
  });

  await t.test('geri: ana akışta yalnız kök mesajlar; kökün altında "2 Yanıt · Son yanıt @Class"', async () => {
    await page.click('.tpBack');
    const v = await view();
    assert.equal(v.topic, false); assert.deepEqual(v.msgs, ['-:Sen', '-:Class']); assert.equal(v.head, null);
    assert.equal(await page.locator('#chRail').isVisible(), true, 'geri dönünce şerit görünür');
    const bar = await page.textContent('#msgs > .msg:not(.me) .tpOpen');
    assert.match(bar, /2 Yanıt/); assert.match(bar, /Son yanıt @Class: “/);
    assert.equal(await page.locator('#msgs > .msg.me .tpOpen').count(), 0, 'yanıtı olmayan mesajda çubuk yok');
    const c = await page.evaluate(() => window.defterApp.thread.context());
    assert.deepEqual(c.map((m) => m.th), [null, null], 'ana akışta modele konu yanıtları gitmez');
    const o = await over(); assert.ok(o[0] <= 0 && o[1] <= 0, `taşma yok (${o})`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/thread-list-${phone ? 'phone' : 'pc'}.png` });
  });

  await t.test('Yanıtla düğmesi konuyu açar; önceki / sonraki konu', async () => {
    await page.click('#msgs > .msg.me .acts button[title="Yanıtla"]');
    let v = await view();
    assert.equal(v.status, 'Konu 1 / 2'); assert.equal(v.prev, true); assert.equal(v.next, false);
    assert.match(v.head, /@Sen konusuna yanıt yazıyorsun/);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'q', 'yazma kutusuna geçer');
    await page.click('.tpDash.next');
    v = await view();
    assert.equal(v.status, 'Konu 2 / 2'); assert.deepEqual(v.msgs, ['K:Class', 'Y:Sen', 'Y:Class']);
    assert.ok(await page.locator('.tpNav').isVisible() && (await page.locator('.tpNav').boundingBox()).y >= 0, 'konu açılınca üst çubuk görünür');
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/thread-open-${phone ? 'phone' : 'pc'}.png` });
  });

  await t.test('konudaki bir yanıta yanıt: aynı konuda kalır, alıntısı görünür; ✕ ile konuya yanıta döner', async () => {
    await page.click('#msgs > .msg.tpRep:not(.me) .acts button[title="Yanıtla"]');
    let v = await view();
    assert.equal(v.head, null); assert.match(v.quote, /@Class/);
    await page.click('#replyBar .attRm');
    v = await view(); assert.match(v.head, /@Class konusuna yanıt yazıyorsun/); assert.equal(v.quote, null);
    await page.click('#msgs > .msg.tpRep:not(.me) .acts button[title="Yanıtla"]');
    await send('bunu biraz aç');
    await page.waitForFunction(() => document.querySelectorAll('#msgs > .msg.tpRep').length === 4);
    await idle();
    v = await view();
    assert.deepEqual(v.msgs, ['K:Class', 'Y:Sen', 'Y:Class', 'Y:Sen', 'Y:Class']);
    assert.match(await page.locator('#msgs > .msg.tpRep.me').last().locator('.rqRef').textContent(), /@Class/, 'yanıta yanıtta alıntı görünür');
    assert.match(v.head, /@Class konusuna yanıt yazıyorsun/, 'gönderince köke yanıta döner');
  });

  await t.test('alıntıya dokununca yanıtlanan mesaja gider', async () => {
    await page.click('#msgs > .msg.tpRep.me >> nth=-1 >> .rqRef');
    await page.waitForFunction(() => document.querySelector('#msgs > .msg.flash'));
    await page.click('.tpBack');
  });

  await t.test('sol/yüzer ray (Blogger .cmPkr): Sohbet / Son Aktiviteler / Tartışma Konuları dikey, yüzer kapsülde Yeni + Konular', async () => {
    const r = await page.evaluate(() => {
      const bs = [...document.querySelectorAll('#chPkr button')]; const rs = bs.map((b) => b.getBoundingClientRect()); const m = document.getElementById('msgs').getBoundingClientRect();
      const d = document.getElementById('chDock'); const pos = d ? getComputedStyle(d).position : '';
      return { panes: bs.map((b) => b.dataset.pane), sel: bs.map((b) => b.getAttribute('aria-selected')), sameX: new Set(rs.map((x) => Math.round(x.left))).size === 1, down: rs.every((x, i) => !i || x.top > rs[i - 1].top),
        floating: pos === 'absolute' && m.width >= document.querySelector('#panelChat .chMain').clientWidth - 8, top: [...document.querySelectorAll('#chRail button')].map((b) => b.dataset.t), filters: document.querySelectorAll('[data-f]').length };
    });
    assert.deepEqual(r.panes, ['chat', 'act', 'top']); assert.deepEqual(r.sel, ['true', 'false', 'false']);
    assert.ok(r.sameX && r.down, 'dikey sıra'); assert.ok(r.floating, 'yüzer dikey kapsül mesajları daraltmaz');
    assert.deepEqual(r.top, ['Yeni', 'Konular']); assert.equal(r.filters, 0, 'eski süzgeç çipleri yok');
  });

  await t.test('Son Aktiviteler: tüm mesajlar en yeniden; yanıtlarda "Reply" + kime; arama; karta dokununca mesaja (konusuna) gider', async () => {
    await page.click('#chPkr [data-pane="act"]');
    assert.equal(await page.locator('#msgs').isVisible(), false); assert.equal(await page.locator('.chHead').isVisible(), false, 'üst arama gizli');
    assert.match(await page.textContent('#chPane .pnTitle'), /Son Aktiviteler \(6\)/);
    const cards = await page.$$eval('#chPane .pcCard', (a) => a.map((c) => ({ who: c.querySelector('.pcMeta b').textContent, type: c.querySelector('.pcType').textContent, q: !!c.querySelector('.pcQuote') })));
    assert.equal(cards.length, 6);
    assert.deepEqual(cards.map((c) => c.type), ['Reply', 'Reply', 'Reply', 'Reply', 'Ana Yorum', 'Ana Yorum'], 'en yeni üstte');
    assert.ok(cards.slice(0, 4).every((c) => c.q) && !cards[4].q, 'yanıtlarda kime olduğu görünür');
    assert.equal(await page.getAttribute('#chPkr [data-pane="act"]', 'aria-selected'), 'true');
    await page.fill('#chPane .pnQ', 'geceleri');
    assert.equal(await page.locator('#chPane .pcCard:not([hidden])').count(), 1, 'arama süzer');
    let o = await over(); assert.ok(o[0] <= 0 && o[1] <= 0, `taşma yok (${o})`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/pane-act-${phone ? 'phone' : 'pc'}.png` });
    await page.click('#chPane .pcCard:not([hidden])');
    await page.waitForFunction(() => document.getElementById('msgs').classList.contains('inTopic') && document.querySelector('#msgs > .msg.flash'));
    assert.match(await page.textContent('#msgs > .msg.flash'), /peki geceleri ne olur\?/);
    assert.equal(await page.getAttribute('#chPkr [data-pane="chat"]', 'aria-selected'), 'true');
    await page.click('.tpBack');
  });

  await t.test('Tartışma Konuları: her ana mesaj bir konu; "4 Yanıt • Son yanıt"; dokununca konu açılır', async () => {
    await page.click('#chPkr [data-pane="top"]');
    assert.match(await page.textContent('#chPane .pnTitle'), /Tartışma Konuları \(2 Konu\)/);
    const tops = await page.$$eval('#chPane .pcCard', (a) => a.map((c) => ({ pill: c.querySelector('.pcFt .tpPill')?.textContent, cnt: c.querySelector('.pcFt .tpCntTx')?.textContent, last: c.querySelector('.pcFt .tpLast')?.textContent.replace(/\s+/g, ' ').trim() || null })));
    assert.deepEqual(tops[0], { pill: '4', cnt: '4 Yanıt', last: '• Son yanıt: @Class' }, 'son hareketli konu üstte');
    assert.deepEqual(tops[1], { pill: '0', cnt: '0 Yanıt', last: null });
    let o = await over(); assert.ok(o[0] <= 0 && o[1] <= 0, `taşma yok (${o})`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/pane-top-${phone ? 'phone' : 'pc'}.png` });
    await page.click('#chPane .pcCard >> nth=0');
    const v = await view(); assert.equal(v.topic, true); assert.equal(v.status, 'Konu 2 / 2');
    await page.click('#chPkr [data-pane="top"]');
    await send('konudan yazınca');
    await page.waitForFunction(() => !document.getElementById('msgs').hidden && document.querySelectorAll('#msgs > .msg.tpRep').length === 6);
    await idle();
    await page.click('.tpBack');
  });

  await t.test('kalıcı: yeniden yüklenince konu yanıtları yerinde; kök silinince yanıtları da gider', async () => {
    await page.reload();
    await page.waitForFunction(() => window.defterApp?.notebooks?.().length);
    await page.evaluate(() => window.defterApp.openNb(window.defterApp.notebooks()[0].id));
    if (phone) await page.evaluate(() => window.defterApp.setTab?.('chat'));
    await page.waitForFunction(() => document.querySelector('#msgs > .msg:not(.me) .tpOpen'));
    assert.match(await page.textContent('#msgs > .msg:not(.me) .tpOpen'), /6 Yanıt/);
    await page.click('#msgs > .msg:not(.me) .mMore');
    await page.click('text=Mesajı sil');
    await page.waitForFunction(() => document.querySelectorAll('#msgs > .msg').length === 1);
    const saved = await page.evaluate(async () => (await window.defterApp.db.get('chat:' + window.defterApp.current().id)).length);
    assert.equal(saved, 1, 'kök ve 6 yanıtı silindi');
  });

  assert.deepEqual(errors, [], 'sayfa / konsol hatası olmamalı');
});
