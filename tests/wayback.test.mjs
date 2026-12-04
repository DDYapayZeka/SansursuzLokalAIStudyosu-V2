/* Wayback indirici: hedef/tarih çözümleme, CDX, kopya seçimi, yerel yollar, bağlantı düzeltme, nazik indirme, kaynak listesi,
   sohbet yönlendirmesi ve yerel sunucunun /api/wayback aktarma ucu (sahte arşivle; gerçek web.archive.org'a çıkılmaz). */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as W from '../docs/wayback.js';
import { waybackIntent, classify } from '../docs/agents/route.js';
import { agentKind } from '../docs/chatcmd.js';

const enc = (s) => new TextEncoder().encode(s);
const dec = (u) => new TextDecoder().decode(u);
const res = (status, body = '', headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, text: async () => (typeof body === 'string' ? body : dec(body)), arrayBuffer: async () => (typeof body === 'string' ? enc(body) : body).buffer.slice(0) });
const noWait = async () => {};

test('hedef: alan adı, Türkçe ek, yol, web.archive.org bağlantısı; yerel ve geçersiz adresler reddedilir', () => {
  assert.deepEqual(W.parseTarget("example.com'u wayback'ten indir"), { url: 'http://example.com/', host: 'example.com', path: '/', root: true });
  assert.deepEqual(W.parseTarget('ornek.com.tr’den 2015 halini indir').host, 'ornek.com.tr');
  const p = W.parseTarget('https://Example.com/blog/yazi?id=3#x indir');
  assert.equal(p.url, 'https://example.com/blog/yazi?id=3'); assert.equal(p.root, false);
  const w = W.parseTarget('https://web.archive.org/web/20150301123456/http://example.com/a/ kaynak ekle');
  assert.equal(w.url, 'http://example.com/a/'); assert.equal(w.ts, '20150301123456');
  assert.equal(W.parseTarget('www.ornek.edu.tr/dersler/').host, 'ornek.edu.tr');
  for (const [s, code] of [['localhost:3000', 'LOCAL_TARGET'], ['192.168.1.2', 'LOCAL_TARGET'], ['merhaba', 'BAD_TARGET'], ['archive.org', 'BAD_TARGET']]) {
    assert.throws(() => W.parseTarget(s), (e) => e.code === code && /\S/.test(e.message), s);
  }
});

test('tarih: yıl, ay, gün, Türkçe ay adı; adresin içindeki sayı tarih sayılmaz', () => {
  const ts = (s) => W.parseWhen(s)?.ts ?? null;
  assert.equal(ts("example.com'un 2015'teki hali"), '2015');
  assert.equal(ts('Mart 2015'), '201503'); assert.equal(ts('1 mart 2015'), '20150301');
  assert.equal(ts('2015-03-01'), '20150301'); assert.equal(ts('01.03.2015'), '20150301'); assert.equal(ts('2015/3'), '201503');
  assert.equal(ts('example2015.com indir'), null); assert.equal(ts('yıl 3000'), null); assert.equal(ts('1990'), null);
  assert.equal(W.fmtTs('20150301123456'), '1 Mart 2015, 12:34 (UTC)'); assert.equal(W.isoDate('20150301123456'), '2015-03-01');
  assert.equal(W.tsEnd('2015'), '20151231235959'); assert.equal(W.tsEnd('201502'), '20150228235959');
});

test('CDX: sorgu adresi, yanıt çözümleme, bozuk yanıt', () => {
  const site = new URL(W.cdxUrl(W.parseTarget('example.com'), { kinds: ['pages'] }));
  assert.equal(site.origin + site.pathname, 'https://web.archive.org/cdx/search/cdx');
  assert.equal(site.searchParams.get('url'), 'example.com/'); assert.equal(site.searchParams.get('matchType'), 'prefix');
  assert.deepEqual(site.searchParams.getAll('filter'), ['statuscode:200', 'mimetype:(?:text/html|application/xhtml\\+xml)']);
  const page = new URL(W.cdxUrl(W.parseTarget('https://example.com/blog/yazi.html'), { scope: 'page', when: { ts: '2015' }, limit: -5 }));
  assert.equal(page.searchParams.get('matchType'), 'exact'); assert.equal(page.searchParams.get('from'), '2015'); assert.equal(page.searchParams.get('to'), '2015');
  assert.equal(page.searchParams.get('limit'), '-5'); assert.equal(page.searchParams.get('fastLatest'), 'true');
  assert.deepEqual(W.parseCdx(''), []); assert.deepEqual(W.parseCdx('[]'), []);
  const rows = W.parseCdx(JSON.stringify([['timestamp', 'original', 'mimetype', 'statuscode', 'digest', 'length'], ['20150301000000', 'http://example.com/', 'text/html', '200', 'A', '10'], ['bozuk']]));
  assert.equal(rows.length, 1); assert.equal(rows[0].original, 'http://example.com/');
  assert.throws(() => W.parseCdx('<html>hata</html>'), { code: 'BAD_CDX' });
  assert.throws(() => W.parseCdx('[["x","y"]]'), { code: 'BAD_CDX' });
});

