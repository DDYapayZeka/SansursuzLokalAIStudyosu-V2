import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  bencode, bdecode, sha1, sha1Sync, toHex, createTorrent, parseTorrent, parseMagnet, makeMagnet, findMagnet,
  autoPieceLength, validateOptions, filesToEntries, cleanPart, fmtSize, shareSteps, TorrentError,
} from '../docs/torrent.js';

/* Başvuru değerleri bağımsız bir Python (hashlib) uygulamasından alındı: aynı içerik, aynı info sözlüğü. */
const REF = {
  single: 'cd1b54346a4fe7157b5a6485e63d73dce66eccb2',
  multi: '6d3d29eafd61c38ea981ac0ba05fb033de4d9804',
  private: '2a334f8f5361deabccbe4d0db74bed61dff2176a',
};
const gen = (n, seed) => Uint8Array.from({ length: n }, (_, i) => (i * seed + 7) % 251);
const entry = (path, data) => ({ path, size: data.length, read: async (s, e) => data.slice(s, e) });
const te = new TextEncoder();
const nodeSha1 = (u8) => createHash('sha1').update(u8).digest('hex');

test('SHA-1: saf JS uygulaması Node crypto ile aynı (blok sınırları dahil)', async () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 100003]) {
    const d = gen(n, 7);
    assert.equal(toHex(sha1Sync(d)), nodeSha1(d), `uzunluk ${n}`);
    assert.equal(toHex(await sha1(d)), nodeSha1(d));
  }
});

test('bencode: yazma, anahtar sırası, çözme ve info bayt aralığı', () => {
  const b = bencode({ zeta: 1, a: 'x', list: [1, 'iki', te.encode('ü')], info: { b: 2, a: -3 } });
  assert.equal(new TextDecoder().decode(b), 'd1:a1:x4:infod1:ai-3e1:bi2ee4:listli1e3:iki2:üe4:zetai1ee');
  const { value, infoRange } = bdecode(b);
  assert.equal(value.zeta, 1); assert.equal(value.info.a, -3);
  assert.equal(new TextDecoder().decode(b.subarray(...infoRange)), 'd1:ai-3e1:bi2ee');
  assert.equal(typeof bdecode(te.encode('i9007199254740993e')).value, 'bigint');
  assert.throws(() => bencode({ x: 1.5 }), TypeError);
});

test('bencode: bozuk girdiler anlaşılır hatayla reddedilir', () => {
  for (const s of ['i-0e', 'i03e', '5:abc', 'l1:a', 'd1:ai1e', 'di1ei2ee', 'x', 'i1ei2e', '01:a']) {
    assert.throws(() => bdecode(te.encode(s)), (e) => e instanceof TorrentError && e.code === 'BAD_BENCODE', s);
  }
  assert.throws(() => bdecode(te.encode('l'.repeat(100) + 'e'.repeat(100))), /derin/);
  assert.doesNotThrow(() => bdecode(te.encode('i1e\n')));
});

test('oluştur: tek dosya → bilgi kimliği bağımsız başvuruyla aynı; okuyunca aynı bilgiler', async () => {
  const data = gen(100000, 3); const seen = [];
  const r = await createTorrent([entry(['veri.bin'], data)], { pieceLength: 16384, creationDate: 1700000000, onProgress: (d, t) => seen.push([d, t]) });
  assert.equal(r.infoHash, REF.single);
  assert.equal(r.name, 'veri.bin'); assert.equal(r.length, 100000); assert.equal(r.pieceCount, 7); assert.equal(r.multi, false);
  assert.deepEqual(seen.at(-1), [100000, 100000]); assert.deepEqual(seen[0], [0, 100000]);
  assert.match(r.magnet, /^magnet:\?xt=urn:btih:cd1b54346a4fe7157b5a6485e63d73dce66eccb2&dn=veri\.bin&xl=100000$/);
  const p = await parseTorrent(r.torrent);
  assert.equal(p.infoHash, REF.single); assert.equal(p.name, 'veri.bin'); assert.equal(p.length, 100000);
  assert.equal(p.pieceLength, 16384); assert.equal(p.pieceCount, 7); assert.equal(p.version, 'v1'); assert.equal(p.multi, false);
  assert.equal(p.createdBy, 'Class'); assert.equal(p.creationDate.toISOString(), '2023-11-14T22:13:20.000Z');
  assert.deepEqual(p.files, [{ path: ['veri.bin'], length: 100000 }]);
});

