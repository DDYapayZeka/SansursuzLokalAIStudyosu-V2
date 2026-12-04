/* Torrent: kendi dosyalarından .torrent + magnet üretir; .torrent dosyasını ve magnet bağlantısını okur.
   Saf modül (DOM'suz): tarayıcıda ve Node'da aynı kod çalışır, Node'da test edilir.
   - BitTorrent v1 (BEP 3): bencode, parça (piece) SHA-1 özetleri, bilgi kimliği (info hash) = SHA-1(bencode(info)).
   - Çok dosyalı torrent (BEP 3), izleyici listesi (BEP 12), web kaynağı / url-list (BEP 19), özel torrent (BEP 27), magnet (BEP 9).
   - Okurken v2 / karma torrentler (BEP 52) tanınır; v2 kimliği yalnız SHA-256 kullanılabiliyorsa hesaplanır.
   Class torrent indirmez ve paylaşmaz (seed etmez): üretilen .torrent bir torrent istemcisinde açılınca paylaşım başlar. */

const te = new TextEncoder();
const td = new TextDecoder('utf-8');

export class TorrentError extends Error {
  constructor(code, message) { super(message); this.name = 'TorrentError'; this.code = code; }
}

export const MAX_TORRENT_BYTES = 16 * 1048576; /* okunacak .torrent dosyası için üst sınır */
export const TRACKER_RX = /^(?:udp|https?|wss?):\/\/[^\s/?#]+(?::\d{1,5})?(?:\/[^\s]*)?$/i;
export const WEBSEED_RX = /^https?:\/\/[^\s/?#]+(?::\d{1,5})?(?:\/[^\s]*)?$/i;

/* ---------- yardımcılar ---------- */
function concat(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const cmpBytes = (a, b) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
export const toHex = (u8) => { let s = ''; for (const b of u8) s += b.toString(16).padStart(2, '0'); return s; };
const latin = (u8, a, b) => { let s = ''; for (let i = a; i < b; i++) s += String.fromCharCode(u8[i]); return s; };
const isDict = (v) => v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array);
const str = (v) => (v instanceof Uint8Array ? td.decode(v) : typeof v === 'string' ? v : undefined);

export function fmtSize(n) {
  if (!Number.isFinite(n) || n < 0) return '';
  const u = ['bayt', 'KB', 'MB', 'GB', 'TB']; let i = 0; let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return i === 0 ? `${n} bayt` : `${v.toFixed(v >= 100 ? 0 : 1).replace('.', ',')} ${u[i]}`;
}

/* ---------- SHA-1: varsa WebCrypto, yoksa (ör. düz http ile açılan yerel ağ adresi) saf JS ---------- */
const subtle = () => (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) || null;
export function sha1Sync(u8) {
  const len = u8.length, words = ((len + 8) >> 6) + 1, w = new Uint32Array(words * 16);
  for (let i = 0; i < len; i++) w[i >> 2] |= u8[i] << (24 - (i & 3) * 8);
  w[len >> 2] |= 0x80 << (24 - (len & 3) * 8);
  w[words * 16 - 1] = (len * 8) >>> 0; w[words * 16 - 2] = Math.floor((len * 8) / 0x100000000);
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const x = new Uint32Array(80);
  for (let b = 0; b < w.length; b += 16) {
    for (let t = 0; t < 16; t++) x[t] = w[b + t];
    for (let t = 16; t < 80; t++) { const v = x[t - 3] ^ x[t - 8] ^ x[t - 14] ^ x[t - 16]; x[t] = (v << 1) | (v >>> 31); }
    let a = h0, bb = h1, c = h2, d = h3, e = h4;
    for (let t = 0; t < 80; t++) {
      const f = t < 20 ? ((bb & c) | (~bb & d)) + 0x5a827999 : t < 40 ? (bb ^ c ^ d) + 0x6ed9eba1 : t < 60 ? ((bb & c) | (bb & d) | (c & d)) + 0x8f1bbcdc : (bb ^ c ^ d) + 0xca62c1d6;
      const tmp = (((a << 5) | (a >>> 27)) + f + e + x[t]) | 0;
      e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = tmp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  const out = new Uint8Array(20); const dv = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((h, i) => dv.setUint32(i * 4, h >>> 0));
  return out;
}
export async function sha1(u8) {
  const s = subtle();
  if (s) { try { return new Uint8Array(await s.digest('SHA-1', u8)); } catch { /* bazı ortamlarda SHA-1 kapalı olabilir */ } }
  return sha1Sync(u8);
}
async function sha256(u8) { const s = subtle(); if (!s) return null; try { return new Uint8Array(await s.digest('SHA-256', u8)); } catch { return null; } }

/* ---------- bencode ---------- */
const B_I = 0x69, B_L = 0x6c, B_D = 0x64, B_E = 0x65, COLON = 0x3a;
/** Değeri bencode baytlarına çevirir. Sayılar tamsayı olmalı; sözlük anahtarları bayt sırasına göre dizilir (BEP 3). */
export function bencode(v) { const out = []; enc(v, out); return concat(out); }
function enc(v, out) {
  if (typeof v === 'number') { if (!Number.isSafeInteger(v)) throw new TypeError('bencode: yalnız tamsayı yazılabilir'); out.push(te.encode(`i${v}e`)); return; }
  if (typeof v === 'bigint') { out.push(te.encode(`i${v}e`)); return; }
  if (typeof v === 'string') v = te.encode(v);
  if (v instanceof Uint8Array) { out.push(te.encode(`${v.length}:`), v); return; }
  if (Array.isArray(v)) { out.push(Uint8Array.of(B_L)); for (const x of v) enc(x, out); out.push(Uint8Array.of(B_E)); return; }
  if (isDict(v)) {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined && v[k] !== null).map((k) => [te.encode(k), k]).sort((a, b) => cmpBytes(a[0], b[0]));
    out.push(Uint8Array.of(B_D));
    for (const [kb, k] of keys) { out.push(te.encode(`${kb.length}:`), kb); enc(v[k], out); }
    out.push(Uint8Array.of(B_E)); return;
  }
  throw new TypeError('bencode: desteklenmeyen değer');
}

/** bencode çözer. Bayt dizileri Uint8Array, sözlükler prototipsiz nesne döner.
 *  Üst düzey "info" sözlüğünün özgün bayt aralığı `infoRange` olarak verilir (bilgi kimliği özgün baytlardan hesaplanır). */
export function bdecode(u8, { maxDepth = 64, maxItems = 2_000_000 } = {}) {
  if (!(u8 instanceof Uint8Array)) u8 = new Uint8Array(u8);
  let p = 0, items = 0, infoRange = null;
  const bad = (why) => new TorrentError('BAD_BENCODE', `Dosya bozuk ya da torrent değil (${why}, bayt ${p}).`);
  function val(depth) {
    if (depth > maxDepth) throw bad('çok derin iç içe yapı');
    if (++items > maxItems) throw bad('çok fazla öğe');
    if (p >= u8.length) throw bad('beklenmedik son');
    const c = u8[p];
    if (c === B_I) {
      const e = u8.indexOf(B_E, p + 1); if (e < 0 || e - p > 40) throw bad('sayı bitmiyor');
      const s = latin(u8, p + 1, e); if (!/^-?(?:0|[1-9]\d*)$/.test(s) || s === '-0') throw bad('geçersiz sayı');
      p = e + 1; const n = Number(s); return Number.isSafeInteger(n) ? n : BigInt(s);
    }
    if (c >= 0x30 && c <= 0x39) {
      const colon = u8.indexOf(COLON, p); if (colon < 0 || colon - p > 12) throw bad('dizi uzunluğu okunamadı');
      const s = latin(u8, p, colon); if (!/^(?:0|[1-9]\d*)$/.test(s)) throw bad('geçersiz dizi uzunluğu');
      const start = colon + 1, n = Number(s); if (start + n > u8.length) throw bad('dizi dosyanın dışına taşıyor');
      p = start + n; return u8.subarray(start, p);
    }
    if (c === B_L) {
      p++; const a = [];
      while (true) { if (p >= u8.length) throw bad('liste bitmiyor'); if (u8[p] === B_E) { p++; return a; } a.push(val(depth + 1)); }
    }
    if (c === B_D) {
      p++; const o = Object.create(null);
      while (true) {
        if (p >= u8.length) throw bad('sözlük bitmiyor');
        if (u8[p] === B_E) { p++; return o; }
        if (!(u8[p] >= 0x30 && u8[p] <= 0x39)) throw bad('sözlük anahtarı dizi değil');
        const k = td.decode(val(depth + 1));
        const at = p; const v = val(depth + 1);
        if (depth === 0 && k === 'info' && isDict(v)) infoRange = [at, p];
        o[k] = v;
      }
    }
    throw bad('bilinmeyen işaret');
  }
  const value = val(0);
  while (p < u8.length && (u8[p] === 0x0a || u8[p] === 0x0d || u8[p] === 0x20)) p++; /* sondaki satır sonu zararsız */
  if (p !== u8.length) throw bad('sonda fazladan veri');
  return { value, infoRange };
}

/* ---------- magnet ---------- */
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(s) {
  const out = []; let bits = 0, val = 0;
  for (const ch of s.toLowerCase()) { const i = B32.indexOf(ch); if (i < 0) return null; val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Uint8Array.from(out);
}
const uniq = (a) => [...new Set(a)];
/** Magnet bağlantısı kurar (BEP 9). */
export function makeMagnet({ infoHash, infoHashV2, name, trackers = [], webSeeds = [], length } = {}) {
  const q = [];
  if (infoHash) q.push(`xt=urn:btih:${infoHash}`);
  if (infoHashV2) q.push(`xt=urn:btmh:1220${infoHashV2}`);
  if (name) q.push(`dn=${encodeURIComponent(name)}`);
  if (Number.isSafeInteger(length) && length > 0) q.push(`xl=${length}`);
  for (const t of uniq(trackers)) q.push(`tr=${encodeURIComponent(t)}`);
  for (const w of uniq(webSeeds)) q.push(`ws=${encodeURIComponent(w)}`);
  return `magnet:?${q.join('&')}`;
}
/** Magnet bağlantısını okur. Torrent kimliği (btih/btmh) yoksa hata verir. */
export function parseMagnet(uri) {
  const s = String(uri || '').trim();
  if (!/^magnet:\?/i.test(s)) throw new TorrentError('BAD_MAGNET', 'Magnet bağlantısı “magnet:?” ile başlar.');
  if (s.length > 16384) throw new TorrentError('BAD_MAGNET', 'Magnet bağlantısı çok uzun.');
  const out = { infoHash: null, infoHashV2: null, name: '', trackers: [], webSeeds: [], length: null };
  for (const part of s.slice(8).split('&')) {
    const i = part.indexOf('='); if (i < 1) continue;
    const k = part.slice(0, i).toLowerCase().replace(/\.\d+$/, '');
    let v; try { v = decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' ')).trim(); } catch { continue; }
    let m;
    if (k === 'xt') {
      if ((m = v.match(/^urn:btih:([0-9a-f]{40})$/i))) out.infoHash = m[1].toLowerCase();
      else if ((m = v.match(/^urn:btih:([a-z2-7]{32})$/i))) { const b = base32(m[1]); if (b?.length === 20) out.infoHash = toHex(b); }
      else if ((m = v.match(/^urn:btmh:1220([0-9a-f]{64})$/i))) out.infoHashV2 = m[1].toLowerCase();
    } else if (k === 'dn') out.name = v.slice(0, 1000);
    else if (k === 'tr' && TRACKER_RX.test(v)) out.trackers.push(v);
    else if (k === 'ws' && WEBSEED_RX.test(v)) out.webSeeds.push(v);
    else if (k === 'xl' && /^\d{1,16}$/.test(v)) out.length = Number(v);
  }
  out.trackers = uniq(out.trackers).slice(0, 100); out.webSeeds = uniq(out.webSeeds).slice(0, 50);
  if (!out.infoHash && !out.infoHashV2) throw new TorrentError('BAD_MAGNET', 'Bu magnet bağlantısında torrent kimliği (urn:btih) yok.');
  return out;
}
/** Metnin içindeki ilk magnet bağlantısı (yoksa null). */
export const findMagnet = (t) => String(t || '').match(/magnet:\?[^\s<>"'`]+/i)?.[0] || null;

/* ---------- .torrent okuma ---------- */
const nonNeg = (n) => (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) || (typeof n === 'bigint' && n >= 0n);
const num = (n) => (typeof n === 'bigint' ? Number(n) : n);
function v2Files(tree, prefix, out, depth = 0) {
  if (depth > 64 || !isDict(tree)) return;
  for (const [k, v] of Object.entries(tree)) {
    if (k === '' && isDict(v) && nonNeg(v.length)) { out.push({ path: prefix, length: num(v.length) }); continue; }
    if (out.length > 200000) return;
    v2Files(v, [...prefix, k], out, depth + 1);
  }
}
/** .torrent dosyasını okur: ad, dosyalar, boyut, parça bilgisi, bilgi kimliği, izleyiciler, web kaynakları, magnet. */
export async function parseTorrent(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!u8.length) throw new TorrentError('NOT_TORRENT', 'Dosya boş.');
  if (u8.length > MAX_TORRENT_BYTES) throw new TorrentError('TOO_BIG', `Torrent dosyası çok büyük (${fmtSize(u8.length)}); en fazla ${fmtSize(MAX_TORRENT_BYTES)} okunur.`);
  if (u8[0] !== B_D) throw new TorrentError('NOT_TORRENT', 'Bu bir torrent dosyası değil.');
  const { value: t, infoRange } = bdecode(u8);
  if (!isDict(t) || !isDict(t.info) || !infoRange) throw new TorrentError('NOT_TORRENT', 'Bu bir torrent dosyası değil (info bölümü yok).');
  const info = t.info;
  const name = (str(info['name.utf-8']) ?? str(info.name) ?? '').trim();
  if (!name) throw new TorrentError('NOT_TORRENT', 'Torrentte ad (name) yok.');
  const pieceLength = num(info['piece length']);
  if (!nonNeg(info['piece length']) || pieceLength < 1) throw new TorrentError('NOT_TORRENT', 'Torrentte parça boyutu (piece length) yok.');
  const v1 = info.pieces instanceof Uint8Array, v2 = num(info['meta version']) === 2;
  if (!v1 && !v2) throw new TorrentError('NOT_TORRENT', 'Torrentte parça özetleri (pieces) yok.');
  if (v1 && info.pieces.length % 20) throw new TorrentError('NOT_TORRENT', 'Parça özetleri bozuk (20 baytın katı değil).');
  let files = [];
  if (Array.isArray(info.files)) {
    for (const f of info.files) {
      if (!isDict(f) || !nonNeg(f.length)) throw new TorrentError('NOT_TORRENT', 'Dosya listesinde boyutu olmayan bir öğe var.');
      const attr = str(f.attr) || '';
      const parts = (Array.isArray(f['path.utf-8']) ? f['path.utf-8'] : Array.isArray(f.path) ? f.path : []).map(str).filter((x) => x != null);
      if (!parts.length) throw new TorrentError('NOT_TORRENT', 'Dosya listesinde yolu olmayan bir öğe var.');
      files.push({ path: parts, length: num(f.length), pad: attr.includes('p') });
    }
  } else if (nonNeg(info.length)) files.push({ path: [name], length: num(info.length), pad: false });
  else if (v2 && isDict(info['file tree'])) { v2Files(info['file tree'], [], files); files = files.map((f) => ({ ...f, pad: false })); }
  else throw new TorrentError('NOT_TORRENT', 'Torrentte dosya bilgisi yok.');
  const real = files.filter((f) => !f.pad);
  const length = real.reduce((n, f) => n + f.length, 0);
  const infoBytes = u8.subarray(infoRange[0], infoRange[1]);
  const infoHash = v1 ? toHex(await sha1(infoBytes)) : null;
  const h2 = v2 ? await sha256(infoBytes) : null;
  const infoHashV2 = h2 ? toHex(h2) : null;
  const trackers = [];
  const ann = str(t.announce); if (ann && TRACKER_RX.test(ann)) trackers.push(ann);
  if (Array.isArray(t['announce-list'])) for (const tier of t['announce-list']) for (const x of Array.isArray(tier) ? tier : [tier]) { const s = str(x); if (s && TRACKER_RX.test(s)) trackers.push(s); }
  const ul = t['url-list']; const webSeeds = (Array.isArray(ul) ? ul : ul ? [ul] : []).map(str).filter((s) => s && WEBSEED_RX.test(s));
  const created = num(t['creation date']);
  const out = {
    name, files: real.map(({ path, length: l }) => ({ path, length: l })), fileCount: real.length, length,
    pieceLength, pieceCount: v1 ? info.pieces.length / 20 : Math.ceil(length / pieceLength),
    version: v1 && v2 ? 'hybrid' : v2 ? 'v2' : 'v1', infoHash, infoHashV2,
    private: num(info.private) === 1, trackers: uniq(trackers), webSeeds: uniq(webSeeds),
    comment: str(t['comment.utf-8']) ?? str(t.comment) ?? '', createdBy: str(t['created by']) || '',
    creationDate: Number.isSafeInteger(created) && created > 0 ? new Date(created * 1000) : null,
    multi: Array.isArray(info.files) || (v2 && !nonNeg(info.length) && real.length !== 1),
  };
  out.magnet = makeMagnet({ infoHash, infoHashV2, name, trackers: out.trackers, webSeeds: out.webSeeds });
  return out;
}

/* ---------- .torrent oluşturma ---------- */
/** Parça boyutu: 16 KiB–16 MiB arasında ikinin kuvveti, en çok ~2000 parça olacak biçimde. */
export function autoPieceLength(total) {
  let pl = 16384;
  while (pl < 16 * 1048576 && total / pl > 2000) pl *= 2;
  return pl;
}
const BAD_PART = /[\u0000-\u001f\u007f/\\]/g;
/** Yol parçasını güvenli yapar: denetim karakterleri ve bölü işaretleri "_" olur; "." ve ".." kabul edilmez. */
export function cleanPart(s) {
  const v = String(s ?? '').replace(BAD_PART, '_').trim();
  if (!v || v === '.' || v === '..') throw new TorrentError('BAD_PATH', `Geçersiz dosya ya da klasör adı: “${s}”.`);
  if (te.encode(v).length > 255) throw new TorrentError('BAD_PATH', `Ad çok uzun (255 bayttan fazla): “${v.slice(0, 40)}…”.`);
  return v;
}
/** Oluşturma ayarlarını denetler; [{field, message}] döner (boşsa geçerli). */
export function validateOptions({ name, trackers = [], webSeeds = [], comment = '', private: priv = false } = {}, { single = false } = {}) {
  const errs = [];
  if (!single) { try { cleanPart(name); } catch (e) { errs.push({ field: 'name', message: name ? e.message : 'Torrent adını yaz (birden çok dosyada klasör adı olur).' }); } }
  if (trackers.length > 50) errs.push({ field: 'trackers', message: 'En fazla 50 izleyici yazılabilir.' });
  const badT = trackers.find((t) => !TRACKER_RX.test(t)); if (badT) errs.push({ field: 'trackers', message: `İzleyici adresi geçersiz: “${badT}” (udp://, http(s):// ya da wss:// ile başlamalı).` });
  if (webSeeds.length > 20) errs.push({ field: 'webSeeds', message: 'En fazla 20 web kaynağı yazılabilir.' });
  const badW = webSeeds.find((w) => !WEBSEED_RX.test(w)); if (badW) errs.push({ field: 'webSeeds', message: `Web kaynağı adresi geçersiz: “${badW}” (http:// ya da https:// ile başlamalı).` });
  if (String(comment).length > 2000) errs.push({ field: 'comment', message: 'Açıklama en fazla 2000 karakter olabilir.' });
  if (priv && !trackers.length) errs.push({ field: 'trackers', message: 'Özel torrentte en az bir izleyici gerekir (DHT kapalı olduğu için eşler başka yoldan bulunamaz).' });
  return errs;
}
const splitLines = (s) => String(s || '').split(/[\r\n]+/).map((x) => x.trim()).filter(Boolean);
export { splitLines };

/**
 * Kendi dosyalarından torrent üretir.
 * entries: [{ path: ['klasör', 'a.txt'], size, read(start, end) => Promise<Uint8Array> }]
 *   Tek öğe ve tek parçalı yol → tek dosyalı torrent (adı dosyanın adıdır). Aksi hâlde çok dosyalı; `name` klasör adıdır.
 * Dönen: { torrent: Uint8Array, infoHash, magnet, name, length, pieceLength, pieceCount, files, trackers, webSeeds, private }
 */
export async function createTorrent(entries, opts = {}) {
  const { trackers = [], webSeeds = [], comment = '', private: priv = false, createdBy = 'Class', creationDate = Math.floor(Date.now() / 1000), onProgress, signal } = opts;
  if (!Array.isArray(entries) || !entries.length) throw new TorrentError('NO_FILES', 'Torrent için en az bir dosya seç.');
  if (entries.length > 20000) throw new TorrentError('TOO_MANY', 'Bir torrente en fazla 20.000 dosya konabilir.');
  const list = entries.map((e) => {
    const path = (Array.isArray(e.path) ? e.path : String(e.path || '').split('/')).filter((x) => x !== '').map(cleanPart);
    if (!path.length) throw new TorrentError('BAD_PATH', 'Adı olmayan bir dosya var.');
    if (!Number.isSafeInteger(e.size) || e.size < 0) throw new TorrentError('BAD_SIZE', `${path.join('/')}: dosya boyutu okunamadı.`);
    if (typeof e.read !== 'function') throw new TypeError('entry.read gerekli');
    return { path, size: e.size, read: e.read };
  });
  const single = list.length === 1 && list[0].path.length === 1;
  const name = single ? list[0].path[0] : opts.name;
  const errs = validateOptions({ name, trackers, webSeeds, comment, private: priv }, { single });
  if (errs.length) throw Object.assign(new TorrentError('BAD_OPTIONS', errs[0].message), { errors: errs });
  const cleanName = cleanPart(name);
  list.sort((a, b) => { const x = a.path.join('/'), y = b.path.join('/'); return x < y ? -1 : x > y ? 1 : 0; });
  for (let i = 1; i < list.length; i++) if (list[i].path.join('/') === list[i - 1].path.join('/')) throw new TorrentError('DUPLICATE', `Aynı yolda iki dosya var: ${list[i].path.join('/')}.`);
  const total = list.reduce((n, e) => n + e.size, 0);
  if (!total) throw new TorrentError('EMPTY', 'Dosyaların hepsi boş (0 bayt); boş dosyalardan torrent yapılamaz.');
  const pl = opts.pieceLength || autoPieceLength(total);
  if (!Number.isInteger(Math.log2(pl)) || pl < 16384 || pl > 64 * 1048576) throw new TorrentError('BAD_OPTIONS', 'Parça boyutu 16 KiB ile 64 MiB arasında ikinin kuvveti olmalı.');
  const piece = new Uint8Array(pl); let fill = 0, done = 0; const hashes = [];
  onProgress?.(0, total);
  for (const e of list) {
    let off = 0;
    while (off < e.size) {
      if (signal?.aborted) throw new TorrentError('ABORT', 'Durduruldu.');
      const n = Math.min(pl - fill, e.size - off);
      let buf; try { buf = await e.read(off, off + n); } catch (er) { throw new TorrentError('READ', `${e.path.join('/')} okunamadı: ${er?.message || er}`); }
      if (!(buf instanceof Uint8Array) || buf.length !== n) throw new TorrentError('READ', `${e.path.join('/')} okunamadı (dosya seçildikten sonra değişmiş ya da silinmiş olabilir).`);
      piece.set(buf, fill); fill += n; off += n; done += n;
      if (fill === pl) { hashes.push(await sha1(piece)); fill = 0; }
      onProgress?.(done, total);
    }
  }
  if (fill) hashes.push(await sha1(piece.subarray(0, fill)));
  const info = single
    ? { length: total, name: cleanName, 'piece length': pl, pieces: concat(hashes) }
    : { files: list.map((e) => ({ length: e.size, path: e.path })), name: cleanName, 'piece length': pl, pieces: concat(hashes) };
  if (priv) info.private = 1;
  const tr = uniq(trackers), ws = uniq(webSeeds);
  const meta = { info };
  if (tr.length) { meta.announce = tr[0]; if (tr.length > 1) meta['announce-list'] = tr.map((x) => [x]); }
  if (ws.length) meta['url-list'] = ws.length === 1 ? ws[0] : ws;
  if (comment) meta.comment = String(comment);
  if (createdBy) meta['created by'] = createdBy;
  if (creationDate != null) meta['creation date'] = creationDate;
  const infoHash = toHex(await sha1(bencode(info)));
  return {
    torrent: bencode(meta), infoHash, name: cleanName, length: total, pieceLength: pl, pieceCount: hashes.length,
    files: list.map((e) => ({ path: single ? [cleanName] : e.path, length: e.size })), multi: !single,
    trackers: tr, webSeeds: ws, private: !!priv,
    magnet: makeMagnet({ infoHash, name: cleanName, trackers: tr, webSeeds: ws, length: total }),
  };
}

/** Tarayıcı File listesini createTorrent girdisine çevirir. Klasör seçildiyse (webkitRelativePath) üst klasör torrent adı olur. */
export function filesToEntries(files) {
  const fs = [...(files || [])];
  const rel = fs.map((f) => String(f.webkitRelativePath || f.name || '').split('/').filter(Boolean));
  const top = rel.length && rel.every((r) => r.length > 1 && r[0] === rel[0][0]) ? rel[0][0] : null;
  const entries = fs.map((f, i) => ({ path: top ? rel[i].slice(1) : rel[i], size: f.size, read: async (s, e) => new Uint8Array(await f.slice(s, e).arrayBuffer()) }));
  return { entries, folder: top, single: entries.length === 1 && entries[0].path.length === 1 && !top };
}

/** Paylaşma adımları (arayüzde ve sohbette aynı metin). */
export function shareSteps({ multi, folder } = {}) {
  return [
    'Torrent dosyasını bilgisayarındaki torrent istemcisinde aç (ör. qBittorrent, Transmission).',
    multi
      ? `Kaydetme yeri olarak${folder ? ` “${folder}” klasörünün bulunduğu üst klasörü` : ' dosyaların bulunduğu klasörü'} seç${folder ? '' : ' (qBittorrent’te “İçerik düzeni: Alt klasör oluşturma” seçeneğiyle)'}; istemci dosyaları denetleyip %100 bulunca paylaşmaya başlar.`
      : 'Kaydetme yeri olarak dosyanın bulunduğu klasörü seç; istemci dosyayı denetleyip %100 bulunca paylaşmaya başlar.',
    'Arkadaşına torrent dosyasını ya da magnet bağlantısını gönder.',
    'Senin istemcin açık ve internete bağlıyken indirebilirler. Web kaynağı eklediysen o adres de indirme kaynağı olur.',
  ];
}
