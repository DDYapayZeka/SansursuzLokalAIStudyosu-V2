/* Kaynaklar paneli kartlarının bilgisi: tür sınıfı (simge + renk), okunur boyut, web adresi.
   Saf yardımcılar; Node'da sınanır (tests/srcmeta.test.mjs). Çizim: app.js renderSources. */
import { citeShort } from './citation.js';

/** Kaynağın kart sınıfı: pdf, web, media, slides, sheet, doc, book, paper, text, code, file. Renkler style.css'te ([data-k]). */
export function srcClass(s) {
  const k = String(s?.kind || '').trim(), t = String(s?.title || '');
  if (k === 'PDF' || (!k && /\.pdf$/i.test(t))) return 'pdf';
  if (k === 'Web' || /^Kaynak:\s*https?:\/\//i.test(String(s?.text || ''))) return 'web';
  if (k === 'Ses/Video') return 'media';
  if (/^(PPTX|ODP)$/i.test(k)) return 'slides';
  if (/^(XLSX|ODS)$/i.test(k) || /\.(csv|tsv)$/i.test(t)) return 'sheet';
  if (/^(DOCX|ODT)$/i.test(k)) return 'doc';
  if (/^EPUB$/i.test(k)) return 'book';
  if (k === 'Makale' || k === 'Tez' || k === 'Rapor') return 'paper';
  if (k === 'Kitap') return 'book';
  if (k === 'Metin') return 'text';
  if (s?.lang) return 'code';
  if (/\.(md|markdown|txt)$/i.test(t)) return 'text';
  return 'file';
}

const http = (x) => { try { const u = new URL(String(x || '')); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
/** Web kaynağının adresi: metin "Kaynak: <adres>" satırıyla başlar ya da künyede adres vardır. Yalnız http(s) kabul edilir. */
export function srcUrl(s) {
  const m = /^Kaynak:\s*(https?:\/\/\S+)/i.exec(String(s?.text || ''));
  return m ? http(m[1]) : http(s?.cite?.url);
}
/** Kaynağın açılacak bağlantısı: sayfa adresi, yoksa DOI sayfası. */
export function srcLink(s) {
  const d = String(s?.cite?.doi || '');
  return srcUrl(s) || (/^10\.\d{4,9}\/\S+$/.test(d) ? `https://doi.org/${encodeURI(d)}` : '');
}

/** Adresin alan adı (www. atılır). */
export function srcHost(s) {
  const u = srcUrl(s); if (!u) return '';
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}

const one = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
/** Karakter sayısı okunur biçimde: 19 karakter · 7,2 bin karakter · 1,3 milyon karakter. */
export function fmtChars(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (n < 1000) return `${n} karakter`;
  const k = Math.round(n / 100) / 10;
  if (k < 1000) return `${one(k)} bin karakter`;
  return `${one(n / 1e6)} milyon karakter`;
}

/** Kartın alt satırı: künye varsa yazar-yıl; web kaynağında alan adı (simge zaten "web" der), diğerlerinde tür; ardından boyut. */
export function srcMeta(s) {
  const host = srcHost(s);
  return [citeShort(s?.cite), host || String(s?.kind || 'Dosya'), fmtChars(String(s?.text || '').length)].filter(Boolean).join(' · ');
}

const fold = (t) => String(t || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
/** Kaynaklarda arama: ad, tür, alan adı ve künye (yazar, yıl, dergi, yayıncı, DOI) içinde; tüm sözcükler geçmeli. Büyük/küçük harf ve Türkçe işaretler önemsiz. */
export function srcMatch(s, q) {
  const terms = fold(q).split(/\s+/).filter(Boolean); if (!terms.length) return true;
  const c = s?.cite || {};
  const hay = fold([s?.title, s?.kind, srcHost(s), c.title, c.year, c.container, c.publisher, c.doi, ...(c.authors || []).map((a) => a.literal || `${a.given || ''} ${a.family}`)].join(' '));
  return terms.every((t) => hay.includes(t));
}

const isoDay = (t) => { const d = new Date(t); return Number.isNaN(+d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Kaynakçada kullanılacak künye: kayıtlı künye; yoksa web kaynağında yalnız bilinenler (başlık, adres, site, eklendiği gün = erişim);
    diğer kaynaklarda null (künye uydurulmaz; kullanıcı "Bilgileri düzenle" ile ekler). */
export function effectiveCite(s) {
  if (!s) return null;
  if (s.cite) return { ...s.cite, title: s.cite.title || s.title };
  const u = srcUrl(s); if (!u) return null;
  const c = { type: 'web', title: s.title, url: u, container: srcHost(s), derived: true };
  const day = s.addedAt ? isoDay(s.addedAt) : ''; if (day) c.accessed = day;
  return c;
}
