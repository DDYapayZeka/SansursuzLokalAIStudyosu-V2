/* Wayback indirici: her şey sohbetten yazıyla (ayrı form yok).
   - "example.com'u wayback'ten indir" → arşivdeki sayfalar ZIP olarak sohbete düşer; tarih, tür, sınır, "en eski", "bağlantıları düzeltme" yazıyla
   - "example.com wayback'te hangi tarihler var" → yıllara göre kopya listesi
   - "bu sayfanın arşivini kaynak ekle" / web.archive.org bağlantısı + "kaynak ekle" → arşiv kopyası kaynak olur (künyesiyle)
   - adres yazılmazsa ("2010 halini indir") sohbetteki son adres kullanılır; "wayback" yazınca kısa yardım
   - Ağ: önce tarayıcıdan doğrudan web.archive.org; olmazsa (CORS/ağ) Class yerel sunucusu (/api/wayback, yalnız arşiv adresleri);
     ikisi de yoksa uydurma sonuç yok, ne yapılacağı söylenir. */
import { WaybackError, parseTarget, parseWhen, listCaptures, pickSnapshots, downloadSnaps, manifest, zipName, viewUrl, rawUrl, fmtTs, isoDate, tsEnd, KINDS, decodeHtml, politeGet, chatOptions, captureYears, DEF_FILES, MAX_FILES } from './wayback.js';