test('oluştur: çok dosyalı (alt klasör, boş dosya, Türkçe adlar) → başvuruyla aynı; dosyalar yola göre sıralı', async () => {
  const r = await createTorrent([
    entry(['alt', 'b.txt'], gen(40000, 5)), entry(['a.txt'], gen(30000, 11)), entry(['boş.txt'], new Uint8Array(0)), entry(['ç', 'ğüş.dat'], gen(50001, 13)),
  ], { name: 'Paylaşım', pieceLength: 16384, trackers: ['udp://tracker.example.org:1337/announce', 'https://t.example.net/announce'], webSeeds: ['https://dosya.example.org/'], comment: 'Ders notları' });
  assert.equal(r.infoHash, REF.multi);
  assert.deepEqual(r.files.map((f) => f.path.join('/')), ['a.txt', 'alt/b.txt', 'boş.txt', 'ç/ğüş.dat']);
  assert.equal(r.length, 120001); assert.equal(r.multi, true);
  const p = await parseTorrent(r.torrent);
  assert.equal(p.infoHash, REF.multi); assert.equal(p.name, 'Paylaşım'); assert.equal(p.fileCount, 4); assert.equal(p.multi, true);
  assert.deepEqual(p.trackers, ['udp://tracker.example.org:1337/announce', 'https://t.example.net/announce']);
  assert.deepEqual(p.webSeeds, ['https://dosya.example.org/']); assert.equal(p.comment, 'Ders notları');
  const m = parseMagnet(p.magnet);
  assert.equal(m.infoHash, REF.multi); assert.equal(m.name, 'Paylaşım'); assert.deepEqual(m.trackers, p.trackers); assert.deepEqual(m.webSeeds, p.webSeeds);
});

test('oluştur: özel torrent; izleyici info dışında olduğu için kimlik başvuruyla aynı', async () => {
  const r = await createTorrent([entry(['veri.bin'], gen(100000, 3))], { pieceLength: 16384, private: true, trackers: ['https://ozel.example.org/announce'] });
  assert.equal(r.infoHash, REF.private);
  const p = await parseTorrent(r.torrent); assert.equal(p.private, true); assert.equal(p.infoHash, REF.private);
});

test('oluştur: hatalı ayar ve dosyalar anlaşılır biçimde reddedilir', async () => {
  const one = [entry(['a.txt'], gen(10, 1))], two = [entry(['a.txt'], gen(10, 1)), entry(['b.txt'], gen(10, 2))];
  const code = (c) => (e) => e instanceof TorrentError && e.code === c;
  await assert.rejects(createTorrent([]), code('NO_FILES'));
  await assert.rejects(createTorrent(two, {}), (e) => e.code === 'BAD_OPTIONS' && e.errors[0].field === 'name');
  await assert.rejects(createTorrent(one, { trackers: ['ftp://x'] }), (e) => e.code === 'BAD_OPTIONS' && /udp/.test(e.message));
  await assert.rejects(createTorrent(one, { webSeeds: ['javascript:alert(1)'] }), (e) => e.errors[0].field === 'webSeeds');
  await assert.rejects(createTorrent(one, { private: true }), (e) => /en az bir izleyici/.test(e.message));
  await assert.rejects(createTorrent([entry(['a.txt'], new Uint8Array(0))]), code('EMPTY'));
  await assert.rejects(createTorrent([entry(['x', 'a.txt'], gen(5, 1)), entry(['x', 'a.txt'], gen(5, 2))], { name: 'n' }), code('DUPLICATE'));
  await assert.rejects(createTorrent([entry(['..'], gen(5, 1))]), code('BAD_PATH'));
  await assert.rejects(createTorrent([{ path: ['a'], size: 10, read: async () => new Uint8Array(3) }]), code('READ'));
  await assert.rejects(createTorrent([{ path: ['a'], size: 10, read: async () => { throw new Error('izin yok'); } }]), (e) => e.code === 'READ' && /izin yok/.test(e.message));
  const ac = new AbortController(); ac.abort();
  await assert.rejects(createTorrent(one, { signal: ac.signal }), code('ABORT'));
  assert.equal(cleanPart(' a/b\\c\u0001 '), 'a_b_c_');
  assert.deepEqual(validateOptions({ name: 'ok', trackers: ['wss://t.example/x'] }), []);
});

