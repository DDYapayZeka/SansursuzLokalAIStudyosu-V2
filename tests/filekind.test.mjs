import test from 'node:test';
import assert from 'node:assert/strict';
import { identify, zipEntries, describeFile } from '../docs/agents/filekind.js';

const bytes = (...parts) => new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
/* en küçük ZIP (STORE): verilen adlarla boş dosyalar */
function zip(names) {
  const enc = (s) => [...new TextEncoder().encode(s)];
  const le16 = (v) => [v & 255, (v >> 8) & 255], le32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  const local = [], central = []; let off = 0;
  for (const n of names) {
    const nm = enc(n);
    const lh = [0x50, 0x4b, 3, 4, ...le16(20), ...le16(0), ...le16(0), ...le16(0), ...le16(0), ...le32(0), ...le32(0), ...le32(0), ...le16(nm.length), ...le16(0), ...nm];
    central.push(0x50, 0x4b, 1, 2, ...le16(20), ...le16(20), ...le16(0), ...le16(0), ...le16(0), ...le16(0), ...le32(0), ...le32(0), ...le32(0), ...le16(nm.length), ...le16(0), ...le16(0), ...le16(0), ...le16(0), ...le32(0), ...le32(off), ...nm);
    local.push(...lh); off += lh.length;
  }
  const eocd = [0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le16(names.length), ...le16(names.length), ...le32(central.length), ...le32(off), 0, 0];
  return new Uint8Array([...local, ...central, ...eocd]);
}

test('imzadan tür: PDF, PNG boyutu, JPEG, EXE, GGUF, SQLite', () => {
  const png = bytes([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13], 'IHDR', [0, 0, 3, 0x20, 0, 0, 2, 0x58]);
  const p = identify({ name: 'a.png', size: 2048, head: png });
  assert.equal(p.kind, 'png'); assert.equal(p.width, 800); assert.equal(p.height, 600); assert.match(describeFile(p), /800×600/);
  assert.equal(identify({ name: 'x.pdf', size: 10, head: bytes('%PDF-1.7\n') }).kind, 'pdf');
  assert.equal(identify({ name: 'kur.exe', size: 10, head: bytes('MZ', [0x90, 0]) }).category, 'program');
  assert.equal(identify({ name: 'model.gguf', size: 10, head: bytes('GGUF', [3, 0, 0, 0]) }).label, 'GGUF yapay zekâ modeli');
  assert.equal(identify({ name: 'v.db', size: 10, head: bytes('SQLite format 3', [0]) }).kind, 'sqlite');
  const jpg = bytes([0xff, 0xd8, 0xff, 0xe0, 0, 16], 'JFIF', [0, 1, 1, 0, 0, 1, 0, 1, 0, 0], [0xff, 0xc0, 0, 17, 8, 0x01, 0xe0, 0x02, 0x80, 3]);
  const j = identify({ name: 'f.jpg', size: 100, head: jpg }); assert.equal(j.kind, 'jpeg'); assert.equal(j.width, 640); assert.equal(j.height, 480);
});

