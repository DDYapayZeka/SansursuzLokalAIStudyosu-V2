import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJarvis, calc, trNumber, parseTimer, stripWake, fmtDuration, frameDiff, toGray, pickMmproj, timeText, dateText } from '../docs/jarvis.js';

const act = (t) => parseJarvis(t)?.act || null;

test('uyandırma sözcüğü ve nezaket ekleri atılır', () => {
  assert.equal(stripWake('Jarvis, koyu temaya geç lütfen.'), 'koyu temaya geç');
  assert.equal(stripWake('hey class saat kaç?'), 'saat kaç');
});

test('uygulama komutları anında tanınır', () => {
  const cases = {
    'dur': 'stop', 'Sus!': 'stop', 'Jarvis sus': 'stop',
    'koyu temaya geç': 'theme', 'açık temaya geç': 'theme', 'temayı karanlık yap': 'theme',
    'ekranımı izle': 'screenOn', 'Jarvis modunu aç': 'screenOn', 'ekran paylaşımını başlat': 'screenOn',
    'ekran paylaşımını kapat': 'screenOff', "jarvis'i kapat": 'screenOff',
    'kamerayı aç': 'camOn', 'kamerayı kapat': 'camOff',
    'sesli sohbeti aç': 'voiceOn', 'sesli sohbeti kapat': 'voiceOff', 'konuşalım': 'voiceOn',
    'cevabı sesli oku': 'readLast', 'son cevabı kopyala': 'copyLast',
    'saat kaç': 'time', 'bugün günlerden ne': 'date',
    'ana sayfaya dön': 'home', 'yeni defter aç': 'newNb', 'yeni sohbet': 'newChat',
    'ayarları aç': 'settings', 'modelleri aç': 'models', 'model seç': 'models', 'kaynakları aç': 'sources',
    'en üste çık': 'top', 'en alta in': 'bottom', 'tam ekran': 'fullscreen',
    'neler yapabilirsin': 'help',
  };
  for (const [t, a] of Object.entries(cases)) assert.equal(act(t), a, t);
  assert.equal(parseJarvis('koyu temaya geç').theme, 'dark');
  assert.equal(parseJarvis('açık temaya geç').theme, 'light');
  assert.deepEqual(parseJarvis('https://example.com aç'), { act: 'openUrl', url: 'https://example.com' });
});

test('sohbet cümleleri komut sayılmaz (modele gider)', () => {
  for (const t of ['dur durak nedir', 'karanlık madde nedir', 'ekranımı nasıl paylaşırım?', 'saat kaçta toplantı var bilmiyorum', 'yeni defter almak istiyorum ama hangisini', 'bu fotoğrafta ne var', 'kedi resmi çiz', 'bir ve iki arasındaki fark', 'Python ile 2 sayıyı topla', 'ayarlar neden açılmıyor']) {
    assert.equal(parseJarvis(t), null, t);
  }
  assert.equal(parseJarvis('x'.repeat(130)), null);
});

test('sözcük ve rakamla hesap; eval kullanılmaz', () => {
  assert.equal(trNumber('yirmi beş'), 25); assert.equal(trNumber('iki yüz on'), 210); assert.equal(trNumber('bin dokuz yüz'), 1900); assert.equal(trNumber('yarım'), 0.5);
  assert.equal(calc('12 çarpı 7 kaç'), 84);
  assert.equal(calc('(3+4)*2'), 14);
  assert.equal(calc('yüz bölü dört'), 25);
  assert.equal(calc('2 üssü 10 kaç eder'), 1024);
  assert.equal(calc('hesapla 1.000 + 250'), 1250);
  assert.equal(calc('10 / 3'), 3.3333333333);
  assert.equal(calc('alert(1)'), null);
  assert.equal(calc('12'), null, 'tek sayı hesap değil');
  assert.equal(calc('2 artı kedi'), null);
  assert.equal(parseJarvis('12 çarpı 7 kaç').value, 84);
});

test('zamanlayıcı: süre ve hatırlatılacak şey', () => {
  assert.deepEqual(parseTimer('5 dakika sonra çayı hatırlat'), { seconds: 300, label: 'çayı' });
  assert.deepEqual(parseTimer('30 saniyelik zamanlayıcı kur'), { seconds: 30, label: '' });
  assert.deepEqual(parseTimer('yarım saat sonra uyar'), { seconds: 1800, label: '' });
  assert.deepEqual(parseTimer('Jarvis on dakika sonra toplantıyı hatırlat'), { seconds: 600, label: 'toplantıyı' });
  assert.equal(parseTimer('5 dakika önce geldim'), null);
  assert.equal(parseTimer('25 saat sonra hatırlat'), null, 'en çok 24 saat');
  assert.equal(parseJarvis('5 dakika sonra çayı hatırlat').act, 'timer');
  assert.equal(fmtDuration(3725), '1 saat 2 dakika 5 saniye');
});

