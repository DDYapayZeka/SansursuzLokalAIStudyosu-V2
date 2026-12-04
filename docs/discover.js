/* Kaynakları keşfet (NotebookLM'deki "Discover sources" gibi): konu yazılır, web'de aranır, seçilen sayfalar kaynak olur.
   Saf yardımcılar; Node'da sınanır (tests/discover.test.mjs). Arayüz: docs/discover-ui.js.
   - Yerel sunucu varsa tüm web'de aranır (sunucu sayfaları okur).
   - Yoksa tarayıcıdan yalnız Vikipedi'de aranır (CORS açık, anahtarsız); eklerken makalenin tam metni alınır.
   - Sayfanın tamamı okunamazsa yalnız özet eklenir ve bu, kaynağın içine açıkça yazılır. */
import { searchTerms, wikiSearch } from './agents/webanswer.js';

const SRC_W = '(?:birkaç\\s+|biraz\\s+|yeni\\s+|güvenilir\\s+)?(?:web\\s+)?(?:kaynak|kaynaklar|kaynakları|kaynağı|makale|makaleler|makaleleri|sayfa|sayfalar|sayfaları)';
const SRC_V = '(?:bul|ara|getir|ekle|öner|keşfet)[a-zçğıöşü]*(?:\\s+m[ıiuü]s[ıiuü]n[a-zçğıöşü]*)?';
const ABOUT_RX = new RegExp(`\\s+(?:hakkında|ile\\s+ilgili|konusunda|üzerine)\\s+(?:bana\\s+)?${SRC_W}(?:\\s*${SRC_V})?\\s*[.!?]*$`, 'i');
const ASK_RX = new RegExp(`\\s+(?:bana\\s+)?${SRC_W}\\s*${SRC_V}\\s*[.!?]*$`, 'i');
/** "fotosentez hakkında kaynak bul", "bana X ile ilgili kaynaklar getir" → "fotosentez"; "enerji kaynakları" konu olarak kalır. */
export function discoverQuery(text) {
  let q = String(text || '').replace(/\s+/g, ' ').trim();
  q = q.replace(/^(?:lütfen\s+)?(?:bana\s+)?/i, '');
  q = q.replace(ABOUT_RX, '').replace(ASK_RX, '');
  return searchTerms(q).replace(/[.!?]+$/, '').trim();
}

/** Aynı sayfayı tanımak için adres: şema, www./m. öneki, #, sondaki / ve utm_* atılır. */
export function normUrl(u) {
  const raw = String(u || '').trim();
  try {
    const x = new URL(raw);
    const host = x.hostname.toLowerCase().replace(/^www\./, '').replace(/\.m\.wikipedia\.org$/, '.wikipedia.org').replace(/^m\./, '');
    [...x.searchParams.keys()].filter((k) => /^utm_/i.test(k)).forEach((k) => x.searchParams.delete(k));
    let path = x.pathname; try { path = decodeURI(path); } catch {}
    path = path.replace(/\/+$/, '');
    const qs = x.searchParams.toString();
    return host + path + (qs ? '?' + qs : '');
  } catch { return raw.toLowerCase(); }
}

export const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** Defterdeki kaynakların adresleri (web kaynağı metni "Kaynak: <adres>" satırıyla başlar). */
export function existingUrls(sources) {
  const out = new Set();
  for (const s of sources || []) { const m = /^Kaynak:\s*(\S+)/.exec(String(s?.text || '')); if (m) out.add(normUrl(m[1])); }
  return out;
}

/** Sonuç listelerini birleştirir: aynı sayfa bir kez, defterde zaten olanlar "added" işaretli ve seçilmemiş. */
export function mergeResults(lists, have = new Set(), limit = 10) {
  const seen = new Set(), out = [];
  for (const r of (lists || []).flat()) {
    if (!r?.url || !/^https?:\/\//i.test(r.url)) continue;
    const k = normUrl(r.url); if (seen.has(k)) continue; seen.add(k);
    const added = have.has(k);
    out.push({ title: String(r.title || domainOf(r.url) || r.url).trim(), url: r.url, snippet: String(r.snippet || '').trim(), content: String(r.content || ''), via: r.via || '', added, checked: !added });
    if (out.length >= limit) break;
  }
  return out;
}

/** Sunucusuz arama: Türkçe Vikipedi; az sonuç varsa İngilizceyle tamamlar. */
export async function wikiDiscover(query, { fetch, signal } = {}) {
  let rows = [];
  try { rows = await wikiSearch(query, { fetch, signal, lang: 'tr', limit: 8 }); } catch (e) { if (signal?.aborted) throw e; }
  if (rows.length < 4) {
    try { rows = rows.concat(await wikiSearch(query, { fetch, signal, lang: 'en', limit: 5 })); }
    catch (e) { if (signal?.aborted || !rows.length) throw e; }
  }
  return rows;
}

/** Vikipedi makale adresi → { lang, title } (değilse null). */
export function wikiPage(url) {
  try {
    const x = new URL(url); const m = /^([a-z-]+)(?:\.m)?\.wikipedia\.org$/i.exec(x.hostname); if (!m) return null;
    const t = /^\/wiki\/(.+)$/.exec(x.pathname); if (!t) return null;
    let title = t[1]; try { title = decodeURIComponent(title); } catch {}
    return { lang: m[1].toLowerCase(), title: title.replace(/_/g, ' ') };
  } catch { return null; }
}

const TAIL = /^(?:kaynakça|kaynaklar|dış bağlantılar|ayrıca bakınız|notlar|dipnotlar|konuyla ilgili yayınlar|ileri okuma|references|external links|see also|notes|further reading|bibliography|sources|citations)$/i;
/** Vikipedi düz metni: "== Başlık ==" → "## Başlık"; kaynakça, dış bağlantılar gibi son bölümler atılır. */
export function cleanWikiText(text, max = 60000) {
  const lines = String(text || '').replace(/\r/g, '').split('\n'); const out = [];
  for (const l of lines) {
    const h = /^(={2,6})\s*(.*?)\s*\1\s*$/.exec(l.trim());
    if (h) { if (h[1].length === 2 && TAIL.test(h[2])) break; out.push('', '#'.repeat(Math.min(h[1].length, 4)) + ' ' + h[2]); continue; }
    out.push(l);
  }
  /* içi boş kalan başlıkları at */
  const kept = out.filter((l, i) => !(/^#{2,4} /.test(l) && (out.slice(i + 1).find((x) => x.trim()) || '#').startsWith('#')));
  const t = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '…' : t;
}

/** Vikipedi makalesinin tam düz metni (MediaWiki API, origin=*). Okunamazsa ''. */
export async function wikiFullText({ lang, title }, { fetch: f = globalThis.fetch, signal } = {}) {
  const p = new URLSearchParams({ action: 'query', format: 'json', origin: '*', prop: 'extracts', explaintext: '1', redirects: '1', titles: title });
  const r = await f(`https://${lang}.wikipedia.org/w/api.php?${p}`, { signal });
  if (!r.ok) return '';
  const j = await r.json();
  const pg = Object.values(j?.query?.pages || {})[0];
  return cleanWikiText(pg?.extract || '');
}

/** Kaynak metni: adres satırı + içerik; tamamı okunamadıysa bunu açıkça yazar. */
export function sourceBody(r, text, note = '') {
  return `Kaynak: ${r.url}\n\n${String(text || '').trim()}${note ? `\n\n(Not: ${note})` : ''}`;
}
