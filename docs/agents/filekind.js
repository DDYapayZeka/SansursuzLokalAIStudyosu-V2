/* Dosya türü tanıyıcı (saf, DOM'suz; Node'da test edilir).
   Ajan "bu dosya ne?" sorusunu uzantıya değil dosyanın kendi baytlarına bakarak cevaplasın diye:
   - imza (magic bytes): PDF, ZIP ailesi (Word/Excel/PowerPoint/EPUB/APK/JAR), görsel, ses, video, program, arşiv, veritabanı, GGUF…
   - ZIP içindeki dosya adları listelenir (merkez dizin okunur; açmadan).
   - Görsel boyutu (PNG, JPEG, GIF, WebP) başlıktan okunur.
   - Metin dosyalarında içerik türü sezilir (JSON, CSV, HTML, XML, Markdown, kod).
   - Uzantı ile içerik uyuşmuyorsa söylenir ("adı .jpg ama içi PNG"). */

const ascii = (b, o, n) => { let s = ''; for (let i = o; i < o + n && i < b.length; i++) s += String.fromCharCode(b[i]); return s; };
const u16be = (b, o) => (b[o] << 8) | b[o + 1];
const u16le = (b, o) => b[o] | (b[o + 1] << 8);
const u32be = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const u32le = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + ((b[o + 3] << 24) >>> 0);
const has = (b, sig, o = 0) => sig.every((v, i) => b[o + i] === v);

