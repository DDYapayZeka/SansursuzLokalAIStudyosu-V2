/* Kaynak ekle penceresindeki tek akıllı kutu ve sohbetteki kaynak işleri (aynı çekirdek: docs/srcadd.js).
   Kutuya ya da sohbete yazılan: DOI → künye (Crossref/OpenAlex) · magnet / .torrent → torrent bilgisi · web.archive.org → arşiv kopyası
   · adres → sayfanın metni · künye satırı → künye formu (pencerede) / doğrudan (sohbette) · uzun metin → not · kısa söz → web'de kaynak keşfi.
   "Kaynakları torrent olarak paylaş": defterin kaynakları klasör (ZIP) + .torrent olarak sohbete düşer.
   Eklenen her kaynak sohbette de görünür: app.js addSource, sohbet işi dışında eklenenleri sohbete tek satırla yazar. */
import { detectSource, torrentSource, sourceFileName } from './srcadd.js';
import { lookupDoi, citeSourceText, bibliography } from './citation.js';

const A = () => window.defterApp, H = () => window.defterHub;
const KIND = { article: 'Makale', conference: 'Makale', report: 'Rapor', book: 'Kitap', chapter: 'Kitap', thesis: 'Tez', web: 'Web' };
const needNb = () => { if (!A()?.current?.()) throw new Error('Kaynak eklemek için önce bir not defteri aç.'); };
const firstLine = (t) => String(t).split('\n').map((x) => x.trim()).find(Boolean)?.slice(0, 80) || 'Yapıştırılan metin';

/* ---------- tek tek ekleyiciler (pencere ve sohbet ortak) ---------- */
export async function addDoi(doi, { ref = null, signal, set = () => {} } = {}) {
  needNb(); set('Künye getiriliyor (Crossref, gerekirse OpenAlex)…');
  let out;
  try { out = await lookupDoi(doi, { signal }); }
  catch (e) {
    /* künye satırı yazılmışsa servis olmasa da yazılan bilgilerle eklenir (uydurma yok: alanlar senin satırından) */
    if (ref && e?.code !== 'ABORT' && e?.code !== 'BAD_DOI') {
      const s = await A().addSource(ref.title, citeSourceText(ref), KIND[ref.type] || 'Makale', '', { cite: ref, origin: 'cite' });
      return { source: s, title: ref.title, note: `DOI servisine ulaşılamadı; künye yazdığın satırdan alındı (${e.message})` };
    }
    throw e;
  }
  const title = out.cite.title || doi;
  const s = await A().addSource(title, citeSourceText(out.cite, out.abstract), KIND[out.cite.type] || 'Makale', '', { cite: out.cite, origin: 'cite', abstract: out.abstract || undefined });
  return { source: s, title, note: `Künye ${out.origin} kaydından${out.abstract ? ' (özetiyle)' : ''}. Tam metin için makalenin PDF’ini ekle.` };
}
export async function addMagnet(uri) {
  needNb();
  const { parseMagnet } = await import('./torrent.js');
  const info = parseMagnet(uri);
  const { title, text } = torrentSource(info, { from: 'magnet', magnet: uri });
  const s = await A().addSource(title, text, 'Torrent', '', { origin: 'magnet' });
  return { source: s, title, note: 'Magnet yalnız kimliği taşır; içerik indirilmez.' };
}
export async function torrentFileText(file) {
  const { parseTorrent, MAX_TORRENT_BYTES } = await import('./torrent.js');
  if (file.size > MAX_TORRENT_BYTES) throw new Error('torrent dosyası çok büyük');
  const info = await parseTorrent(new Uint8Array(await file.arrayBuffer()));
  return torrentSource(info, { from: 'file' });
}
export async function addTorrentFiles(files) {
  needNb(); const out = [];
  for (const f of files) { const { title, text } = await torrentFileText(f); out.push(await A().addSource(title, text, 'Torrent', '', { origin: 'torrent' })); }
  return out;
}
export async function addUrl(url, { set = () => {} } = {}) {
  needNb();
  if (/youtu\.?be/i.test(url)) throw new Error('YouTube bağlantısı eklenemez: videonun sesini indirip dosya olarak ekle (yazıya dökülür) ya da altyazısını metin olarak yapıştır.');
  const G = H()?.gen; if (!G?.page) throw new Error('Web aracı yüklenemedi; sayfayı yenileyip yeniden dene.');
  set('Sayfa okunuyor…');
  const pg = await G.page(url);
  const s = await A().addSource(pg.title || url, `Kaynak: ${url}\n\n${pg.text}`, 'Web', '');
  return { source: s, title: pg.title || url, note: `${pg.text.length.toLocaleString('tr-TR')} karakter okundu.` };
}
export async function addCite(ref) {
  needNb();
  const s = await A().addSource(ref.title, citeSourceText(ref), KIND[ref.type] || 'Makale', '', { cite: ref, origin: 'cite' });
  return { source: s, title: ref.title, note: 'Künye yazdığın satırdan çıkarıldı; Kaynaklar › Düzenle’den kontrol edebilirsin.' };
}
export async function addText(text) {
  needNb(); const title = firstLine(text);
  const s = await A().addSource(title, text, 'Metin', '');
  return { source: s, title, note: `${text.length.toLocaleString('tr-TR')} karakter.` };
}

