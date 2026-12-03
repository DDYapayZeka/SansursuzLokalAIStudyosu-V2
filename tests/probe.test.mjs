import test from 'node:test';
import assert from 'node:assert/strict';

import { sniff, probe, codecQuery, textEncoding } from '../docs/probe.js';
import { parseCsv, parseSubs, rtfText, fmtT, fmtB } from '../docs/preview.js';

/* Küçük, elde kurulmuş dosya başlıkları: gerçek dosya taşımadan biçim ayrıştırıcılarını sınar.
   Gerçek dosyalarla (ffmpeg çıktısı, 32 dosya) ffprobe karşılaştırması ayrıca elle yapıldı. */
const bytes = (...parts) => {
  const out = [];
  for (const p of parts) {
    if (typeof p === 'string') for (const ch of p) out.push(ch.charCodeAt(0) & 0xff);
    else if (typeof p === 'number') out.push(p & 0xff);
    else out.push(...p);
  }
  return new Uint8Array(out);
};
const le32 = (n) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const le16 = (n) => [n & 0xff, (n >>> 8) & 0xff];
const be32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le64 = (n) => [...le32(n), 0, 0, 0, 0];
const reader = (u) => async (o, n) => u.subarray(o, o + n);
const run = async (u, name) => { const s = sniff(u, name); return { s, i: await probe(reader(u), u.length, s) }; };

test('sniff: tür uzantıya değil içeriğe bakılarak bulunur, uyuşmazlık söylenir', () => {
  const png = bytes([0x89], 'PNG\r\n\x1a\n');
  assert.equal(sniff(png, 'resim.png').kind, 'image');
  const wrong = sniff(png, 'resim.jpg');
  assert.equal(wrong.mime, 'image/png');
  assert.ok(wrong.mismatch, 'yanlış uzantı uyarısı beklenir');
  assert.equal(sniff(bytes('%PDF-1.7\n'), 'belge.pdf').kind, 'pdf');
  assert.equal(sniff(bytes('PK\x03\x04'), 'a.zip').kind, 'zip');
  assert.equal(sniff(new Uint8Array(0), 'bos.txt').kind, 'empty');
});

test('sniff: G ile başlayan kısa metin ve GGUF, MPEG-TS sanılmaz', () => {
  assert.equal(sniff(bytes('Günaydın\n'), 'not.txt').kind, 'text');
  assert.equal(sniff(bytes('GGUF', le32(3), le64(0), le64(0)), 'm.gguf').sub, 'gguf');
  /* gerçek TS: 188 baytta bir 0x47 */
  const ts = new Uint8Array(188 * 3); ts[0] = ts[188] = ts[376] = 0x47;
  assert.equal(sniff(ts, 'v.ts').sub, 'ts');
});

test('sniff: metin türleri (JSON, CSV, SRT, SVG, HTML, kod)', () => {
  assert.equal(sniff(bytes('{"a":1}'), 'v.json').sub, 'json');
  assert.equal(sniff(bytes('a;b\n1;2\n'), 't.csv').sub, 'csv');
  assert.equal(sniff(bytes('1\n00:00:01,000 --> 00:00:02,000\nSelam\n'), 'x.txt').sub, 'srt');
  assert.equal(sniff(bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'c.svg').sub, 'svg');
  assert.equal(sniff(bytes('<!doctype html><p>x</p>'), 's.html').sub, 'html');
  assert.equal(sniff(bytes('def f():\n  return 1\n'), 'k.py').sub, 'code');
});

test('textEncoding: BOM ve ikili ayrımı', () => {
  assert.equal(textEncoding(bytes([0xff, 0xfe], 'a')), 'utf-16le');
  assert.equal(textEncoding(bytes([0xef, 0xbb, 0xbf], 'a')), 'utf-8');
  assert.equal(textEncoding(bytes('düz metin')), 'auto');
  assert.equal(textEncoding(bytes([0, 1, 2, 3])), '');
});

test('PNG: boyut, bit derinliği, renk, saydamlık', async () => {
  const ihdr = bytes(be32(13), 'IHDR', be32(640), be32(400), 8, 6, 0, 0, 0, be32(0));
  const u = bytes([0x89], 'PNG\r\n\x1a\n', ihdr, be32(0), 'IEND', be32(0));
  const { i } = await run(u, 'r.png');
  assert.equal(i.image.width, 640);
  assert.equal(i.image.height, 400);
  assert.equal(i.image.bitDepth, 8);
  assert.ok(i.image.alpha);
});