const ROWS = [
  ['20100101000000', 'http://example.com/', 'text/html', '200'],
  ['20150301000000', 'http://www.example.com:80/', 'text/html', '200'],
  ['20200101000000', 'https://example.com/', 'warc/revisit', '-'],
  ['20150302000000', 'http://example.com/about', 'text/html', '200'],
  ['20150302000000', 'http://example.com/style.css', 'text/css', '200'],
  ['20150302000000', 'http://example.com/img/logo.png?v=2', 'image/png', '200'],
  ['20150303000000', 'http://example.com/ders.pdf', 'application/pdf', '200'],
  ['20150304000000', 'http://example.com/yok', 'text/html', '404'],
].map(([timestamp, original, mimetype, statuscode]) => ({ timestamp, original, mimetype, statuscode }));

test('kopya seçimi: adres başına bir kopya; en yeni / en eski / tarihe en yakın; tür süzgeci; sınır', () => {
  const r = W.pickSnapshots(ROWS, { kinds: ['pages', 'assets'] });
  assert.deepEqual(r.snaps.map((s) => s.key), ['example.com/', 'example.com/about', 'example.com/style.css', 'example.com/img/logo.png?v=2']);
  assert.equal(r.snaps[0].timestamp, '20150301000000', 'revisit ve 404 sayılmaz; en yeni 200 alınır');
  assert.equal(r.skipped.docs, 1);
  assert.equal(W.pickSnapshots(ROWS, { pick: 'oldest' }).snaps[0].timestamp, '20100101000000');
  assert.equal(W.pickSnapshots(ROWS, { pick: { near: '2011' } }).snaps[0].timestamp, '20100101000000');
  const cut = W.pickSnapshots(ROWS, { max: 2 });
  assert.equal(cut.snaps.length, 2); assert.equal(cut.truncated, true); assert.equal(cut.total, 5);
  assert.deepEqual(cut.snaps.map((s) => s.kind), ['pages', 'pages'], 'sınır dolarken sayfalar önce gelir');
  assert.equal(W.kindOf({ original: 'http://x.com/a.pdf', mimetype: 'unk' }), 'docs');
});

test('yerel yollar: dizin → index.html, sorgu, uzantı, Windows ayrılmış adlar, uzun adlar, çakışmalar', () => {
  assert.equal(W.localPath('http://example.com:80/', 'text/html'), 'example.com/index.html');
  assert.equal(W.localPath('https://www.example.com/about', 'text/html'), 'example.com/about/index.html');
  assert.equal(W.localPath('http://example.com/p.php?id=3&x=1', 'text/html'), 'example.com/p.php@id=3&x=1.html');
  assert.equal(W.localPath('http://example.com/img/logo.png?v=2', 'image/png'), 'example.com/img/logo@v=2.png');
  assert.equal(W.localPath('http://example.com/style', 'text/css'), 'example.com/style.css');
  assert.equal(W.localPath('http://example.com/a%20b/%C3%A7.pdf', 'application/pdf'), 'example.com/a b/ç.pdf');
  assert.equal(W.localPath('http://example.com/con.html', 'text/html'), 'example.com/_con.html');
  assert.equal(W.localPath('http://example.com/a:b*c.txt', 'text/plain'), 'example.com/a_b_c.txt');
  const long = W.localPath('http://example.com/' + 'a'.repeat(150) + '.html', 'text/html');
  assert.ok(long.split('/').pop().length <= 100 && long.endsWith('.html'));
  const snaps = [{ original: 'http://example.com/A.html', mimetype: 'text/html' }, { original: 'http://example.com/a.html', mimetype: 'text/html' }];
  W.assignPaths(snaps); assert.deepEqual(snaps.map((s) => s.path), ['example.com/A.html', 'example.com/a-2.html']);
  assert.equal(W.relPath('example.com/a/b/index.html', 'example.com/css/s.css'), '../../css/s.css');
  assert.equal(W.relPath('example.com/index.html', 'example.com/ç ğ/index.html'), '%C3%A7%20%C4%9F/index.html');
});

