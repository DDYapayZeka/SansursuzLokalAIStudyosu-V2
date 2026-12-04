/* Wayback Machine (Internet Archive) indirici — saf mantık, tarayıcıda ve Node'da aynı çalışır.
   - Hedef çözümleme: "example.com", "https://example.com/blog/", yapıştırılmış web.archive.org adresi, tarih ("2015", "Mart 2015", "01.03.2015")
   - CDX sorgusu (arşivdeki kopyaların listesi) → her adres için tek kopya seçimi (en yeni / tarihe en yakın)
   - ZIP içi yerel yollar (çakışmasız, Windows'ta da geçerli), çevrimdışı gezinti için bağlantı düzeltme (bayt korunur)
   - Nazik indirme: az eşzamanlılık, 429/503'te bekle-yeniden dene, boyut sınırları, iptal
   - Kaynak listesi (WAYBACK-BILGI.txt + wayback-liste.csv): her dosyanın asıl adresi, arşiv tarihi ve arşiv bağlantısı
   Ağ erişimi dışarıdan verilir (fetch işlevi): tarayıcı doğrudan ya da Class yerel sunucusu üzerinden. */

export const WB = 'https://web.archive.org';
export class WaybackError extends Error {
  constructor(code, message, extra = {}) { super(message); this.name = 'WaybackError'; this.code = code; Object.assign(this, extra); }
}

/* ---------- zaman damgaları ---------- */
const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const AY_RX = '(ocak|şubat|subat|mart|nisan|mayıs|mayis|haziran|temmuz|ağustos|agustos|eylül|eylul|ekim|kasım|kasim|aralık|aralik)';
const ayNo = (s) => { const n = String(s).toLocaleLowerCase('tr').replace('subat', 'şubat').replace('mayis', 'mayıs').replace('agustos', 'ağustos').replace('eylul', 'eylül').replace('kasim', 'kasım').replace('aralik', 'aralık'); return AYLAR.indexOf(n) + 1; };
const p2 = (n) => String(n).padStart(2, '0');
const validTs = (ts) => /^\d{4,14}$/.test(ts) && +ts.slice(0, 4) >= 1991 && (ts.length < 6 || (+ts.slice(4, 6) >= 1 && +ts.slice(4, 6) <= 12)) && (ts.length < 8 || (+ts.slice(6, 8) >= 1 && +ts.slice(6, 8) <= 31));
/** 14 haneli zaman damgası → Date (UTC). Eksik haneler dönemin başı sayılır. */
export function tsDate(ts) {
  const s = String(ts || '').replace(/\D/g, ''); if (s.length < 4) return null;
  const y = +s.slice(0, 4), mo = +(s.slice(4, 6) || 1), d = +(s.slice(6, 8) || 1), h = +(s.slice(8, 10) || 0), mi = +(s.slice(10, 12) || 0), se = +(s.slice(12, 14) || 0);
  const t = Date.UTC(y, mo - 1, d, h, mi, se); return Number.isNaN(t) ? null : new Date(t);
}
/** "2015-03-01" */
export const isoDate = (ts) => { const d = tsDate(ts); return d ? `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}` : ''; };
/** "1 Mart 2015, 14:03 (UTC)" — saat yoksa yalnız tarih */
export function fmtTs(ts) {
  const s = String(ts || ''); const d = tsDate(s); if (!d) return '';
  const ay = AYLAR[d.getUTCMonth()]; const Ay = ay[0].toLocaleUpperCase('tr') + ay.slice(1);
  if (s.length <= 4) return String(d.getUTCFullYear());
  if (s.length <= 6) return `${Ay} ${d.getUTCFullYear()}`;
  const day = `${d.getUTCDate()} ${Ay} ${d.getUTCFullYear()}`;
  return s.length >= 12 ? `${day}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} (UTC)` : day;
}
/** Dönemin sonu: "2015" → "20151231235959" */
export function tsEnd(ts) {
  const s = String(ts); if (s.length >= 14) return s.slice(0, 14);
  const y = +s.slice(0, 4), mo = s.length >= 6 ? +s.slice(4, 6) : 12;
  const d = s.length >= 8 ? +s.slice(6, 8) : new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return `${y}${p2(mo)}${p2(d)}` + (s.length >= 10 ? s.slice(8).padEnd(6, '9').replace(/^(\d\d)(\d\d)(\d\d)$/, (_, h, m, x) => `${h}${m > '59' ? '59' : m}${x > '59' ? '59' : x}`) : '235959');
}

/**
 * Yazıdaki tarih: "2015", "2015'teki", "Mart 2015", "1 Mart 2015", "2015-03-01", "01.03.2015", "2015/03".
 * Dönen: { ts: '2015' | '201503' | '20150301', label } ya da null. Adresin içindeki sayılar sayılmaz.
 */