export const fmtBytes = (n) => (n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bayt`);

/** ZIP merkez dizinindeki dosya adları (en fazla `max`). `tail` dosyanın son baytlarıdır (EOCD orada). */
export function zipEntries(tail, max = 400) {
  const b = tail; if (!b || b.length < 22) return null;
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6) { e = i; break; }
  if (e < 0) return null;
  const total = u16le(b, e + 10), size = u32le(b, e + 12);
  let p = e - size; if (p < 0) return { total, names: [], partial: true }; /* merkez dizin elimizdeki parçadan büyük */
  const names = [];
  for (let k = 0; k < total && p + 46 <= b.length && names.length < max; k++) {
    if (!(b[p] === 0x50 && b[p + 1] === 0x4b && b[p + 2] === 1 && b[p + 3] === 2)) break;
    const n = u16le(b, p + 28), x = u16le(b, p + 30), c = u16le(b, p + 32);
    names.push(new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)));
    p += 46 + n + x + c;
  }
  return { total, names, partial: names.length < total };
}

function imageSize(b, kind) {
  try {
    if (kind === 'png' && ascii(b, 12, 4) === 'IHDR') return { width: u32be(b, 16), height: u32be(b, 20) };
    if (kind === 'gif') return { width: u16le(b, 6), height: u16le(b, 8) };
    if (kind === 'webp') {
      const c = ascii(b, 12, 4);
      if (c === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
      if (c === 'VP8 ') return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
      if (c === 'VP8L') { const v = u32le(b, 21); return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
    }
    if (kind === 'jpeg') {
      let o = 2;
      while (o + 9 < b.length) {
        if (b[o] !== 0xff) { o++; continue; }
        const m = b[o + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { width: u16be(b, o + 7), height: u16be(b, o + 5) };
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { o += 2; continue; }
        o += 2 + u16be(b, o + 2);
      }
    }
  } catch {}
  return null;
}

/* imza tablosu: [tür, etiket, kategori, test] */
const SIGS = [
  ['pdf', 'PDF belgesi', 'doc', (b) => ascii(b, 0, 5) === '%PDF-'],
  ['png', 'PNG görseli', 'image', (b) => has(b, [0x89, 0x50, 0x4e, 0x47])],
  ['jpeg', 'JPEG fotoğrafı', 'image', (b) => has(b, [0xff, 0xd8, 0xff])],
  ['gif', 'GIF görseli', 'image', (b) => ascii(b, 0, 4) === 'GIF8'],
  ['webp', 'WebP görseli', 'image', (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP'],
  ['bmp', 'BMP görseli', 'image', (b) => ascii(b, 0, 2) === 'BM' && b.length > 26 && u32le(b, 2) > 26],
  ['psd', 'Photoshop belgesi (PSD)', 'image', (b) => ascii(b, 0, 4) === '8BPS'],
  ['ico', 'Simge (ICO)', 'image', (b) => has(b, [0, 0, 1, 0]) && b[4] > 0 && b[5] === 0],
  ['wav', 'WAV ses', 'audio', (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE'],
  ['avi', 'AVI video', 'video', (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'AVI '],
  ['mp3', 'MP3 ses', 'audio', (b) => ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0)],
  ['ogg', 'Ogg ses', 'audio', (b) => ascii(b, 0, 4) === 'OggS'],
  ['flac', 'FLAC ses', 'audio', (b) => ascii(b, 0, 4) === 'fLaC'],
  ['mkv', 'WebM / MKV video', 'video', (b) => has(b, [0x1a, 0x45, 0xdf, 0xa3])],
  ['ftyp', '', '', (b) => ascii(b, 4, 4) === 'ftyp'],
  ['exe', 'Windows programı (EXE/DLL)', 'program', (b) => ascii(b, 0, 2) === 'MZ'],
  ['elf', 'Linux programı (ELF)', 'program', (b) => has(b, [0x7f, 0x45, 0x4c, 0x46])],
  ['macho', 'macOS programı (Mach-O)', 'program', (b) => [[0xcf, 0xfa, 0xed, 0xfe], [0xce, 0xfa, 0xed, 0xfe], [0xca, 0xfe, 0xba, 0xbe]].some((s) => has(b, s))],
  ['wasm', 'WebAssembly modülü', 'program', (b) => has(b, [0, 0x61, 0x73, 0x6d])],
  ['zip', 'ZIP arşivi', 'archive', (b) => has(b, [0x50, 0x4b, 3, 4]) || has(b, [0x50, 0x4b, 5, 6])],
  ['gz', 'GZIP arşivi', 'archive', (b) => has(b, [0x1f, 0x8b])],
  ['7z', '7-Zip arşivi', 'archive', (b) => has(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])],
  ['rar', 'RAR arşivi', 'archive', (b) => ascii(b, 0, 4) === 'Rar!'],
  ['tar', 'TAR arşivi', 'archive', (b) => ascii(b, 257, 5) === 'ustar'],
  ['sqlite', 'SQLite veritabanı', 'data', (b) => ascii(b, 0, 15) === 'SQLite format 3'],
  ['ole', 'Eski Office belgesi (DOC/XLS/PPT)', 'doc', (b) => has(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
  ['rtf', 'RTF belgesi', 'doc', (b) => ascii(b, 0, 5) === '{\\rtf'],
  ['gguf', 'GGUF yapay zekâ modeli', 'model', (b) => ascii(b, 0, 4) === 'GGUF'],
  ['woff', 'Yazı tipi (WOFF)', 'font', (b) => ascii(b, 0, 4) === 'wOFF' || ascii(b, 0, 4) === 'wOF2'],
  ['ttf', 'Yazı tipi (TTF/OTF)', 'font', (b) => has(b, [0, 1, 0, 0, 0]) || ascii(b, 0, 4) === 'OTTO'],
];

/* ZIP ailesi: içindeki adlara göre */
function zipFamily(names) {
  const n = new Set(names); const any = (rx) => names.some((x) => rx.test(x));
  if (n.has('AndroidManifest.xml') && any(/^classes\d*\.dex$/)) return ['apk', 'Android uygulaması (APK)', 'program'];
  if (any(/^word\//)) return ['docx', 'Word belgesi (DOCX)', 'doc'];
  if (any(/^xl\//)) return ['xlsx', 'Excel tablosu (XLSX)', 'doc'];
  if (any(/^ppt\//)) return ['pptx', 'PowerPoint sunusu (PPTX)', 'doc'];
  if (n.has('mimetype') && any(/^OEBPS\/|\.opf$/)) return ['epub', 'EPUB e-kitap', 'doc'];
  if (n.has('mimetype') && n.has('content.xml')) return ['odf', 'OpenDocument belgesi (ODT/ODS/ODP)', 'doc'];
  if (n.has('META-INF/MANIFEST.MF')) return ['jar', 'Java arşivi (JAR)', 'program'];
  return null;
}

/* metin mi: UTF-8 olarak çözülüyor ve denetim karakteri az */
function textOf(b) {
  if (!b.length) return '';
  const s = b.length > 4096 ? b.subarray(0, 4096) : b;
  let bad = 0; for (const v of s) if (v === 0 || (v < 9) || (v > 13 && v < 32 && v !== 27)) bad++;
  if (bad / s.length > 0.02) return null;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(s.length < b.length ? s.subarray(0, s.length - 4) : s); }
  catch { try { return new TextDecoder('windows-1254').decode(s); } catch { return null; } }
}
function textKind(t, ext) {
  const s = t.trimStart();
  if (/^<svg[\s>]|^<\?xml[^>]*>\s*(?:<!--[\s\S]*?-->\s*)*<svg/i.test(s)) return ['svg', 'SVG vektör görseli', 'image'];
  if (/^<!doctype html|^<html[\s>]/i.test(s)) return ['html', 'HTML sayfası', 'text'];
  if (/^<\?xml/i.test(s)) return ['xml', 'XML verisi', 'data'];
  if (/^[[{]/.test(s)) { try { JSON.parse(t); return ['json', 'JSON verisi', 'data']; } catch { if (ext === 'json') return ['json', 'JSON verisi (bozuk ya da yarım)', 'data']; } }
  if (/^BEGIN:VCALENDAR/m.test(s)) return ['ics', 'Takvim dosyası (ICS)', 'data'];
  if (/^BEGIN:VCARD/m.test(s)) return ['vcf', 'Kişi kartı (VCF)', 'data'];
  if (/^\d+\r?\n\d{2}:\d{2}:\d{2},\d{3} --> /.test(s)) return ['srt', 'Altyazı (SRT)', 'text'];
  if (/^WEBVTT/.test(s)) return ['vtt', 'Altyazı (VTT)', 'text'];
  const lines = s.split(/\r?\n/).filter(Boolean).slice(0, 12);
  for (const sep of [',', ';', '\t']) {
    if (lines.length >= 2) { const c = lines.map((l) => l.split(sep).length); if (c[0] >= 2 && c.every((x) => x === c[0])) return ['csv', sep === '\t' ? 'Tablo (TSV)' : 'Tablo (CSV)', 'data']; }
  }
  if (/^#!.*\b(?:python|node|bash|sh)\b/.test(s) || /^(?:import |from \w+ import |def |class \w+[:(])/m.test(s)) return ['code', 'Kaynak kod', 'code'];
  if (/^(?:#{1,6} |[-*] |\d+\. )/m.test(s) && /\n/.test(s)) return ['md', 'Markdown metni', 'text'];
  return ['txt', 'Düz metin', 'text'];
}
const EXT_KIND = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', gif: 'gif', webp: 'webp', bmp: 'bmp', pdf: 'pdf', zip: 'zip', mp3: 'mp3', wav: 'wav', ogg: 'ogg', flac: 'flac', mkv: 'mkv', webm: 'mkv', mp4: 'ftyp', m4a: 'ftyp', mov: 'ftyp', heic: 'ftyp', exe: 'exe', dll: 'exe', apk: 'apk', docx: 'docx', xlsx: 'xlsx', pptx: 'pptx', epub: 'epub', jar: 'jar', gz: 'gz', '7z': '7z', rar: 'rar', tar: 'tar', db: 'sqlite', sqlite: 'sqlite', gguf: 'gguf', doc: 'ole', xls: 'ole', ppt: 'ole', psd: 'psd', svg: 'svg', json: 'json', csv: 'csv', html: 'html', htm: 'html', xml: 'xml' };

/** Dosyayı tanır. head: ilk ~64 KB, tail: son ~64 KB (ZIP listesi için; yoksa head kullanılır). */
export function identify({ name = '', type = '', size = 0, head, tail } = {}) {
  const b = head instanceof Uint8Array ? head : new Uint8Array(head || []);
  const ext = (String(name).match(/\.([a-z0-9]{1,6})$/i)?.[1] || '').toLowerCase();
  const out = { name, ext, size, sizeLabel: fmtBytes(size), kind: 'bin', label: 'Bilinmeyen ikili dosya', category: 'binary', details: [] };
  if (!b.length) { Object.assign(out, { kind: 'empty', label: 'Boş dosya', category: 'empty' }); return out; }
  const sig = SIGS.find(([, , , test]) => test(b));
  if (sig) {
    let [kind, label, category] = sig;
    if (kind === 'ftyp') {
      const brand = ascii(b, 8, 4);
      if (/^(heic|heix|hevc|mif1|msf1)/.test(brand)) [kind, label, category] = ['heic', 'HEIC fotoğrafı (iPhone)', 'image'];
      else if (/^avif/.test(brand)) [kind, label, category] = ['avif', 'AVIF görseli', 'image'];
      else if (/^M4A|^M4B/.test(brand)) [kind, label, category] = ['m4a', 'M4A ses', 'audio'];
      else if (/^qt/.test(brand)) [kind, label, category] = ['mov', 'MOV video (QuickTime)', 'video'];
      else if (/^3g/.test(brand)) [kind, label, category] = ['3gp', '3GP video', 'video'];
      else [kind, label, category] = ['mp4', 'MP4 video', 'video'];
    }
    Object.assign(out, { kind, label, category });
    if (kind === 'zip') {
      const z = zipEntries(tail instanceof Uint8Array ? tail : b);
      if (z) {
        out.entries = z.names; out.entryCount = z.total;
        const fam = zipFamily(z.names); if (fam) Object.assign(out, { kind: fam[0], label: fam[1], category: fam[2] });
        const top = z.names.filter((x) => !x.endsWith('/')).slice(0, 12);
        out.details.push(`${z.total} öğe${top.length ? `: ${top.join(', ')}${z.total > top.length ? '…' : ''}` : ''}`);
      }
    }
    const dim = category === 'image' ? imageSize(b, kind) : null;
    if (dim?.width) { out.width = dim.width; out.height = dim.height; out.details.push(`${dim.width}×${dim.height} piksel`); }
    if (kind === 'pdf') { out.details.push(`PDF ${ascii(b, 5, 3)}`); }
    if (kind === 'exe' || kind === 'apk' || kind === 'elf' || kind === 'macho') out.details.push('çalıştırılabilir: Class bunu çalıştırmaz, yalnız türünü söyler');
  } else {
    const t = textOf(b);
    if (t != null) {
      const [kind, label, category] = textKind(t, ext);
      Object.assign(out, { kind, label, category, text: true });
      const lines = t.split(/\r?\n/).length;
      out.details.push(`${lines}${b.length < size ? '+' : ''} satır`);
    }
  }
  /* uzantı ile içerik uyuşmazlığı */
  const want = EXT_KIND[ext];
  const same = (a, k) => a === k || (a === 'ftyp' && ['mp4', 'm4a', 'mov', 'heic', 'avif', '3gp'].includes(k)) || (a === 'zip' && ['docx', 'xlsx', 'pptx', 'epub', 'apk', 'jar', 'odf'].includes(k)) || (['docx', 'xlsx', 'pptx', 'apk', 'jar', 'epub'].includes(a) && k === 'zip');
  if (want && !same(want, out.kind) && !(want === 'csv' && out.kind === 'txt') && !(want === 'json' && out.kind === 'json')) {
    out.mismatch = true; out.details.push(`dikkat: adı .${ext} ama içi ${out.label}`);
  }
  return out;
}

/** Modelin okuyacağı kısa tanım satırı */
export function describeFile(info) {
  return `${info.name} — ${info.label}, ${info.sizeLabel}${info.details.length ? ` (${info.details.join('; ')})` : ''}`;
}

/** Tarayıcıda: File/Blob'un başını ve sonunu okuyup tanır */
export async function identifyFile(file, { chunk = 65536 } = {}) {
  const size = file.size || 0;
  const head = new Uint8Array(await file.slice(0, Math.min(size, chunk)).arrayBuffer());
  const tail = size > chunk ? new Uint8Array(await file.slice(Math.max(0, size - chunk)).arrayBuffer()) : head;
  return identify({ name: file.name || '', type: file.type || '', size, head, tail });
}
