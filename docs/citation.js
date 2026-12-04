/* Bilimsel atıf: kaynak künyesi (cite) modeli, doğrulama, atıf biçimleri (APA 7, MLA 9, Chicago yazar-tarih, Harvard, IEEE),
   BibTeX / RIS dışa aktarımı ve DOI ile künye getirme (Crossref, bulunamazsa OpenAlex).
   Saf modül; Node'da sınanır (tests/citation.test.mjs). Arayüz: docs/srcedit.js.

   Künye UYDURULMAZ: alanlar yalnız kullanıcıdan, DOI kaydından ya da araştırma kipinin veri tabanı kaydından gelir.
   Eksik alan boş kalır; biçimler eksik alanı atlar (yıl yoksa "t.y." / "n.d." yazar). Biçimler her stilin temel kurallarını
   uygular (yaklaşık): editör, çevirmen, baskı, yer bilgisi tutulmaz. */

export const TYPES = [
  ['article', 'Dergi makalesi'], ['book', 'Kitap'], ['chapter', 'Kitap bölümü'], ['conference', 'Bildiri'],
  ['report', 'Rapor / ön baskı'], ['thesis', 'Tez'], ['web', 'Web sayfası'],
];
export const STYLES = [['apa', 'APA 7'], ['mla', 'MLA 9'], ['chicago', 'Chicago (yazar-tarih)'], ['harvard', 'Harvard'], ['ieee', 'IEEE'], ['bibtex', 'BibTeX'], ['ris', 'RIS']];
const TYPE_IDS = new Set(TYPES.map(([k]) => k));