test('saat ve tarih metni', () => {
  const d = new Date(2026, 11, 4, 9, 5);
  assert.equal(timeText(d), 'Saat 09:05.');
  assert.equal(dateText(d), 'Bugün 4 Aralık 2026, Cuma.');
});

test('ekran değişimi ve görüntü kodlayıcı (mmproj) seçimi', () => {
  const a = toGray(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]));
  assert.deepEqual([...a], [255, 0]);
  assert.equal(frameDiff(a, a), 0);
  assert.equal(frameDiff(a, new Uint8Array([0, 255])), 1);
  assert.equal(frameDiff(null, a), 1);
  assert.equal(pickMmproj(['gemma-3-4b-it-Q4_K_M.gguf', 'mmproj-F32.gguf', 'mmproj-BF16.gguf', 'mmproj-F16.gguf']), 'mmproj-F16.gguf');
  assert.equal(pickMmproj([{ rfilename: 'mmproj-SmolVLM2-500M-Video-Instruct-Q8_0.gguf' }, { rfilename: 'SmolVLM2-500M-Video-Instruct-Q8_0.gguf' }]), 'mmproj-SmolVLM2-500M-Video-Instruct-Q8_0.gguf');
  assert.equal(pickMmproj(['qwen2.5-1.5b-instruct-q4_k_m.gguf']), '');
});

import { parseNoteTodo, todoAdd, todoFind, todoMarkdown, planSteps, splitItems } from '../docs/jarvis.js';
test('hızlı not ve yapılacaklar komutları (içerik yazıldığı gibi kalır)', () => {
  assert.deepEqual(parseJarvis('not al: Ahmet Bey Salı 14:00’te arayacak'), { act: 'note', text: 'Ahmet Bey Salı 14:00’te arayacak' });
  assert.deepEqual(parseJarvis('Jarvis, Kira ödemesi 5’inde diye not al'), { act: 'note', text: 'Kira ödemesi 5’inde' });
  assert.deepEqual(parseJarvis('süt al, ekmek al yapılacaklara ekle'), { act: 'todoAdd', text: 'süt al, ekmek al' });
  assert.deepEqual(parseJarvis('yapılacaklara ekle: Raporu PDF yap'), { act: 'todoAdd', text: 'Raporu PDF yap' });
  assert.equal(act('yapılacaklar'), 'todoList'); assert.equal(act('yapılacaklarımı göster'), 'todoList'); assert.equal(act('neler yapacaktım'), 'todoList');
  assert.deepEqual(parseJarvis('2. madde bitti'), { act: 'todoDone', ref: 2 });
  assert.deepEqual(parseJarvis('1 tamamlandı'), { act: 'todoDone', ref: 1 });
  assert.deepEqual(parseJarvis('süt al bitti olarak işaretle'), { act: 'todoDone', ref: 'süt al' });
  assert.deepEqual(parseJarvis('3. maddeyi sil'), { act: 'todoDel', ref: 3 });
  assert.deepEqual(parseJarvis('tamamlananları sil'), { act: 'todoClear', done: true });
  assert.deepEqual(parseJarvis('yapılacakları temizle'), { act: 'todoClear', done: false });
  assert.deepEqual(parseJarvis('Bitirme tezi için plan yap'), { act: 'todoPlan', goal: 'Bitirme tezi' });
  const long = 'not al: ' + 'uzun not '.repeat(30); assert.equal(parseJarvis(long).act, 'note', 'uzun not da alınır');
  for (const t of ['not defteri nasıl açılır', 'notlarımı özetle', 'yapılacak çok iş var', 'film bitti mi', 'bu notu beğendim']) assert.equal(parseJarvis(t), null, t);
});
test('yapılacak listesi işlemleri', () => {
  assert.deepEqual(splitItems('süt al, ekmek al; faturayı öde'), ['süt al', 'ekmek al', 'faturayı öde']);
  assert.deepEqual(splitItems('ar-ge ve tasarım toplantısı'), ['ar-ge ve tasarım toplantısı'], '"ve" bölünmez');
  let { list, added } = todoAdd([], 'süt al, ekmek al', 1000); assert.equal(added.length, 2);
  ({ list, added } = todoAdd(list, 'Süt al, fatura öde', 2000)); assert.equal(added.length, 1, 'aynı madde iki kez eklenmez'); assert.equal(list.length, 3);
  assert.equal(todoFind(list, 2).text, 'ekmek al'); assert.equal(todoFind(list, 'fatura').text, 'fatura öde'); assert.equal(todoFind(list, 9), null);
  list[0].done = true; assert.equal(todoMarkdown(list), '- [x] süt al\n- [ ] ekmek al\n- [ ] fatura öde');
  assert.deepEqual(planSteps('İşte plan:\n1. Konu seç\n2. **Kaynak tara**\n- Taslak yaz\n\nUmarım işe yarar'), ['Konu seç', 'Kaynak tara', 'Taslak yaz']);
});