/* ---------- kaynakları torrent olarak paylaş ---------- */
export async function shareSourcesTorrent({ set = () => {}, signal } = {}) {
  needNb();
  const nb = A().current(); const list = (A().enabledSources?.() || []).filter((s) => String(s.text || '').trim());
  if (!list.length) throw new Error('Paylaşılacak kaynak yok: önce defterine kaynak ekle.');
  const { createTorrent, shareSteps, fmtSize } = await import('./torrent.js');
  const { zip } = await import('./convert.js');
  const nbName = nb.title || nb.name || 'Defter';
  const folder = sourceFileName(`${nbName} kaynakları`, new Set(), 'x').replace(/\.x$/, '');
  const used = new Set(['BENIOKU.txt', 'KAYNAKCA.txt'].map((x) => x.toLocaleLowerCase('tr'))); const enc = new TextEncoder(); const files = [];
  for (const s of list) files.push({ name: sourceFileName(s.title, used, 'txt'), bytes: enc.encode(`${s.title}\n\n${s.text}\n`), s });
  /* BENIOKU.txt her zaman var: paket tek kaynakta da klasör olarak paylaşılır (ZIP ile .torrent aynı yapıda) */
  const readme = [`${nbName} — kaynaklar`, `Hazırlanma: ${new Date().toISOString().slice(0, 10)} (Class)`, '', `${list.length} kaynak:`,
    ...files.map((f, i) => `${i + 1}. ${f.name} — ${f.s.title}${f.s.kind ? ` (${f.s.kind})` : ''}`), '',
    'Her .txt dosyası bir kaynağın Class’ta kayıtlı metnidir. Künyesi olanlar KAYNAKCA.txt’de APA biçimindedir.',
    'Yalnız paylaşma hakkın olan içerik için kullan.'].join('\n');
  files.unshift({ name: 'BENIOKU.txt', bytes: enc.encode(readme + '\n') });
  const cited = list.filter((s) => s.cite);
  if (cited.length) files.push({ name: 'KAYNAKCA.txt', bytes: enc.encode(bibliography(cited.map((s) => ({ c: { ...s.cite, title: s.cite.title || s.title } })), 'apa').map((x) => x.text).join('\n\n') + '\n') });
  set(`${files.length} dosyanın parmak izleri hesaplanıyor…`);
  const r = await createTorrent(files.map((f) => ({ path: [f.name], size: f.bytes.length, read: async (a, b) => f.bytes.subarray(a, b) })), { name: folder, signal });
  set('Klasör (ZIP) hazırlanıyor…');
  const z = await zip(files.map((f) => ({ name: `${folder}/${f.name}`, blob: new Blob([f.bytes], { type: 'text/plain' }) })));
  const steps = shareSteps({ multi: true, folder }).map((s, i) => `${i + 1}. ${s}`).join('\n');
  return {
    kind: 'files',
    files: [{ name: `${folder}.torrent`, blob: new Blob([r.torrent], { type: 'application/x-bittorrent' }), size: r.torrent.length }, { name: `${folder}.zip`, blob: z, size: z.size }],
    text: [`**Kaynaklar torrent olarak hazır** · ${list.length} kaynak, ${fmtSize(r.length)}`, `- Bilgi kimliği: \`${r.infoHash}\``, `- Magnet: \`${r.magnet}\``, '',
      '**Paylaşmak için**', `ZIP’i aç; içinden çıkan “${folder}” klasörü .torrent ile aynı yerde olsun.`, steps, '',
      'Kaynakların metni (ve varsa kaynakça) paylaşılır; yalnız paylaşma hakkın olan içerik için kullan. Class kendisi paylaşmaz (seed etmez).'].join('\n'),
  };
}

/* ---------- sohbet ---------- */
/** "doi" / "künye" yazınca: Kaynaklar'da ayrı düğme yok, hepsi yazıyla */
export const CITE_HELP = [
  '**DOI ve künyeyle kaynak ekleme sohbetten yapılır**',
  '- `10.1038/s41586-020-2649-2` → yalnız DOI’yi (ya da doi.org adresini) yapıştır. Künye Crossref’ten, bulunamazsa OpenAlex’ten gelir; özet varsa o da eklenir.',
  '- `künye: Soyad, A. (2020). Başlık. Dergi, 3(1), 1–9.` → künye satırı okunan alanlarla kaynak olur. Okunamazsa tahmin yürütülmez, form o satırla açılır.',
  '- DOI bir cümlenin içindeyse sonuna “kaynak ekle” yaz: `… 10.1038/… kaynak ekle`',
  '- Satırda hem künye hem DOI varsa DOI servisi yanıt vermediğinde kaynak yazdığın satırdan eklenir.',
  '- `künyeyi elle gir` → alanları tek tek doldurduğun form açılır.',
  '',
  'Eklenmiş bir kaynağın künyesini düzeltmek için Kaynaklar’da kaynağın menüsünden **Bilgileri düzenle**’yi seç. Eklenen her kaynak burada da yazılır.',
].join('\n');