test('parça boyutu: 16 KiB–16 MiB, ~2000 parçayı geçmeyecek şekilde', () => {
  assert.equal(autoPieceLength(1), 16384);
  assert.equal(autoPieceLength(700 * 1048576), 512 * 1024);
  assert.equal(autoPieceLength(4.7 * 1024 ** 3), 4 * 1048576);
  assert.equal(autoPieceLength(1024 ** 4), 16 * 1048576);
});

test('magnet: onaltılık ve base32 kimlik, izleyici, web kaynağı, ad; geçersizler reddedilir', () => {
  const b32 = 'ZUNVINDKJ7TRK622MSC6MPLT3TTG5TFS'; /* REF.single'ın base32 karşılığı */
  assert.equal(parseMagnet(`magnet:?xt=urn:btih:${b32}`).infoHash, REF.single);
  const m = parseMagnet('magnet:?xt=urn:btih:CD1B54346A4FE7157B5A6485E63D73DCE66ECCB2&dn=Ders+notlar%C4%B1&tr=udp%3A%2F%2Ft.example%3A80&tr=bad&ws=https%3A%2F%2Fa.example%2Ff&xl=12');
  assert.equal(m.infoHash, REF.single); assert.equal(m.name, 'Ders notları'); assert.deepEqual(m.trackers, ['udp://t.example:80']);
  assert.deepEqual(m.webSeeds, ['https://a.example/f']); assert.equal(m.length, 12);
  assert.throws(() => parseMagnet('https://x'), /magnet:\?/);
  assert.throws(() => parseMagnet('magnet:?dn=x'), /kimliği/);
  assert.equal(makeMagnet({ infoHash: 'ab', name: 'a b' }), 'magnet:?xt=urn:btih:ab&dn=a%20b');
  assert.equal(findMagnet('şuna bak magnet:?xt=urn:btih:abc&dn=x lütfen'), 'magnet:?xt=urn:btih:abc&dn=x');
  assert.equal(findMagnet('yok'), null);
});

test('.torrent okuma: torrent olmayan ve bozuk dosyalar, v2 torrent', async () => {
  await assert.rejects(parseTorrent(new Uint8Array(0)), /boş/);
  await assert.rejects(parseTorrent(te.encode('%PDF-1.7')), (e) => e.code === 'NOT_TORRENT');
  await assert.rejects(parseTorrent(bencode({ announce: 'x' })), /info/);
  await assert.rejects(parseTorrent(bencode({ info: { name: 'a', 'piece length': 16384, pieces: new Uint8Array(21), length: 5 } })), /20 bayt/);
  const v2info = { 'file tree': { 'a.txt': { '': { length: 5, 'pieces root': new Uint8Array(32) } }, k: { 'b.txt': { '': { length: 7 } } } }, 'meta version': 2, name: 'v2test', 'piece length': 16384 };
  const p = await parseTorrent(bencode({ info: v2info }));
  assert.equal(p.version, 'v2'); assert.equal(p.infoHash, null); assert.equal(p.length, 12);
  assert.equal(p.infoHashV2, createHash('sha256').update(bencode(v2info)).digest('hex'));
  assert.match(p.magnet, /xt=urn:btmh:1220[0-9a-f]{64}/);
  assert.deepEqual(p.files.map((f) => f.path.join('/')), ['a.txt', 'k/b.txt']);
});