/* ------------ Küçük yardımcılar ------------ */
const str = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
export const DOI_RX = /^10\.\d{4,9}\/\S+$/;
export const cleanDoi = (d) => String(d || '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').replace(/[.,;)\]]+$/, '').toLowerCase();
/** Metinde geçen ilk DOI (adres, "doi:" ya da düz yazım). */
export function extractDoi(text) {
  const m = /(?:doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^\s"'<>]+)/i.exec(String(text || ''));
  return m ? cleanDoi(m[1]) : '';
}
const httpUrl = (u) => { const s = str(u); if (!s) return ''; try { const x = new URL(s); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const dash = (p) => str(p).replace(/\s*[-–—]+\s*/g, '–');
const endP = (s, p = '.') => (/[.?!…]$/.test(s) ? s : s + p);
const ISO_RX = /^(\d{4})-(\d{2})-(\d{2})$/;

/* ------------ Yazar adları ------------ */
const PARTICLE = /^(?:van|von|der|den|de|del|della|da|di|du|la|le|bin|al|el|ter|dos|das)$/i;
/** "Soyad, Ad" · "Ad Soyad" · "{Kurum Adı}" → { family, given } ya da { literal } */
export function parseName(raw) {
  const s = str(raw); if (!s) return null;
  const lit = /^\{(.+)\}$/.exec(s); if (lit) return { literal: str(lit[1]) };
  if (s.includes(',')) { const [f, ...g] = s.split(','); return str(f) ? { family: str(f), given: str(g.join(' ')) } : null; }
  const w = s.split(' ');
  if (w.length === 1) return { family: w[0], given: '' };
  let i = w.length - 1; while (i > 0 && PARTICLE.test(w[i - 1])) i--;
  return { family: w.slice(i).join(' '), given: w.slice(0, i).join(' ') };
}
/** Satır satır (ya da ";" ile ayrılmış) yazar listesi → ad nesneleri */
export const parseAuthors = (text) => String(text || '').split(/\n|;/).map(parseName).filter(Boolean).slice(0, 300);
export const authorLine = (a) => (a.literal ? `{${a.literal}}` : a.given ? `${a.family}, ${a.given}` : a.family);
export const authorsText = (list) => (list || []).map(authorLine).join('\n');
const initials = (given) => str(given).replace(/\./g, ' ').split(/\s+/).filter(Boolean)
  .map((t) => t.split('-').filter(Boolean).map((x) => { const c = [...x][0]; return (c === c.toLowerCase() ? c.toUpperCase() : c) + '.'; }).join('-')).join(' ');
const fam = (a) => a.literal || a.family;
const inv = (a) => (a.literal ? a.literal : a.given ? `${a.family}, ${a.given}` : a.family); /* Soyad, Ad */
const nat = (a) => (a.literal ? a.literal : a.given ? `${a.given} ${a.family}` : a.family); /* Ad Soyad */
const apaN = (a) => (a.literal ? a.literal : a.given ? `${a.family}, ${initials(a.given)}` : a.family); /* Soyad, A. B. */
const ieeeN = (a) => (a.literal ? a.literal : a.given ? `${initials(a.given)} ${a.family}` : a.family); /* A. B. Soyad */

/* ------------ Dil terimleri ------------ */
const MON_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MLA_EN = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const IEEE_EN = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];
const LOC = {
  tr: { amp: 've', and: 've', oxf: '', etal: 'vd.', nd: 't.y.', ndH: 't.y.', vol: 'c.', no: 'sy.', pp: 'ss.', p: 's.', acc: 'Erişim tarihi', avail: 'Erişim adresi', online: 'Çevrimiçi',
    inB: (b) => [I(b), ' içinde'], thesis: { phd: 'Doktora tezi', masters: 'Yüksek lisans tezi', '': 'Tez' } },
  en: { amp: '&', and: 'and', oxf: ',', etal: 'et al.', nd: 'n.d.', ndH: 'no date', vol: 'vol.', no: 'no.', pp: 'pp.', p: 'p.', acc: 'Accessed', avail: 'Available at', online: 'Online',
    inB: (b) => ['In ', I(b)], thesis: { phd: 'Doctoral dissertation', masters: "Master's thesis", '': 'Thesis' } },
};
const loc = (lang) => LOC[lang] || LOC.tr;
const dateOf = (iso) => { const m = ISO_RX.exec(String(iso || '')); return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null; };
const dDMY = (iso, lang, short) => { const t = dateOf(iso); if (!t) return ''; const M = lang === 'en' ? (short ? MLA_EN : MON_EN) : MON_TR; return `${t.d} ${M[t.m]} ${t.y}`; };
const dMDY = (iso, lang, M = MON_EN) => { const t = dateOf(iso); if (!t) return ''; return lang === 'en' ? `${M[t.m]} ${t.d}, ${t.y}` : `${t.d} ${MON_TR[t.m]} ${t.y}`; };

/* ------------ Parçalar: düz metin ya da italik ------------ */
function I(t) { return { i: String(t) }; }
const flat = (a) => a.flat(Infinity).filter((x) => x !== '' && x != null && x !== false);
/** Parçaları düz metne çevirir (italik bilgisi düşer) */
export const partsText = (parts) => flat(parts).map((p) => (typeof p === 'string' ? p : p.i)).join('').replace(/\s+/g, ' ').trim();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Parçaları güvenli HTML'e çevirir (italikler <i>, her şey kaçışlı) */
export const partsHtml = (parts) => flat(parts).map((p) => (typeof p === 'string' ? esc(p) : `<i>${esc(p.i)}</i>`)).join('').replace(/\s+/g, ' ').trim();
/** Boş olmayan öğeleri ayırıcıyla birleştirir */
const join = (items, sep) => { const out = []; for (const x of items) { if (x === '' || x == null || x === false || (Array.isArray(x) && !flat(x).length)) continue; if (out.length) out.push(sep); out.push(x); } return out; };

/* ------------ Künye modeli ------------ */
/** Kullanıcı / servis girdisini temizler. Hiç bilgi yoksa null. */
export function normalizeCite(raw = {}) {
  const c = {
    type: TYPE_IDS.has(raw.type) ? raw.type : 'article',
    authors: (Array.isArray(raw.authors) ? raw.authors.map((a) => (typeof a === 'string' ? parseName(a) : a)).filter((a) => a && (a.literal || a.family)) : parseAuthors(raw.authors))
      .map((a) => (a.literal ? { literal: str(a.literal) } : { family: str(a.family), given: str(a.given) })),
    year: str(raw.year), title: str(raw.title), container: str(raw.container), volume: str(raw.volume), issue: str(raw.issue),
    pages: dash(raw.pages), publisher: str(raw.publisher), doi: cleanDoi(raw.doi), url: str(raw.url), accessed: str(raw.accessed),
    genre: raw.genre === 'phd' || raw.genre === 'masters' ? raw.genre : '',
  };
  if (raw.origin) c.origin = str(raw.origin);
  if (raw.fetchedAt) c.fetchedAt = Number(raw.fetchedAt) || undefined;
  for (const k of Object.keys(c)) if (c[k] === '' || c[k] === undefined) delete c[k];
  if (!c.authors.length) delete c.authors;
  const info = ['authors', 'year', 'container', 'volume', 'issue', 'pages', 'publisher', 'doi', 'url', 'accessed'].some((k) => c[k]);
  return info ? c : null;
}
/** Alan hataları: { alan: 'Türkçe ileti' }. Boşsa geçerli. */
export function validateCite(c, { now = Date.now(), title = '' } = {}) {
  const e = {}, y = new Date(now).getFullYear();
  if (title !== null && !str(title || c?.title)) e.title = 'Başlık gerekli.';
  else if (str(title || c?.title).length > 500) e.title = 'Başlık en çok 500 karakter olabilir.';
  if (!c) return e;
  if (c.year) { if (!/^\d{4}$/.test(c.year)) e.year = 'Yıl 4 haneli olmalı (ör. 2021).'; else if (+c.year < 1000 || +c.year > y + 1) e.year = `Yıl 1000 ile ${y + 1} arasında olmalı.`; }
  if (c.doi && !DOI_RX.test(c.doi)) e.doi = 'Geçerli bir DOI değil (ör. 10.1038/s41586-020-2649-2).';
  if (c.url && !httpUrl(c.url)) e.url = 'Adres http:// ya da https:// ile başlamalı.';
  if (c.pages && !/^[A-Za-z]{0,3}\d+[A-Za-z]?(?:–[A-Za-z]{0,3}\d+[A-Za-z]?)?$/.test(c.pages)) e.pages = 'Sayfa 45–67, 12 ya da e0123 gibi yazılmalı.';
  for (const [k, n] of [['volume', 20], ['issue', 20], ['container', 300], ['publisher', 200]]) if (c[k] && c[k].length > n) e[k] = `En çok ${n} karakter.`;
  if (c.authors?.some((a) => (a.literal || a.family).length > 200 || (a.given || '').length > 200)) e.authors = 'Bir yazar adı en çok 200 karakter olabilir.';
  if (c.accessed) { const t = dateOf(c.accessed); if (!t || Number.isNaN(Date.UTC(t.y, t.m, t.d))) e.accessed = 'Tarih YYYY-AA-GG biçiminde olmalı.'; else if (Date.UTC(t.y, t.m, t.d) > now + 864e5) e.accessed = 'Erişim tarihi gelecekte olamaz.'; }
  return e;
}
/** Künyede kaynak başlığı dışında en az bir gerçek bilgi var mı */
export const hasCite = (c) => Boolean(c && (c.authors?.length || c.year || c.container || c.doi || c.publisher));

/* ------------ Atıf biçimleri ------------ */
const linkOf = (c) => (c.doi ? `https://doi.org/${c.doi}` : httpUrl(c.url));
const isPart = (c) => c.type === 'chapter' || (c.type === 'conference' && c.container);
const yr = (c, L) => c.year || L.nd;
const noProto = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');

function apaAuthors(A, L) {
  const n = A.map(apaN); if (!n.length) return '';
  let s;
  if (n.length === 1) s = n[0];
  else if (n.length <= 20) s = n.slice(0, -1).join(', ') + (L === LOC.en ? `, ${L.amp} ` : ` ${L.amp} `) + n.at(-1);
  else s = n.slice(0, 19).join(', ') + ', … ' + n.at(-1);
  return endP(s);
}
function apa(c, L) {
  const T = c.title || '', au = apaAuthors(c.authors || [], L), Y = `(${yr(c, L)}).`, link = linkOf(c);
  const pp = c.pages ? ` (${c.pages.includes('–') ? L.pp : L.p} ${c.pages})` : '';
  const italT = !['article', 'chapter'].includes(c.type) && !isPart(c);
  const tEl = italT ? [I(T.replace(/[.]$/, '')), /[?!]$/.test(T) ? '' : '.'] : endP(T);
  let body;
  if (c.type === 'article') body = c.container ? [I(c.container), c.volume ? [', ', I(c.volume)] : '', c.issue ? `(${c.issue})` : '', c.pages ? `, ${c.pages}` : '', '.'] : '';
  else if (isPart(c)) body = [L.inB(c.container), pp, '.', c.publisher ? ` ${endP(c.publisher)}` : ''];
  else if (c.type === 'thesis') { tEl.splice(1, 1, ` [${L.thesis[c.genre || '']}${c.publisher ? `, ${c.publisher}` : ''}].`); body = ''; }
  else if (c.type === 'web') body = c.container ? endP(c.container) : '';
  else body = c.publisher ? endP(c.publisher) : '';
  const head = au ? [au, ' ', Y, ' ', tEl] : [tEl, ' ', Y];
  return [head, body ? [' ', body] : '', link ? ` ${link}` : ''];
}
function mlaAuthors(A, L) {
  if (!A.length) return '';
  const s = A.length === 1 ? inv(A[0]) : A.length === 2 ? `${inv(A[0])}${L.oxf} ${L.and} ${nat(A[1])}` : `${inv(A[0])}, ${L.etal}`;
  return endP(s);
}
function mla(c, L, lang) {
  const au = mlaAuthors(c.authors || [], L), link = c.doi ? `https://doi.org/${c.doi}` : httpUrl(c.url) ? noProto(httpUrl(c.url)) : '';
  const quoted = ['article', 'chapter', 'conference', 'web'].includes(c.type);
  const T = quoted ? `“${endP(c.title || '')}”` : [I((c.title || '').replace(/[.]$/, '')), /[?!]$/.test(c.title || '') ? '' : '.'];
  const pg = c.pages ? `${c.pages.includes('–') ? L.pp : L.p} ${c.pages}` : '';
  let cont;
  if (c.type === 'article') cont = join([c.container ? I(c.container) : '', c.volume ? `${L.vol} ${c.volume}` : '', c.issue ? `${L.no} ${c.issue}` : '', c.year, pg, link], ', ');
  else if (isPart(c)) cont = join([I(c.container), c.publisher, c.year, pg, link], ', ');
  else if (c.type === 'thesis') cont = join([c.year ? endP(c.year) : '', join([c.publisher, L.thesis[c.genre || '']], ', ')], ' ');
  else if (c.type === 'web') cont = join([c.container ? I(c.container) : '', c.year, link], ', ');
  else cont = join([c.publisher, c.year, link], ', ');
  const acc = c.type === 'web' && c.accessed ? ` ${L.acc} ${dDMY(c.accessed, lang, true)}.` : '';
  return [au, au ? ' ' : '', T, cont.length ? [' ', cont, c.type === 'thesis' ? '.' : '.'] : '', acc];
}
function chiAuthors(A, L) {
  if (!A.length) return '';
  let s;
  if (A.length === 1) s = inv(A[0]);
  else if (A.length <= 10) s = [inv(A[0]), ...A.slice(1, -1).map(nat)].join(', ') + `${L.oxf} ${L.and} ${nat(A.at(-1))}`;
  else s = `${inv(A[0])}, ${A.slice(1, 7).map(nat).join(', ')}, ${L.etal}`;
  return endP(s);
}
function chicago(c, L, lang) {
  const au = chiAuthors(c.authors || [], L), link = linkOf(c);
  const quoted = ['article', 'chapter', 'conference', 'web', 'thesis'].includes(c.type);
  const T = quoted ? `“${endP(c.title || '')}”` : [I((c.title || '').replace(/[.]$/, '')), /[?!]$/.test(c.title || '') ? '' : '.'];
  let body;
  if (c.type === 'article') body = c.container ? [I(c.container), c.volume ? ` ${c.volume}` : '', c.issue ? ` (${c.issue})` : '', c.pages ? `: ${c.pages}` : '', '.'] : '';
  else if (isPart(c)) body = [L.inB(c.container), c.pages ? `, ${c.pages}` : '', '.', c.publisher ? ` ${endP(c.publisher)}` : ''];
  else if (c.type === 'thesis') body = endP(join([L.thesis[c.genre || ''], c.publisher], ', ').join(''));
  else if (c.type === 'web') body = [c.container ? endP(c.container) : '', c.accessed ? `${c.container ? ' ' : ''}${L.acc} ${dMDY(c.accessed, lang)}.` : ''];
  else body = c.publisher ? endP(c.publisher) : '';
  const Y = endP(yr(c, L));
  const head = au ? [au, ' ', Y, ' ', T] : [T, ' ', Y];
  return [head, flat([body]).length ? [' ', body] : '', link ? ` ${link}.` : ''];
}
function harAuthors(A, L) {
  const n = A.map(apaN); if (!n.length) return '';
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]} ${L.and} ${n[1]}`;
  if (n.length === 3) return `${n[0]}, ${n[1]} ${L.and} ${n[2]}`;
  return `${n[0]} ${L.etal}`;
}
function harvard(c, L, lang) {
  const au = harAuthors(c.authors || [], L), Y = `(${c.year || L.ndH})`;
  const quoted = ['article', 'chapter', 'conference'].includes(c.type);
  const T = quoted ? `‘${(c.title || '').replace(/[.]$/, '')}’` : I((c.title || '').replace(/[.]$/, ''));
  const pg = c.pages ? `${c.pages.includes('–') ? L.pp : L.p} ${c.pages}` : '';
  let body;
  if (c.type === 'article') body = [', ', join([c.container ? I(c.container) : '', c.volume ? `${c.volume}${c.issue ? `(${c.issue})` : ''}` : c.issue ? `(${c.issue})` : '', pg], ', '), '.'];
  else if (isPart(c)) body = [', ', lang === 'en' ? ['in ', I(c.container)] : L.inB(c.container), '. ', join([c.publisher, pg], ', '), '.'];
  else if (c.type === 'thesis') body = ['. ', join([L.thesis[c.genre || ''], c.publisher], '. '), '.'];
  else body = ['. ', c.type === 'web' ? (c.container ? endP(c.container) : '') : c.publisher ? endP(c.publisher) : ''];
  const link = linkOf(c);
  const tail = link ? ` ${L.avail}: ${link}${c.accessed && !c.doi ? ` (${L.acc}: ${dDMY(c.accessed, lang)})` : ''}.` : '';
  const head = au ? [au, ' ', Y, ' ', T] : [T, ' ', Y];
  return [head, body, tail];
}
function ieeeAuthors(A, L) {
  const n = A.map(ieeeN); if (!n.length) return '';
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]} ${L.and} ${n[1]}`;
  if (n.length <= 6) return `${n.slice(0, -1).join(', ')}${L.oxf} ${L.and} ${n.at(-1)}`;
  return `${n[0]} ${L.etal}`;
}
function ieee(c, L, lang) {
  const au = ieeeAuthors(c.authors || [], L), T = c.title || '';
  const pg = c.pages ? `${c.pages.includes('–') ? L.pp : L.p} ${c.pages}` : '';
  const doi = c.doi ? `doi: ${c.doi}` : '';
  const url = !c.doi && httpUrl(c.url) ? `[${L.online}]. ${lang === 'en' ? 'Available' : L.avail}: ${httpUrl(c.url)}` : '';
  const qT = /[?!]$/.test(T) ? `“${T}”` : `“${T.replace(/[.]$/, '')},”`;
  if (c.type === 'web') {
    const acc = c.accessed ? ` (${lang === 'en' ? 'accessed' : L.acc.toLocaleLowerCase('tr')} ${dMDY(c.accessed, lang, IEEE_EN)})` : '';
    return [au ? endP(au) + ' ' : '', `“${endP(T)}”`, c.container ? ` ${endP(c.container)}` : '', httpUrl(c.url) ? ` ${httpUrl(c.url)}${acc}.` : ''];
  }
  if (c.type === 'book' || (c.type === 'report' && !c.container)) {
    const t = c.type === 'book' ? [I(T.replace(/[.]$/, '')), '. '] : [qT, ' '];
    return [au ? `${au}, ` : '', t, join([c.publisher, c.year, doi], ', '), '.', url ? ` ${url}` : ''];
  }
  if (isPart(c)) return [au ? `${au}, ` : '', qT, ' ', lang === 'en' ? ['in ', I(c.container)] : L.inB(c.container), ', ', join([c.type === 'chapter' ? c.publisher : '', c.year, pg, doi], ', '), '.', url ? ` ${url}` : ''];
  if (c.type === 'thesis') return [au ? `${au}, ` : '', qT, ' ', join([L.thesis[c.genre || ''], c.publisher, c.year], ', '), '.', url ? ` ${url}` : ''];
  return [au ? `${au}, ` : '', qT, ' ', join([c.container ? I(c.container) : '', c.volume ? `${L.vol} ${c.volume}` : '', c.issue ? `${L.no} ${c.issue}` : '', pg, c.year || L.nd, doi], ', '), '.', url ? ` ${url}` : ''];
}
const FMT = { apa, mla, chicago, harvard, ieee };
/** Künye → atıf parçaları (italik bilgisiyle). style: apa|mla|chicago|harvard|ieee; lang: tr|en */
export function formatCite(c, style = 'apa', { lang = 'tr' } = {}) {
  const f = FMT[style] || apa; const L = loc(lang);
  return flat([f({ ...c, authors: c.authors || [] }, L, lang)]).map((p) => (typeof p === 'string' ? p.replace(/\.\.(?!\.)/g, '.').replace(/\s+([,.])/g, '$1') : p));
}
export const citeText = (c, style, o) => partsText(formatCite(c, style, o));
export const citeHtml = (c, style, o) => partsHtml(formatCite(c, style, o));