/** si: sourceIntent çıktısı. files: ekli dosyalar (torrentFile için). Dönen sohbet mesajı. */
export async function chatSource(si, text, set, signal, files = []) {
  const done = (r) => ({ text: [`**Kaynak eklendi · ${r.title}**`, r.note].filter(Boolean).join('\n\n') });
  if (si.kind === 'shareTorrent') return shareSourcesTorrent({ set, signal });
  if (si.kind === 'doi') return done(await addDoi(si.value, { ref: si.ref || null, signal, set }));
  if (si.kind === 'magnet') return done(await addMagnet(si.value));
  if (si.kind === 'cite') return done(await addCite(si.ref));
  if (si.kind === 'torrentFile') { const out = await addTorrentFiles(files); return { text: `**${out.length} torrent kaynak olarak eklendi**\n\n${out.map((s) => `- ${s.title}`).join('\n')}\n\nTorrentin içindekiler listesi eklendi; dosyaların kendisi indirilmez.` }; }
  throw new Error('Bu istek anlaşılamadı.');
}

/* ---------- Kaynak ekle penceresi: tek akıllı kutu ---------- */
function mount() {
  const dlg = document.getElementById('srcDlg'); const box = document.getElementById('srcOmni'); const go = document.getElementById('srcOmniGo'); const st = document.getElementById('srcOmniSt');
  if (!dlg || !box || box.dataset.ready) return; box.dataset.ready = '1';
  let busy = false, ctl = null;
  const say = (t, k = '') => { st.textContent = t || ''; if (k) st.dataset.k = k; else delete st.dataset.k; };
  const grow = () => { box.style.height = 'auto'; box.style.height = Math.min(160, box.scrollHeight) + 'px'; };
  const hint = () => { const d = detectSource(box.value); say(d.kind === 'empty' ? '' : d.label); go.textContent = d.kind === 'topic' ? 'Bul' : 'Ekle'; return d; };
  box.addEventListener('input', () => { grow(); if (!busy) hint(); });
  async function run() {
    if (busy) return;
    const d = detectSource(box.value);
    if (d.kind === 'empty') { say('Bir adres, DOI, magnet, künye ya da konu yaz.', 'err'); box.focus(); return; }
    if (!A()?.current?.()) { say('Kaynak eklemek için önce bir not defteri aç.', 'err'); return; }
    if (d.kind === 'topic') { say(''); window.defterDiscover?.search?.(d.value); return; }
    if (d.kind === 'cite') { dlg.close(); A().srcEdit.create({ cite: d.ref, title: d.ref.title }); box.value = ''; grow(); return; }
    busy = true; go.disabled = true; ctl = new AbortController(); const set = (t) => say(t);
    try {
      let r;
      if (d.kind === 'doi') r = await addDoi(d.value, { ref: d.ref || null, signal: ctl.signal, set });
      else if (d.kind === 'magnet') r = await addMagnet(d.value);
      else if (d.kind === 'wayback') { set('Arşiv kopyası aranıyor…'); const w = await (await import('./wayback-ui.js')).addArchivedSource({ url: d.value, set, signal: ctl.signal }); r = { title: w.title, note: w.note || `Arşiv tarihi: ${w.ts.slice(0, 4)}-${w.ts.slice(4, 6)}-${w.ts.slice(6, 8)}`, source: w.source }; }
      else if (d.kind === 'url') r = await addUrl(d.value, { set });
      else if (d.kind === 'text') r = await addText(d.value);
      say(`“${r.title}” eklendi. ${r.note || ''}`.trim(), 'ok');
      box.value = ''; grow();
    } catch (e) { say(e?.code === 'ABORT' ? 'Durduruldu.' : String(e?.message || e), e?.code === 'ABORT' ? '' : 'err'); }
    finally { busy = false; go.disabled = false; ctl = null; }
  }
  go.onclick = run;
  /* pencere form method="dialog": Enter kapatmasın, eklesin (Shift+Enter yeni satır) */
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); run(); } });
  new MutationObserver(() => { if (!dlg.open) { ctl?.abort(); say(''); } else { hint(); grow(); } }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  window.defterSrcAdd = { run: (t) => { box.value = t; grow(); return run(); }, detect: detectSource };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