test('tarayıcı dosyaları: klasör seçimi üst klasörü ad yapar; tek dosya tek dosyalı torrent olur', async () => {
  const F = (rel, data) => ({ name: rel.split('/').pop(), webkitRelativePath: rel.includes('/') ? rel : '', size: data.length, slice: (s, e) => ({ arrayBuffer: async () => data.slice(s, e).buffer }) });
  const a = filesToEntries([F('Ödev/a.txt', gen(5, 1)), F('Ödev/alt/b.txt', gen(6, 2))]);
  assert.equal(a.folder, 'Ödev'); assert.equal(a.single, false); assert.deepEqual(a.entries.map((e) => e.path.join('/')), ['a.txt', 'alt/b.txt']);
  assert.deepEqual([...(await a.entries[1].read(0, 3))], [...gen(6, 2).slice(0, 3)]);
  const b = filesToEntries([F('tek.pdf', gen(3, 1))]); assert.equal(b.single, true); assert.equal(b.folder, null);
  const c = filesToEntries([F('a.txt', gen(3, 1)), F('b.txt', gen(3, 1))]); assert.equal(c.single, false); assert.equal(c.folder, null);
});

test('yardımcılar: boyut yazımı ve paylaşma adımları', () => {
  assert.equal(fmtSize(512), '512 bayt'); assert.equal(fmtSize(1536), '1,5 KB'); assert.equal(fmtSize(5 * 1024 ** 3), '5,0 GB');
  assert.match(shareSteps({ multi: true, folder: 'Ödev' })[1], /“Ödev” klasörünün bulunduğu üst klasörü/);
  assert.match(shareSteps({ multi: false })[1], /dosyanın bulunduğu klasörü/);
});

test('sohbet yönlendirme: torrent yap / oku / magnet / stüdyo; diğer işler etkilenmez', async () => {
  const { torrentIntent, classify, studioOpen } = await import('../docs/agents/route.js');
  const F = (name) => ({ name });
  assert.equal(torrentIntent('bunları torrent yap', [F('a.pdf'), F('b.pdf')]), 'make');
  assert.equal(torrentIntent('torrente çevir', [F('a.pdf')]), 'make');
  assert.equal(torrentIntent('torrent dosyası oluşturur musun', [F('a.pdf')]), 'make');
  assert.equal(torrentIntent('torrent olarak paylaş', [F('a.pdf')]), 'make');
  assert.equal(torrentIntent('içinde ne var', [F('film.torrent')]), 'info');
  assert.equal(torrentIntent('özetle', [F('film.torrent')]), null);
  assert.equal(torrentIntent('magnet:?xt=urn:btih:abc', []), 'magnet');
  assert.equal(torrentIntent('torrent oluştur', []), 'studio');
  assert.equal(torrentIntent('torrent nedir', []), null);
  assert.equal(torrentIntent('torrent indir', []), null, 'indirme işi yok');
  assert.equal(classify('bunları torrent yap', { files: [F('a.jpg')], vision: true }), 'torrent:make', 'görsel ek olsa da görme sorusuna gitmez');
  assert.equal(classify('png ye çevir', { files: [F('a.jpg')] }), 'convert');
  assert.equal(studioOpen('torrent stüdyosunu aç'), 'convert:torrent');
  const { agentKind } = await import('../docs/chatcmd.js');
  assert.equal(agentKind('Torrent ajanı'), 'convert', 'model gerektirmez: “ajan mı yapay zekâ mı” sorulmaz');
});

test('dosya tanıma: .torrent içeriği (ad, dosya sayısı, kimlik) indirmeden okunur', async () => {
  const { identify, identifyFile, describeFile } = await import('../docs/agents/filekind.js');
  const r = await createTorrent([entry(['veri.bin'], gen(100000, 3))], { pieceLength: 16384, trackers: ['udp://t.example:80/announce'] });
  const f = { name: 'veri.torrent', type: '', size: r.torrent.length, slice: (s, e) => ({ arrayBuffer: async () => r.torrent.slice(s, e).buffer }) };
  const d = describeFile(await identifyFile(f));
  assert.match(d, /^veri\.torrent — Torrent dosyası/); assert.match(d, /ad: veri\.bin/); assert.match(d, new RegExp(`bilgi kimliği ${REF.single}`)); assert.match(d, /Class torrent indirmez/);
  assert.match(describeFile(identify({ name: 'x.torrent', size: 5, head: te.encode('hello') })), /adı \.torrent ama içi/);
});
