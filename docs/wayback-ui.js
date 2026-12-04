/* Wayback indirici: Web stüdyosundaki bölüm ve sohbet işleri.
   - Sohbet: "example.com'u wayback'ten indir" → arşivdeki sayfalar ZIP olarak sohbete düşer
             "bu sayfanın arşivini kaynak ekle" / web.archive.org bağlantısı + "kaynak ekle" → arşiv kopyası kaynak olur (künyesiyle)
   - Ağ: önce tarayıcıdan doğrudan web.archive.org; olmazsa (CORS/ağ) Class yerel sunucusu (/api/wayback, yalnız arşiv adresleri);
     ikisi de yoksa uydurma sonuç yok, ne yapılacağı söylenir. */
import { WaybackError, parseTarget, parseWhen, listCaptures, pickSnapshots, downloadSnaps, manifest, zipName, viewUrl, rawUrl, fmtTs, isoDate, tsEnd, KINDS, KIND_IDS, decodeHtml, politeGet } from './wayback.js';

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
export async function downloadSite({ text = '', target = null, when = undefined, kinds = ['pages', 'assets'], max = 150, rewrite = true, scope = 'site', set = () => {}, signal } = {}) {
  const tg = target || parseTarget(text);
  const per = when === undefined ? (tg.ts ? { ts: tg.ts.slice(0, Math.min(8, tg.ts.length)) } : parseWhen(text)) : when;
  const onWait = (ms, st) => set(`Arşiv yavaşla dedi (HTTP ${st}); ${Math.round(ms / 1000)} sn bekleniyor…`);
  set(`${tg.host} için arşiv listesi alınıyor${per?.ts ? ` (${fmtTs(per.ts)})` : ''}…`);
  const { rows, truncated: listCut } = await listCaptures(tg, { fetchFn: wbFetch, signal, scope, when: per, kinds: scope === 'page' ? null : kinds, limit: scope === 'page' ? -2000 : 20000, onWait });
  if (!rows.length) throw new WaybackError('NOT_ARCHIVED', per?.ts ? `${tg.host}${tg.root ? '' : tg.path} için ${fmtTs(per.ts)} döneminde arşiv kopyası bulunamadı. Tarihi kaldırıp yeniden dene.` : `${tg.host}${tg.root ? '' : tg.path} Wayback Machine’de arşivlenmemiş görünüyor.`);
  const near = tg.ts && tg.ts.length >= 8 ? { near: tg.ts } : 'latest';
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
  const lines = [
    `**Wayback arşivi · ${tg.host}${tg.root ? '' : tg.path}**`,
    `${res.files.length} dosya indirildi (${fmtB(res.bytes)})${res.failed.length ? `, ${res.failed.length} dosya alınamadı` : ''}. Arşiv tarihleri: ${span}.`,
    truncated || listCut ? `Arşivde ${total}${listCut ? '+' : ''} adres var; ilk ${snaps.length} tanesi alındı (sayfalar önce). Daha fazlası için Web stüdyosu › Wayback’te sınırı artır.` : '',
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
  const ctype = (r.headers.get('content-type') || cap.mimetype || '').toLowerCase();
  let title = '', body = '';
  if (/html|xhtml/.test(ctype) || (!ctype && /<html/i.test(new TextDecoder().decode(bytes.subarray(0, 600))))) ({ title, text: body } = htmlToText(decodeHtml(bytes, ctype)));
  else {
    if (!app.readFile) throw new Error('Bu dosya türü burada okunamıyor.');
    const name = decodeURIComponent((new URL(cap.original).pathname.split('/').pop() || 'arsiv')).replace(/[\\/:*?"<>|]/g, '_') || 'arsiv';
    body = String(await app.readFile(new File([bytes], name, { type: ctype.split(';')[0] || 'application/octet-stream' })) || '').trim();
    title = name;
  }
  if (!body) throw new WaybackError('EMPTY', 'Arşiv kopyasında okunabilir metin bulunamadı.');
  const shownTitle = `${title || tg.host + tg.path} (arşiv, ${isoDate(cap.ts)})`;
  const head = `Kaynak: ${cap.original}\nArşiv kopyası: ${view}\nArşiv tarihi: ${fmtTs(cap.ts)}\nInternet Archive, Wayback Machine\n\n`;
  const today = new Date(); const acc = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const source = await app.addSource(shownTitle, head + body, 'Web', '', { cite: { type: 'web', title: title || tg.host, container: tg.host, url: view, accessed: acc }, origin: 'wayback' });
  if (!source) throw new WaybackError('EMPTY', 'Kaynak eklenemedi.');
  return { source, title: shownTitle, ts: cap.ts, view, original: cap.original, note: cap.note, chars: body.length };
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
/** intent: { mode: 'site'|'page'|'source', kinds, last } — dönen sohbet mesajı */
export async function chatWayback(intent, text, set, signal, ctx = {}) {
  try {
    if (intent.mode === 'source') {
      const url = intent.last ? lastUrlIn(ctx.messages || []) : '';
      if (intent.last && !url) return { text: 'Hangi sayfa? Adresini yaz: ör. “https://example.com/makale arşivini kaynak ekle”.', err: true };
      const r = await addArchivedSource({ text, url, set, signal });
      return { text: [`**Kaynak eklendi · ${r.title}**`, r.note, `Asıl adres: ${r.original}`, `Arşiv kopyası: ${r.view}`, `${r.chars.toLocaleString('tr-TR')} karakter okundu. Künyesi “web sayfası” olarak hazır; Kaynaklar’dan düzenleyebilirsin.`].filter(Boolean).join('\n\n') };
    }
    const r = await downloadSite({ text, kinds: intent.kinds === undefined ? ['pages', 'assets'] : intent.kinds, scope: intent.mode === 'page' ? 'page' : 'site', set, signal });
    return { kind: 'files', text: r.text, files: [{ name: r.name, blob: r.blob, size: r.blob.size }] };
  } catch (e) {
    if (e?.code === 'ABORT') throw e;
    if (e instanceof WaybackError) return { text: e.message, err: true };
    throw e;
  }
}

/* ---------- Web stüdyosu bölümü ---------- */
/** H: hub.js yardımcıları { el, btn, field, input, chips, status, bar } */
export function mountWayback(root, H) {
  const { el, btn, field, input, chips, status, bar } = H;
  const st = status(); const pb = bar();
  const addr = input({ type: 'text', placeholder: 'example.com, https://example.com/blog/ ya da web.archive.org/web/… bağlantısı', inputMode: 'url', autocomplete: 'off', spellcheck: false, 'aria-label': 'Arşivde aranacak adres' });
  const date = input({ type: 'text', placeholder: 'boş: en yeni kopya · ya da 2015, 2015-03, 01.03.2015', autocomplete: 'off', 'aria-label': 'Arşiv tarihi' });
  let scope = 'site';
  const scopeC = chips([['site', 'Tüm site / bölüm'], ['page', 'Yalnız bu sayfa']], scope, (v) => { scope = v; kindsBox.hidden = v === 'page'; maxF.hidden = v === 'page'; });
  const picked = new Set(['pages', 'assets']);
  const kindsBox = el('div', { className: 'wbKinds', role: 'group', 'aria-label': 'Dosya türleri' }, ...KIND_IDS.map((k) => {
    const cb = el('input', { type: 'checkbox', checked: picked.has(k), onchange: () => { if (cb.checked) picked.add(k); else picked.delete(k); } });
    return el('label', { className: 'wbKind' }, cb, el('span', { textContent: KINDS[k].label }));
  }));
  const maxSel = el('select', { className: 'stIn', 'aria-label': 'En çok dosya' }, ...[50, 150, 300, 1000].map((n) => el('option', { value: n, textContent: `${n} dosya`, selected: n === 150 })));
  const maxF = field('En çok', maxSel, 'arşivi yormamak için az başla');
  const fix = el('input', { type: 'checkbox', checked: true });
  const fixL = el('label', { className: 'wbKind' }, fix, el('span', { textContent: 'Bağlantıları çevrimdışı açılacak biçimde düzelt' }));
  const out = el('div', { className: 'wbOut', hidden: true });
  let ctl = null;
  const stop = btn('Durdur', () => ctl?.abort()); stop.hidden = true;
  const busy = (on) => { go.disabled = on; asSrc.disabled = on; stop.hidden = !on; if (!on) pb.set(null); };
  const whenOf = () => { const v = date.value.trim(); if (!v) return { ok: true, when: null }; const w = parseWhen(v); return w ? { ok: true, when: w } : { ok: false }; };
  const err = (e) => { const m = e?.code === 'ABORT' ? 'Durduruldu.' : String(e?.message || e); st.set(m, e?.code === 'ABORT' ? '' : 'err'); };
  const go = btn('Arşivi indir (ZIP)', async () => {
    out.hidden = true; let tg;
    try { tg = parseTarget(addr.value); } catch (e) { st.set(e.message, 'err'); addr.focus(); return; }
    const w = whenOf(); if (!w.ok) { st.set('Tarihi anlamadım: 2015, 2015-03 ya da 01.03.2015 gibi yaz.', 'err'); date.focus(); return; }
    if (scope === 'site' && !picked.size) { st.set('En az bir dosya türü seç.', 'err'); return; }
    ctl = new AbortController(); busy(true);
    try {
      const r = await downloadSite({ target: tg, when: tg.ts && !date.value.trim() ? undefined : w.when, kinds: scope === 'page' ? null : KIND_IDS.filter((k) => picked.has(k)), max: +maxSel.value, rewrite: fix.checked, scope, signal: ctl.signal,
        set: (t) => { st.set(t); const m = t.match(/(\d+)\/(\d+) dosya/); pb.set(m ? (100 * m[1]) / m[2] : 2); } });
      const url = URL.createObjectURL(r.blob);
      const failed = r.failed.length ? el('details', { className: 'wbFail' }, el('summary', { textContent: `Alınamayan ${r.failed.length} dosya` }), el('ul', {}, ...r.failed.slice(0, 100).map((x) => el('li', {}, el('span', { textContent: x.snap.original }), el('small', { textContent: x.reason }))))) : null;
      out.replaceChildren(el('p', { textContent: `${r.files.length} dosya · ${fmtB(r.blob.size)}` }), el('a', { className: 'btn primary', href: url, download: r.name, textContent: `${r.name} indir` }), failed);
      out.hidden = false; st.set('Hazır. ZIP sohbete de eklendi.', 'ok');
      A()?.chatFiles?.('Wayback arşivi', [{ name: r.name, blob: r.blob }], 'Wayback');
    } catch (e) { err(e); } finally { busy(false); ctl = null; }
  }, 'primary');
  const asSrc = btn('Bu sayfayı kaynak ekle', async () => {
    out.hidden = true; let tg;
    try { tg = parseTarget(addr.value); } catch (e) { st.set(e.message, 'err'); addr.focus(); return; }
    const w = whenOf(); if (!w.ok) { st.set('Tarihi anlamadım: 2015, 2015-03 ya da 01.03.2015 gibi yaz.', 'err'); date.focus(); return; }
    if (!A()?.current?.()) { st.set('Kaynak eklemek için önce bir not defteri aç.', 'err'); return; }
    ctl = new AbortController(); busy(true); pb.set(5);
    try {
      const r = await addArchivedSource({ text: `${addr.value} ${date.value}`, url: tg.ts ? addr.value : tg.url, set: (t) => st.set(t), signal: ctl.signal });
      st.set(`“${r.title}” kaynak olarak eklendi.${r.note ? ' ' + r.note : ''}`, 'ok');
      out.replaceChildren(el('p', {}, 'Arşiv kopyası: ', el('a', { href: r.view, target: '_blank', rel: 'noopener noreferrer', textContent: fmtTs(r.ts) })));
      out.hidden = false;
    } catch (e) { err(e); } finally { busy(false); ctl = null; }
  });
  addr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  root.append(
    el('p', { className: 'hint' }, 'Internet Archive’ın Wayback Machine’indeki eski kopyaları indirir. Sohbete “example.com’u wayback’ten indir” ya da “bu sayfanın arşivini kaynak ekle” yazman da yeter.'),
    field('Adres', addr), field('Tarih', date), scopeC, kindsBox, maxF, fixL,
    el('div', { className: 'stBtns' }, go, asSrc, stop), pb, st, out,
    el('p', { className: 'hint wbNote' }, 'İçerik asıl sahiplerine aittir; kişisel arşiv, araştırma ve alıntı için kullan. Arşivi yormamak için dosyalar ikişer ikişer, kısa aralarla iner.'),
  );
  return root;
}