test('bağlantı düzeltme: indirilenler göreli yola, indirilmeyen site sayfaları arşive; baytlar (ISO-8859-9) korunur', () => {
  const map = new Map([['example.com/style.css', 'example.com/style.css'], ['example.com/about', 'example.com/about/index.html'], ['example.com/img/a.png', 'example.com/img/a.png']]);
  const latin = Uint8Array.from([...'<meta charset="iso-8859-9"><p>'].map((c) => c.charCodeAt(0)).concat([0xfd, 0xf0]).concat([...'</p><a href="/about#ekip">x</a> <link href=\'/style.css\'> <img src=../img/a.png srcset="/img/a.png 1x, /img/b.png 2x"> <a href="https://www.example.com/yok?a=1&amp;b=2">y</a> <a href="https://baska.org/">z</a> <a href="#top">t</a><style>body{background:url("/img/a.png")}</style>'].map((c) => c.charCodeAt(0))));
  const r = W.rewriteLinks(latin, { type: 'html', base: 'http://example.com/blog/', self: 'example.com/blog/index.html', map, ts: '20150301000000', host: 'example.com' });
  const out = W.bytesToBin(r.bytes);
  assert.ok(out.includes('<p>ýð</p>'), 'Türkçe ISO-8859-9 baytları aynı kalır');
  assert.match(out, /href="\.\.\/about\/index\.html#ekip"/);
  assert.match(out, /href='\.\.\/style\.css'/);
  assert.match(out, /src="\.\.\/img\/a\.png"/);
  assert.match(out, /srcset="\.\.\/img\/a\.png 1x, https:\/\/web\.archive\.org\/web\/20150301000000\/http:\/\/example\.com\/img\/b\.png 2x"/);
  assert.match(out, /href="https:\/\/web\.archive\.org\/web\/20150301000000\/https:\/\/www\.example\.com\/yok\?a=1&amp;b=2"/);
  assert.match(out, /href="https:\/\/baska\.org\/"/); assert.match(out, /href="#top"/);
  assert.match(out, /url\("\.\.\/img\/a\.png"\)/);
  const css = W.rewriteLinks(enc('@import "/style.css"; a{background:url(img/a.png)}'), { type: 'css', base: 'http://example.com/', self: 'example.com/x.css', map, ts: '1', host: 'example.com' });
  assert.equal(dec(css.bytes), '@import "style.css"; a{background:url(img/a.png)}');
  const same = enc('<p>bağlantı yok</p>'); assert.equal(W.rewriteLinks(same, { type: 'html', base: 'http://example.com/', self: 'example.com/index.html', map, ts: '1', host: 'example.com' }).bytes, same);
});