export function parseWhen(text) {
  const t = String(text || '').replace(/(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?/gi, ' ');
  let m = t.match(/(?:^|\D)(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?!\d)/);
  if (m) { const ts = m[1] + p2(m[2]) + (m[3] ? p2(m[3]) : ''); if (validTs(ts)) return { ts, label: fmtTs(ts) }; }
  m = t.match(/(?:^|\D)(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)/);
  if (m) { const ts = m[3] + p2(m[2]) + p2(m[1]); if (validTs(ts)) return { ts, label: fmtTs(ts) }; }
  m = t.match(new RegExp(`(?:^|[^\\d\\p{L}])(?:(\\d{1,2})\\s+)?${AY_RX}\\s+(\\d{4})(?!\\d)`, 'iu'));
  if (m) { const ts = m[3] + p2(ayNo(m[2])) + (m[1] ? p2(m[1]) : ''); if (validTs(ts)) return { ts, label: fmtTs(ts) }; }
  m = t.match(/(?:^|[^\d\p{L}])((?:199[1-9]|20\d\d))(?:\s*['’]?\s*(?:te|ta|de|da|teki|taki|deki|daki|ten|tan|den|dan|yılı(?:ndaki|nda)?|senesi(?:ndeki|nde)?))?(?![\d\p{L}])/iu);
  if (m) { const y = +m[1]; if (y <= new Date().getUTCFullYear()) return { ts: m[1], label: m[1] }; }
  return null;
}

/* ---------- hedef ---------- */
const HOST_RX = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i;
const LOCAL_RX = /^(?:localhost|.*\.local|.*\.internal|.*\.lan)$/i;
/** Wayback adresinden asıl adres ve zaman damgası: https://web.archive.org/web/20150301000000id_/http://x.com/ */
export function fromWaybackUrl(u) {
  const m = String(u || '').match(/^(?:https?:\/\/)?(?:web\.)?archive\.org\/web\/(\d{1,14})?(?:\*|[a-z]{2}_)?\/+(.+)$/i);
  if (!m) return null;
  let orig = m[2]; if (!/^https?:/i.test(orig)) orig = 'http://' + orig; orig = orig.replace(/^(https?):\/+/i, '$1://');
  return { ts: m[1] && validTs(m[1]) ? m[1] : '', original: orig };
}
/**
 * Yazılan hedefi çözer. Dönen: { url, host, path, root, ts? }  (url: şemalı, normalleştirilmiş)
 * Hatalar: BAD_TARGET (adres yok/geçersiz), LOCAL_TARGET (yerel ağ adresi; arşivde olmaz)
 */
export function parseTarget(input) {
  const raw = String(input || '').trim();
  const wb = raw.match(/(?:https?:\/\/)?(?:web\.)?archive\.org\/web\/\S+/i);
  let cand = '', ts = '';
  if (wb) { const r = fromWaybackUrl(wb[0].replace(/[.,;:!?)\]»”'’]+$/, '')); if (r) { cand = r.original; ts = r.ts; } }
  if (!cand && /(?:^|[\s/])(?:localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?=[:/\s'’]|$)/i.test(raw)) throw new WaybackError('LOCAL_TARGET', 'Yerel ağ ve IP adresleri Wayback arşivinde bulunmaz; bir web sitesi adresi yaz.');
  if (!cand) {
    const m = raw.match(/https?:\/\/[^\s<>"']+/i) || raw.match(/(?:^|[\s(«"“'])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s<>"']*)?)/i);
    if (!m) throw new WaybackError('BAD_TARGET', 'Arşivde aranacak bir site ya da sayfa adresi yaz (ör. example.com ya da https://example.com/blog/).');
    cand = (m[1] || m[0]);
  }
  /* Türkçe ek ve noktalama: "example.com'u", "example.com’dan", "example.com." */
  cand = cand.replace(/['’](?:[a-zçğıöşü]{1,6})$/i, '').replace(/[.,;:!?)\]»”'’]+$/, '');
  if (!/^https?:\/\//i.test(cand)) cand = 'http://' + cand;
  let u; try { u = new URL(cand); } catch { throw new WaybackError('BAD_TARGET', `“${cand}” geçerli bir adres değil.`); }
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (/^\d+\.\d+\.\d+\.\d+$|^\[/.test(host) || LOCAL_RX.test(host)) throw new WaybackError('LOCAL_TARGET', 'Yerel ağ ve IP adresleri Wayback arşivinde bulunmaz; bir web sitesi adresi yaz.');
  if (!HOST_RX.test(host)) throw new WaybackError('BAD_TARGET', `“${host}” geçerli bir alan adı değil.`);
  if (/(?:^|\.)archive\.org$/.test(host) && !wb) throw new WaybackError('BAD_TARGET', 'Arşivlenmiş sayfanın asıl adresini yaz ya da web.archive.org/web/… bağlantısını yapıştır.');
  u.hash = '';
  const path = u.pathname || '/';
  return { url: u.toString(), host: host.replace(/^www\./, ''), path, root: path === '/' && !u.search, ...(ts ? { ts } : {}) };
}

/* ---------- dosya türleri ---------- */
export const KINDS = {
  pages: { label: 'Sayfalar', mime: /^(?:text\/html|application\/xhtml\+xml)$/i, ext: /\.(?:html?|xhtml|php\d?|aspx?|jsp|cfm|shtml)$/i },
  assets: { label: 'Görsel, stil ve betik', mime: /^(?:text\/css|(?:application|text)\/(?:x-)?(?:javascript|ecmascript)|image\/|font\/|application\/(?:font-woff2?|x-font-[\w-]+|vnd\.ms-fontobject))/i, ext: /\.(?:css|m?js|png|jpe?g|gif|webp|svg|ico|bmp|avif|woff2?|ttf|otf|eot)$/i },
  docs: { label: 'Belgeler (PDF, Office, EPUB, metin)', mime: /^(?:application\/(?:pdf|msword|rtf|epub\+zip|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-(?:excel|powerpoint)|vnd\.oasis\.opendocument\.[\w.]+)|text\/plain)$/i, ext: /\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|epub|txt)$/i },
  media: { label: 'Ses ve video', mime: /^(?:audio|video)\//i, ext: /\.(?:mp3|ogg|oga|opus|m4a|wav|flac|mp4|webm|ogv|mov)$/i },
};
export const KIND_IDS = Object.keys(KINDS);
/** Bir CDX satırının türü (mimetype; yoksa/yanlışsa uzantı) — 'pages' | 'assets' | 'docs' | 'media' | 'other' */
export function kindOf(row) {
  const mt = String(row?.mimetype || '').toLowerCase().split(';')[0].trim();
  for (const k of KIND_IDS) if (KINDS[k].mime.test(mt)) return k;
  let p = ''; try { p = new URL(row.original).pathname; } catch { p = String(row?.original || ''); }
  for (const k of KIND_IDS) if (KINDS[k].ext.test(p)) return k;
  if (/\/$/.test(p) && /^(?:unk|)$/.test(mt)) return 'pages';
  return 'other';
}

/* ---------- adres anahtarı ---------- */
/** Aynı adresin farklı yazımları (http/https, www, :80, sonda #) tek anahtara iner. */
export function urlKey(original) {
  let u; try { u = new URL(/^https?:\/\//i.test(original) ? original : 'http://' + original); } catch { return String(original || '').toLowerCase(); }
  const host = u.hostname.toLowerCase().replace(/^www\d?\./, '');
  const port = u.port && !['80', '443'].includes(u.port) ? ':' + u.port : '';
  let path = u.pathname || '/'; try { path = encodeURI(decodeURI(path)); } catch {}
  return host + port + path + (u.search && u.search !== '?' ? u.search : '');
}

/* ---------- CDX ---------- */
const kindsMime = (kinds) => {
  const parts = { pages: 'text/html|application/xhtml\\+xml', docs: 'application/pdf|application/msword|application/rtf|application/epub\\+zip|application/vnd\\..*|text/plain', media: '(?:audio|video)/.*', assets: 'text/css|(?:application|text)/(?:x-)?(?:javascript|ecmascript)|image/.*|font/.*|application/(?:font|x-font).*' };
  if (!kinds?.length || kinds.length >= KIND_IDS.length) return '';
  return kinds.map((k) => parts[k]).filter(Boolean).join('|');
};
/**
 * CDX sorgu adresi. scope 'site': adresin altındaki her şey (önek), 'page': yalnız o adres.
 * when: { ts } — yalnız o döneme ait kopyalar (yıl/ay/gün). limit: en çok satır (eksi: son N satır).
 */
export function cdxUrl(target, { scope = 'site', when = null, kinds = null, limit = 20000, collapse = 'digest' } = {}) {
  const u = new URL(target.url);
  const host = u.hostname.replace(/^www\./i, '');
  let q;
  if (scope === 'page') q = host + (u.port ? ':' + u.port : '') + u.pathname + u.search;
  else q = host + (u.port ? ':' + u.port : '') + u.pathname.replace(/[^/]*$/, '');
  const p = new URLSearchParams({ url: q, matchType: scope === 'page' ? 'exact' : 'prefix', output: 'json', fl: 'timestamp,original,mimetype,statuscode,digest,length' });
  p.append('filter', 'statuscode:200');
  const mt = scope === 'page' ? '' : kindsMime(kinds); if (mt) p.append('filter', `mimetype:(?:${mt})`);
  p.set('collapse', collapse);
  if (when?.ts) { p.set('from', when.ts); p.set('to', when.ts); }
  /* eksi sınır: son N kayıt (CDX sunucusu bunu destekler); tek sayfanın en yeni kopyası için fastLatest */
  const lim = Math.max(-150000, Math.min(150000, limit | 0)) || 1;
  p.set('limit', String(lim)); if (lim < 0 && scope === 'page') p.set('fastLatest', 'true');
  return `${WB}/cdx/search/cdx?${p}`;
}
/** CDX yanıtı (output=json): ilk satır başlık. Boş yanıt = kayıt yok. */
export function parseCdx(body) {
  let j = body;
  if (typeof body === 'string') { const s = body.trim(); if (!s) return []; try { j = JSON.parse(s); } catch { throw new WaybackError('BAD_CDX', 'Arşiv listesi okunamadı (beklenmeyen yanıt).'); } }
  if (!Array.isArray(j)) throw new WaybackError('BAD_CDX', 'Arşiv listesi okunamadı (beklenmeyen yanıt).');
  if (!j.length) return [];
  const [head, ...rows] = j;
  if (!Array.isArray(head) || !head.includes('timestamp') || !head.includes('original')) throw new WaybackError('BAD_CDX', 'Arşiv listesi okunamadı (başlık satırı yok).');
  const ix = Object.fromEntries(head.map((h, i) => [h, i]));
  return rows.filter((r) => Array.isArray(r) && /^\d{14}$/.test(r[ix.timestamp]) && r[ix.original]).map((r) => ({
    timestamp: r[ix.timestamp], original: r[ix.original], mimetype: ix.mimetype != null ? r[ix.mimetype] || '' : '',
    statuscode: ix.statuscode != null ? r[ix.statuscode] || '' : '200', digest: ix.digest != null ? r[ix.digest] || '' : '', length: ix.length != null ? Number(r[ix.length]) || 0 : 0,
  }));
}

/** Her adres için tek kopya. pick: 'latest' (varsayılan), 'oldest' ya da { near: ts } (zaman damgasına en yakın). */
export function pickSnapshots(rows, { pick = 'latest', kinds = null, max = 300 } = {}) {
  const want = kinds?.length ? new Set(kinds) : null;
  const near = pick && typeof pick === 'object' && pick.near ? tsDate(String(pick.near).padEnd(14, '0'))?.getTime() : null;
  const by = new Map(); const skipped = {};
  for (const r of rows) {
    if (r.statuscode && r.statuscode !== '200') continue;
    if (/^warc\/revisit$/i.test(r.mimetype)) continue;
    const kind = kindOf(r);
    if (want && !want.has(kind)) { skipped[kind] = (skipped[kind] || 0) + 1; continue; }
    const key = urlKey(r.original); const cur = by.get(key);
    const better = !cur ? true
      : near != null ? Math.abs(tsDate(r.timestamp) - near) < Math.abs(tsDate(cur.timestamp) - near)
      : pick === 'oldest' ? r.timestamp < cur.timestamp : r.timestamp > cur.timestamp;
    if (better) by.set(key, { ...r, key, kind });
  }
  /* sayfalar önce (sınır dolarsa sayfalar kalsın), sonra adrese göre */
  const order = { pages: 0, docs: 1, assets: 2, media: 3, other: 4 };
  const all = [...by.values()].sort((a, b) => (order[a.kind] - order[b.kind]) || (a.key.split('/').length - b.key.split('/').length) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { snaps: all.slice(0, Math.max(1, max)), total: all.length, truncated: all.length > max, skipped };
}

/* ---------- arşiv adresleri ---------- */
/** Ham içerik (Wayback araç çubuğu ve adres değişikliği olmadan) */
export const rawUrl = (ts, original) => `${WB}/web/${ts}id_/${original}`;
/** Tarayıcıda görüntülenen arşiv sayfası (alıntıda kullanılacak kalıcı bağlantı) */
export const viewUrl = (ts, original) => `${WB}/web/${ts}/${original}`;

/* ---------- yerel yollar ---------- */
const MIME_EXT = { 'text/html': 'html', 'application/xhtml+xml': 'html', 'text/css': 'css', 'application/javascript': 'js', 'text/javascript': 'js', 'application/x-javascript': 'js', 'application/json': 'json', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'application/pdf': 'pdf', 'text/plain': 'txt', 'application/xml': 'xml', 'text/xml': 'xml', 'application/rss+xml': 'xml', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4', 'font/woff2': 'woff2', 'font/woff': 'woff', 'application/font-woff': 'woff', 'application/epub+zip': 'epub' };
const BAD_CH = /[<>:"\\|?*\u0000-\u001f\u007f]/g;
const RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i;
/** FNV-1a 32 bit (kısa, kararlı ek) */
export function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }
function cleanSeg(seg) {
  let s = seg; try { s = decodeURIComponent(seg); } catch {}
  s = s.replace(/\//g, '_').replace(BAD_CH, '_').replace(/[. ]+$/, '').trim();
  if (!s || s === '.' || s === '..') s = '_';
  if (RESERVED.test(s)) s = '_' + s;
  if (s.length > 100) { const dot = s.lastIndexOf('.'); const ext = dot > 0 && s.length - dot <= 8 ? s.slice(dot) : ''; s = s.slice(0, 90 - ext.length) + '-' + fnv(s) + ext; }
  return s;
}
/** Asıl adres → ZIP içi yol: "example.com/blog/yazi/index.html", "example.com/sayfa.php@id=3.html" */
export function localPath(original, mimetype = '') {
  let u; try { u = new URL(/^https?:\/\//i.test(original) ? original : 'http://' + original); } catch { return '_/' + fnv(String(original)); }
  const host = u.hostname.toLowerCase().replace(/^www\d?\./, '') + (u.port && !['80', '443'].includes(u.port) ? '_' + u.port : '');
  const segs = u.pathname.split('/').filter((s) => s !== '' && s !== '.');
  const mt = String(mimetype).toLowerCase().split(';')[0].trim();
  const isHtml = /^(?:text\/html|application\/xhtml\+xml)$/.test(mt);
  const dirLike = u.pathname.endsWith('/') || !segs.length;
  let last = dirLike ? 'index' : segs.pop();
  const q = u.search && u.search !== '?' ? '@' + u.search.slice(1) : '';
  const hasExt = /\.[a-z0-9]{1,8}$/i.test(last);
  let name = last + q;
  const want = MIME_EXT[mt] || (isHtml ? 'html' : '');
  if (isHtml) {
    if (!hasExt && !q) { if (!dirLike) segs.push(last); name = 'index.html'; }
    else if (!/\.x?html?$/i.test(name)) name += '.html';
  } else if (!hasExt && want) name += '.' + want;
  else if (q && hasExt) name = last.replace(/(\.[a-z0-9]{1,8})$/i, q + '$1');
  return [host, ...segs.map(cleanSeg), cleanSeg(name)].join('/');
}
/** Yolları atar; büyük/küçük harf duyarsız çakışmalarda (Windows, macOS) "-2" eki. Dosya ile aynı adlı klasör çakışması da çözülür. */
export function assignPaths(snaps) {
  const used = new Set(); const dirs = new Set();
  const lc = (p) => p.toLocaleLowerCase('en');
  for (const s of snaps) { const p = localPath(s.original, s.mimetype); const parts = p.split('/'); for (let i = 1; i < parts.length; i++) dirs.add(lc(parts.slice(0, i).join('/'))); }
  for (const s of snaps) {
    let p = localPath(s.original, s.mimetype); let n = 2;
    const bump = (x) => x.replace(/(\.[a-z0-9]{1,8})?$/i, (e) => `-${n}${e || ''}`);
    let c = p; while (used.has(lc(c)) || dirs.has(lc(c))) { c = bump(p); n++; }
    used.add(lc(c)); s.path = c;
  }
  return snaps;
}
/** a/b/c.html'den x/y.css'e göreli yol: "../../x/y.css" */
export function relPath(from, to) {
  const f = from.split('/').slice(0, -1), t = to.split('/');
  let i = 0; while (i < f.length && i < t.length - 1 && f[i] === t[i]) i++;
  return '../'.repeat(f.length - i) + t.slice(i).map((s) => encodeURIComponent(s).replace(/%40/g, '@').replace(/%3D/g, '=')).join('/');
}

/* ---------- bağlantı düzeltme (bayt korunur: latin1 ↔ bayt bire bir) ---------- */
export function bytesToBin(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; }
export function binToBytes(s) { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }
const utf8Fix = (s) => { if (!/[\x80-\xff]/.test(s)) return s; try { return new TextDecoder('utf-8', { fatal: true }).decode(binToBytes(s)); } catch { return s; } };
const unEnt = (s) => s.replace(/&amp;/gi, '&').replace(/&#0*38;/g, '&').replace(/&#x0*26;/gi, '&').replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'");
/**
 * HTML/CSS içindeki bağlantıları çevrimdışı çalışacak biçime çevirir.
 * map: urlKey → yerel yol. İndirilmeyen aynı site bağlantıları arşivdeki sayfaya (web.archive.org) gider; diğerleri dokunulmaz.
 * Dönen: { bytes, changed } — kodlama ne olursa olsun (UTF-8, ISO-8859-9, windows-1254…) değişmeyen baytlar aynı kalır.
 */
export function rewriteLinks(bytes, { type, base, self, map, ts, host }) {
  if (bytes[0] === 0xfe && bytes[1] === 0xff || bytes[0] === 0xff && bytes[1] === 0xfe) return { bytes, changed: 0 }; /* UTF-16: dokunma */
  let s = bytesToBin(bytes); let changed = 0;
  const siteHost = String(host || '').replace(/^www\./, '');
  const fix = (ref) => {
    const r0 = ref.trim(); if (!r0 || /^(?:#|data:|javascript:|mailto:|tel:|about:|blob:)/i.test(r0)) return null;
    let abs; try { abs = new URL(utf8Fix(unEnt(r0)), base); } catch { return null; }
    if (!/^https?:$/.test(abs.protocol)) return null;
    const hash = abs.hash; abs.hash = '';
    const local = map.get(urlKey(abs.toString()));
    if (local) { changed++; return relPath(self, local) + hash; }
    const h = abs.hostname.toLowerCase().replace(/^www\d?\./, '');
    if (siteHost && h === siteHost && ts) { changed++; return viewUrl(ts, abs.toString()) + hash; }
    return null;
  };
  const cssUrls = (txt) => txt.replace(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/gi, (m, q, ref) => { const n = fix(ref); return n == null ? m : `url(${q}${n}${q})`; })
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, ref) => { const n = fix(ref); return n == null ? m : `@import ${q}${n}${q}`; });
  if (type === 'css') s = cssUrls(s);
  else {
    s = s.replace(/(\s(?:href|src|poster|data-src|background|action)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi, (m, pre, dq, sq, uq) => {
      const ref = dq ?? sq ?? uq; const n = fix(ref); if (n == null) return m;
      const out = n.replace(/&/g, '&amp;'); return dq != null ? `${pre}"${out}"` : sq != null ? `${pre}'${out}'` : `${pre}"${out}"`;
    });
    s = s.replace(/(\ssrcset\s*=\s*)(["'])([^"']*)\2/gi, (m, pre, q, val) => {
      let hit = false; const out = val.split(',').map((part) => { const mm = part.match(/^(\s*)(\S+)(.*)$/); if (!mm) return part; const n = fix(mm[2]); if (n == null) return part; hit = true; return mm[1] + n.replace(/&/g, '&amp;') + mm[3]; }).join(',');
      return hit ? `${pre}${q}${out}${q}` : m;
    });
    s = cssUrls(s);
  }
  return { bytes: changed ? binToBytes(s) : bytes, changed };
}

/* ---------- indirme ---------- */
const delay = (ms, signal) => new Promise((res, rej) => {
  if (signal?.aborted) return rej(new WaybackError('ABORT', 'Durduruldu.'));
  const t = setTimeout(() => { signal?.removeEventListener?.('abort', on); res(); }, ms);
  const on = () => { clearTimeout(t); rej(new WaybackError('ABORT', 'Durduruldu.')); };
  signal?.addEventListener?.('abort', on, { once: true });
});
/**
 * Nazik GET: 429/503/502/504'te bekler (Retry-After, en çok 60 sn) ve yeniden dener.
 * fetchFn(url, { signal }) → Response benzeri { ok, status, headers.get, arrayBuffer(), text() }
 */
export async function politeGet(url, { fetchFn, signal, retries = 3, wait = delay, onWait } = {}) {
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw new WaybackError('ABORT', 'Durduruldu.');
    let r;
    try { r = await fetchFn(url, { signal }); } catch (e) {
      if (signal?.aborted || e?.code === 'ABORT') throw new WaybackError('ABORT', 'Durduruldu.');
      if (e instanceof WaybackError) throw e;
      if (attempt >= retries) throw new WaybackError('NETWORK', 'Arşive bağlanılamadı: ' + (e?.message || e));
      await wait(1500 * 2 ** attempt, signal); continue;
    }
    if ([429, 502, 503, 504].includes(r.status) && attempt < retries) {
      const ra = Number(r.headers?.get?.('retry-after')); const ms = Math.min(60000, Number.isFinite(ra) && ra > 0 ? ra * 1000 : 2000 * 2 ** attempt);
      onWait?.(ms, r.status); await wait(ms, signal); continue;
    }
    return r;
  }
}
const statusWhy = (st) => st === 404 ? 'arşivde bu kopya açılamadı (HTTP 404)' : st === 403 ? 'arşiv bu dosyaya erişimi kapatmış (HTTP 403)' : st === 429 ? 'arşiv çok fazla istek dedi (HTTP 429); biraz sonra yeniden dene' : `HTTP ${st}`;
/** CDX listesini getirir ve çözer. Hatalar: EXCLUDED, RATE, CDX_HTTP, BAD_CDX, NETWORK, NO_ACCESS */
export async function listCaptures(target, { fetchFn, signal, scope = 'site', when = null, kinds = null, limit = 20000, collapse = 'digest', onWait } = {}) {
  const url = cdxUrl(target, { scope, when, kinds, limit, collapse });
  const r = await politeGet(url, { fetchFn, signal, onWait });
  const body = await r.text();
  if (r.status === 403 || /AdministrativeAccessControlException|Blocked Site/i.test(body)) throw new WaybackError('EXCLUDED', `${target.host} Wayback Machine’de erişime kapalı (site sahibinin isteğiyle çıkarılmış olabilir).`);
  if (r.status === 429) throw new WaybackError('RATE', 'Wayback Machine çok fazla istek dedi (HTTP 429). Birkaç dakika sonra yeniden dene.');
  if (!r.ok) throw new WaybackError('CDX_HTTP', `Arşiv listesi alınamadı (HTTP ${r.status}).`, { status: r.status });
  const rows = parseCdx(body);
  return { rows, url, truncated: limit > 0 && rows.length >= limit };
}

/**
 * Seçilen kopyaları indirir. Dönen: { files: [{ path, bytes, snap, rewritten }], failed: [{ snap, reason }], bytes }
 * maxBytes: toplam sınır (aşılınca kalanlar "sınır" diye atlanır), fileMax: tek dosya sınırı.
 */
export async function downloadSnaps(snaps, { fetchFn, signal, concurrency = 2, gap = 250, maxBytes = 300 * 1024 * 1024, fileMax = 50 * 1024 * 1024, rewrite = true, host = '', onProgress, onWait, wait = delay } = {}) {
  assignPaths(snaps);
  const files = [], failed = []; let total = 0, done = 0, next = 0, stopBytes = false;
  const one = async (s) => {
    if (stopBytes) { failed.push({ snap: s, reason: 'toplam boyut sınırı doldu' }); return; }
    try {
      const r = await politeGet(rawUrl(s.timestamp, s.original), { fetchFn, signal, onWait, wait });
      if (!r.ok) { failed.push({ snap: s, reason: statusWhy(r.status), status: r.status }); return; }
      const len = Number(r.headers?.get?.('content-length') || 0);
      if (len > fileMax) { failed.push({ snap: s, reason: `dosya çok büyük (${Math.round(len / 1048576)} MB)` }); return; }
      const b = new Uint8Array(await r.arrayBuffer());
      if (b.length > fileMax) { failed.push({ snap: s, reason: `dosya çok büyük (${Math.round(b.length / 1048576)} MB)` }); return; }
      if (total + b.length > maxBytes) { stopBytes = true; failed.push({ snap: s, reason: 'toplam boyut sınırı doldu' }); return; }
      total += b.length; files.push({ path: s.path, bytes: b, snap: s, type: (r.headers?.get?.('content-type') || s.mimetype || '').split(';')[0] });
    } catch (e) {
      if (e?.code === 'ABORT' || signal?.aborted) throw new WaybackError('ABORT', 'Durduruldu.');
      failed.push({ snap: s, reason: e?.message || String(e) });
    } finally { done++; onProgress?.({ done, total: snaps.length, bytes: total, current: s }); }
  };
  const worker = async () => { while (next < snaps.length) { const s = snaps[next++]; await one(s); if (gap && next < snaps.length) await wait(gap, signal); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, concurrency)) }, worker));
  if (rewrite) {
    const map = new Map(files.map((f) => [f.snap.key || urlKey(f.snap.original), f.path]));
    for (const f of files) {
      const type = /html|xhtml/.test(f.type) || f.snap.kind === 'pages' ? 'html' : /css/.test(f.type) || /\.css$/i.test(f.path) ? 'css' : '';
      if (!type) continue;
      const r = rewriteLinks(f.bytes, { type, base: f.snap.original, self: f.path, map, ts: f.snap.timestamp, host });
      f.bytes = r.bytes; f.rewritten = r.changed;
    }
  }
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { files, failed, bytes: total };
}

/* ---------- kaynak listesi ---------- */
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** WAYBACK-BILGI.txt ve wayback-liste.csv içerikleri */
export function manifest({ target, when, files, failed, truncated, total, generated = new Date() }) {
  const lines = [
    'Wayback Machine arşiv indirmesi (Class)',
    '',
    `Site / sayfa: ${target.url}`,
    `Dönem: ${when?.ts ? fmtTs(when.ts) : 'her adresin en yeni kopyası'}`,
    `İndirme tarihi: ${generated.toISOString().slice(0, 10)}`,
    `İndirilen: ${files.length} dosya${failed.length ? ` · alınamayan: ${failed.length}` : ''}${truncated ? ` · arşivde ${total} adres vardı, sınır nedeniyle bir kısmı alındı` : ''}`,
    '',
    'Kaynak: Internet Archive, Wayback Machine (https://web.archive.org/).',
    'İçeriğin telif hakkı asıl sahiplerine aittir; kişisel arşiv, araştırma ve alıntı amacıyla kullan.',
    'Bir sayfaya atıf yaparken aşağıdaki "Arşiv bağlantısı"nı ve arşiv tarihini yaz.',
    'Sayfalar arşivlendiği andaki haliyle gelir; bazı görseller, betikler ya da dinamik içerik arşivde hiç bulunmayabilir.',
    '',
    '--- Dosyalar ---',
    ...files.map((f) => `${f.path}\n  Asıl adres: ${f.snap.original}\n  Arşiv tarihi: ${fmtTs(f.snap.timestamp)}\n  Arşiv bağlantısı: ${viewUrl(f.snap.timestamp, f.snap.original)}`),
  ];
  if (failed.length) lines.push('', '--- Alınamayanlar ---', ...failed.map((x) => `${x.snap.original} (${fmtTs(x.snap.timestamp)}): ${x.reason}`));
  const csv = ['yerel_yol,asil_adres,arsiv_zamani,arsiv_baglantisi,tur,durum',
    ...files.map((f) => [f.path, f.snap.original, f.snap.timestamp, viewUrl(f.snap.timestamp, f.snap.original), f.snap.kind || '', 'indirildi'].map(csvCell).join(',')),
    ...failed.map((x) => ['', x.snap.original, x.snap.timestamp, viewUrl(x.snap.timestamp, x.snap.original), x.snap.kind || '', x.reason].map(csvCell).join(','))].join('\n');
  return { txt: lines.join('\n') + '\n', csv: '\ufeff' + csv + '\n' };
}
/** "example.com-wayback-2015.zip" */
export const zipName = (target, when) => `${(target.host + (target.root ? '' : '-' + (target.path.split('/').filter(Boolean).pop() || ''))).replace(/[^\w.-]+/g, '-').replace(/-+$/, '').slice(0, 60)}-wayback-${when?.ts || 'son'}.zip`;

/* ---------- sayfa metni (kaynak eklemek için; DOM'suz) ---------- */
/** HTML baytlarının kodlaması: Content-Type → <meta charset> → UTF-8 */
export function sniffCharset(bytes, contentType = '') {
  const ct = String(contentType).match(/charset=["']?([\w-]+)/i); if (ct) return ct[1].toLowerCase();
  const head = bytesToBin(bytes.subarray(0, 4096));
  const m = head.match(/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i); return m ? m[1].toLowerCase() : 'utf-8';
}
export function decodeHtml(bytes, contentType = '') {
  const cs = sniffCharset(bytes, contentType);
  try { return new TextDecoder(cs).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

/* ---------- sohbet: seçenekler ve kopya takvimi ---------- */
const MAX_RX = /(?:en\s+(?:fazla|çok)|ilk|sınır(?:ı)?\s*[:=]?|max(?:imum)?)\s*(\d{1,6})\s*(?:dosya|sayfa|adres|tane)?|(\d{1,6})\s*(?:dosya|sayfa|adres|tane)(?:\s*(?:yla|yle|ile|la|le))?\s*(?:sınırla|kadar|yeter)/i;
const RAW_RX = /bağlantı(?:ları|lar|lara)?\s*(?:düzeltme|dokunma|değiştirme|elleme)|olduğu\s+gibi|ham\s+(?:hali(?:yle)?|olarak)/i;
const OLD_RX = /en\s+eski|(?:^|\s)ilk\s+(?:hali|halini|kopya(?:sı|sını)?|sürüm(?:ü|ünü)?)(?![a-zçğıöşü])/i;
export const MAX_FILES = 1000, DEF_FILES = 150;
/**
 * Sohbette yazılan Wayback seçenekleri. Dönen: { max?, rewrite?, pick?: 'oldest', rest }
 *  rest: seçenek sözleri çıkarılmış metin (tarih ararken "en fazla 2000 dosya" yıl sanılmasın)
 */
export function chatOptions(text) {
  const t = String(text || ''); const o = {}; let rest = t;
  const m = t.match(MAX_RX);
  if (m) { o.max = Math.max(1, Math.min(MAX_FILES, +(m[1] || m[2]))); rest = rest.replace(m[0], ' '); }
  if (RAW_RX.test(t)) { o.rewrite = false; rest = rest.replace(RAW_RX, ' '); }
  if (OLD_RX.test(t)) { o.pick = 'oldest'; rest = rest.replace(OLD_RX, ' '); }
  return { ...o, rest };
}
/** Kopya listesi (günde bir) → yıllara göre: [{ year, count, first, last }] (eskiden yeniye) */
export function captureYears(rows) {
  const by = new Map();
  for (const r of rows || []) {
    const ts = String(r.timestamp || ''); if (!/^\d{14}$/.test(ts)) continue;
    const y = ts.slice(0, 4); const e = by.get(y) || { year: y, count: 0, first: ts, last: ts };
    e.count++; if (ts < e.first) e.first = ts; if (ts > e.last) e.last = ts; by.set(y, e);
  }
  return [...by.values()].sort((a, b) => a.year.localeCompare(b.year));
}
