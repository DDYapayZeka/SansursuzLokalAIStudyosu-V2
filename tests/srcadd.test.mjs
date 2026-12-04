/* Kaynak ekle ↔ sohbet ortak çözümleyicisi (docs/srcadd.js): girdinin türü, künye satırı, sohbet niyeti,
   torrent bilgisinden kaynak metni, sohbete düşen eş zamanlama notu ve yönlendirme sırası. Ağ yok. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSource, parseReference, sourceIntent, citeCommand, torrentSource, syncNote, sourceFileName } from '../docs/srcadd.js';
import { classify } from '../docs/agents/route.js';
import { agentKind } from '../docs/chatcmd.js';
import { parseMagnet, makeMagnet } from '../docs/torrent.js';

const HASH = 'c12fe1c06bba254a9dc9f519b335aa7c1367a88a';
const MAG = `magnet:?xt=urn:btih:${HASH}&dn=Ders%20notlar%C4%B1&tr=udp%3A%2F%2Ftracker.example.org%3A1337`;
const F = (name, type = '') => ({ name, type, size: 10 });

test('detectSource: her girdinin türü ve kullanıcıya gösterilen açıklaması', () => {
  assert.equal(detectSource('').kind, 'empty');
  assert.equal(detectSource('   ').kind, 'empty');
  const d = detectSource('10.1038/nphys1170');
  assert.equal(d.kind, 'doi'); assert.equal(d.value, '10.1038/nphys1170'); assert.match(d.label, /Crossref/);
  assert.equal(detectSource('https://doi.org/10.1038/nphys1170').kind, 'doi', 'doi.org adresi DOI sayılır, web sayfası değil');
  const m = detectSource(MAG); assert.equal(m.kind, 'magnet'); assert.equal(m.value, MAG);
  const w = detectSource('https://web.archive.org/web/20150301000000/http://example.com/makale');
  assert.equal(w.kind, 'wayback'); assert.equal(w.value, 'https://web.archive.org/web/20150301000000/http://example.com/makale');
  const u = detectSource('https://tr.wikipedia.org/wiki/Fotosentez.');
  assert.equal(u.kind, 'url'); assert.equal(u.value, 'https://tr.wikipedia.org/wiki/Fotosentez', 'sondaki nokta adrese girmez');
  assert.match(detectSource('https://youtu.be/abc').label, /YouTube/);
  assert.equal(detectSource('fotosentez').kind, 'topic');
  assert.equal(detectSource('kuantum dolanıklık nedir').kind, 'topic');
  const long = 'Bu bir ders notu. '.repeat(20);
  const t = detectSource(long); assert.equal(t.kind, 'text'); assert.match(t.label, /karakter/);
  assert.equal(detectSource('birinci satır\nikinci satır\nüçüncü satır').kind, 'text', 'çok satırlı yapıştırma metindir');
  const c = detectSource('Yılmaz, A., & Demir, B. (2020). Bitkilerde fotosentez verimi. Türk Biyoloji Dergisi, 12(3), 45-67.');
  assert.equal(c.kind, 'cite'); assert.equal(c.ref.title, 'Bitkilerde fotosentez verimi');
  const cd = detectSource('Yılmaz, A. (2020). Fotosentez. Dergi, 3(1), 1-9. https://doi.org/10.1234/abcd.5');
  assert.equal(cd.kind, 'doi', 'künyede DOI varsa DOI ile getirilir'); assert.equal(cd.value, '10.1234/abcd.5'); assert.equal(cd.ref.title, 'Fotosentez', 'servis yoksa satırdan eklemek için künye de çıkarılır');
});

test('parseReference: yalnız açıkça okunan alanlar; okunamayan satırda tahmin yok', () => {
  const r = parseReference('Yılmaz, A., & Demir, B. C. (2020). Bitkilerde fotosentez verimi. Türk Biyoloji Dergisi, 12(3), 45-67.');
  assert.equal(r.type, 'article'); assert.equal(r.year, '2020');
  assert.deepEqual(r.authors.map((a) => a.family), ['Yılmaz', 'Demir']);
  assert.equal(r.container, 'Türk Biyoloji Dergisi'); assert.equal(r.volume, '12'); assert.equal(r.issue, '3'); assert.equal(r.pages, '45–67');
  const q = parseReference('Kaya, M. (2019). Neden uyuyoruz? Uykunun biyolojisi. Bilim Yayınları.');
  assert.equal(q.title, 'Neden uyuyoruz? Uykunun biyolojisi', 'alt başlıktaki soru işareti başlığı bölmez');
  assert.equal(q.type, 'book'); assert.equal(q.publisher, 'Bilim Yayınları');
  const th = parseReference('Şahin, E. (2018). Göl ekosistemlerinde azot döngüsü. Ankara Üniversitesi.');
  assert.equal(th.type, 'thesis');
  const inst = parseReference('Dünya Sağlık Örgütü (2021). Küresel sağlık raporu. Cenevre Yayınları.');
  assert.equal(inst.authors[0].literal, 'Dünya Sağlık Örgütü', 'kurum adı tek yazar');
  const doi = parseReference('Yılmaz, A. (2020). Fotosentez. Dergi, 3(1), 1-9. https://doi.org/10.1234/abcd.5');
  assert.equal(doi.doi, '10.1234/abcd.5');
  const url = parseReference('Kaya, M. (2022). Sayfa başlığı. Site adı. https://ornek.org/yazi');
  assert.equal(url.url, 'https://ornek.org/yazi');
  for (const bad of ['fotosentez nedir', 'Yılmaz (araba). Bir şey. Dergi.', 'Yılmaz, A. (1200). Eski. Dergi, 1(1), 1-2.', 'Yılmaz, A. (2020).', 'ali veli, x y z (2020). Başlık. Dergi, 1, 2.'])
    assert.equal(parseReference(bad), null, bad);
});

test('sourceIntent: sohbette ne kaynak işidir, ne değildir', () => {
  assert.deepEqual(sourceIntent('10.1038/nphys1170'), { kind: 'doi', value: '10.1038/nphys1170' }, 'yalnız DOI yapıştırmak yeter');
  assert.deepEqual(sourceIntent('https://doi.org/10.1038/nphys1170'), { kind: 'doi', value: '10.1038/nphys1170' });
  assert.deepEqual(sourceIntent('10.1038/nphys1170 kaynak ekle'), { kind: 'doi', value: '10.1038/nphys1170' });
  assert.deepEqual(sourceIntent('şu makaleyi kaynaklara ekle 10.1038/nphys1170'), null, '"kaynak ekle" cümlenin sonunda olmalı');
  assert.equal(sourceIntent('10.1038/nphys1170 makalesini özetle'), null, 'DOI geçen soru kaynak eklemez');
  assert.deepEqual(sourceIntent(`${MAG} kaynaklara ekle`), { kind: 'magnet', value: MAG });
  assert.deepEqual(sourceIntent(`${MAG} kaynak olarak ekler misin?`), { kind: 'magnet', value: MAG });
  assert.equal(sourceIntent(MAG), null, 'yalın magnet torrent bilgisine gider');
  assert.equal(sourceIntent('https://web.archive.org/web/2015/http://example.com kaynak ekle'), null, 'arşiv bağlantısı Wayback yolunda');
  assert.equal(sourceIntent('https://ornek.org/yazi kaynak ekle'), null, 'web adresi Web yolunda');
  const c = sourceIntent('künye: Yılmaz, A. (2020). Bitkilerde fotosentez. Dergi, 3(1), 1-9.');
  assert.equal(c.kind, 'cite'); assert.equal(c.ref.title, 'Bitkilerde fotosentez');
  assert.equal(sourceIntent('Yılmaz, A. (2020). Bitkilerde fotosentez. Dergi, 3(1), 1-9. kaynak ekle').kind, 'cite');
  assert.deepEqual(sourceIntent('künye: rastgele bir şey'), { kind: 'citeForm', title: 'rastgele bir şey' }, 'okunamayan künye satırı tahminle değil formla');
  assert.deepEqual(sourceIntent('künye: Kuyucaklı Yusuf kaynak ekle'), { kind: 'citeForm', title: 'Kuyucaklı Yusuf' });
  const kd = sourceIntent('künye: Yılmaz, A. (2020). Bitkilerde fotosentez. Dergi, 3(1), 1-9. https://doi.org/10.1234/abcd.5');
  assert.equal(kd.kind, 'doi', '"künye:" ile başlayan satırda DOI varsa "kaynak ekle" gerekmez'); assert.equal(kd.ref.title, 'Bitkilerde fotosentez');
  for (const s of ['kaynakları torrent olarak paylaş', 'kaynaklarımı torrent yap', 'kaynaklardan torrent oluştur', 'Kaynakları torrent olarak paylaşır mısın'])
    assert.deepEqual(sourceIntent(s), { kind: 'shareTorrent' }, s);
  assert.deepEqual(sourceIntent('kaynaklara ekle', [F('a.torrent'), F('b.torrent', 'application/x-bittorrent')]), { kind: 'torrentFile' });
  assert.equal(sourceIntent('kaynaklara ekle', [F('a.torrent'), F('not.pdf')]), null, 'karışık eklerde normal dosya yolu');
  assert.equal(sourceIntent('kaynakları torrent olarak paylaş', [F('a.jpg')]), null, 'ekli dosyayla "torrent yap" kendi dosyalarına gider');
  assert.equal(sourceIntent('fotosentez nedir'), null);
  assert.equal(sourceIntent(''), null);
});

test('torrentSource: magnet ve .torrent bilgisi kaynak metnine; içerik yokmuş gibi davranmaz', () => {
  const m = torrentSource(parseMagnet(MAG), { from: 'magnet', magnet: MAG });
  assert.equal(m.title, 'Torrent · Ders notları');
  assert.match(m.text, new RegExp(`Bilgi kimliği \\(v1\\): ${HASH}`));
  assert.match(m.text, /udp:\/\/tracker\.example\.org:1337/);
  assert.match(m.text, /Magnet yalnız kimliği taşır; dosya listesi ve içerik bu kaynakta yok/);
  assert.doesNotMatch(m.text, /Dosyalar:/);
  const f = torrentSource({ name: 'Ders', infoHash: HASH, length: 2048, fileCount: 2, files: [{ path: ['Ders', 'a.pdf'], length: 1024 }, { path: ['Ders', 'b.txt'], length: 1024 }], trackers: [], private: true, version: 'v1', magnet: makeMagnet({ infoHash: HASH, name: 'Ders' }) }, { from: 'file' });
  assert.match(f.text, /Tür: \.torrent dosyası \(v1\)/); assert.match(f.text, /Dosya sayısı: 2/); assert.match(f.text, /- Ders\/a\.pdf/);
  assert.match(f.text, /Özel torrent: evet/); assert.match(f.text, /dosyaların kendisi değildir/);
  assert.equal(torrentSource({ infoHash: HASH }).title, `Torrent · Torrent ${HASH.slice(0, 8)}`);
});

test('syncNote ve sourceFileName', () => {
  assert.equal(syncNote([]), '');
  assert.equal(syncNote([{ title: 'Fotosentez', kind: 'Web' }]), '**Kaynak eklendi:** Fotosentez · Web');
  const many = syncNote(Array.from({ length: 8 }, (_, i) => ({ title: `K${i + 1}`, kind: 'PDF' })));
  assert.match(many, /^\*\*8 kaynak eklendi\*\*/); assert.match(many, /- K6 · PDF/); assert.doesNotMatch(many, /K7/); assert.match(many, /… ve 2 kaynak daha/);
  const used = new Set();
  assert.equal(sourceFileName('Bölüm 1: Giriş?', used), 'Bölüm 1 Giriş.txt');
  assert.equal(sourceFileName('bölüm 1 giriş', used), 'bölüm 1 giriş (2).txt', 'büyük/küçük harf farkı aynı ad sayılır');
  assert.equal(sourceFileName('', used), 'kaynak.txt');
  assert.equal(sourceFileName('a'.repeat(200), used).length, 84);
});

