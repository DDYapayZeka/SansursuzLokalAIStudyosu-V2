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