/** Metin içi atıf: APA/Harvard "(Smith vd., 2020)", Chicago "(Smith 2020)", MLA "(Smith)" */
export function inText(c, style = 'apa', { lang = 'tr' } = {}) {
  const L = loc(lang), A = c.authors || [];
  const n = !A.length ? `“${str(c.title).split(' ').slice(0, 4).join(' ')}${str(c.title).split(' ').length > 4 ? '…' : ''}”` : A.length === 1 ? fam(A[0]) : A.length === 2 ? `${fam(A[0])} ${style === 'apa' ? L.amp : L.and} ${fam(A[1])}` : `${fam(A[0])} ${L.etal}`;
  if (style === 'mla') return `(${n})`;
  if (style === 'chicago') return `(${n} ${c.year || L.nd})`;
  return `(${n}, ${style === 'harvard' ? c.year || L.ndH : c.year || L.nd})`;
}
/** Kart satırı için kısa yazar-yıl: "Walker, 2020" · "Walker ve Lee, 2020" · "Walker vd., 2020" */
export function citeShort(c, lang = 'tr') {
  const A = c?.authors || [], L = loc(lang); if (!A.length) return c?.year || '';
  const n = A.length === 1 ? fam(A[0]) : A.length === 2 ? `${fam(A[0])} ${L.and} ${fam(A[1])}` : `${fam(A[0])} ${L.etal}`;
  return `${n}, ${c.year || L.nd}`;
}