test('DOI / künye sohbetten: yardım ve form istekleri, sorular karışmaz', () => {
  for (const s of ['doi', 'DOI', 'künye', 'Künye', 'DOI / künye', 'doi ile kaynak ekle', "DOI'yle makale ekle", 'künye nasıl girilir?', 'doi nasıl eklenir', 'doi ekler misin', 'künyeyle kaynak ekleme yardım'])
    assert.equal(citeCommand(s), 'help', s);
  for (const s of ['künyeyi elle gir', 'elle künye gir', 'künye formunu aç', 'künye formu', 'DOI ya da künye formunu aç'])
    assert.equal(citeCommand(s), 'form', s);
  for (const s of ['DOI nedir?', 'künye ne demek', 'bugün doi ile çalıştım', 'kaynak ekle', 'elle gir', 'doing', 'künyeyi düzelt ve özet çıkar', ''])
    assert.equal(citeCommand(s), null, s);
  assert.deepEqual(sourceIntent('doi'), { kind: 'citeHelp' });
  assert.deepEqual(sourceIntent('künyeyi elle gir'), { kind: 'citeForm' });
  assert.equal(sourceIntent('künye', [F('a.pdf')]), null, 'ekli dosyayla dosya yoluna gider');
  assert.deepEqual(sourceIntent('10.1038/nphys1170'), { kind: 'doi', value: '10.1038/nphys1170' }, 'DOI yine doğrudan eklenir');
});