const A = () => window.defterApp;
const fmtB = (n) => (n >= 1048576 ? (n / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B');

/* ---------- ağ: doğrudan → yerel sunucu ---------- */
const route = { cdx: '', raw: '' }; /* '' bilinmiyor · 'direct' · 'server' */
async function serverUp() { try { return !!(await window.defterHub?.server?.())?.ok; } catch { return false; } }
function withTimeout(signal, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  const on = () => c.abort(); signal?.addEventListener?.('abort', on, { once: true });
  return { signal: c.signal, done: () => { clearTimeout(t); signal?.removeEventListener?.('abort', on); } };
}
export async function wbFetch(url, { signal } = {}) {
  const kind = url.includes('/cdx/') ? 'cdx' : 'raw';
  if (route[kind] !== 'server') {
    const tm = withTimeout(signal, 90000);
    try { const r = await fetch(url, { signal: tm.signal, mode: 'cors', credentials: 'omit', redirect: 'follow' }); route[kind] = 'direct'; return r; }
    catch (e) { if (signal?.aborted) throw new WaybackError('ABORT', 'Durduruldu.'); if (tm.signal.aborted) throw new WaybackError('NETWORK', 'Arşiv zamanında yanıt vermedi.'); }
    finally { tm.done(); }
  }
  if (await serverUp()) {
    const r = await fetch('/api/wayback?url=' + encodeURIComponent(url), { signal });
    if (!r.headers.get('x-wayback-url')) { let j = {}; try { j = await r.json(); } catch {} throw new WaybackError(j.code || 'NETWORK', j.error || `Yerel sunucu arşive ulaşamadı (HTTP ${r.status}).`); }
    route[kind] = 'server'; return r;
  }
  throw new WaybackError('NO_ACCESS', 'Tarayıcı web.archive.org’a doğrudan ulaşamadı (ağ ya da CORS engeli). Bilgisayarda Class yerel sunucusu açıksa arşiv onun üzerinden indirilir.');
}
/* test ve tanılama: hangi yoldan gidildi */
export const waybackRoute = () => ({ ...route });

const kindsLabel = (kinds) => (!kinds ? 'tüm dosyalar' : kinds.map((k) => KINDS[k]?.label.toLocaleLowerCase('tr')).join(', '));

/**
 * Site (ya da bir bölümü) → ZIP. Dönen: { blob, name, files, failed, total, truncated, target, when, text }
 * opts: { text | target, when, kinds, max, rewrite, set, signal }
 */
export async function downloadSite({ text = '', target = null, when = undefined, kinds = ['pages', 'assets'], max = DEF_FILES, rewrite = true, scope = 'site', pick = 'latest', set = () => {}, signal } = {}) {
  const tg = target || parseTarget(text);
  const per = when === undefined ? (tg.ts ? { ts: tg.ts.slice(0, Math.min(8, tg.ts.length)) } : parseWhen(text)) : when;
  const onWait = (ms, st) => set(`Arşiv yavaşla dedi (HTTP ${st}); ${Math.round(ms / 1000)} sn bekleniyor…`);
  set(`${tg.host} için arşiv listesi alınıyor${per?.ts ? ` (${fmtTs(per.ts)})` : ''}…`);
  const { rows, truncated: listCut } = await listCaptures(tg, { fetchFn: wbFetch, signal, scope, when: per, kinds: scope === 'page' ? null : kinds, limit: scope === 'page' && pick !== 'oldest' ? -2000 : 20000, onWait });
  if (!rows.length) throw new WaybackError('NOT_ARCHIVED', per?.ts ? `${tg.host}${tg.root ? '' : tg.path} için ${fmtTs(per.ts)} döneminde arşiv kopyası bulunamadı. Tarihi kaldırıp yeniden dene.` : `${tg.host}${tg.root ? '' : tg.path} Wayback Machine’de arşivlenmemiş görünüyor.`);
  const near = tg.ts && tg.ts.length >= 8 ? { near: tg.ts } : pick === 'oldest' ? 'oldest' : 'latest';
  const { snaps, total, truncated } = pickSnapshots(rows, { pick: near, kinds: scope === 'page' ? null : kinds, max });
  if (!snaps.length) throw new WaybackError('NO_MATCH', `Arşivde ${tg.host} için ${kindsLabel(kinds)} türünde dosya yok.`);
  set(`${snaps.length} dosya indiriliyor…`);
  const res = await downloadSnaps(snaps, {
    fetchFn: wbFetch, signal, rewrite, host: tg.host, onWait,
    onProgress: ({ done, total: n, bytes }) => set(`${tg.host} · ${done}/${n} dosya · ${fmtB(bytes)}`),
  });
  if (!res.files.length) throw new WaybackError('ALL_FAILED', `Arşivdeki ${snaps.length} dosyanın hiçbiri indirilemedi (${res.failed[0]?.reason || 'bilinmeyen hata'}).`);
  const man = manifest({ target: tg, when: per, files: res.files, failed: res.failed, truncated: truncated || listCut, total });
  const { zip } = await import('./convert.js');
  set('ZIP hazırlanıyor…');
  const blob = await zip([
    { name: 'WAYBACK-BILGI.txt', blob: new Blob([man.txt], { type: 'text/plain' }) },
    { name: 'wayback-liste.csv', blob: new Blob([man.csv], { type: 'text/csv' }) },
    ...res.files.map((f) => ({ name: f.path, blob: new Blob([f.bytes], { type: f.type || 'application/octet-stream' }) })),
  ]);
  const name = zipName(tg, per);
  const dates = res.files.map((f) => f.snap.timestamp).sort();
  const span = dates.length ? (isoDate(dates[0]) === isoDate(dates.at(-1)) ? fmtTs(dates[0].slice(0, 8)) : `${fmtTs(dates[0].slice(0, 8))} – ${fmtTs(dates.at(-1).slice(0, 8))}`) : '';
  const used = [scope === 'page' ? 'yalnız bu sayfa' : kindsLabel(kinds), per?.ts ? fmtTs(per.ts) : pick === 'oldest' ? 'en eski kopyalar' : 'en yeni kopyalar', scope === 'page' ? '' : `en çok ${max} dosya`, rewrite ? 'bağlantılar çevrimdışı düzeltildi' : 'bağlantılar olduğu gibi'].filter(Boolean).join(' · ');
  const lines = [
    `**Wayback arşivi · ${tg.host}${tg.root ? '' : tg.path}**`,
    `${res.files.length} dosya indirildi (${fmtB(res.bytes)})${res.failed.length ? `, ${res.failed.length} dosya alınamadı (listesi WAYBACK-BILGI.txt’de)` : ''}. Arşiv tarihleri: ${span}.`,
    `Seçenekler: ${used}.`,
    truncated || listCut ? `Arşivde ${total}${listCut ? '+' : ''} adres var; ilk ${snaps.length} tanesi alındı (sayfalar önce). Daha fazlası için isteğine “en fazla ${MAX_FILES} dosya” ekle.` : '',
    'Kaynak: Internet Archive, Wayback Machine. Her dosyanın asıl adresi ve arşiv bağlantısı ZIP’teki WAYBACK-BILGI.txt’de.',
  ].filter(Boolean);
  return { blob, name, ...res, total, truncated: truncated || listCut, target: tg, when: per, text: lines.join('\n\n') };
}

/* ---------- tek sayfa → kaynak ---------- */
function htmlToText(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,style,noscript,template,iframe,svg,nav,footer,header,aside,form').forEach((n) => n.remove());
  const title = (d.querySelector('title')?.textContent || d.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim();
  const main = d.querySelector('article, main, [role=main]') || d.body;
  const text = (main?.innerText || main?.textContent || '').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { title, text };
}
/** Bir sayfanın arşiv kopyasını bulur (tarih verilmişse o döneme en yakın). Dönen: { ts, original, mimetype, note } */
export async function findCapture(tg, per, { signal, set = () => {} } = {}) {
  const onWait = (ms, st) => set(`Arşiv yavaşla dedi (HTTP ${st}); ${Math.round(ms / 1000)} sn bekleniyor…`);
  const get = (when) => listCaptures(tg, { fetchFn: wbFetch, signal, scope: 'page', when, limit: when ? -2000 : -5, onWait }).then((x) => x.rows);
  const nearTs = tg.ts && tg.ts.length >= 8 ? tg.ts : '';
  let rows = await get(nearTs ? { ts: nearTs.slice(0, 4) } : per);
  let note = '';
  if (!rows.length && (per?.ts || nearTs)) { rows = await get(null); if (rows.length) note = `${fmtTs(per?.ts || nearTs)} döneminde kopya yok; en yakın kopya alındı.`; }
  if (!rows.length) throw new WaybackError('NOT_ARCHIVED', `Bu sayfanın Wayback Machine’de kopyası yok: ${tg.url}`);
  const target = nearTs || per?.ts ? { near: nearTs || tsEnd(per.ts) } : 'latest';
  const { snaps } = pickSnapshots(rows, { pick: target, max: 1 });
  const s = snaps[0]; if (!s) throw new WaybackError('NOT_ARCHIVED', `Bu sayfanın Wayback Machine’de açılabilir kopyası yok: ${tg.url}`);
  return { ts: s.timestamp, original: s.original, mimetype: s.mimetype, note };
}
/**
 * Sayfanın arşiv kopyasını kaynak olarak ekler (künye: web, arşiv bağlantısı). Dönen: { source, title, ts, view, text }
 */
export async function addArchivedSource({ text = '', url = '', set = () => {}, signal } = {}) {
  const app = A(); if (!app?.current?.()) throw new Error('Kaynak eklemek için önce bir not defteri aç.');
  const tg = parseTarget(url || text);
  const per = tg.ts ? null : parseWhen(text);
  set(`${tg.host} arşivde aranıyor…`);
  const cap = await findCapture(tg, per, { signal, set });
  const view = viewUrl(cap.ts, cap.original);
  set(`${fmtTs(cap.ts)} tarihli kopya okunuyor…`);
  const r = await politeGet(rawUrl(cap.ts, cap.original), { fetchFn: wbFetch, signal });
  if (!r.ok) throw new WaybackError('HTTP', `Arşiv kopyası açılamadı (HTTP ${r.status}).`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  const d = await archivedSourceData({ bytes, ctype: r.headers.get('content-type') || cap.mimetype || '', ts: cap.ts, original: cap.original, host: tg.host, path: tg.path });
  const source = await app.addSource(d.title, d.text, 'Web', '', { cite: d.cite, origin: 'wayback' });
  if (!source) throw new WaybackError('EMPTY', 'Kaynak eklenemedi.');
  return { source, title: d.title, ts: cap.ts, view: d.view, original: cap.original, note: cap.note, chars: d.chars };
}
/** Arşiv kopyasının baytlarından kaynak: { title, text, cite, view, chars } (künye: web sayfası, bağlantı kalıcı arşiv adresi) */
export async function archivedSourceData({ bytes, ctype = '', ts, original, host, path = '/' }) {
  ctype = String(ctype).toLowerCase();
  let title = '', body = '';
  if (/html|xhtml/.test(ctype) || (!ctype && /<html/i.test(new TextDecoder().decode(bytes.subarray(0, 600))))) ({ title, text: body } = htmlToText(decodeHtml(bytes, ctype)));
  else {
    const app = A(); if (!app?.readFile) throw new Error('Bu dosya türü burada okunamıyor.');
    const name = decodeURIComponent((new URL(original).pathname.split('/').pop() || 'arsiv')).replace(/[\\/:*?"<>|]/g, '_') || 'arsiv';
    body = String(await app.readFile(new File([bytes], name, { type: ctype.split(';')[0] || 'application/octet-stream' })) || '').trim();
    title = name;
  }
  if (!body) throw new WaybackError('EMPTY', 'Arşiv kopyasında okunabilir metin bulunamadı.');
  const view = viewUrl(ts, original);
  const head = `Kaynak: ${original}\nArşiv kopyası: ${view}\nArşiv tarihi: ${fmtTs(ts)}\nInternet Archive, Wayback Machine\n\n`;
  const today = new Date(); const acc = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return { title: `${title || host + path} (arşiv, ${isoDate(ts)})`, text: head + body, cite: { type: 'web', title: title || host, container: host, url: view, accessed: acc }, view, chars: body.length };
}

/* ---------- sohbet ---------- */
/** Sohbetteki son http(s) adresi ("bu sayfanın arşivini kaynak ekle" için) */
export function lastUrlIn(messages = []) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = String(messages[i]?.text || '').match(/https?:\/\/[^\s<>"'()\]]+/gi);
    if (m) { const u = m.filter((x) => !/^https?:\/\/(?:web\.)?archive\.org\/(?!web\/)/i.test(x)).pop(); if (u) return u.replace(/[.,;:!?]+$/, ''); }
  }
  return '';
}
const FILE_EXT = /\.(?:txt|csv|zip|pdf|html?|css|js|json|png|jpe?g|gif|webp|svg|mp3|mp4|torrent|md|docx?|xlsx?)$/i;
/** "2010 halini indir" gibi adres yazılmamış isteklerde sohbetteki son site: Wayback mesajı başlığı, http adresi ya da yazdığın alan adı */
export function lastTargetIn(messages = []) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]; const t = String(m?.text || '');
    const h = t.match(/\*\*Wayback (?:arşivi|kopyaları) · ([^*\s]+)\*\*/); if (h) return h[1];
    const u = t.match(/https?:\/\/[^\s<>"'()\]]+/gi)?.filter((x) => !/^https?:\/\/(?:web\.)?archive\.org\/(?!web\/)/i.test(x)).pop(); if (u) return u.replace(/[.,;:!?]+$/, '');
    if (m?.role === 'user') {
      const d = [...t.matchAll(/(?:^|[\s(«"“'])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s'’]*)?)/gi)].map((x) => x[1]).filter((x) => !FILE_EXT.test(x) && !/archive\.org/i.test(x)).pop();
      if (d) return d.replace(/[.,;:!?]+$/, '');
    }
  }
  return '';
}
export const WAYBACK_HELP = [
  '**Wayback (Internet Archive) sohbetten çalışır**',
  '- `example.com’u wayback’ten indir` → sitenin en yeni arşivi ZIP olarak sohbete düşer',
  '- Tarih: `example.com’un 2015 halini indir` · `Mart 2015` · `01.03.2015` · `en eski halini`',
  '- `example.com wayback’te hangi tarihler var` → yıllara göre kopya listesi',
  '- `example.com/yazi’nın arşivini kaynak ekle` → arşiv kopyası künyesiyle kaynak olur (tarih de yazılabilir)',
  '- Türler: `pdf’leriyle`, `görselleriyle`, `ses ve videolarıyla`, `yalnız sayfaları`, `her şeyiyle`; yalnız `PDF’leri indir` deyince yalnız belgeler',
  `- Sınır: \`en fazla 500 dosya\` (yazmazsan ${DEF_FILES}, en çok ${MAX_FILES}) · \`bağlantıları düzeltme\` (dosyalar olduğu gibi kalır) · \`yalnız bu sayfayı\``,
  '- `web.archive.org/web/…` bağlantısı yapıştırıp “indir” ya da “kaynak ekle” yaz.',
  '- Adres yazmazsan (ör. `2010 halini indir`) sohbetteki son site kullanılır. Çalışırken Durdur ile kesebilirsin.',
  '',
  'İçerik asıl sahiplerine aittir; kişisel arşiv, araştırma ve alıntı için kullan.',
].join('\n');

/** Bir adresin arşivdeki kopya takvimi (günde bir kopya sayılır) → sohbet metni */
export async function listDates({ text = '', target = null, set = () => {}, signal } = {}) {
  const tg = target || parseTarget(text);
  const onWait = (ms, st) => set(`Arşiv yavaşla dedi (HTTP ${st}); ${Math.round(ms / 1000)} sn bekleniyor…`);
  set(`${tg.host}${tg.root ? '' : tg.path} için kopya takvimi alınıyor…`);
  const { rows, truncated } = await listCaptures(tg, { fetchFn: wbFetch, signal, scope: 'page', collapse: 'timestamp:8', limit: 20000, onWait });
  const label = `${tg.host}${tg.root ? '/' : tg.path}`;
  if (!rows.length) throw new WaybackError('NOT_ARCHIVED', `${label} Wayback Machine’de arşivlenmemiş görünüyor.`);
  const years = captureYears(rows);
  const first = years[0].first, last = years.at(-1).last;
  const day = (ts) => fmtTs(ts.slice(0, 8));
  const lines = [
    `**Wayback kopyaları · ${label}**`,
    `${rows.length.toLocaleString('tr-TR')}${truncated ? '+' : ''} gün kopyalanmış · ilk: ${day(first)} · son: ${day(last)}`,
    '',
    ...years.slice(-40).reverse().map((y) => `- **${y.year}** · ${y.count} gün${y.count > 1 ? ` (${day(y.first)} – ${day(y.last)})` : ` (${day(y.first)})`}`),
    years.length > 40 ? `- … ve ${years.length - 40} yıl daha` : '',
    '',
    `İndirmek için: \`${tg.root ? tg.host : label} ${years.at(-1).year} halini indir\` · kaynak yapmak için: \`${tg.root ? tg.host : label} ${years[0].year} arşivini kaynak ekle\``,
    `En yeni kopya: ${viewUrl(last, rows.find((r) => r.timestamp === last)?.original || tg.url)}`,
  ].filter((x, i, a) => x !== '' || a[i - 1] !== '');
  return { text: lines.join('\n'), years, first, last, target: tg };
}

/** intent: { mode: 'site'|'page'|'source'|'list'|'help', kinds, last } — dönen sohbet mesajı */
export async function chatWayback(intent, text, set, signal, ctx = {}) {
  if (intent.mode === 'help') return { text: WAYBACK_HELP };
  try {
    const opts = chatOptions(text);
    let target = null, words = opts.rest;
    if (intent.last) {
      const prev = intent.mode === 'source' ? lastUrlIn(ctx.messages || []) || lastTargetIn(ctx.messages || []) : lastTargetIn(ctx.messages || []);
      if (!prev) return { text: `Hangi site? Adresini de yaz: ör. “example.com’un ${parseWhen(words)?.label || '2015'} halini indir”.\n\n${WAYBACK_HELP}`, err: true };
      target = parseTarget(prev); words = `${prev} ${words}`;
    }
    if (intent.mode === 'source') {
      const r = await addArchivedSource({ text: words, url: target ? target.url : '', set, signal });
      return { text: [`**Kaynak eklendi · ${r.title}**`, r.note, `Asıl adres: ${r.original}`, `Arşiv kopyası: ${r.view}`, `${r.chars.toLocaleString('tr-TR')} karakter okundu. Künyesi “web sayfası” olarak hazır; Kaynaklar’dan düzenleyebilirsin.`].filter(Boolean).join('\n\n') };
    }
    if (intent.mode === 'list') return { text: (await listDates({ text: words, target, set, signal })).text };
    const scope = intent.mode === 'page' ? 'page' : 'site';
    const r = await downloadSite({ text: words, target, kinds: intent.kinds === undefined ? ['pages', 'assets'] : intent.kinds, scope, max: opts.max || DEF_FILES, rewrite: opts.rewrite !== false, pick: opts.pick || 'latest', set, signal });
    return { kind: 'files', text: r.text, files: [{ name: r.name, blob: r.blob, size: r.blob.size }], offer: await pageOffer(r).catch(() => null) };
  } catch (e) {
    if (e?.code === 'ABORT') throw e;
    if (e instanceof WaybackError) return { text: e.message, err: true };
    throw e;
  }
}
/* indirilen ana sayfa (ya da tek sayfa) için yanıtın altında "Kaynaklara ekle" */
async function pageOffer(r) {
  if (!A()?.current?.()) return null;
  const pages = r.files.filter((f) => /^text\/html|xhtml/i.test(f.snap.mimetype || f.type || ''));
  const want = r.target.root ? '/' : r.target.path;
  const f = pages.find((x) => { try { return new URL(x.snap.original).pathname === want; } catch { return false; } }) || pages[0];
  if (!f) return null;
  const d = await archivedSourceData({ bytes: f.bytes, ctype: f.snap.mimetype || 'text/html', ts: f.snap.timestamp, original: f.snap.original, host: r.target.host, path: r.target.path });
  if (d.text.length > 400000) return null;
  return { label: r.files.length > 1 ? 'Ana sayfayı kaynaklara ekle' : 'Sayfayı kaynaklara ekle', title: d.title, text: d.text, kind: 'Web', origin: 'wayback', cite: d.cite };
}