test('uzantı yalan söylerse söylenir; boş dosya', () => {
  const png = bytes([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
  const f = identify({ name: 'tatil.jpg', size: 9, head: png });
  assert.equal(f.kind, 'png'); assert.equal(f.mismatch, true); assert.match(describeFile(f), /adı \.jpg ama içi PNG/);
  assert.equal(identify({ name: 'bos.txt', size: 0, head: new Uint8Array() }).kind, 'empty');
});

test('ZIP içi listelenir; APK, Word, Excel ayırt edilir', () => {
  const z = zip(['notlar.txt', 'resimler/', 'resimler/a.png']);
  assert.deepEqual(zipEntries(z).names, ['notlar.txt', 'resimler/', 'resimler/a.png']);
  const zi = identify({ name: 'arsiv.zip', size: z.length, head: z });
  assert.equal(zi.kind, 'zip'); assert.match(describeFile(zi), /3 öğe: notlar\.txt, resimler\/a\.png/);
  assert.equal(identify({ name: 'oyun.apk', size: 1, head: zip(['AndroidManifest.xml', 'classes.dex', 'res/a.xml']) }).label, 'Android uygulaması (APK)');
  assert.equal(identify({ name: 'odev.docx', size: 1, head: zip(['[Content_Types].xml', 'word/document.xml']) }).kind, 'docx');
  assert.equal(identify({ name: 'tablo.xlsx', size: 1, head: zip(['xl/workbook.xml']) }).kind, 'xlsx');
  /* adı .zip ama içi Word: uyuşmazlık sayılmaz (Word zaten ZIP'tir) */
  assert.equal(identify({ name: 'x.zip', size: 1, head: zip(['word/document.xml']) }).mismatch, undefined);
});

test('metin dosyalarında içerik türü: JSON, CSV, HTML, SVG, kod, Markdown, düz metin', () => {
  const t = (name, s) => identify({ name, size: s.length, head: new TextEncoder().encode(s) });
  assert.equal(t('a.txt', '{"ad": "Ali", "yas": 3}').kind, 'json');
  assert.equal(t('a.txt', 'ad,yaş\nAli,3\nAyşe,5').kind, 'csv');
  assert.equal(t('a.txt', 'ad;yaş\nAli;3\nAyşe;5').kind, 'csv');
  assert.equal(t('a', '<!DOCTYPE html><html><body>x</body></html>').kind, 'html');
  assert.equal(t('a.xml', '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>').kind, 'svg');
  assert.equal(t('a', 'import os\ndef f():\n  pass\n').kind, 'code');
  assert.equal(t('a', '# Başlık\n\n- madde\n').kind, 'md');
  const p = t('not.txt', 'Bugün hava güzel.\nYarın yağmur var.');
  assert.equal(p.kind, 'txt'); assert.equal(p.text, true); assert.match(describeFile(p), /2 satır/);
  assert.equal(t('veri.json', '{"bozuk": ').label, 'JSON verisi (bozuk ya da yarım)');
});

test('sistem dosyaları ajana da söylenir: ISO, ELF, 3B model; MZ ile başlayan metin program sanılmaz', async () => {
  const { mediaLine } = await import('../docs/agents/filekind.js');
  const iso = new Uint8Array(0x9000); iso[0x8000] = 1; [...'CD001'].forEach((c, i) => { iso[0x8001 + i] = c.charCodeAt(0); }); [...'DEBIAN 12'].forEach((c, i) => { iso[0x8028 + i] = c.charCodeAt(0); });
  const r = identify({ name: 'debian.iso', size: iso.length, head: iso });
  assert.equal(r.kind, 'iso'); assert.equal(r.category, 'disk'); assert.match(describeFile(r), /ISO disk görüntüsü.*etiket: DEBIAN 12/);
  assert.equal(r.mismatch, undefined);
  const elf = bytes([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0xb7, 0], new Array(44).fill(0));
  const e = identify({ name: 'uygulama', size: elf.length, head: elf });
  assert.match(describeFile(e), /Linux programı \(ELF\).*ARM64.*çalıştırmaz/);
  const t = identify({ name: 'not.txt', size: 20, head: new TextEncoder().encode('MZ ile ilgili notlar\n') });
  assert.equal(t.kind, 'txt');
  const obj = identify({ name: 'kup.obj', size: 40, head: new TextEncoder().encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n') });
  assert.equal(obj.category, 'model3d'); assert.match(describeFile(obj), /3 köşe, 1 yüz/);
  /* uzantı .iso ama içi PNG: söylenir */
  assert.equal(identify({ name: 'x.iso', size: 9, head: bytes([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]) }).mismatch, true);
  assert.equal(mediaLine({ tracks: [{ type: 'video', codec: 'H.265 (HEVC)', width: 3840, height: 2160, fps: 29.97 }, { type: 'audio', codec: 'AAC', channels: 2, sampleRate: 48000 }], duration: 205, tags: {} }, 'video'),
    'kodek: H.265 (HEVC) 3840×2160 29.97 fps + AAC stereo 48 kHz, süre 3:25');
});