test('WAV: kanal, örnekleme, süre', async () => {
  const rate = 8000, ch = 1, bits = 16, n = 16000; /* 1 sn */
  const fmt = bytes('fmt ', le32(16), le16(1), le16(ch), le32(rate), le32((rate * ch * bits) / 8), le16((ch * bits) / 8), le16(bits));
  const data = bytes('data', le32(n), new Uint8Array(n));
  const u = bytes('RIFF', le32(4 + fmt.length + data.length), 'WAVE', fmt, data);
  const { s, i } = await run(u, 'ses.wav');
  assert.equal(s.sub, 'wav');
  const t = i.tracks[0];
  assert.equal(t.sampleRate, rate);
  assert.equal(t.channels, 1);
  assert.equal(t.bits, 16);
  assert.ok(Math.abs(i.duration - 1) < 0.01, `süre ${i.duration}`);
});

test('FLAC: STREAMINFO (örnekleme, kanal, bit, süre)', async () => {
  /* 44100 Hz, 2 kanal, 16 bit, 88200 örnek = 2 sn */
  const sr = 44100, chm1 = 1, bpsm1 = 15, total = 88200;
  const si = new Uint8Array(34);
  si[10] = (sr >> 12) & 0xff; si[11] = (sr >> 4) & 0xff;
  si[12] = ((sr & 0xf) << 4) | (chm1 << 1) | (bpsm1 >> 4);
  si[13] = ((bpsm1 & 0xf) << 4) | 0; /* toplam örneğin üst 4 biti 0 */
  si.set(be32(total), 14);
  const u = bytes('fLaC', [0x80, 0, 0, 34], si, new Uint8Array(64));
  const { i } = await run(u, 'ses.flac');
  const t = i.tracks[0];
  assert.equal(t.sampleRate, 44100);
  assert.equal(t.channels, 2);
  assert.equal(t.bits, 16);
  assert.ok(Math.abs(i.duration - 2) < 0.01, `süre ${i.duration}`);
});

test('GGUF: mimari ve ad okunur', async () => {
  const str = (s) => { const b = new TextEncoder().encode(s); return bytes(le64(b.length), b); };
  const u = bytes('GGUF', le32(3), le64(0), le64(2), str('general.architecture'), le32(8), str('llama'), str('general.name'), le32(8), str('Deneme'));
  const { i } = await run(u, 'm.gguf');
  assert.equal(i.model.arch, 'llama');
  assert.equal(i.model.name, 'Deneme');
});

test('codecQuery: tarayıcı sorgusu codec ailesine göre', () => {
  assert.match(codecQuery({ type: 'video', codecs: 'vp09.00.10.08' }), /^video\/webm/);
  assert.match(codecQuery({ type: 'audio', codecs: 'mp4a.40.2' }), /^audio\/mp4; codecs="mp4a\.40\.2"$/);
  assert.equal(codecQuery({ type: 'audio' }), '');
});

test('önizleyici yardımcıları: CSV, altyazı, RTF, süre ve boyut', () => {
  const c = parseCsv('ad;not\n"Ali; Veli";"tırnak ""içi"""\n');
  assert.equal(c.delim, ';');
  assert.deepEqual(c.rows[1], ['Ali; Veli', 'tırnak "içi"']);
  assert.equal(parseCsv('a\tb\n1\t2\n').delim, '\t');
  assert.deepEqual(parseSubs('1\n00:00:01,000 --> 00:00:02,500\n<i>Selam</i>\n\n2\n00:00:03.000 --> 00:00:04.000\nİki\n'), [['00:00:01,000 --> 00:00:02,500', 'Selam'], ['00:00:03.000 --> 00:00:04.000', 'İki']]);
  const r = String.raw`{\rtf1\ansi\ansicpg1254{\fonttbl{\f0 Arial;}}{\colortbl;\red0\green0\blue0;}{\*\generator Deneme;}\f0 Merhaba \'fe\'f0\par d\u252?nya {\b kal\'fdn}\par}`;
  assert.equal(rtfText(r), 'Merhaba şğ\ndünya kalın');
  assert.equal(fmtT(2), '2 sn');
  assert.equal(fmtT(12.5), '12,5 sn');
  assert.equal(fmtT(75), '1:15');
  assert.equal(fmtT(3725), '1:02:05');
  assert.equal(fmtB(73443), '71,7 KB');
});
