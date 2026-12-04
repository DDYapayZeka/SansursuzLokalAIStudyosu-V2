import test from 'node:test';
import assert from 'node:assert/strict';
import { srcClass, srcUrl, srcHost, fmtChars, srcMeta } from '../docs/srcmeta.js';

/* Kaynaklar paneli kart bilgisi: tür sınıfı, adres, boyut yazımı. */
test('srcClass: kaynak türünden kart sınıfı', () => {
  const c = (kind, title = 'x', extra = {}) => srcClass({ kind, title, text: 'metin', ...extra });
  assert.equal(c('PDF'), 'pdf');
  assert.equal(c('', 'rapor.PDF'), 'pdf');
  assert.equal(c('Web'), 'web');
  assert.equal(srcClass({ title: 'Sayfa', text: 'Kaynak: https://ornek.org/a\n\nyazı' }), 'web', 'eski web kaynağı (türsüz) adres satırından tanınır');
  assert.equal(c('Ses/Video'), 'media');
  assert.equal(c('PPTX'), 'slides'); assert.equal(c('ODP'), 'slides');
  assert.equal(c('XLSX'), 'sheet'); assert.equal(c('ODS'), 'sheet'); assert.equal(c('Dosya', 'veri.csv'), 'sheet');
  assert.equal(c('DOCX'), 'doc'); assert.equal(c('ODT'), 'doc');
  assert.equal(c('EPUB'), 'book');
  assert.equal(c('Makale'), 'paper');
  assert.equal(c('Metin'), 'text'); assert.equal(c('Dosya', 'notlar.md'), 'text');
  assert.equal(c('Python', 'a.py', { lang: 'python' }), 'code');
  assert.equal(c('Dönüştür'), 'file'); assert.equal(c(undefined), 'file'); assert.equal(srcClass(null), 'file');
});

test('srcUrl / srcHost: yalnız http(s) adresi, www. atılır', () => {
  const s = { text: 'Kaynak: https://www.tr.wikipedia.org/wiki/Fotosentez\n\nmetin' };
  assert.equal(srcUrl(s), 'https://www.tr.wikipedia.org/wiki/Fotosentez');
  assert.equal(srcHost(s), 'tr.wikipedia.org');
  assert.equal(srcUrl({ text: 'Kaynak: javascript:alert(1)\n\nx' }), '', 'javascript: bağlantı olmaz');
  assert.equal(srcUrl({ text: 'Kaynak: data:text/html,<b>x</b>' }), '');
  assert.equal(srcUrl({ text: 'Bir yazı. Kaynak: https://a.org' }), '', 'adres satırı metnin başında olmalı');
  assert.equal(srcUrl({ text: 'Kaynak: https://' }), '', 'bozuk adres');
  assert.equal(srcHost({}), '');
});

test('fmtChars: okunur karakter sayısı (Türkçe ondalık virgül)', () => {
  assert.equal(fmtChars(0), '0 karakter');
  assert.equal(fmtChars(19), '19 karakter');
  assert.equal(fmtChars(999), '999 karakter');
  assert.equal(fmtChars(1000), '1 bin karakter');
  assert.equal(fmtChars(1100), '1,1 bin karakter');
  assert.equal(fmtChars(7221), '7,2 bin karakter');
  assert.equal(fmtChars(30000), '30 bin karakter');
  assert.equal(fmtChars(999960), '1 milyon karakter', 'yuvarlanınca 1000 bin olmaz');
  assert.equal(fmtChars(1_340_000), '1,3 milyon karakter');
  assert.equal(fmtChars(-5), '0 karakter'); assert.equal(fmtChars('abc'), '0 karakter');
});

test('srcMeta: web kaynağında alan adı, diğerlerinde tür; ardından boyut', () => {
  assert.equal(srcMeta({ kind: 'Web', text: 'Kaynak: https://www.ornek.org/a\n\n' + 'x'.repeat(2000) }), 'ornek.org · 2 bin karakter');
  assert.equal(srcMeta({ kind: 'PDF', text: 'y'.repeat(30000) }), 'PDF · 30 bin karakter');
  assert.equal(srcMeta({ kind: 'Metin', text: 'Kısa bir not metni.' }), 'Metin · 19 karakter');
  assert.equal(srcMeta({ text: 'abc' }), 'Dosya · 3 karakter');
});