test('nazik indirme: 429 → Retry-After bekle ve yeniden dene; 404 alınamayanlara; boyut sınırı; ZIP listesi', async () => {
  const waits = []; let tries = 0;
  const body = { 'example.com/': '<a href="/about">Hakkında</a><link href="/style.css">', 'example.com/about': '<h1>Hakkında</h1>', 'example.com/style.css': 'body{}' };
  const fetchFn = async (url) => {
    const m = url.match(/\/web\/(\d+)id_\/(.+)$/); assert.ok(m, url);
    if (m[2] === 'http://example.com/about' && tries++ < 1) return res(429, '', { 'retry-after': '7' });
    if (m[2] === 'http://example.com/img/logo.png?v=2') return res(404);
    return res(200, body[W.urlKey(m[2])] ?? 'x', { 'content-type': m[2].endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
  };
  const { snaps } = W.pickSnapshots(ROWS, { kinds: ['pages', 'assets'] });
  const prog = [];
  const r = await W.downloadSnaps(snaps, { fetchFn, wait: async (ms) => { waits.push(ms); }, gap: 0, host: 'example.com', onProgress: (p) => prog.push(p.done) });
  assert.deepEqual(waits, [7000]);
  assert.deepEqual(r.files.map((f) => f.path), ['example.com/about/index.html', 'example.com/index.html', 'example.com/style.css']);
  assert.equal(r.failed.length, 1); assert.match(r.failed[0].reason, /404/);
  assert.equal(dec(r.files.find((f) => f.path === 'example.com/index.html').bytes), '<a href="about/index.html">Hakkında</a><link href="style.css">');
  assert.equal(prog.at(-1), 4);
  const small = await W.downloadSnaps(W.pickSnapshots(ROWS, { kinds: ['pages'] }).snaps, { fetchFn: async () => res(200, 'x'.repeat(100), { 'content-type': 'text/html' }), wait: noWait, gap: 0, maxBytes: 150 });
  assert.equal(small.files.length, 1); assert.match(small.failed[0].reason, /toplam boyut/);
  const m = W.manifest({ target: W.parseTarget('example.com'), when: { ts: '2015' }, files: r.files, failed: r.failed, truncated: false, total: 4, generated: new Date('2026-01-02') });
  assert.match(m.txt, /Dönem: 2015/); assert.match(m.txt, /Arşiv bağlantısı: https:\/\/web\.archive\.org\/web\/20150302000000\/http:\/\/example\.com\/about/);
  assert.match(m.txt, /Alınamayanlar/); assert.match(m.csv, /^﻿yerel_yol,asil_adres/); assert.equal(m.csv.trim().split('\n').length, 5);
  assert.equal(W.zipName(W.parseTarget('example.com'), { ts: '2015' }), 'example.com-wayback-2015.zip');
  assert.equal(W.zipName(W.parseTarget('example.com/blog/'), null), 'example.com-blog-wayback-son.zip');
});

test('liste hataları: erişime kapalı site, 429, iptal', async () => {
  const tg = W.parseTarget('example.com');
  await assert.rejects(W.listCaptures(tg, { fetchFn: async () => res(403, 'org.archive.wayback.exception.AdministrativeAccessControlException: Blocked Site Error') }), { code: 'EXCLUDED' });
  await assert.rejects(W.listCaptures(tg, { fetchFn: async () => res(500, 'x') }), { code: 'CDX_HTTP' });
  const ac = new AbortController(); ac.abort();
  await assert.rejects(W.politeGet('https://web.archive.org/x', { fetchFn: async () => res(200), signal: ac.signal }), { code: 'ABORT' });
  let n = 0; const r = await W.politeGet('u', { fetchFn: async () => (n++ < 3 ? res(503) : res(200, 'ok')), wait: noWait, retries: 3 });
  assert.equal(r.status, 200);
  await assert.rejects(W.politeGet('u', { fetchFn: async () => { throw new TypeError('Failed to fetch'); }, wait: noWait, retries: 1 }), { code: 'NETWORK' });
});

test('sohbet yönlendirmesi: wayback indir / kaynak ekle / tarih listesi / yardım; başka cümleler etkilenmez', () => {
  const cases = [
    ["example.com'u wayback'ten indir", 'site'], ["example.com'u wayback'ten indirir misin", 'site'], ["example.com'un 2010 yılındaki halini indir", 'site'],
    ["ornek.edu.tr'deki PDF'leri wayback'ten indir", 'site'], ['https://web.archive.org/web/20150301000000/http://example.com/a.html indir', 'page'],
    ['https://web.archive.org/web/20150301000000/http://example.com/ kaynak ekle', 'source'], ['bu sayfanın arşivini kaynak ekle https://example.com/makale/1', 'source'],
    ['bu sayfanın arşivini kaynak ekle', 'source'], ['wayback', 'help'], ['wayback aç', 'help'], ['wayback nasıl kullanılır', 'help'], ["wayback'ten indir", 'site'],
    ["example.com wayback'te hangi tarihler var", 'list'], ["example.com'un arşiv kopyalarını listele", 'list'], ['example.com ne zaman arşivlenmiş', 'list'], ["wayback'te kaç kopya var", 'list'],
    ["example.com/makale'yi wayback'ten indir", 'page'], ['2010 halini indir', 'site'], ["example.com'un en eski halini wayback'ten indir", 'site'],
  ];
  for (const [s, mode] of cases) assert.equal(waybackIntent(s)?.mode, mode, s);
  assert.deepEqual(waybackIntent("ornek.edu.tr'deki PDF'leri wayback'ten indir").kinds, ['docs']);
  assert.equal(waybackIntent('bu sayfanın arşivini kaynak ekle').last, true);
  assert.equal(waybackIntent("wayback'ten indir").last, true, 'adres yoksa sohbetteki son site');
  assert.equal(waybackIntent("wayback'te hangi tarihler var").last, true);
  assert.equal(waybackIntent("example.com wayback'te hangi tarihler var").last, undefined);
  /* türler: "PDF'leri" yalnız belgeler; "PDF'leriyle" sayfalar + belgeler; adres içindeki sözler sayılmaz */
  assert.deepEqual(waybackIntent("example.com'u pdf'leriyle wayback'ten indir").kinds, ['pages', 'assets', 'docs']);
  assert.deepEqual(waybackIntent("example.com'un görsellerini ve pdf'lerini wayback'ten indir").kinds, ['assets', 'docs']);
  assert.deepEqual(waybackIntent("example.com'u ses ve videolarıyla wayback'ten indir").kinds, ['pages', 'assets', 'media']);
  assert.deepEqual(waybackIntent("example.com'un yalnız sayfalarını wayback'ten indir").kinds, ['pages']);
  assert.equal(waybackIntent("example.com'u her şeyiyle wayback'ten indir").kinds, null);
  assert.deepEqual(waybackIntent("videoportal.com'u wayback'ten indir").kinds, ['pages', 'assets'], 'alan adındaki "video" tür sayılmaz');
  assert.deepEqual(waybackIntent("example.com/makale/ wayback'ten indir").kinds, ['pages', 'assets'], 'yoldaki "makale" tür sayılmaz');
  for (const s of ['https://example.com/x kaynak ekle', 'model indir', 'arşivdeki notlarımı göster', 'wayback machine nedir', '2015 halini anlat', 'example.com aç', 'kopyaları listele', 'hangi tarihler uygun'])
    assert.equal(waybackIntent(s), null, s);
  assert.equal(classify("example.com'u wayback'ten indir"), 'wayback:site');
  assert.equal(classify('wayback'), 'wayback:help');
  assert.equal(classify("example.com wayback'te hangi tarihler var"), 'wayback:list');
  assert.equal(classify('https://example.com/x kaynak ekle'), 'url');
  assert.equal(classify('qwen modelini indir'), 'hub:download');
  assert.equal(agentKind('Wayback ajanı'), 'convert', 'model gerektirmez: onay kartı yalnız “Tamam” sorar');
});

test('sohbet seçenekleri: sınır, bağlantılar, en eski; yıl sanılmaz', () => {
  const o = W.chatOptions("example.com'u en fazla 2000 dosya, bağlantıları düzeltmeden 2015 halini indir");
  assert.equal(o.max, 1000, 'en çok 1000'); assert.equal(o.rewrite, false); assert.equal(W.parseWhen(o.rest).ts, '2015', '"2000 dosya" yıl sanılmaz');
  assert.equal(W.chatOptions('example.com 300 dosyayla sınırla').max, 300);
  assert.equal(W.chatOptions('example.com ilk 20 dosya').max, 20);
  assert.equal(W.chatOptions("example.com'un en eski halini indir").pick, 'oldest');
  assert.equal(W.chatOptions("example.com'un ilk halini indir").pick, 'oldest');
  assert.equal(W.chatOptions('example.com olduğu gibi indir').rewrite, false);
  assert.deepEqual({ ...W.chatOptions("example.com'u indir"), rest: undefined }, { rest: undefined }, 'seçenek yoksa boş');
  assert.equal(W.cdxUrl(W.parseTarget('example.com'), { scope: 'page', collapse: 'timestamp:8' }).includes('collapse=timestamp%3A8'), true);
});

test('kopya takvimi: yıllara göre; adres yazılmayan istek için sohbetteki son site', async () => {
  const rows = ['20100101000000', '20100612000000', '20150301000000', '20150302000000', '20150303000000', 'bozuk'].map((timestamp) => ({ timestamp }));
  assert.deepEqual(W.captureYears(rows), [{ year: '2010', count: 2, first: '20100101000000', last: '20100612000000' }, { year: '2015', count: 3, first: '20150301000000', last: '20150303000000' }]);
  const { lastTargetIn, WAYBACK_HELP } = await import('../docs/wayback-ui.js');
  assert.equal(lastTargetIn([{ role: 'user', text: "ornek.org'u wayback'ten indir" }, { role: 'assistant', text: '**Wayback arşivi · example.com**\n\nZIP’teki WAYBACK-BILGI.txt’de.' }]), 'example.com', 'en son Wayback mesajının sitesi');
  assert.equal(lastTargetIn([{ role: 'user', text: "ornek.org'u wayback'ten indir" }, { role: 'assistant', text: 'WAYBACK-BILGI.txt hazır' }]), 'ornek.org', 'dosya adı site sanılmaz');
  assert.equal(lastTargetIn([{ role: 'assistant', text: 'Asıl adres: https://example.com/a.' }]), 'https://example.com/a');
  assert.equal(lastTargetIn([{ role: 'user', text: 'merhaba' }]), '');
  assert.match(WAYBACK_HELP, /hangi tarihler var/); assert.match(WAYBACK_HELP, /en fazla 500 dosya/);
});

/* ---------- yerel sunucu: /api/wayback yalnız web.archive.org'u aktarır ---------- */
const SERVE = fileURLToPath(new URL('../scripts/server/serve.cjs', import.meta.url));
test('sunucu /api/wayback: yalnız arşiv adresleri; yönlendirme arşivde kalır; 429 ve Retry-After aktarılır', { timeout: 40000 }, async (t) => {
  const hits = [];
  const fake = http.createServer((req, rs) => {
    hits.push(req.url);
    if (req.url.startsWith('/cdx/search/cdx')) { rs.writeHead(200, { 'Content-Type': 'application/json' }).end('[["timestamp","original"],["20150301000000","http://example.com/"]]'); return; }
    if (req.url === '/web/2015id_/http://example.com/') { rs.writeHead(302, { Location: '/web/20150301000000id_/http://example.com/' }).end(); return; }
    if (req.url === '/web/20150301000000id_/http://example.com/') { rs.writeHead(200, { 'Content-Type': 'text/html' }).end('<h1>arşiv</h1>'); return; }
    if (req.url === '/web/1id_/http://kacak/') { rs.writeHead(302, { Location: 'https://kotu.example/' }).end(); return; }
    if (req.url === '/web/429id_/http://example.com/') { rs.writeHead(429, { 'Retry-After': '9' }).end('yavaş'); return; }
    rs.writeHead(404).end('yok');
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r)); t.after(() => fake.close());
  const port = 20000 + Math.floor(Math.random() * 20000); const base = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, [SERVE], { env: { ...process.env, PORT: String(port), CLASS_WAYBACK_ORIGIN: `http://127.0.0.1:${fake.address().port}` }, stdio: 'ignore' });
  t.after(() => proc.kill());
  for (let i = 0; i < 60; i++) { if (proc.exitCode != null) throw new Error('sunucu kapandı'); try { await fetch(base + '/'); break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
  const get = (u) => fetch(`${base}/api/wayback?url=${encodeURIComponent(u)}`);
  for (const bad of ['https://example.com/', 'http://web.archive.org/web/1/x', 'https://web.archive.org/about', 'https://web.archive.org:8443/web/1/x', 'https://user@web.archive.org/web/1/x', 'file:///etc/passwd', '']) {
    const r = await get(bad); assert.equal(r.status, 400, bad); assert.equal((await r.json()).code, 'BAD_URL');
  }
  const cdx = await get('https://web.archive.org/cdx/search/cdx?url=example.com/&output=json');
  assert.equal(cdx.status, 200); assert.match(await cdx.text(), /20150301000000/);
  const pg = await get('https://web.archive.org/web/2015id_/http://example.com/');
  assert.equal(pg.status, 200); assert.equal(await pg.text(), '<h1>arşiv</h1>');
  assert.equal(pg.headers.get('x-wayback-url'), 'https://web.archive.org/web/20150301000000id_/http://example.com/');
  const off = await get('https://web.archive.org/web/1id_/http://kacak/');
  assert.equal(off.status, 502); assert.equal((await off.json()).code, 'OFFSITE');
  const slow = await get('https://web.archive.org/web/429id_/http://example.com/');
  assert.equal(slow.status, 429); assert.equal(slow.headers.get('retry-after'), '9');
  assert.ok(!hits.some((h) => /kotu/.test(h)), 'arşiv dışı adrese gidilmez');
});