/* ------------ BibTeX / RIS ------------ */
const bibEsc = (s) => String(s || '').replace(/\\/g, '').replace(/([&%$#_{}])/g, '\\$1').replace(/~/g, '\\textasciitilde{}').replace(/\^/g, '\\textasciicircum{}');
const asciiKey = (s) => String(s || '').normalize('NFKD').replace(/ı/g, 'i').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
export function bibKey(c) {
  const a = c.authors?.[0]; const w = str(c.title).toLowerCase().split(/[^\p{L}\p{N}]+/u).find((x) => x.length > 3) || '';
  return (asciiKey(a ? fam(a) : '') || 'anon') + (c.year || '') + asciiKey(w);
}
export function toBibTeX(c, key = bibKey(c)) {
  const t = c.type;
  const kind = t === 'article' ? 'article' : t === 'book' ? 'book' : t === 'chapter' ? 'incollection' : t === 'conference' ? 'inproceedings' : t === 'report' ? 'techreport' : t === 'thesis' ? (c.genre === 'phd' ? 'phdthesis' : c.genre === 'masters' ? 'mastersthesis' : 'misc') : 'misc';
  const au = (c.authors || []).map((a) => (a.literal ? `{${bibEsc(a.literal)}}` : a.given ? `${bibEsc(a.family)}, ${bibEsc(a.given)}` : bibEsc(a.family))).join(' and ');
  const pub = t === 'report' ? 'institution' : t === 'thesis' && kind !== 'misc' ? 'school' : 'publisher';
  const f = [
    au && ['author', au], ['title', bibEsc(c.title)],
    c.container && [t === 'article' ? 'journal' : t === 'web' ? 'howpublished' : 'booktitle', bibEsc(c.container)],
    c.year && ['year', c.year], c.volume && ['volume', bibEsc(c.volume)], c.issue && ['number', bibEsc(c.issue)],
    c.pages && ['pages', c.pages.replace('–', '--')], c.publisher && [pub, bibEsc(c.publisher)],
    kind === 'misc' && t === 'thesis' && ['note', 'Tez'],
    c.doi && ['doi', bibEsc(c.doi)], httpUrl(c.url) && ['url', httpUrl(c.url)], c.accessed && ['urldate', c.accessed],
  ].filter(Boolean);
  return `@${kind}{${key},\n${f.map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`;
}
export function toRIS(c) {
  const TY = { article: 'JOUR', book: 'BOOK', chapter: 'CHAP', conference: 'CPAPER', report: 'RPRT', thesis: 'THES', web: 'ELEC' }[c.type] || 'GEN';
  const [sp, ep] = (c.pages || '').split('–');
  const line = (k, v) => (v ? `${k}  - ${v}` : '');
  return [line('TY', TY), ...(c.authors || []).map((a) => line('AU', a.literal || (a.given ? `${a.family}, ${a.given}` : a.family))), line('TI', c.title), line('T2', c.container),
    line('PY', c.year), line('VL', c.volume), line('IS', c.issue), line('SP', sp), line('EP', ep), line('PB', c.publisher),
    line('M3', c.type === 'thesis' ? LOC.en.thesis[c.genre || ''] : ''), line('DO', c.doi), line('UR', httpUrl(c.url)), line('Y2', c.accessed ? c.accessed.replace(/-/g, '/') : ''), 'ER  - '].filter(Boolean).join('\n');
}

/** Kaynakça: [{ c, key }] listesi → biçimli girdiler. APA/MLA/Chicago/Harvard ilk yazara (yoksa başlığa) göre sıralanır; IEEE sırayı korur ve numaralar. */
export function bibliography(items, style = 'apa', { lang = 'tr' } = {}) {
  const sortKey = (c) => `${c.authors?.[0] ? fam(c.authors[0]) : str(c.title)} ${c.year || ''} ${str(c.title)}`;
  const list = style === 'ieee' || style === 'bibtex' || style === 'ris' ? [...items] : [...items].sort((a, b) => sortKey(a.c).localeCompare(sortKey(b.c), lang === 'en' ? 'en' : 'tr', { sensitivity: 'base' }));
  const used = new Map();
  return list.map((it, i) => {
    if (style === 'bibtex') { let k = bibKey(it.c); const n = used.get(k) || 0; used.set(k, n + 1); if (n) k += String.fromCharCode(96 + Math.min(n, 26)); return { ...it, text: toBibTeX(it.c, k), html: esc(toBibTeX(it.c, k)) }; }
    if (style === 'ris') return { ...it, text: toRIS(it.c), html: esc(toRIS(it.c)) };
    const parts = formatCite(it.c, style, { lang }); if (style === 'ieee') parts.unshift(`[${i + 1}] `);
    return { ...it, text: partsText(parts), html: partsHtml(parts) };
  });
}

/* ------------ Servis kayıtlarından künye ------------ */
const CR_TYPE = { 'journal-article': 'article', book: 'book', monograph: 'book', 'edited-book': 'book', 'reference-book': 'book', 'book-chapter': 'chapter', 'book-section': 'chapter', 'book-part': 'chapter', 'reference-entry': 'chapter', 'proceedings-article': 'conference', report: 'report', 'report-component': 'report', 'posted-content': 'report', dissertation: 'thesis' };
const crYear = (m) => { for (const k of ['issued', 'published-print', 'published-online', 'published', 'created']) { const y = m?.[k]?.['date-parts']?.[0]?.[0]; if (Number.isInteger(y) && y > 999) return String(y); } return ''; };
/** Crossref /works/{doi} yanıtının "message" kısmı → { cite, abstract } */
export function fromCrossref(m) {
  if (!m || typeof m !== 'object') return null;
  const title = stripTags([m.title?.[0], m.subtitle?.[0]].filter(Boolean).join(': '));
  if (!title) return null;
  const type = CR_TYPE[m.type] || 'article';
  const authors = (m.author || []).map((a) => (a.family ? { family: stripTags(a.family), given: stripTags(a.given || '') } : a.name ? { literal: stripTags(a.name) } : null)).filter(Boolean);
  const container = stripTags(m['container-title']?.[0] || (type === 'report' ? m.institution?.[0]?.name || m['group-title'] || '' : ''));
  const cite = normalizeCite({ type, authors, year: crYear(m), title, container, volume: m.volume, issue: m.issue, pages: m.page, publisher: type === 'thesis' ? m.institution?.[0]?.name || m.publisher : m.publisher, doi: m.DOI, origin: 'Crossref' });
  return cite && { cite: { ...cite, title }, abstract: stripTags(m.abstract || '') };
}
const oaInvert = (inv) => { if (!inv || typeof inv !== 'object') return ''; const w = []; for (const [t, ps] of Object.entries(inv)) for (const p of ps || []) if (Number.isInteger(p) && p >= 0 && p < 20000) w[p] = t; return w.filter((x) => x != null).join(' '); };
const OA_TYPE = { article: 'article', 'journal-article': 'article', review: 'article', book: 'book', 'book-chapter': 'chapter', dissertation: 'thesis', report: 'report', preprint: 'report', 'proceedings-article': 'conference' };
/** OpenAlex work kaydı → { cite, abstract } */
export function fromOpenAlex(w) {
  if (!w || typeof w !== 'object') return null;
  const title = stripTags(w.title || w.display_name); if (!title) return null;
  const b = w.biblio || {}, src = w.primary_location?.source || {};
  const pages = b.first_page ? (b.last_page && b.last_page !== b.first_page ? `${b.first_page}–${b.last_page}` : b.first_page) : '';
  const cite = normalizeCite({ type: OA_TYPE[w.type_crossref] || OA_TYPE[w.type] || 'article', authors: (w.authorships || []).map((a) => parseName(a?.author?.display_name)).filter(Boolean),
    year: w.publication_year ? String(w.publication_year) : '', title, container: stripTags(src.display_name || ''), volume: b.volume, issue: b.issue, pages, publisher: src.host_organization_name || '', doi: w.doi, origin: 'OpenAlex' });
  return cite && { cite: { ...cite, title }, abstract: oaInvert(w.abstract_inverted_index) };
}
/** Araştırma kipinin makale kaydı (scholar.js normOpenAlex / normEuropePmc) → künye */
export function fromPaper(p) {
  if (!p?.title) return null;
  const c = normalizeCite({ type: /book/i.test(p.type || '') ? 'book' : 'article', authors: (p.authors || []).map(parseName).filter(Boolean), year: p.year ? String(p.year) : '', title: p.title, container: p.venue, doi: p.doi, url: p.doi ? '' : p.url, origin: (p.dbs || []).join(' + ') || 'veri tabanı' });
  return c && { ...c, title: str(p.title) };
}

/* ------------ DOI ile künye getirme ------------ */
export class CiteError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
export const crossrefUrl = (doi) => `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
export const openAlexDoiUrl = (doi) => `https://api.openalex.org/works/${encodeURIComponent('https://doi.org/' + doi)}`;
/** DOI → { cite, abstract, origin }. Önce Crossref, bulunamazsa OpenAlex. Hata kodları: BAD_DOI, NOT_FOUND, TIMEOUT, NETWORK, ABORT. */
export async function lookupDoi(input, { fetchFn = globalThis.fetch, signal, timeout = 12000 } = {}) {
  const doi = cleanDoi(extractDoi(input) || input);
  if (!DOI_RX.test(doi)) throw new CiteError('BAD_DOI', 'Geçerli bir DOI değil (ör. 10.1038/s41586-020-2649-2).');
  if (signal?.aborted) throw new CiteError('ABORT', 'İptal edildi.');
  const ctl = new AbortController(); let timedOut = false;
  const onAbort = () => ctl.abort(); signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeout);
  const SRC = [{ name: 'Crossref', url: crossrefUrl, map: (j) => fromCrossref(j?.message) }, { name: 'OpenAlex', url: openAlexDoiUrl, map: (j) => fromOpenAlex(j) }];
  let notFound = 0, lastErr = null;
  try {
    for (const s of SRC) {
      try {
        const r = await fetchFn(s.url(doi), { signal: ctl.signal, headers: { Accept: 'application/json' } });
        if (r.status === 404) { notFound++; continue; }
        if (!r.ok) { lastErr = new Error(`${s.name} HTTP ${r.status}`); continue; }
        const out = s.map(await r.json());
        if (out) return { ...out, cite: { ...out.cite, doi: out.cite.doi || doi, fetchedAt: Date.now() }, origin: s.name };
        notFound++;
      } catch (e) {
        if (signal?.aborted) throw new CiteError('ABORT', 'İptal edildi.');
        if (timedOut) throw new CiteError('TIMEOUT', `DOI servisi ${Math.round(timeout / 1000)} saniyede yanıt vermedi. Bağlantını kontrol edip tekrar dene ya da bilgileri elle gir.`);
        lastErr = e;
      }
    }
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); }
  if (notFound === SRC.length) throw new CiteError('NOT_FOUND', `Bu DOI Crossref ve OpenAlex kayıtlarında bulunamadı: ${doi}. Yazımı kontrol et ya da bilgileri elle gir.`);
  throw new CiteError('NETWORK', `DOI servisine ulaşılamadı${lastErr?.message ? ` (${lastErr.message})` : ''}. Bağlantını kontrol edip tekrar dene ya da bilgileri elle gir.`);
}

/* ------------ Künyeli kaynağın metni ------------ */
/** DOI / elle eklenen künye için kaynak metni: APA künye + (varsa) özet; tam metin olmadığı açıkça yazılır. */
export function citeSourceText(c, abstract = '') {
  const ab = stripTags(abstract);
  return `${citeText(c, 'apa')}\n\n${ab ? `Özet: ${ab}\n\n` : ''}(Not: Bu kaynak yalnız künye${ab ? ' ve özet' : ''} içerir; tam metin değildir. Tam metin için makalenin PDF'ini ekle.)`;
}