test('yönlendirme: kaynak işleri torrent / Wayback / web / soru yollarıyla karışmaz', () => {
  assert.equal(classify('10.1038/nphys1170'), 'source:doi');
  assert.equal(classify('10.1038/nphys1170 kaynak ekle'), 'source:doi');
  assert.equal(classify(`${MAG} kaynaklara ekle`), 'source:magnet');
  assert.equal(classify(MAG), 'torrent:magnet');
  assert.equal(classify('kaynakları torrent olarak paylaş'), 'source:shareTorrent');
  assert.equal(classify('kaynaklara ekle', { files: [F('a.torrent')] }), 'source:torrentFile');
  assert.equal(classify('bunu oku', { files: [F('a.torrent')] }), 'torrent:info');
  assert.equal(classify('künye: Yılmaz, A. (2020). Bitkilerde fotosentez. Dergi, 3(1), 1-9.'), 'source:cite');
  assert.equal(classify('https://web.archive.org/web/20150301000000/http://example.com/makale kaynak ekle'), 'wayback:source');
  assert.equal(classify('https://ornek.org/yazi kaynak ekle'), 'url');
  assert.notEqual(classify('fotosentez nedir'), 'source:doi');
  assert.equal(classify('künye'), 'source:citeHelp');
  assert.equal(classify('künyeyi elle gir'), 'source:citeForm');
  assert.notEqual(classify('DOI nedir?'), 'source:citeHelp');
  assert.equal(agentKind('Kaynak ajanı'), 'convert', 'model gerektirmez; onay kartında yalnız "Tamam"');
});
