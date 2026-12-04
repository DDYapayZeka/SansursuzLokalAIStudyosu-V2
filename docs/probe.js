/* Class: dosya türü ve medya codec çözümleyicisi (kütüphanesiz, yalnız okuma).
   Uzantıya güvenmez; dosyanın baytlarına (sihirli sayılar, kutu / öğe yapıları) bakar.
   MP4 / MOV / M4A / 3GP, WebM / MKV, AVI, WAV, Ogg (Opus / Vorbis / FLAC / Theora), FLAC, MP3, AAC (ADTS), MPEG-TS, FLV,
   PNG / JPEG / GIF / WebP / BMP / TIFF / HEIC / AVIF / PSD / ICO, GGUF ve safetensors başlıklarından
   codec, profil, çözünürlük, süre, kare hızı, bit hızı, kanal ve etiketleri çıkarır.
   "Tarayıcı oynatabilir mi" kararı burada verilmez: preview.js canPlayType beyanını ve gerçek oynatma sonucunu ayrı gösterir. */

import { sysSniff } from './sysfile.js';

/* ---------- bayt yardımcıları ---------- */
const asc = (u, a, n) => { let s = ''; for (let i = a; i < a + n && i < u.length; i++) s += String.fromCharCode(u[i]); return s; };
const has = (u, a, s) => asc(u, a, s.length) === s;
const u16 = (u, a, le) => (le ? u[a] | (u[a + 1] << 8) : (u[a] << 8) | u[a + 1]);
const u24 = (u, a, le) => (le ? u[a] | (u[a + 1] << 8) | (u[a + 2] << 16) : (u[a] << 16) | (u[a + 1] << 8) | u[a + 2]);
const u32 = (u, a, le) => (le ? (u[a] | (u[a + 1] << 8) | (u[a + 2] << 16) | (u[a + 3] << 24)) : ((u[a] << 24) | (u[a + 1] << 16) | (u[a + 2] << 8) | u[a + 3])) >>> 0;
const u64 = (u, a, le) => (le ? u32(u, a, true) + u32(u, a + 4, true) * 2 ** 32 : u32(u, a) * 2 ** 32 + u32(u, a + 4));
const hex = (n, w = 2) => n.toString(16).padStart(w, '0');
const utf8 = (u, a, b) => { try { return new TextDecoder('utf-8').decode(u.subarray(a, b)).replace(/\0+$/, ''); } catch { return asc(u, a, b - a); } };
const ext = (name) => (/\.([a-z0-9]{1,10})$/i.exec(String(name || ''))?.[1] || '').toLowerCase();

/* ---------- tür tanıma ---------- */
const HEIF = /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1|mif2)$/;
const RAW = /^(cr2|nef|nrw|arw|srf|sr2|dng|orf|rw2|pef|srw|raf|3fr|erf|kdc|mos|iiq)$/;
const OOXML = { docx: 'Word belgesi (DOCX)', xlsx: 'Excel tablosu (XLSX)', pptx: 'PowerPoint sunusu (PPTX)', dotx: 'Word şablonu', xltx: 'Excel şablonu', potx: 'PowerPoint şablonu' };
const ODF = { 'application/vnd.oasis.opendocument.text': ['odt', 'OpenDocument metin (ODT)'], 'application/vnd.oasis.opendocument.spreadsheet': ['ods', 'OpenDocument tablo (ODS)'], 'application/vnd.oasis.opendocument.presentation': ['odp', 'OpenDocument sunu (ODP)'], 'application/epub+zip': ['epub', 'E-kitap (EPUB)'] };
const TEXT_EXT = { md: ['md', 'text/markdown', 'Markdown'], markdown: ['md', 'text/markdown', 'Markdown'], csv: ['csv', 'text/csv', 'CSV tablo'], tsv: ['tsv', 'text/tab-separated-values', 'TSV tablo'], json: ['json', 'application/json', 'JSON'], geojson: ['json', 'application/geo+json', 'GeoJSON'], ipynb: ['json', 'application/x-ipynb+json', 'Jupyter defteri'], srt: ['srt', 'application/x-subrip', 'SRT altyazı'], vtt: ['vtt', 'text/vtt', 'WebVTT altyazı'], ass: ['sub', 'text/x-ssa', 'ASS altyazı'], ssa: ['sub', 'text/x-ssa', 'SSA altyazı'], html: ['html', 'text/html', 'HTML sayfası'], htm: ['html', 'text/html', 'HTML sayfası'], xml: ['xml', 'application/xml', 'XML'], svg: ['svg', 'image/svg+xml', 'SVG vektör görsel'], rtf: ['rtf', 'application/rtf', 'RTF belge'], ics: ['text', 'text/calendar', 'Takvim (iCalendar)'], vcf: ['text', 'text/vcard', 'Kartvizit (vCard)'], log: ['text', 'text/plain', 'Günlük (log)'], txt: ['text', 'text/plain', 'Düz metin'] };

/** İlk baytlara bakıp türü söyler. Dönen: { kind, sub, mime, fmt, ext, mismatch } */
export function sniff(u, name = '', mime = '', size = 0) {
  const e = ext(name);
  const R = (kind, m, fmt, sub = '') => ({ kind, sub, mime: m, fmt, ext: e });
  /* ISO, kurulum programı / SFX, ELF, Linux paketleri, disk görüntüleri, 3B / CAD: sysfile.js (ajanla aynı tanıyıcı) */
  let y = null; try { y = u.length ? sysSniff(u, { name, size: size || u.length }) : null; } catch { y = null; }
  const r = y ? { ...R(y.sub === 'gz' || y.category === 'archive' ? 'archive' : y.category === 'model3d' ? 'model3d' : 'binary', y.mime, y.label, y.sub), sys: y } : sniffRaw(u, e, mime, R);
  r.mismatch = mismatch(r, e);
  return r;
}
function sniffRaw(u, e, mime, R) {
  if (!u.length) return R('empty', mime || '', 'Boş dosya');
  if (has(u, 0, '%PDF-')) return R('pdf', 'application/pdf', `PDF ${asc(u, 5, 3).replace(/[^\d.]/g, '')}`);
  if (u[0] === 0x89 && has(u, 1, 'PNG\r\n')) return R('image', 'image/png', 'PNG');
  if (u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return R('image', 'image/jpeg', 'JPEG');
  if (has(u, 0, 'GIF87a') || has(u, 0, 'GIF89a')) return R('image', 'image/gif', 'GIF');
  if (has(u, 0, 'RIFF') || has(u, 0, 'RF64')) {
    const t = asc(u, 8, 4);
    if (t === 'WEBP') return R('image', 'image/webp', 'WebP');
    if (t === 'WAVE') return R('audio', 'audio/wav', has(u, 0, 'RF64') ? 'WAV (RF64)' : 'WAV', 'wav');
    if (t === 'AVI ') return R('video', 'video/x-msvideo', 'AVI', 'avi');
    if (t === 'RMID') return R('audio', 'audio/midi', 'MIDI');
    if (t === 'CDXA') return R('video', 'video/mpeg', 'Video CD (CDXA)');
  }
  if (has(u, 4, 'ftyp')) return ftyp(u, e, R);
  if (/^(moov|mdat|wide|free|skip|pnot)$/.test(asc(u, 4, 4)) && u32(u, 0) >= 8) return R('video', 'video/quicktime', 'QuickTime (MOV)', 'mp4');
  if (u[0] === 0x1a && u[1] === 0x45 && u[2] === 0xdf && u[3] === 0xa3) {
    const webm = asc(u, 0, 64).includes('webm');
    return R('video', webm ? 'video/webm' : 'video/x-matroska', webm ? 'WebM' : e === 'mka' ? 'Matroska ses (MKA)' : 'Matroska (MKV)', 'mkv');
  }
  if (has(u, 0, 'OggS')) {
    const p = 27 + u[26];
    if (has(u, p, 'OpusHead')) return R('audio', 'audio/ogg', 'Ogg (Opus)', 'ogg');
    if (u[p] === 1 && has(u, p + 1, 'vorbis')) return R('audio', 'audio/ogg', 'Ogg (Vorbis)', 'ogg');
    if (u[p] === 0x80 && has(u, p + 1, 'theora')) return R('video', 'video/ogg', 'Ogg (Theora)', 'ogg');
    if (u[p] === 0x7f && has(u, p + 1, 'FLAC')) return R('audio', 'audio/ogg', 'Ogg (FLAC)', 'ogg');
    if (has(u, p, 'Speex')) return R('audio', 'audio/ogg', 'Ogg (Speex)', 'ogg');
    return R('audio', 'audio/ogg', 'Ogg', 'ogg');
  }
  if (has(u, 0, 'fLaC')) return R('audio', 'audio/flac', 'FLAC', 'flac');
  if (has(u, 0, 'ID3')) return R('audio', 'audio/mpeg', 'MP3 (ID3 etiketli)', 'mp3');
  if (u[0] === 0xff && (u[1] & 0xf6) === 0xf0) return R('audio', 'audio/aac', 'AAC (ADTS)', 'adts');
  if (mpegHdr(u, 0)) { const L = 4 - ((u[1] >> 1) & 3); return R('audio', 'audio/mpeg', L === 3 ? 'MP3' : `MPEG ses (Layer ${'I'.repeat(L)})`, 'mp3'); }
  if (has(u, 0, '#!AMR')) return R('audio', 'audio/amr', has(u, 0, '#!AMR-WB') ? 'AMR-WB' : 'AMR-NB');
  if (has(u, 0, 'MThd')) return R('audio', 'audio/midi', 'MIDI');
  if (has(u, 0, 'FORM') && /^AIF[FC]$/.test(asc(u, 8, 4))) return R('audio', 'audio/aiff', asc(u, 8, 4) === 'AIFC' ? 'AIFF-C' : 'AIFF');
  if (has(u, 0, 'caff')) return R('audio', 'audio/x-caf', 'CAF (Apple ses)');
  if (has(u, 0, '.snd')) return R('audio', 'audio/basic', 'AU / SND');
  if (has(u, 0, 'wvpk')) return R('audio', 'audio/x-wavpack', 'WavPack');
  if (has(u, 0, 'MAC ')) return R('audio', 'audio/x-ape', 'Monkey’s Audio (APE)');
  if (has(u, 0, 'DSD ')) return R('audio', 'audio/x-dsf', 'DSD (DSF)');
  if (u32(u, 0) === 0x3026b275 && u32(u, 4) === 0x8e66cf11) return e === 'wma' ? R('audio', 'audio/x-ms-wma', 'WMA (ASF)') : R('video', 'video/x-ms-asf', e === 'wmv' ? 'WMV (ASF)' : 'ASF (WMV / WMA)');
  if (has(u, 0, 'FLV') && u[3] === 1) return R('video', 'video/x-flv', 'FLV (Flash video)', 'flv');
  /* TS: 188 baytta bir 0x47 ('G'); kısa dosyada yalnız uzantı .ts ise (G ile başlayan kısa metin / GGUF TS sanılmasın) */
  if (u[0] === 0x47 && !has(u, 0, 'GGUF') && (u.length >= 189 ? u[188] === 0x47 : /^(ts|mts|m2t|tsv|tsa)$/.test(e)) && (u.length < 377 || u[376] === 0x47)) return R('video', 'video/mp2t', 'MPEG-TS', 'ts');
  if (u[4] === 0x47 && u[196] === 0x47 && (u.length < 389 || u[388] === 0x47)) return R('video', 'video/mp2t', 'M2TS (Blu-ray / AVCHD)', 'm2ts');
  if (u32(u, 0) === 0x000001ba) return R('video', 'video/mpeg', 'MPEG-PS (MPG / VOB)');
  if (u32(u, 0) === 0x000001b3) return R('video', 'video/mpeg', 'MPEG-1/2 video akışı');
  if (has(u, 0, '.RMF')) return R('video', 'application/vnd.rn-realmedia', 'RealMedia');
  if (has(u, 0, 'BM') && (e === 'bmp' || e === 'dib' || [12, 40, 52, 56, 64, 108, 124].includes(u32(u, 14, true)))) return R('image', 'image/bmp', 'BMP');
  if (u32(u, 0) === 0x00000100 && (e === 'ico' || (u16(u, 4, true) > 0 && u16(u, 4, true) < 256 && u[9] === 0))) return R('image', 'image/x-icon', 'ICO (simge)');
  if (u32(u, 0) === 0x00000200 && e === 'cur') return R('image', 'image/x-icon', 'CUR (imleç)');
  if (has(u, 0, 'II*\0') || has(u, 0, 'MM\0*')) return RAW.test(e) ? R('image', `image/x-${e}`, `RAW kamera görüntüsü (${e.toUpperCase()}, TIFF tabanlı)`, 'raw') : R('image', 'image/tiff', 'TIFF', 'tiff');
  if (has(u, 0, 'IIU\0') || has(u, 0, 'IIRO') || has(u, 0, 'FUJIFILMCCD-RAW')) return R('image', `image/x-${e || 'raw'}`, 'RAW kamera görüntüsü', 'raw');
  if (has(u, 0, '8BPS')) return R('image', 'image/vnd.adobe.photoshop', 'Photoshop (PSD)', 'psd');
  if ((u[0] === 0xff && u[1] === 0x0a) || (u32(u, 0) === 12 && has(u, 4, 'JXL '))) return R('image', 'image/jxl', 'JPEG XL');
  if (u32(u, 0) === 12 && has(u, 4, 'jP  ')) return R('image', 'image/jp2', 'JPEG 2000');
  if (has(u, 0, 'qoif')) return R('image', 'image/qoi', 'QOI');
  if (has(u, 0, 'DDS ')) return R('image', 'image/vnd-ms.dds', 'DDS (doku)');
  if (has(u, 0, 'wOFF')) return R('font', 'font/woff', 'WOFF yazı tipi');
  if (has(u, 0, 'wOF2')) return R('font', 'font/woff2', 'WOFF2 yazı tipi');
  if (has(u, 0, 'OTTO')) return R('font', 'font/otf', 'OpenType (CFF) yazı tipi');
  if (has(u, 0, 'ttcf')) return R('font', 'font/collection', 'TrueType koleksiyonu (TTC)');
  if ((u32(u, 0) === 0x00010000 || has(u, 0, 'true')) && (/^(ttf|otf|ttc)$/.test(e) || (u16(u, 4) > 3 && u16(u, 4) < 64 && /^[A-Za-z/ 0-9]{4}$/.test(asc(u, 12, 4))))) return R('font', 'font/ttf', 'TrueType yazı tipi');
  if (has(u, 0, 'GGUF')) return R('model', 'application/x-gguf', `GGUF model (v${u32(u, 4, true)})`, 'gguf');
  if (u.length > 10 && u[8] === 0x7b && u[9] === 0x22 && u64(u, 0, true) > 2 && u64(u, 0, true) < 1e8) return R('model', 'application/x-safetensors', 'safetensors (model ağırlıkları)', 'safetensors');
  if (has(u, 0, 'PK\x03\x04') || has(u, 0, 'PK\x05\x06') || has(u, 0, 'PK\x07\x08')) return zipKind(u, e, R);
  if (has(u, 0, '7z\xbc\xaf\x27\x1c')) return R('archive', 'application/x-7z-compressed', '7-Zip arşivi', '7z');
  if (has(u, 0, 'Rar!\x1a\x07')) return R('archive', 'application/vnd.rar', u[6] === 1 ? 'RAR 5 arşivi' : 'RAR arşivi', 'rar');
  if (u[0] === 0x1f && u[1] === 0x8b) return R('archive', 'application/gzip', 'GZIP sıkıştırılmış', 'gz');
  if (has(u, 0, 'BZh')) return R('archive', 'application/x-bzip2', 'BZIP2 sıkıştırılmış', 'bz2');
  if (has(u, 0, '\xfd7zXZ\0')) return R('archive', 'application/x-xz', 'XZ sıkıştırılmış', 'xz');
  if (u32(u, 0) === 0x28b52ffd) return R('archive', 'application/zstd', 'Zstandard sıkıştırılmış', 'zst');
  if (u.length > 262 && has(u, 257, 'ustar')) return R('archive', 'application/x-tar', 'TAR arşivi', 'tar');
  if (has(u, 0, 'SQLite format 3\0')) return R('binary', 'application/vnd.sqlite3', 'SQLite veritabanı', 'sqlite');
  if (u32(u, 0) === 0xd0cf11e0 && u32(u, 4) === 0xa1b11ae1) return R('binary', 'application/x-ole-storage', { doc: 'Word 97-2003 (DOC)', xls: 'Excel 97-2003 (XLS)', ppt: 'PowerPoint 97-2003 (PPT)', msg: 'Outlook iletisi (MSG)', msi: 'Windows kurulum paketi (MSI)' }[e] || 'Eski Office / OLE2 dosyası', 'ole');
  if (has(u, 0, '{\\rtf')) return R('text', 'application/rtf', 'RTF belge', 'rtf');
  if (has(u, 0, '\x7fELF')) return R('binary', 'application/x-elf', 'ELF programı (Linux)', 'exe');
  if (has(u, 0, 'MZ') && (e === 'exe' || e === 'dll' || u32(u, 60, true) < 4096)) return R('binary', 'application/vnd.microsoft.portable-executable', 'Windows programı (EXE / DLL)', 'exe');
  if (u32(u, 0) === 0xcafebabe) return R('binary', 'application/java-vm', e === 'class' ? 'Java sınıf dosyası' : 'Java sınıfı / Mach-O evrensel program', 'exe');
  if (u32(u, 0) === 0xcffaedfe || u32(u, 0) === 0xcefaedfe) return R('binary', 'application/x-mach-binary', 'Mach-O programı (macOS)', 'exe');
  if (has(u, 0, '\0asm')) return R('binary', 'application/wasm', 'WebAssembly modülü', 'wasm');
  if (has(u, 0, 'dex\n')) return R('binary', 'application/x-dex', 'Android DEX', 'exe');
  if (has(u, 0, '-----BEGIN ')) return R('text', 'application/x-pem-file', 'PEM (sertifika / anahtar)', 'text');
  const enc = textEncoding(u);
  if (enc) return textKind(u, e, enc, R);
  return R('binary', mime || 'application/octet-stream', 'Bilinmeyen ikili dosya');
}
function ftyp(u, e, R) {
  const brands = [asc(u, 8, 4)]; const n = Math.min(u32(u, 0), 64); for (let p = 16; p + 4 <= n; p += 4) brands.push(asc(u, p, 4));
  const b = brands[0].trim(), all = brands.map((x) => x.trim());
  if (b === 'avif' || b === 'avis') return R('image', 'image/avif', b === 'avis' ? 'AVIF (hareketli)' : 'AVIF', 'heif');
  if (HEIF.test(b) || (b === 'mif1' && all.includes('heic'))) return R('image', b === 'hevc' || b === 'hevx' ? 'image/heic-sequence' : 'image/heic', 'HEIC / HEIF', 'heif');
  if (all.includes('avif')) return R('image', 'image/avif', 'AVIF', 'heif');
  if (b === 'crx') return R('image', 'image/x-canon-cr3', 'RAW kamera görüntüsü (Canon CR3)', 'raw');
  if (b === 'jp2' || b === 'jpx') return R('image', 'image/jp2', 'JPEG 2000');
  if (b === 'qt') return R('video', 'video/quicktime', 'QuickTime (MOV)', 'mp4');
  if (/^M4[ABP]$/.test(b) || b === 'F4A' || b === 'F4B') return R('audio', 'audio/mp4', b === 'M4B' ? 'M4B (sesli kitap)' : 'M4A (MPEG-4 ses)', 'mp4');
  if (/^3g/.test(b)) return R('video', b.startsWith('3g2') ? 'video/3gpp2' : 'video/3gpp', b.startsWith('3g2') ? '3G2' : '3GP', 'mp4');
  if (b === 'F4V' || b === 'f4v') return R('video', 'video/mp4', 'F4V', 'mp4');
  if (b === 'M4V' || b === 'M4VH' || b === 'M4VP') return R('video', 'video/mp4', 'M4V (MPEG-4 video)', 'mp4');
  return R('video', 'video/mp4', e === 'm4a' ? 'M4A (MPEG-4 ses)' : 'MP4 (ISO BMFF)', 'mp4');
}
function zipKind(u, e, R) {
  const nlen = u16(u, 26, true), xlen = u16(u, 28, true);
  if (nlen === 8 && has(u, 30, 'mimetype') && u16(u, 8, true) === 0) {
    const m = asc(u, 38 + xlen, u32(u, 18, true)).trim(); const o = ODF[m];
    if (o) return R('doc', m, o[1], o[0]);
    if (m) return R('zip', m, `ZIP tabanlı (${m})`, 'zip');
  }
  if (OOXML[e]) return R('doc', `application/vnd.openxmlformats-officedocument.${e}`, OOXML[e], e.replace(/x$/, '') + 'x');
  if (/^(jar|war|ear)$/.test(e)) return R('zip', 'application/java-archive', 'Java arşivi (JAR)', 'zip');
  if (/^(apk|aab|xapk)$/.test(e)) return R('zip', 'application/vnd.android.package-archive', 'Android uygulaması (APK)', 'zip');
  if (e === 'ipa') return R('zip', 'application/octet-stream', 'iOS uygulaması (IPA)', 'zip');
  if (e === 'xpi') return R('zip', 'application/x-xpinstall', 'Tarayıcı eklentisi (XPI)', 'zip');
  if (e === 'cbz') return R('zip', 'application/vnd.comicbook+zip', 'Çizgi roman (CBZ)', 'zip');
  if (e === 'kmz') return R('zip', 'application/vnd.google-earth.kmz', 'Google Earth (KMZ)', 'zip');
  return R('zip', 'application/zip', 'ZIP arşivi', 'zip');
}
/* metin mi? BOM varsa kodlamayı söyler; yoksa NUL / denetim karakteri oranına bakar */
export function textEncoding(u) {
  if (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf) return 'utf-8';
  if (u[0] === 0xff && u[1] === 0xfe) return 'utf-16le';
  if (u[0] === 0xfe && u[1] === 0xff) return 'utf-16be';
  const n = Math.min(u.length, 8192); let bad = 0;
  for (let i = 0; i < n; i++) { const c = u[i]; if (c === 0) return ''; if (c < 9 || (c > 13 && c < 32 && c !== 27)) bad++; }
  return bad / Math.max(1, n) < 0.01 ? 'auto' : '';
}
function textKind(u, e, enc, R) {
  const head = asc(u, u[0] === 0xef ? 3 : 0, 2048).replace(/^\s+/, '');
  const low = head.toLowerCase();
  const T = TEXT_EXT[e];
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!doctype svg[^>]*>\s*)?<svg[\s>]/i.test(head) || (e === 'svg' && low.includes('<svg'))) return { ...R('text', 'image/svg+xml', 'SVG vektör görsel', 'svg'), enc };
  if (/^<!doctype html|^<html[\s>]/i.test(head) || (T?.[0] === 'html')) return { ...R('text', 'text/html', 'HTML sayfası', 'html'), enc };
  if (/^WEBVTT/.test(head)) return { ...R('text', 'text/vtt', 'WebVTT altyazı', 'vtt'), enc };
  if (/^\d+\s*\r?\n\d\d:\d\d:\d\d[,.]\d{3}\s*-->/.test(head)) return { ...R('text', 'application/x-subrip', 'SRT altyazı', 'srt'), enc };
  if (/^BEGIN:VCALENDAR/i.test(head)) return { ...R('text', 'text/calendar', 'Takvim (iCalendar)', 'text'), enc };
  if (/^BEGIN:VCARD/i.test(head)) return { ...R('text', 'text/vcard', 'Kartvizit (vCard)', 'text'), enc };
  if (T) return { ...R('text', T[1], T[2], T[0]), enc };
  if (/^<\?xml/.test(head)) return { ...R('text', 'application/xml', 'XML', 'xml'), enc };
  if (/^[{[]/.test(head) && /^(json|jsonl|ndjson|map|webmanifest|har)?$/.test(e) && /^[{[]\s*["{[\]}\d-]/.test(head)) return { ...R('text', 'application/json', e === 'jsonl' || e === 'ndjson' ? 'JSON Lines' : 'JSON', e === 'jsonl' || e === 'ndjson' ? 'code' : 'json'), enc };
  return { ...R('text', 'text/plain', e ? `Metin (.${e})` : 'Düz metin', e ? 'code' : 'text'), enc };
}
/* uzantı ile gerçek içerik uyuşmuyor mu? (ör. .mp4 adlı WebM, .jpg adlı PNG) */
const EXT_OK = {
  'image/jpeg': /^(jpe?g|jfif|jpe|pjpeg)$/, 'image/png': /^(png|apng)$/, 'image/gif': /^gif$/, 'image/webp': /^webp$/, 'image/heic': /^(heic|heif|hif)$/, 'image/heic-sequence': /^(heics|heic|heif)$/, 'image/avif': /^(avif|avifs)$/, 'image/bmp': /^(bmp|dib)$/, 'image/tiff': /^tiff?$/,
  'video/mp4': /^(mp4|m4v|m4a|m4p|m4b|f4v|mov|3gp|mp4v|mpeg4|isma|ismv|dash|cmfv|cmfa|aac|m4s|heic|avif)$/, 'video/quicktime': /^(mov|qt|mp4|m4v)$/, 'audio/mp4': /^(m4a|m4b|m4p|mp4|aac|m4r)$/, 'video/3gpp': /^(3gp|3gpp|mp4)$/,
  'video/webm': /^(webm|weba|mkv|mka)$/, 'video/x-matroska': /^(mkv|mka|mk3d|mks|webm)$/, 'video/x-msvideo': /^(avi|divx)$/, 'audio/wav': /^(wav|wave|bwf)$/, 'audio/ogg': /^(ogg|oga|opus|spx|ogx)$/, 'video/ogg': /^(ogv|ogg)$/, 'audio/flac': /^(flac|fla)$/,
  'audio/mpeg': /^(mp3|mp2|mp1|mpga|mpa)$/, 'audio/aac': /^(aac|adts)$/, 'video/x-flv': /^flv$/, 'video/mp2t': /^(ts|mts|m2ts|m2t|tsv|tsa)$/, 'application/pdf': /^pdf$/, 'application/zip': /^zip$/,
};
function mismatch(r, e) {
  if (!e) return '';
  const ok = EXT_OK[r.mime];
  if (ok && !ok.test(e)) return `Uzantı .${e} ama içerik ${r.fmt}`;
  return '';
}

/* ================== medya çözümleme ================== */
/** read(offset, length) → Promise<Uint8Array>; size: dosya boyu; s: sniff() sonucu */
export async function probe(read, size, s) {
  const info = { tracks: [], tags: {}, notes: [], exif: null };
  try {
    const head = await read(0, Math.min(size, 1 << 20));
    switch (s.sub) {
      case 'mp4': await probeMp4(read, size, info); break;
      case 'mkv': probeMkv(await read(0, Math.min(size, 4 << 20)), info); break;
      case 'avi': probeAvi(head, info); break;
      case 'wav': probeWav(head, size, info); break;
      case 'ogg': probeOgg(head, await read(Math.max(0, size - 65536), Math.min(size, 65536)), info); break;
      case 'flac': await probeFlac(read, size, info); break;
      case 'mp3': await probeMp3(read, head, size, info); break;
      case 'adts': probeAdts(head, size, info); break;
      case 'ts': case 'm2ts': probeTs(head, s.sub === 'm2ts' ? 4 : 0, info); break;
      case 'flv': probeFlv(head, info); break;
      case 'gguf': await probeGguf(read, size, info); break;
      case 'safetensors': await probeSafetensors(read, size, info); break;
      default: if (s.kind === 'image') probeImage(head, s, info);
    }
  } catch (e) { info.notes.push(`Ayrıntılar tam okunamadı: ${e?.message || e}`); }
  const v = info.tracks.find((t) => t.type === 'video'), a = info.tracks.find((t) => t.type === 'audio');
  if (v) { info.width ||= v.width; info.height ||= v.height; info.fps ||= v.fps; }
  if (a) { info.sampleRate ||= a.sampleRate; info.channels ||= a.channels; }
  if (!info.duration) { const d = Math.max(0, ...info.tracks.map((t) => t.duration || 0)); if (d) info.duration = d; }
  if (info.duration && !info.bitrate && size) info.bitrate = (size * 8) / info.duration;
  if ((s.kind === 'video') && info.tracks.length && !v && a) info.audioOnly = true;
  return info;
}

/* ---------- ISO BMFF (MP4 / MOV / M4A / 3GP) ---------- */
function kids(u, a, b) {
  const out = []; let p = a;
  while (p + 8 <= b && out.length < 4000) {
    let sz = u32(u, p); const type = asc(u, p + 4, 4); let hl = 8;
    if (sz === 1) { sz = u64(u, p + 8); hl = 16; } else if (sz === 0) sz = b - p;
    if (sz < hl) break;
    out.push({ type, a: p + hl, b: Math.min(b, p + sz), start: p });
    p += sz;
  }
  return out;
}
const find = (u, bx, path) => { let cur = bx; for (const n of path) { cur = kids(u, cur.a, cur.b).find((k) => k.type === n); if (!cur) return null; } return cur; };
async function probeMp4(read, size, info) {
  let p = 0, n = 0, moov = null, mdatAt = -1, frag = false;
  while (p + 8 <= size && n++ < 2000) {
    const h = await read(p, 16); let sz = u32(h, 0); const type = asc(h, 4, 4); let hl = 8;
    if (sz === 1) { sz = u64(h, 8); hl = 16; } else if (sz === 0) sz = size - p;
    if (sz < hl) break;
    if (type === 'moov' && !moov) { if (sz > 200 << 20) { info.notes.push('moov kutusu çok büyük; ayrıntılar okunmadı.'); break; } moov = { at: p, u: await read(p, sz), hl }; }
    if (type === 'mdat' && mdatAt < 0) mdatAt = p;
    if (type === 'moof') frag = true;
    p += sz;
    if (moov && (frag || mdatAt >= 0)) break;
  }
  if (!moov) { info.notes.push('moov kutusu bulunamadı: dosya yarım inmiş ya da bozuk olabilir.'); return; }
  if (mdatAt >= 0 && moov.at > mdatAt) info.notes.push('Dizin (moov) dosyanın sonunda: web’de beklemeden oynatmak için “faststart” önerilir.');
  if (frag) info.notes.push('Parçalı MP4 (fMP4 / DASH).');
  const u = moov.u;
  for (const bx of kids(u, moov.hl, u.length)) {
    if (bx.type === 'mvhd') { const v = u[bx.a]; const ts = u32(u, bx.a + (v ? 20 : 12)); const du = v ? u64(u, bx.a + 24) : u32(u, bx.a + 16); if (ts && du && du !== 0xffffffff) info.duration = du / ts; }
    else if (bx.type === 'trak') { const t = mp4Trak(u, bx); if (t) info.tracks.push(t); }
    else if (bx.type === 'udta') mp4Udta(u, bx, info);
    else if (bx.type === 'meta') mp4Meta(u, bx, info);
  }
}
const LANG = (lg) => { const s = String.fromCharCode(((lg >> 10) & 31) + 0x60, ((lg >> 5) & 31) + 0x60, (lg & 31) + 0x60); return /^[a-z]{3}$/.test(s) && s !== 'und' ? s : ''; };
function mp4Trak(u, tb) {
  const t = {};
  const tkhd = find(u, tb, ['tkhd']); if (tkhd) { const v = u[tkhd.a]; const o = tkhd.a + (v ? 88 : 76); t.dispW = Math.round(u32(u, o) / 65536); t.dispH = Math.round(u32(u, o + 4) / 65536); }
  const mdia = find(u, tb, ['mdia']); if (!mdia) return null;
  let ts = 0; const mdhd = find(u, mdia, ['mdhd']);
  if (mdhd) { const v = u[mdhd.a]; ts = u32(u, mdhd.a + (v ? 20 : 12)); const du = v ? u64(u, mdhd.a + 24) : u32(u, mdhd.a + 16); if (ts && du && du !== 0xffffffff) t.duration = du / ts; t.lang = LANG(u16(u, mdhd.a + (v ? 32 : 20))); }
  const hdlr = find(u, mdia, ['hdlr']); const h = hdlr ? asc(u, hdlr.a + 8, 4) : '';
  t.type = h === 'vide' ? 'video' : h === 'soun' ? 'audio' : /^(text|sbtl|subt|clcp)$/.test(h) ? 'text' : h === 'tmcd' ? 'timecode' : h === 'meta' ? 'meta' : 'other';
  const stbl = find(u, mdia, ['minf', 'stbl']);
  if (stbl) {
    const stsd = find(u, stbl, ['stsd']); if (stsd) sampleEntry(u, stsd.a + 8, stsd.b, t);
    const stsz = find(u, stbl, ['stsz']);
    if (stsz) { const ss = u32(u, stsz.a + 4), n = u32(u, stsz.a + 8); let bytes = ss * n; if (!ss) for (let i = 0; i < n && stsz.a + 16 + i * 4 <= stsz.b; i++) bytes += u32(u, stsz.a + 12 + i * 4); if (t.duration && bytes) t.bitrate = (bytes * 8) / t.duration; t.samples = n; }
    const stts = find(u, stbl, ['stts']);
    if (stts && t.type === 'video' && ts) { const n = u32(u, stts.a + 4); let c = 0, d = 0; for (let i = 0; i < Math.min(n, 20000) && stts.a + 16 + i * 8 <= stts.b; i++) { const k = u32(u, stts.a + 8 + i * 8); c += k; d += k * u32(u, stts.a + 12 + i * 8); } if (c && d) { t.fps = (c * ts) / d; t.frames = c; t.vfr = n > 2; } }
  }
  if (t.type === 'video' && !t.width) { t.width = t.dispW; t.height = t.dispH; }
  return t;
}
const VCODEC = { avc1: 'H.264 (AVC)', avc3: 'H.264 (AVC)', hvc1: 'H.265 (HEVC)', hev1: 'H.265 (HEVC)', dvh1: 'Dolby Vision (HEVC)', dvhe: 'Dolby Vision (HEVC)', dva1: 'Dolby Vision (AVC)', dvav: 'Dolby Vision (AVC)', dav1: 'Dolby Vision (AV1)', av01: 'AV1', vp08: 'VP8', vp09: 'VP9', vvc1: 'H.266 (VVC)', vvi1: 'H.266 (VVC)', mp4v: 'MPEG-4 Part 2', s263: 'H.263', h263: 'H.263', jpeg: 'Motion JPEG', mjpa: 'Motion JPEG', mjpb: 'Motion JPEG', apch: 'Apple ProRes 422 HQ', apcn: 'Apple ProRes 422', apcs: 'Apple ProRes 422 LT', apco: 'Apple ProRes 422 Proxy', ap4h: 'Apple ProRes 4444', ap4x: 'Apple ProRes 4444 XQ', 'dvc ': 'DV', dvcp: 'DV (PAL)', dvpp: 'DVCPRO', mx5p: 'MPEG-2 (IMX)', m2v1: 'MPEG-2', mp2v: 'MPEG-2', 'raw ': 'Sıkıştırmasız', 'png ': 'PNG kareleri', 'rle ': 'QuickTime Animation', cvid: 'Cinepak', SVQ3: 'Sorenson Video 3', AVdn: 'Avid DNxHD', AVdh: 'Avid DNxHR', drac: 'Dirac', encv: 'Şifreli video (DRM)' };
const ACODEC = { mp4a: 'AAC', '.mp3': 'MP3', 'ac-3': 'Dolby Digital (AC-3)', 'ec-3': 'Dolby Digital Plus (E-AC-3)', 'ac-4': 'Dolby AC-4', Opus: 'Opus', fLaC: 'FLAC', alac: 'Apple Lossless (ALAC)', samr: 'AMR-NB', sawb: 'AMR-WB', lpcm: 'PCM', sowt: 'PCM (16 bit)', twos: 'PCM (16 bit)', in24: 'PCM (24 bit)', in32: 'PCM (32 bit)', fl32: 'PCM (32 bit kayan nokta)', fl64: 'PCM (64 bit kayan nokta)', ulaw: 'μ-law', alaw: 'A-law', ima4: 'IMA ADPCM', mha1: 'MPEG-H 3D Audio', mhm1: 'MPEG-H 3D Audio', dtsc: 'DTS', dtsh: 'DTS-HD', dtsl: 'DTS-HD Master Audio', dtse: 'DTS Express', mlpa: 'Dolby TrueHD', 'raw ': 'PCM (8 bit)', NONE: 'PCM', spex: 'Speex', enca: 'Şifreli ses (DRM)' };
const SCODEC = { tx3g: '3GPP Timed Text', wvtt: 'WebVTT', stpp: 'TTML', c608: 'CEA-608 altyazı', c708: 'CEA-708 altyazı', 'text': 'QuickTime metin', mp4s: 'MPEG-4 altyazı' };
function sampleEntry(u, a, b, t) {
  if (a + 16 > b) return;
  let fourcc = asc(u, a + 4, 4); const end = Math.min(b, a + u32(u, a)); const p = a + 8;
  if (t.type === 'video') {
    t.width = u16(u, p + 24); t.height = u16(u, p + 26);
    entryKids(u, p + 78, end, t, fourcc);
  } else if (t.type === 'audio') {
    const ver = u16(u, p + 8);
    t.channels = u16(u, p + 16); t.bits = u16(u, p + 18); t.sampleRate = u32(u, p + 24) >>> 16;
    if (ver === 2) { t.sampleRate = Math.round(new DataView(u.buffer, u.byteOffset).getFloat64(p + 32)); t.channels = u32(u, p + 40); t.bits = u32(u, p + 48); }
    entryKids(u, p + 28 + (ver === 1 ? 16 : ver === 2 ? 36 : 0), end, t, fourcc);
  }
  if (t.orig) { t.drm = true; fourcc = t.orig; }
  t.fourcc = fourcc;
  if (t.type === 'video') t.codec = t.codec || VCODEC[fourcc] || `Bilinmeyen (${fourcc.trim()})`;
  else if (t.type === 'audio') t.codec = t.codec || ACODEC[fourcc] || `Bilinmeyen (${fourcc.trim()})`;
  else t.codec = SCODEC[fourcc] || fourcc.trim();
  if (!t.codecs) t.codecs = { vp08: 'vp8', Opus: 'opus', fLaC: 'flac', 'ac-3': 'ac-3', 'ec-3': 'ec-3', alac: 'alac', '.mp3': 'mp3', mp4v: 'mp4v.20.9' }[fourcc] || '';
}
function entryKids(u, a, b, t, fourcc) {
  for (const k of kids(u, a, b)) {
    const c = u.subarray(k.a, k.b);
    if (k.type === 'avcC') avcC(c, t, fourcc === 'avc3' ? 'avc3' : 'avc1');
    else if (k.type === 'hvcC') hvcC(c, t, fourcc === 'hev1' || fourcc === 'dvhe' ? 'hev1' : 'hvc1');
    else if (k.type === 'av1C') av1C(c, t);
    else if (k.type === 'vpcC') vpcC(c, t, fourcc);
    else if (k.type === 'colr' && /^ncl[xc]$/.test(asc(c, 0, 4))) colour(t, u16(c, 4), u16(c, 6), u16(c, 8));
    else if (k.type === 'pasp') { const h = u32(c, 0), v = u32(c, 4); if (h && v && h !== v) t.par = `${h}:${v}`; }
    else if (k.type === 'dvcC' || k.type === 'dvvC' || k.type === 'dvwC') { t.dolbyVision = `Dolby Vision profil ${c[2] >> 1}`; }
    else if (k.type === 'esds') esds(c, t);
    else if (k.type === 'dOps') { t.channels = c[1] || t.channels; t.inputRate = u32(c, 4); t.codec = 'Opus'; t.codecs = 'opus'; }
    else if (k.type === 'dfLa') { t.codec = 'FLAC'; t.codecs = 'flac'; }
    else if (k.type === 'wave') entryKids(u, k.a, k.b, t, fourcc);
    else if (k.type === 'sinf') { const f = find(u, k, ['frma']); if (f) t.orig = asc(u, f.a, 4); const sch = find(u, k, ['schm']); if (sch) t.scheme = asc(u, sch.a + 4, 4); }
    else if (k.type === 'btrt') { const avg = u32(c, 8); if (avg) t.declaredBitrate = avg; }
  }
}
const AVC_P = { 66: 'Baseline', 77: 'Main', 88: 'Extended', 100: 'High', 110: 'High 10', 122: 'High 4:2:2', 244: 'High 4:4:4', 44: 'CAVLC 4:4:4' };
function avcC(c, t, fc) {
  if (c.length < 4) return;
  t.codecs = `${fc}.${hex(c[1])}${hex(c[2])}${hex(c[3])}`.toLowerCase();
  t.profile = AVC_P[c[1]] || `profil ${c[1]}`; if (c[1] === 66 && c[2] & 0x40) t.profile = 'Constrained Baseline';
  t.level = (c[3] / 10).toFixed(1).replace(/\.0$/, '');
  if (/^High 10/.test(t.profile)) t.bitDepth = 10;
}
const HEVC_P = { 1: 'Main', 2: 'Main 10', 3: 'Main Still Picture', 4: 'Range Extensions', 5: 'High Throughput', 9: 'Screen Content' };
function hvcC(c, t, fc) {
  if (c.length < 23) return;
  const space = c[1] >> 6, tier = (c[1] >> 5) & 1, prof = c[1] & 31, lvl = c[12];
  let cf = u32(c, 2), rev = 0; for (let i = 0; i < 32; i++) { rev = (rev << 1) | (cf & 1); cf >>>= 1; } rev >>>= 0;
  const cons = [...c.subarray(6, 12)]; while (cons.length && !cons[cons.length - 1]) cons.pop();
  t.codecs = `${fc}.${['', 'A', 'B', 'C'][space]}${prof}.${rev.toString(16).toUpperCase()}.${tier ? 'H' : 'L'}${lvl}${cons.length ? '.' + cons.map((x) => x.toString(16).toUpperCase()).join('.') : ''}`;
  t.profile = HEVC_P[prof] || `profil ${prof}`; t.level = (lvl / 30).toFixed(1).replace(/\.0$/, ''); if (tier) t.level += ' (High tier)';
  t.bitDepth = (c[17] & 7) + 8; t.chroma = ['4:0:0', '4:2:0', '4:2:2', '4:4:4'][c[16] & 3];
}
function av1C(c, t) {
  if (c.length < 4) return;
  const prof = c[1] >> 5, lvl = c[1] & 31, tier = c[2] >> 7, hbd = (c[2] >> 6) & 1, twelve = (c[2] >> 5) & 1, mono = (c[2] >> 4) & 1, sx = (c[2] >> 3) & 1, sy = (c[2] >> 2) & 1;
  const bd = hbd ? (twelve ? 12 : 10) : 8;
  t.codecs = `av01.${prof}.${String(lvl).padStart(2, '0')}${tier ? 'H' : 'M'}.${String(bd).padStart(2, '0')}`;
  t.profile = ['Main', 'High', 'Professional'][prof] || `profil ${prof}`; t.level = `${2 + (lvl >> 2)}.${lvl & 3}`; t.bitDepth = bd;
  t.chroma = mono ? '4:0:0' : sx && sy ? '4:2:0' : sx ? '4:2:2' : '4:4:4';
}
function vpcC(c, t, fc) {
  if (c.length < 10) return;
  const prof = c[4], lvl = c[5], bd = c[6] >> 4;
  t.codecs = fc === 'vp08' ? 'vp8' : `vp09.${String(prof).padStart(2, '0')}.${String(lvl).padStart(2, '0')}.${String(bd).padStart(2, '0')}`;
  t.profile = `profil ${prof}`; t.level = (lvl / 10).toFixed(1).replace(/\.0$/, ''); t.bitDepth = bd;
  t.chroma = ['4:2:0', '4:2:0', '4:2:2', '4:4:4'][(c[6] >> 1) & 7] || '';
  colour(t, c[7], c[8], c[9]);
}
function colour(t, prim, trc, mat) {
  if (prim === 9) t.gamut = 'BT.2020'; else if (prim === 1) t.gamut = 'BT.709'; else if (prim === 12) t.gamut = 'Display P3';
  if (trc === 16) t.hdr = 'HDR10 (PQ)'; else if (trc === 18) t.hdr = 'HLG';
  void mat;
}
const AOT = { 1: 'AAC Main', 2: 'AAC LC', 3: 'AAC SSR', 4: 'AAC LTP', 5: 'HE-AAC (SBR)', 29: 'HE-AAC v2 (PS)', 23: 'AAC LD', 39: 'AAC ELD', 42: 'xHE-AAC (USAC)' };
const AAC_SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
function esds(c, t) {
  let p = 4; const len = () => { let n = 0; for (let i = 0; i < 4; i++) { const b = c[p++]; n = (n << 7) | (b & 0x7f); if (!(b & 0x80)) break; } return n; };
  if (c[p++] !== 3) return; len(); p += 2; const fl = c[p++]; if (fl & 0x80) p += 2; if (fl & 0x40) p += 1 + c[p]; if (fl & 0x20) p += 2;
  if (c[p++] !== 4) return; len(); const oti = c[p]; const avg = u32(c, p + 9); if (avg) t.declaredBitrate = avg; p += 13;
  if (oti === 0x40 || (oti >= 0x66 && oti <= 0x68)) {
    t.codec = 'AAC';
    if (c[p++] === 5) { len(); let aot = c[p] >> 3; const sri = ((c[p] & 7) << 1) | (c[p + 1] >> 7); if (aot === 31) aot = 32 + (((c[p] & 7) << 3) | (c[p + 1] >> 5)); t.codec = AOT[aot] || `AAC (tür ${aot})`; t.codecs = `mp4a.40.${aot}`; if (!t.sampleRate && AAC_SR[sri]) t.sampleRate = AAC_SR[sri]; }
    else t.codecs = 'mp4a.40.2';
  } else if (oti === 0x69 || oti === 0x6b) { t.codec = 'MP3'; t.codecs = `mp4a.${hex(oti).toUpperCase()}`; }
  else if (oti === 0xa5) { t.codec = 'Dolby Digital (AC-3)'; t.codecs = 'ac-3'; }
  else if (oti === 0xa6) { t.codec = 'Dolby Digital Plus (E-AC-3)'; t.codecs = 'ec-3'; }
  else if (oti === 0xdd) { t.codec = 'Vorbis'; t.codecs = 'vorbis'; }
  else if (oti === 0x20) { t.codec = 'MPEG-4 Part 2'; t.codecs = 'mp4v.20.9'; }
  else if (oti === 0x21) t.codec = 'H.264 (AVC)';
  else if (oti === 0x6a || oti === 0x60 || oti === 0x61) t.codec = 'MPEG-1/2 video';
}
/* etiketler: QuickTime ©xxx, iTunes ilst, Apple mdta anahtarları (konum, cihaz) */
const ITAG = { '©nam': 'title', '©ART': 'artist', 'aART': 'albumArtist', '©alb': 'album', '©day': 'date', '©gen': 'genre', '©too': 'encoder', '©cmt': 'comment', '©wrt': 'composer', '©mak': 'make', '©mod': 'model', '©swr': 'software', 'desc': 'description', 'cprt': 'copyright' };
function mp4Udta(u, ub, info) {
  for (const k of kids(u, ub.a, ub.b)) {
    if (k.type === 'meta') mp4Meta(u, k, info);
    else if (k.type === '©xyz') info.tags.location = qtStr(u, k) || 'var';
    else if (ITAG[k.type]) { const v = qtStr(u, k); if (v) info.tags[ITAG[k.type]] = v; }
  }
}
const qtStr = (u, k) => { const n = u16(u, k.a); return n && k.a + 4 + n <= k.b ? utf8(u, k.a + 4, k.a + 4 + n) : ''; };
function mp4Meta(u, mb, info) {
  const off = asc(u, mb.a + 4, 4) === 'hdlr' ? 0 : 4; const list = kids(u, mb.a + off, mb.b);
  const keys = []; const kb = list.find((k) => k.type === 'keys');
  if (kb) { let p = kb.a + 8; const n = u32(u, kb.a + 4); for (let i = 0; i < n && p + 8 <= kb.b; i++) { const sz = u32(u, p); keys.push(asc(u, p + 8, sz - 8)); p += sz; } }
  const ilst = list.find((k) => k.type === 'ilst'); if (!ilst) return;
  for (const it of kids(u, ilst.a, ilst.b)) {
    const d = kids(u, it.a, it.b).find((k) => k.type === 'data'); if (!d) continue;
    const typ = u32(u, d.a) & 0xffffff, va = d.a + 8, vb = d.b;
    const name = keys.length && u32(u, it.start + 4) <= keys.length ? keys[u32(u, it.start + 4) - 1] : it.type;
    if (name === 'covr') { info.cover = { mime: typ === 14 ? 'image/png' : 'image/jpeg', data: u.slice(va, vb) }; continue; }
    if (typ !== 1) continue; const v = utf8(u, va, vb); if (!v) continue;
    if (/location/i.test(name)) info.tags.location = v;
    else if (/\.make$/.test(name)) info.tags.make = v; else if (/\.model$/.test(name)) info.tags.model = v;
    else if (/creationdate$/i.test(name)) info.tags.date = v; else if (/\.software$/.test(name)) info.tags.software = v;
    else if (ITAG[name]) info.tags[ITAG[name]] = v;
  }
}

/* ---------- Matroska / WebM (EBML) ---------- */
function vsize(u, p) {
  const b = u[p]; if (b === undefined) return null; let len = 1, m = 0x80; while (len <= 8 && !(b & m)) { len++; m >>= 1; } if (len > 8) return null;
  let v = b & (m - 1), ones = v === m - 1; for (let i = 1; i < len; i++) { v = v * 256 + u[p + i]; if (u[p + i] !== 0xff) ones = false; }
  return { v: ones ? -1 : v, len };
}
function vid(u, p) { const b = u[p]; let len = 1, m = 0x80; while (len <= 4 && !(b & m)) { len++; m >>= 1; } if (len > 4) return null; let v = 0; for (let i = 0; i < len; i++) v = v * 256 + u[p + i]; return { v, len }; }
function els(u, a, b) {
  const out = []; let p = a;
  while (p < b && out.length < 5000) {
    const i = vid(u, p); if (!i) break; const s = vsize(u, p + i.len); if (!s) break;
    const d = p + i.len + s.len; const e = s.v < 0 ? b : Math.min(b, d + s.v);
    out.push({ id: i.v, a: d, b: e }); if (s.v < 0) break; p = d + s.v;
  }
  return out;
}
const euint = (u, x) => { let v = 0; for (let i = x.a; i < x.b; i++) v = v * 256 + u[i]; return v; };
const efloat = (u, x) => { const dv = new DataView(u.buffer, u.byteOffset); return x.b - x.a === 4 ? dv.getFloat32(x.a) : x.b - x.a === 8 ? dv.getFloat64(x.a) : 0; };
const MKV = { V_VP8: ['VP8', 'vp8'], V_VP9: ['VP9', 'vp9'], V_AV1: ['AV1'], 'V_MPEG4/ISO/AVC': ['H.264 (AVC)'], 'V_MPEGH/ISO/HEVC': ['H.265 (HEVC)'], 'V_MPEGI/ISO/VVC': ['H.266 (VVC)'], 'V_MPEG4/ISO/ASP': ['MPEG-4 Part 2 (Xvid / DivX)'], 'V_MPEG4/ISO/SP': ['MPEG-4 Part 2'], 'V_MPEG4/MS/V3': ['MS MPEG-4 v3'], V_MPEG1: ['MPEG-1'], V_MPEG2: ['MPEG-2'], V_THEORA: ['Theora', 'theora'], 'V_MS/VFW/FOURCC': ['VFW (AVI uyumlu)'], V_PRORES: ['Apple ProRes'], V_FFV1: ['FFV1 (kayıpsız)'], V_MJPEG: ['Motion JPEG'], 'V_REAL/RV40': ['RealVideo 4'], A_OPUS: ['Opus', 'opus'], A_VORBIS: ['Vorbis', 'vorbis'], 'A_MPEG/L3': ['MP3', 'mp3'], 'A_MPEG/L2': ['MP2'], A_FLAC: ['FLAC', 'flac'], A_AC3: ['Dolby Digital (AC-3)', 'ac-3'], A_EAC3: ['Dolby Digital Plus (E-AC-3)', 'ec-3'], A_DTS: ['DTS'], 'A_DTS/LOSSLESS': ['DTS-HD Master Audio'], A_TRUEHD: ['Dolby TrueHD'], 'A_PCM/INT/LIT': ['PCM'], 'A_PCM/INT/BIG': ['PCM (big-endian)'], 'A_PCM/FLOAT/IEEE': ['PCM (kayan nokta)'], A_ALAC: ['Apple Lossless (ALAC)', 'alac'], 'A_MS/ACM': ['ACM (AVI uyumlu)'], A_TTA1: ['TTA'], A_WAVPACK4: ['WavPack'], 'S_TEXT/UTF8': ['SRT altyazı'], 'S_TEXT/ASS': ['ASS altyazı'], 'S_TEXT/SSA': ['SSA altyazı'], 'S_TEXT/WEBVTT': ['WebVTT altyazı'], S_TEXT_WEBVTT: ['WebVTT altyazı'], 'S_HDMV/PGS': ['PGS (Blu-ray görüntü altyazı)'], S_VOBSUB: ['VobSub (DVD altyazı)'], S_DVBSUB: ['DVB altyazı'] };
function probeMkv(u, info) {
  const top = els(u, 0, u.length);
  const hd = top.find((x) => x.id === 0x1a45dfa3); if (hd) { const dt = els(u, hd.a, hd.b).find((x) => x.id === 0x4282); if (dt) info.docType = asc(u, dt.a, dt.b - dt.a); }
  const seg = top.find((x) => x.id === 0x18538067); if (!seg) { info.notes.push('Matroska segmenti bulunamadı.'); return; }
  let scale = 1e6, dur = 0, gotTracks = false;
  for (const x of els(u, seg.a, seg.b)) {
    if (x.id === 0x1f43b675) break; /* Cluster: veri başladı */
    if (x.id === 0x1549a966) for (const y of els(u, x.a, x.b)) {
      if (y.id === 0x2ad7b1) scale = euint(u, y) || 1e6; else if (y.id === 0x4489) dur = efloat(u, y);
      else if (y.id === 0x7ba9) info.tags.title = utf8(u, y.a, y.b); else if (y.id === 0x4d80) info.tags.muxer = utf8(u, y.a, y.b); else if (y.id === 0x5741) info.tags.encoder = utf8(u, y.a, y.b);
    }
    if (x.id === 0x1654ae6b) { gotTracks = true; for (const te of els(u, x.a, x.b)) if (te.id === 0xae) info.tracks.push(mkvTrack(u, te)); }
  }
  if (dur) info.duration = (dur * scale) / 1e9; else info.notes.push('Süre başlıkta yazmıyor (kayıt sırasında kesilmiş ya da canlı kayıt olabilir; MediaRecorder çıktılarında olağandır).');
  if (!gotTracks) info.notes.push('İz listesi ilk 4 MB içinde değil; codec bilgisi okunamadı.');
}
function mkvTrack(u, te) {
  const t = {}; let id = '', priv = null;
  for (const y of els(u, te.a, te.b)) {
    if (y.id === 0x83) t.type = { 1: 'video', 2: 'audio', 17: 'text', 18: 'other', 33: 'other' }[euint(u, y)] || 'other';
    else if (y.id === 0x86) id = asc(u, y.a, y.b - y.a).replace(/\0+$/, '');
    else if (y.id === 0x63a2) priv = u.subarray(y.a, y.b);
    else if (y.id === 0x536e) t.name = utf8(u, y.a, y.b);
    else if (y.id === 0x22b59c) { const l = asc(u, y.a, y.b - y.a).replace(/\0+$/, ''); if (l && l !== 'und') t.lang = l; }
    else if (y.id === 0x23e383) t.frameNs = euint(u, y);
    else if (y.id === 0x6d80) t.drm = true;
    else if (y.id === 0xe0) for (const v of els(u, y.a, y.b)) {
      if (v.id === 0xb0) t.width = euint(u, v); else if (v.id === 0xba) t.height = euint(u, v);
      else if (v.id === 0x55b0) { let prim = 0, trc = 0; for (const c of els(u, v.a, v.b)) { if (c.id === 0x55b2) t.bitDepth = euint(u, c); else if (c.id === 0x55bb) prim = euint(u, c); else if (c.id === 0x55ba) trc = euint(u, c); } colour(t, prim, trc, 0); }
    }
    else if (y.id === 0xe1) for (const v of els(u, y.a, y.b)) {
      if (v.id === 0xb5) t.sampleRate = Math.round(efloat(u, v)); else if (v.id === 0x78b5) t.outRate = Math.round(efloat(u, v)); else if (v.id === 0x9f) t.channels = euint(u, v); else if (v.id === 0x6264) t.bits = euint(u, v);
    }
  }
  if (t.type === 'video' && t.frameNs) t.fps = 1e9 / t.frameNs; delete t.frameNs;
  const key = Object.keys(MKV).find((k) => id === k) || (id.startsWith('A_AAC') ? 'A_AAC' : '');
  const m = MKV[key]; t.codecId = id;
  if (key === 'A_AAC') { t.codec = 'AAC'; t.codecs = 'mp4a.40.2'; if (priv?.length >= 2) { const aot = priv[0] >> 3; t.codec = AOT[aot] || 'AAC'; t.codecs = `mp4a.40.${aot}`; } }
  else if (m) { t.codec = m[0]; if (m[1]) t.codecs = m[1]; }
  else t.codec = `Bilinmeyen (${id || '?'})`;
  if (priv && id === 'V_MPEG4/ISO/AVC') avcC(priv, t, 'avc1');
  if (priv && id === 'V_MPEGH/ISO/HEVC') hvcC(priv, t, 'hvc1');
  if (priv && id === 'V_AV1') av1C(priv, t);
  if (id === 'A_OPUS' && priv?.length >= 10) t.channels ||= priv[9];
  if (t.outRate && t.outRate !== t.sampleRate) { t.sbr = true; t.sampleRate = t.outRate; }
  return t;
}

/* ---------- AVI (RIFF) ---------- */
const AVI_V = { XVID: 'MPEG-4 Part 2 (Xvid)', DIVX: 'MPEG-4 Part 2 (DivX)', DX50: 'MPEG-4 Part 2 (DivX 5)', FMP4: 'MPEG-4 Part 2', MP4V: 'MPEG-4 Part 2', DIV3: 'MS MPEG-4 v3 (DivX 3)', MP43: 'MS MPEG-4 v3', MP42: 'MS MPEG-4 v2', H264: 'H.264 (AVC)', X264: 'H.264 (AVC)', AVC1: 'H.264 (AVC)', HEVC: 'H.265 (HEVC)', H265: 'H.265 (HEVC)', HVC1: 'H.265 (HEVC)', MJPG: 'Motion JPEG', WMV3: 'WMV 9', WVC1: 'VC-1', DVSD: 'DV', CVID: 'Cinepak', IV50: 'Indeo 5', IV41: 'Indeo 4', FFV1: 'FFV1 (kayıpsız)', HFYU: 'HuffYUV (kayıpsız)', MPG2: 'MPEG-2', VP80: 'VP8', VP90: 'VP9', AV01: 'AV1', 'DIB ': 'Sıkıştırmasız', '\0\0\0\0': 'Sıkıştırmasız' };
const WAVTAG = { 1: 'PCM', 2: 'MS ADPCM', 3: 'PCM (kayan nokta)', 6: 'A-law', 7: 'μ-law', 0x11: 'IMA ADPCM', 0x50: 'MP2', 0x55: 'MP3', 0xff: 'AAC', 0x1610: 'AAC (ADTS)', 0x706d: 'AAC', 0x161: 'WMA', 0x162: 'WMA Pro', 0x163: 'WMA Lossless', 0x2000: 'Dolby Digital (AC-3)', 0x2001: 'DTS', 0xf1ac: 'FLAC', 0x6750: 'Vorbis', 0x704f: 'Opus', 0x31: 'GSM 6.10', 0x22: 'TrueSpeech' };
function riff(u, a, b, fn) { let p = a; while (p + 8 <= b) { const id = asc(u, p, 4), sz = u32(u, p + 4, true); fn(id, p + 8, Math.min(b, p + 8 + sz), p); p += 8 + sz + (sz & 1); } }
function probeAvi(u, info) {
  let cur = null;
  const walk = (a, b) => riff(u, a, b, (id, s, e) => {
    if (id === 'LIST') { const lt = asc(u, s, 4); if (lt === 'strl') { cur = {}; info.tracks.push(cur); } if (lt === 'INFO') riff(u, s + 4, e, (k, ks, ke) => { const v = utf8(u, ks, ke); if (k === 'INAM') info.tags.title = v; else if (k === 'IART') info.tags.artist = v; else if (k === 'ISFT') info.tags.encoder = v; }); else if (lt !== 'movi') walk(s + 4, e); }
    else if (id === 'avih') { const us = u32(u, s, true), fr = u32(u, s + 16, true); if (us) { info.fps = 1e6 / us; info.duration = (fr * us) / 1e6; } info.width = u32(u, s + 32, true); info.height = u32(u, s + 36, true); }
    else if (id === 'strh' && cur) { const typ = asc(u, s, 4); cur.type = typ === 'vids' ? 'video' : typ === 'auds' ? 'audio' : typ === 'txts' ? 'text' : 'other'; const sc = u32(u, s + 20, true), rt = u32(u, s + 24, true), ln = u32(u, s + 32, true); if (cur.type === 'video' && sc) cur.fps = rt / sc; if (sc && rt) cur.duration = (ln * sc) / rt; cur.handler = asc(u, s + 4, 4); }
    else if (id === 'strf' && cur) {
      if (cur.type === 'video') { const fc = asc(u, s + 16, 4); cur.fourcc = fc; cur.width = u32(u, s + 4, true); cur.height = Math.abs(u32(u, s + 8, true) | 0); cur.codec = AVI_V[fc.toUpperCase()] || AVI_V[fc] || `Bilinmeyen (${fc.trim() || '?'})`; if (/H264|X264|AVC1/i.test(fc)) cur.codecs = 'avc1.640028'; }
      else if (cur.type === 'audio') { const tag = u16(u, s, true); cur.codec = WAVTAG[tag] || `Biçim 0x${hex(tag, 4)}`; cur.channels = u16(u, s + 2, true); cur.sampleRate = u32(u, s + 4, true); cur.bits = u16(u, s + 14, true) || undefined; cur.declaredBitrate = u32(u, s + 8, true) * 8; if (tag === 0x55) cur.codecs = 'mp3'; }
    }
  });
  walk(12, u.length);
  info.notes.push('AVI tarayıcıda oynamaz (kapsayıcı desteklenmiyor); MP4’e dönüştürmek gerekir.');
}

/* ---------- WAV ---------- */
function probeWav(u, size, info) {
  const t = { type: 'audio' }; info.tracks.push(t); let rate = 0, dataLen = 0, dataAt = 0;
  riff(u, 12, u.length, (id, s, e) => {
    if (id === 'fmt ') { let tag = u16(u, s, true); t.channels = u16(u, s + 2, true); t.sampleRate = u32(u, s + 4, true); rate = u32(u, s + 8, true); t.bits = u16(u, s + 14, true); if (tag === 0xfffe && e - s >= 26) tag = u16(u, s + 24, true); t.codec = WAVTAG[tag] || `Biçim 0x${hex(tag, 4)}`; t.fmtTag = tag; if (tag === 1 || tag === 3) t.codecs = '1'; }
    else if (id === 'data') { dataLen = u32(u, s - 4, true); dataAt = s; }
    else if (id === 'LIST' && asc(u, s, 4) === 'INFO') riff(u, s + 4, e, (k, ks, ke) => { const v = utf8(u, ks, ke); if (k === 'INAM') info.tags.title = v; else if (k === 'IART') info.tags.artist = v; else if (k === 'ISFT') info.tags.encoder = v; else if (k === 'ICRD') info.tags.date = v; });
    else if (id === 'bext') info.notes.push('Yayın WAV’ı (BWF, bext bilgisi var).');
  });
  if (rate) { const len = !dataLen || dataLen === 0xffffffff ? size - dataAt : dataLen; t.duration = len / rate; t.bitrate = rate * 8; }
}

/* ---------- Ogg ---------- */
function vorbisComments(u, p, end, tags) {
  const vl = u32(u, p, true); if (vl > 4096 || p + 4 + vl > end) return; tags.encoder ||= utf8(u, p + 4, p + 4 + vl); p += 4 + vl;
  const n = u32(u, p, true); p += 4;
  for (let i = 0; i < Math.min(n, 200) && p + 4 <= end; i++) {
    const l = u32(u, p, true); if (l > 65536 || p + 4 + l > end) break; const s = utf8(u, p + 4, p + 4 + l); p += 4 + l;
    const m = /^([A-Za-z_ ]+)=([\s\S]*)$/.exec(s); if (!m) break;
    const k = m[1].toUpperCase(), v = m[2].slice(0, 500);
    if (k === 'TITLE') tags.title = v; else if (k === 'ARTIST') tags.artist = v; else if (k === 'ALBUM') tags.album = v; else if (k === 'DATE') tags.date = v; else if (k === 'GENRE') tags.genre = v; else if (k === 'ENCODER') tags.encoder = v; else if (k === 'COMMENT' || k === 'DESCRIPTION') tags.comment = v;
  }
}
function probeOgg(u, tail, info) {
  const p = 27 + u[26]; const t = {}; info.tracks.push(t);
  let rate = 0, pre = 0;
  if (has(u, p, 'OpusHead')) { Object.assign(t, { type: 'audio', codec: 'Opus', codecs: 'opus', channels: u[p + 9], inputRate: u32(u, p + 12, true), sampleRate: 48000 }); pre = u16(u, p + 10, true); rate = 48000; const c = findStr(u, 'OpusTags'); if (c > 0) vorbisComments(u, c + 8, u.length, info.tags); }
  else if (u[p] === 1 && has(u, p + 1, 'vorbis')) { Object.assign(t, { type: 'audio', codec: 'Vorbis', codecs: 'vorbis', channels: u[p + 11], sampleRate: u32(u, p + 12, true) }); rate = t.sampleRate; const nb = u32(u, p + 20, true) | 0; if (nb > 0) t.declaredBitrate = nb; const c = findStr(u, '\x03vorbis'); if (c > 0) vorbisComments(u, c + 7, u.length, info.tags); }
  else if (u[p] === 0x80 && has(u, p + 1, 'theora')) { Object.assign(t, { type: 'video', codec: 'Theora', codecs: 'theora', width: u24(u, p + 14), height: u24(u, p + 17) }); const n = u32(u, p + 22), d = u32(u, p + 26); if (n && d) t.fps = n / d; }
  else if (u[p] === 0x7f && has(u, p + 1, 'FLAC')) { streamInfo(u, p + 17, t); t.codecs = 'flac'; rate = t.sampleRate; } /* 0x7F FLAC + sürüm (2) + başlık sayısı (2) + fLaC + blok başlığı (4) */
  else Object.assign(t, { type: 'audio', codec: 'Bilinmeyen Ogg akışı' });
  if (rate && t.type === 'audio') {
    let last = -1; for (let i = tail.length - 27; i >= 0; i--) if (tail[i] === 0x4f && has(tail, i, 'OggS')) { last = i; break; }
    if (last >= 0) { const g = u64(tail, last + 6, true); if (g > 0 && g < 2 ** 52) t.duration = Math.max(0, g - pre) / rate; }
  }
}
const findStr = (u, s, from = 0, to = u.length) => { const c0 = s.charCodeAt(0); for (let i = from; i <= to - s.length; i++) if (u[i] === c0 && has(u, i, s)) return i; return -1; };
/* p: STREAMINFO bloğunun veri başı (blok uzunlukları 10 bayt, ardından hız / kanal / bit / örnek sayısı) */
function streamInfo(u, p, t) {
  const b = (i) => u[p + 10 + i];
  t.type = 'audio'; t.codec = 'FLAC'; t.sampleRate = (b(0) << 12) | (b(1) << 4) | (b(2) >> 4); t.channels = ((b(2) >> 1) & 7) + 1; t.bits = (((b(2) & 1) << 4) | (b(3) >> 4)) + 1;
  const total = (b(3) & 15) * 2 ** 32 + u32(u, p + 14); if (total && t.sampleRate) t.duration = total / t.sampleRate;
}

/* ---------- FLAC ---------- */
async function probeFlac(read, size, info) {
  const t = { codecs: 'flac' }; info.tracks.push(t); let p = 4;
  for (let i = 0; i < 64 && p + 4 <= size; i++) {
    const h = await read(p, 4); const last = h[0] & 0x80, type = h[0] & 0x7f, len = u24(h, 1);
    if (type === 0) streamInfo(await read(p + 4, 34), 0, t);
    else if (type === 4 && len < 1 << 20) vorbisComments(await read(p + 4, len), 0, len, info.tags);
    else if (type === 6 && len < 32 << 20 && !info.cover) { const b = await read(p + 4, len); let q = 4; const ml = u32(b, q); const mime = asc(b, q + 4, ml); q += 4 + ml; const dl = u32(b, q); q += 4 + dl + 16; const n = u32(b, q); info.cover = { mime: mime || 'image/jpeg', data: b.slice(q + 4, q + 4 + n) }; }
    p += 4 + len; if (last) break;
  }
  void size;
}

/* ---------- MP3 / MPEG ses ---------- */
const BR = { '1-1': [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], '1-2': [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], '1-3': [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], '2-1': [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], '2-2': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
function mpegHdr(u, p) {
  if (u[p] !== 0xff || (u[p + 1] & 0xe0) !== 0xe0) return null;
  const ver = (u[p + 1] >> 3) & 3, layer = (u[p + 1] >> 1) & 3, bri = u[p + 2] >> 4, sri = (u[p + 2] >> 2) & 3, pad = (u[p + 2] >> 1) & 1, mode = u[p + 3] >> 6;
  if (ver === 1 || layer === 0 || bri === 0 || bri === 15 || sri === 3) return null;
  const L = 4 - layer, v1 = ver === 3; const br = BR[`${v1 ? 1 : 2}-${v1 ? L : L === 1 ? 1 : 2}`][bri], sr = SR[ver][sri];
  const spf = L === 1 ? 384 : L === 3 && !v1 ? 576 : 1152;
  const len = L === 1 ? Math.floor((12 * br * 1000) / sr + pad) * 4 : Math.floor(((spf / 8) * br * 1000) / sr) + pad;
  return { ver: v1 ? 1 : ver === 2 ? 2 : 2.5, L, br, sr, spf, len, mode, v1 };
}
const ID3T = { TIT2: 'title', TPE1: 'artist', TPE2: 'albumArtist', TALB: 'album', TYER: 'date', TDRC: 'date', TCON: 'genre', TSSE: 'encoder', TENC: 'encodedBy', COMM: 'comment', TT2: 'title', TP1: 'artist', TAL: 'album', TYE: 'date', TCO: 'genre', TSS: 'encoder' };
function id3Text(b, a, e) {
  const enc = b[a]; const d = b.subarray(a + 1, e);
  try { const s = enc === 0 ? new TextDecoder('latin1').decode(d) : enc === 1 ? new TextDecoder('utf-16').decode(d) : enc === 2 ? new TextDecoder('utf-16be').decode(d) : new TextDecoder('utf-8').decode(d); return s.replace(/\0+$/, '').split('\0').filter(Boolean).pop() || ''; } catch { return ''; }
}
function parseId3(b, info) {
  const maj = b[3], flags = b[5]; const end = 10 + (((b[6] & 127) << 21) | ((b[7] & 127) << 14) | ((b[8] & 127) << 7) | (b[9] & 127));
  info.tags.id3 = `ID3v2.${maj}`; let p = 10;
  if (flags & 0x40 && maj >= 3) p += maj === 4 ? (((b[10] & 127) << 21) | ((b[11] & 127) << 14) | ((b[12] & 127) << 7) | (b[13] & 127)) : u32(b, 10) + 4;
  while (p + (maj === 2 ? 6 : 10) <= Math.min(end, b.length)) {
    const id = maj === 2 ? asc(b, p, 3) : asc(b, p, 4); if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
    const sz = maj === 2 ? u24(b, p + 3) : maj === 4 ? ((b[p + 4] & 127) << 21) | ((b[p + 5] & 127) << 14) | ((b[p + 6] & 127) << 7) | (b[p + 7] & 127) : u32(b, p + 4);
    const a = p + (maj === 2 ? 6 : 10), e = Math.min(b.length, a + sz);
    if (ID3T[id] && id !== 'COMM') { const v = id3Text(b, a, e); if (v) info.tags[ID3T[id]] = v.slice(0, 500); }
    else if ((id === 'APIC' || id === 'PIC') && !info.cover && e - a > 16) {
      const enc = b[a]; let q = a + 1, mime = '';
      if (id === 'PIC') { mime = /png/i.test(asc(b, q, 3)) ? 'image/png' : 'image/jpeg'; q += 3; } else { while (q < e && b[q]) mime += String.fromCharCode(b[q++]); q++; }
      q++; /* resim türü */ if (enc === 1 || enc === 2) { while (q + 1 < e && (b[q] || b[q + 1])) q += 2; q += 2; } else { while (q < e && b[q]) q++; q++; }
      info.cover = { mime: mime.includes('/') ? mime : `image/${mime || 'jpeg'}`, data: b.slice(q, e) };
    }
    p = a + sz;
  }
  return end + (flags & 0x10 ? 10 : 0);
}
async function probeMp3(read, head, size, info) {
  let start = 0, b = head;
  if (has(b, 0, 'ID3')) { const tagLen = 10 + (((b[6] & 127) << 21) | ((b[7] & 127) << 14) | ((b[8] & 127) << 7) | (b[9] & 127)); if (tagLen > b.length && tagLen < 64 << 20) b = await read(0, Math.min(size, tagLen + 65536)); start = parseId3(b, info); if (start + 4096 > b.length) b = await read(0, Math.min(size, start + 65536)); }
  let p = start, h = null; for (; p < Math.min(b.length - 4, start + 65536); p++) { h = mpegHdr(b, p); if (h && (p + h.len + 4 > b.length || mpegHdr(b, p + h.len))) break; h = null; }
  if (!h) { if (b[start] === 0xff && (b[start + 1] & 0xf6) === 0xf0) { probeAdts(b.subarray(start), size - start, info); return; } info.notes.push('MPEG ses çerçevesi bulunamadı.'); return; }
  const t = { type: 'audio', codec: h.L === 3 ? 'MP3' : `MPEG-${h.v1 ? 1 : 2} Layer ${'I'.repeat(h.L)}`, codecs: h.L === 3 ? 'mp3' : '', sampleRate: h.sr, channels: h.mode === 3 ? 1 : 2, mode: ['Stereo', 'Joint stereo', 'Çift kanal', 'Mono'][h.mode], mpeg: `MPEG-${h.ver} Layer ${'I'.repeat(h.L)}` };
  info.tracks.push(t);
  const side = h.v1 ? (h.mode === 3 ? 17 : 32) : h.mode === 3 ? 9 : 17; const x = p + 4 + side;
  let frames = 0;
  if (has(b, x, 'Xing') || has(b, x, 'Info')) { t.vbr = has(b, x, 'Xing'); if (u32(b, x + 4) & 1) frames = u32(b, x + 8); const lm = findStr(b, 'LAME', x, Math.min(b.length, x + 200)); if (lm > 0) t.encoder = asc(b, lm, 9).replace(/[^\w. ]/g, '').trim(); }
  else if (has(b, p + 36, 'VBRI')) { t.vbr = true; frames = u32(b, p + 36 + 14); }
  let end = size; try { const tl = await read(size - 128, 128); if (has(tl, 0, 'TAG')) { end -= 128; const s = (a, n) => asc(tl, a, n).replace(/\0.*$/, '').trim(); if (!info.tags.title && s(3, 30)) info.tags.title = s(3, 30); if (!info.tags.artist && s(33, 30)) info.tags.artist = s(33, 30); if (!info.tags.album && s(63, 30)) info.tags.album = s(63, 30); info.tags.id3v1 = true; } } catch {}
  if (frames) { t.duration = (frames * h.spf) / h.sr; t.bitrate = ((end - p) * 8) / t.duration; }
  else { t.bitrate = h.br * 1000; t.duration = ((end - p) * 8) / t.bitrate; t.vbr = false; }
}
function probeAdts(u, size, info) {
  const prof = ((u[2] >> 6) & 3) + 1, sri = (u[2] >> 2) & 15, ch = ((u[2] & 1) << 2) | (u[3] >> 6);
  const t = { type: 'audio', codec: AOT[prof] || 'AAC', codecs: `mp4a.40.${prof}`, sampleRate: AAC_SR[sri], channels: ch };
  info.tracks.push(t);
  let p = 0, n = 0, bytes = 0; while (p + 7 < u.length && n < 2000 && u[p] === 0xff && (u[p + 1] & 0xf6) === 0xf0) { const l = ((u[p + 3] & 3) << 11) | (u[p + 4] << 3) | (u[p + 5] >> 5); if (l < 7) break; bytes += l; p += l; n++; }
  if (n > 10 && t.sampleRate) { const dur = (n * 1024) / t.sampleRate; t.bitrate = (bytes * 8) / dur; t.duration = (size * 8) / t.bitrate; t.approx = true; }
}

/* ---------- MPEG-TS ---------- */
const TS_T = { 0x01: ['video', 'MPEG-1 video'], 0x02: ['video', 'MPEG-2 video'], 0x03: ['audio', 'MPEG-1 ses (MP2 / MP3)'], 0x04: ['audio', 'MPEG-2 ses'], 0x0f: ['audio', 'AAC (ADTS)'], 0x11: ['audio', 'AAC (LATM)'], 0x10: ['video', 'MPEG-4 Part 2'], 0x1b: ['video', 'H.264 (AVC)'], 0x24: ['video', 'H.265 (HEVC)'], 0x33: ['video', 'H.266 (VVC)'], 0x81: ['audio', 'Dolby Digital (AC-3)'], 0x87: ['audio', 'Dolby Digital Plus (E-AC-3)'], 0x82: ['audio', 'DTS'], 0x86: ['audio', 'DTS-HD'], 0x83: ['audio', 'Dolby TrueHD'], 0xea: ['video', 'VC-1'], 0x90: ['text', 'PGS altyazı'], 0x15: ['meta', 'Meta veri'] };
function probeTs(u, pre, info) {
  const P = 188 + pre; let pmt = -1; const seen = new Set();
  const payload = (p) => { const afc = (u[p + 3] >> 4) & 3; return p + 4 + (afc & 2 ? 1 + u[p + 4] : 0); };
  for (let q = pre; q + 188 <= u.length && q < 4 * P * 2000; q += P) {
    if (u[q] !== 0x47) continue; const pid = ((u[q + 1] & 0x1f) << 8) | u[q + 2], pusi = u[q + 1] & 0x40; if (!pusi) continue;
    let s = payload(q); s += 1 + u[s];
    if (pid === 0 && pmt < 0) { const len = ((u[s + 1] & 15) << 8) | u[s + 2]; for (let i = s + 8; i < s + 3 + len - 4; i += 4) { const prog = u16(u, i); if (prog) { pmt = ((u[i + 2] & 0x1f) << 8) | u[i + 3]; break; } } }
    else if (pid === pmt && !info.tracks.length) {
      const len = ((u[s + 1] & 15) << 8) | u[s + 2], pil = ((u[s + 10] & 15) << 8) | u[s + 11]; let i = s + 12 + pil; const end = s + 3 + len - 4;
      while (i + 5 <= end) {
        const st = u[i], epid = ((u[i + 1] & 0x1f) << 8) | u[i + 2], el = ((u[i + 3] & 15) << 8) | u[i + 4];
        if (!seen.has(epid)) { seen.add(epid); let m = TS_T[st]; if (st === 0x06) { const d = u.subarray(i + 5, i + 5 + el); m = d.includes(0x6a) ? ['audio', 'Dolby Digital (AC-3)'] : d.includes(0x7a) ? ['audio', 'Dolby Digital Plus (E-AC-3)'] : d.includes(0x59) ? ['text', 'DVB altyazı'] : d.includes(0x56) ? ['text', 'Teletext'] : ['other', 'Özel veri']; } info.tracks.push({ type: m?.[0] || 'other', codec: m?.[1] || `Akış türü 0x${hex(st)}`, pid: epid }); }
        i += 5 + el;
      }
      break;
    }
  }
  info.notes.push('MPEG-TS çoğu tarayıcıda doğrudan oynamaz (Safari HLS dışında); MP4’e dönüştürmek gerekir.');
}

/* ---------- FLV ---------- */
function probeFlv(u, info) {
  const flags = u[4]; if (u[13] !== 18) { if (flags & 1) info.tracks.push({ type: 'video', codec: '?' }); if (flags & 4) info.tracks.push({ type: 'audio', codec: '?' }); return; }
  const m = {}; let p = 13 + 11;
  const str = () => { const n = u16(u, p); const s = asc(u, p + 2, n); p += 2 + n; return s; };
  const val = () => { const t = u[p++]; if (t === 0) { const v = new DataView(u.buffer, u.byteOffset).getFloat64(p); p += 8; return v; } if (t === 1) return !!u[p++]; if (t === 2) return str(); throw new Error('amf'); };
  try { if (u[p++] !== 2) throw 0; str(); const t = u[p++]; if (t === 8) p += 4; else if (t !== 3) throw 0; for (let i = 0; i < 60; i++) { const k = str(); if (!k) break; m[k] = val(); } } catch {}
  const VC = { 2: 'Sorenson H.263', 3: 'Screen video', 4: 'VP6', 5: 'VP6 (alfa)', 6: 'Screen video 2', 7: 'H.264 (AVC)', 12: 'H.265 (HEVC)' }, AC = { 0: 'PCM', 1: 'ADPCM', 2: 'MP3', 3: 'PCM', 6: 'Nellymoser', 10: 'AAC', 11: 'Speex', 14: 'MP3 8 kHz' };
  if (flags & 1) info.tracks.push({ type: 'video', codec: VC[m.videocodecid] || '?', width: m.width, height: m.height, fps: m.framerate });
  if (flags & 4) info.tracks.push({ type: 'audio', codec: AC[m.audiocodecid] || '?', sampleRate: m.audiosamplerate, channels: m.stereo === true ? 2 : m.stereo === false ? 1 : undefined });
  if (m.duration) info.duration = m.duration;
  info.notes.push('FLV tarayıcıda oynamaz; MP4’e dönüştürmek gerekir.');
}

/* ---------- görseller ---------- */
function probeImage(u, s, info) {
  const im = (info.image = {});
  if (s.mime === 'image/png') {
    im.width = u32(u, 16); im.height = u32(u, 20); im.bitDepth = u[24]; im.color = { 0: 'gri', 2: 'RGB', 3: 'paletli', 4: 'gri + alfa', 6: 'RGBA' }[u[25]]; if (u[28]) im.interlaced = true; if (u[25] === 4 || u[25] === 6) im.alpha = true;
    let p = 8; const texts = [];
    while (p + 12 <= u.length) { const len = u32(u, p), typ = asc(u, p + 4, 4); if (typ === 'IDAT' || typ === 'IEND') break; if (typ === 'acTL') { im.animated = true; im.frames = u32(u, p + 8); } else if (typ === 'tRNS') im.alpha = true; else if (typ === 'iCCP') im.icc = asc(u, p + 8, 79).split('\0')[0]; else if (typ === 'tEXt' || typ === 'iTXt') { const k = asc(u, p + 8, 79).split('\0')[0]; const ko = p + 8 + k.length + 1 + (typ === 'iTXt' ? 2 : 0); let vo = ko; if (typ === 'iTXt') { while (vo < p + 8 + len && u[vo]) vo++; vo++; while (vo < p + 8 + len && u[vo]) vo++; vo++; } texts.push([k, utf8(u, vo, p + 8 + len).slice(0, 2000)]); } else if (typ === 'caBX') im.c2pa = true; else if (typ === 'pHYs' && u[p + 16] === 1) im.dpi = Math.round(u32(u, p + 8) * 0.0254); else if (typ === 'eXIf') im.exif = true; p += 12 + len; }
    if (texts.length) im.texts = texts;
  } else if (s.mime === 'image/jpeg') {
    let p = 2;
    while (p + 4 <= u.length && u[p] === 0xff) {
      const m = u[p + 1]; if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; } if (m === 0xff) { p++; continue; }
      const len = u16(u, p + 2);
      if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { im.bitDepth = u[p + 4]; im.height = u16(u, p + 5); im.width = u16(u, p + 7); const nc = u[p + 9]; im.color = nc === 1 ? 'gri' : nc === 3 ? 'YCbCr' : nc === 4 ? 'CMYK' : `${nc} bileşen`; if (nc >= 3) { const f = u[p + 11]; im.chroma = f === 0x22 ? '4:2:0' : f === 0x21 ? '4:2:2' : f === 0x11 ? '4:4:4' : f === 0x12 ? '4:4:0' : ''; } im.progressive = [0xc2, 0xc6, 0xca, 0xce].includes(m); }
      else if (m === 0xe1 && has(u, p + 4, 'Exif')) im.exif = true; else if (m === 0xe1 && has(u, p + 4, 'http://ns.adobe.com/xap')) im.xmp = true;
      else if (m === 0xe2 && has(u, p + 4, 'ICC_PROFILE')) im.icc = 'gömülü'; else if (m === 0xeb && findStr(u, 'c2pa', p, Math.min(u.length, p + 2 + len)) > 0) im.c2pa = true;
      else if (m === 0xe2 && has(u, p + 4, 'MPF')) im.mpf = true; else if (m === 0xfe) im.comment = utf8(u, p + 4, p + 2 + len).slice(0, 300);
      if (m === 0xda) break; p += 2 + len;
    }
  } else if (s.mime === 'image/gif') { im.width = u16(u, 6, true); im.height = u16(u, 8, true); if (findStr(u, 'NETSCAPE2.0', 0, Math.min(u.length, 65536)) > 0) im.animated = true; }
  else if (s.mime === 'image/webp') {
    const c = asc(u, 12, 4);
    if (c === 'VP8 ') { im.width = u16(u, 26, true) & 0x3fff; im.height = u16(u, 28, true) & 0x3fff; im.lossless = false; }
    else if (c === 'VP8L') { im.width = 1 + (((u[22] & 0x3f) << 8) | u[21]); im.height = 1 + (((u[24] & 15) << 10) | (u[23] << 2) | ((u[22] & 0xc0) >> 6)); im.lossless = true; }
    else if (c === 'VP8X') { const f = u[20]; im.animated = !!(f & 2); im.alpha = !!(f & 16); im.exif = !!(f & 8); im.width = 1 + u24(u, 24, true); im.height = 1 + u24(u, 27, true); }
  } else if (s.mime === 'image/bmp') { im.width = u32(u, 18, true) | 0; im.height = Math.abs(u32(u, 22, true) | 0); im.bitDepth = u16(u, 28, true); }
  else if (s.mime === 'image/vnd.adobe.photoshop') { im.height = u32(u, 14); im.width = u32(u, 18); im.bitDepth = u16(u, 22); im.color = { 0: 'bitmap', 1: 'gri', 2: 'paletli', 3: 'RGB', 4: 'CMYK', 9: 'Lab' }[u16(u, 24)]; }
  else if (s.mime === 'image/x-icon') { const n = u16(u, 4, true); im.frames = n; let best = 0; for (let i = 0; i < n && 6 + i * 16 + 16 <= u.length; i++) { const w = u[6 + i * 16] || 256, h = u[7 + i * 16] || 256; if (w * h > best) { best = w * h; im.width = w; im.height = h; } } }
  else if (s.sub === 'heif') {
    let best = 0; for (let i = findStr(u, 'ispe'); i > 0 && i < u.length - 16; i = findStr(u, 'ispe', i + 4)) { const w = u32(u, i + 8), h = u32(u, i + 12); if (w * h > best) { best = w * h; im.width = w; im.height = h; } }
    if (findStr(u, 'hvcC') > 0) im.codec = 'HEVC'; else if (findStr(u, 'av1C') > 0) im.codec = 'AV1';
    if (findStr(u, 'grid', 0, Math.min(u.length, 4096)) > 0) im.grid = true;
    if (findStr(u, 'Exif', 0, Math.min(u.length, 8192)) > 0) im.exif = true;
  } else if (s.sub === 'tiff' || s.sub === 'raw') {
    const le = u[0] === 0x49; const o = u32(u, 4, le); if (o + 2 < u.length) { const n = u16(u, o, le); for (let i = 0; i < n && o + 2 + i * 12 + 12 <= u.length; i++) { const e = o + 2 + i * 12, tag = u16(u, e, le), typ = u16(u, e + 2, le), v = typ === 3 ? u16(u, e + 8, le) : u32(u, e + 8, le); if (tag === 256) im.width = v; else if (tag === 257) im.height = v; else if (tag === 258) im.bitDepth = v; else if (tag === 259) im.compression = { 1: 'yok', 5: 'LZW', 6: 'JPEG (eski)', 7: 'JPEG', 8: 'Deflate', 32773: 'PackBits' }[v] || v; } }
    im.exif = true;
  }
  if (im.width) { info.width = im.width; info.height = im.height; }
}

/* ---------- yapay zekâ modelleri ---------- */
const GGML_T = { 0: 'F32', 1: 'F16', 2: 'Q4_0', 3: 'Q4_1', 6: 'Q5_0', 7: 'Q5_1', 8: 'Q8_0', 9: 'Q8_1', 10: 'Q2_K', 11: 'Q3_K', 12: 'Q4_K', 13: 'Q5_K', 14: 'Q6_K', 15: 'Q8_K', 16: 'IQ2_XXS', 17: 'IQ2_XS', 18: 'IQ3_XXS', 19: 'IQ1_S', 20: 'IQ4_NL', 21: 'IQ3_S', 22: 'IQ2_S', 23: 'IQ4_XS', 24: 'I8', 25: 'I16', 26: 'I32', 27: 'I64', 28: 'F64', 29: 'IQ1_M', 30: 'BF16' };
/* parça parça okuyan imleç: başlık onlarca MB olabilir (sözlük dizileri) */
function cursor(read, size, start = 0, chunk = 1 << 20) {
  let base = start, buf = new Uint8Array(0), p = 0;
  const need = async (n) => { if (p + n <= buf.length) return; const keep = buf.subarray(p); const more = await read(base + buf.length, Math.max(chunk, n - keep.length)); if (keep.length + more.length < n) throw new Error('dosya sonu'); const nb = new Uint8Array(keep.length + more.length); nb.set(keep); nb.set(more, keep.length); base += p; buf = nb; p = 0; };
  return {
    pos: () => base + p,
    async u8() { await need(1); return buf[p++]; }, async u32() { await need(4); const v = u32(buf, p, true); p += 4; return v; }, async u64() { await need(8); const v = u64(buf, p, true); p += 8; return v; },
    async f32() { await need(4); const v = new DataView(buf.buffer, buf.byteOffset).getFloat32(p, true); p += 4; return v; }, async f64() { await need(8); const v = new DataView(buf.buffer, buf.byteOffset).getFloat64(p, true); p += 8; return v; },
    async str() { const n = await this.u64(); if (n > 1 << 24) throw new Error('dizgi çok uzun'); await need(n); const s = utf8(buf, p, p + n); p += n; return s; },
    async skip(n) { if (p + n <= buf.length) { p += n; return; } const left = n - (buf.length - p); base += buf.length + left; buf = new Uint8Array(0); p = 0; if (base > size) throw new Error('dosya sonu'); },
  };
}
async function probeGguf(read, size, info) {
  const c = cursor(read, size, 4); const ver = await c.u32(); const nT = await c.u64(), nKV = await c.u64();
  const m = (info.model = { format: `GGUF v${ver}`, tensors: nT, kv: {} });
  const SZ = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };
  const val = async (t) => { switch (t) { case 0: case 7: return await c.u8(); case 1: { const v = await c.u8(); return v > 127 ? v - 256 : v; } case 2: case 3: { const a = await c.u8(), b = await c.u8(); return a | (b << 8); } case 4: return await c.u32(); case 5: return (await c.u32()) | 0; case 6: return await c.f32(); case 8: return await c.str(); case 10: case 11: return await c.u64(); case 12: return await c.f64(); default: throw new Error(`bilinmeyen tür ${t}`); } };
  try {
    for (let i = 0; i < nKV && i < 4096; i++) {
      if (c.pos() > 64 << 20) { info.notes.push('Başlık 64 MB’tan uzun; kalan anahtarlar okunmadı.'); break; }
      const k = await c.str(); const t = await c.u32();
      if (t === 9) { const at = await c.u32(), n = await c.u64(); m.kv[k] = { array: n, type: at }; if (at === 8) for (let j = 0; j < n; j++) { const l = await c.u64(); await c.skip(l); } else await c.skip(n * (SZ[at] || 1)); }
      else m.kv[k] = await val(t);
    }
    let params = 0; const types = {};
    for (let i = 0; i < nT && i < 100000; i++) { await c.str(); const nd = await c.u32(); let n = 1; for (let j = 0; j < nd; j++) n *= await c.u64(); const ty = await c.u32(); await c.u64(); params += n; const nm = GGML_T[ty] || `tür ${ty}`; types[nm] = (types[nm] || 0) + 1; }
    m.params = params; m.types = types;
  } catch (e) { info.notes.push(`GGUF başlığı yarım okundu (${e.message}).`); }
  const a = m.kv['general.architecture'];
  m.arch = a; m.name = m.kv['general.name'] || m.kv['general.basename'] || ''; m.ctx = a && m.kv[`${a}.context_length`]; m.layers = a && m.kv[`${a}.block_count`]; m.embd = a && m.kv[`${a}.embedding_length`];
  m.vocab = m.kv['tokenizer.ggml.tokens']?.array; m.template = typeof m.kv['tokenizer.chat_template'] === 'string';
}
async function probeSafetensors(read, size, info) {
  const h = await read(0, 8); const n = u64(h, 0, true); if (n > 100 << 20) return;
  const j = JSON.parse(new TextDecoder().decode(await read(8, n)));
  let params = 0, tensors = 0; const types = {};
  for (const [k, v] of Object.entries(j)) { if (k === '__metadata__') continue; tensors++; params += (v.shape || []).reduce((a, b) => a * b, 1); types[v.dtype] = (types[v.dtype] || 0) + 1; }
  info.model = { format: 'safetensors', tensors, params, types, kv: j.__metadata__ || {} };
  void size;
}

/* ---------- tarayıcı desteği için tür dizgisi ---------- */
/** canPlayType ile sorulacak "video/mp4; codecs=..." dizgilerini üretir (codec düzeyinde; kapsayıcıdan bağımsız sorulur). */
export function codecQuery(t) {
  if (!t?.codecs) return '';
  const c = t.codecs;
  if (/^(vp8|vp9|vorbis|theora)$/.test(c) || /^vp09/.test(c)) return `${t.type === 'audio' ? 'audio' : 'video'}/webm; codecs="${c}"`;
  if (c === '1') return 'audio/wav; codecs="1"';
  return `${t.type === 'audio' ? 'audio' : 'video'}/mp4; codecs="${c}"`;
}
export const _test = { mpegHdr, vsize, els, kids, AAC_SR };
