/* Class: sohbetteki her dosya için önizleyici.
   Görsel (yakınlaştır / kaydır / döndür, EXIF ve konum uyarısı), video ve ses (codec, profil, HDR, kanal, kapak, dalga biçimi,
   kare kaydetme, hız), PDF (sayfa sayfa, yakınlaştırma, parolalı PDF), metin / kod / Markdown / HTML / JSON / CSV / altyazı,
   Office ve e-kitap (metin), ZIP / TAR / GZIP (içindekileri listeler, içindeki dosyayı da önizler), yazı tipi, GGUF / safetensors,
   bilinmeyen dosyalar için onaltılık döküm. Tür, uzantıya değil dosyanın kendisine bakılarak bulunur (probe.js).
   Oynatılamayan medya için neden yazılır; bilgisayardaki Class sunucusunda ffmpeg varsa MP4 / MP3'e çevirme önerilir. */
import { sniff, probe, codecQuery } from './probe.js';
import { sysProbe } from './sysfile.js';
import { detectLanguage, highlightCode } from './code.js';

const A = () => window.defterApp;
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'className') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e[k] = v; else if (k === 'value' || k === 'disabled' || k === 'checked') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
};
const sv = (d, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  close: sv('<path d="M18 6 6 18M6 6l12 12"/>'), back: sv('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
  down: sv('<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>', 16), open: sv('<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>', 16),
  share: sv('<path d="M12 16V4M7 9l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>', 16), conv: sv('<path d="M4 7h11l-3-3M20 17H9l3 3"/>', 16),
  copy: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', 16),
  plus: sv('<path d="M12 5v14M5 12h14"/>', 16), minus: sv('<path d="M5 12h14"/>', 16), fit: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 16),
  rot: sv('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', 16), cam: sv('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 16),
  pip: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1"/>', 16), grid: sv('<path d="M3 3h8v8H3zM13 13h8v8h-8z"/>', 16),
  shield: sv('<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/>', 16), file: sv('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', 22),
};

/* ---------- biçimlendirme ---------- */
const nf = (n, d = 0) => Number(n).toLocaleString('tr-TR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const fmtB = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${nf(b / 1024, 1)} KB` : b < 1073741824 ? `${nf(b / 1048576, 1)} MB` : `${nf(b / 1073741824, 2)} GB`);
export const fmtT = (s) => { if (!isFinite(s) || s < 0) return '?'; if (s < 60) return `${nf(s, s < 10 ? 2 : 1)} sn`; const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const fmtBr = (b) => (b >= 1e6 ? `${nf(b / 1e6, 2)} Mbit/sn` : `${nf(b / 1000, 0)} kbit/sn`);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const ratio = (w, h) => { if (!w || !h) return ''; const g = gcd(w, h); const r = `${w / g}:${h / g}`; const known = { '16:9': 1, '4:3': 1, '21:9': 1, '1:1': 1, '9:16': 1, '3:2': 1, '2:1': 1, '64:27': 1 }; return known[r] ? r : `${nf(w / h, 2)}:1`; };
const CH = { 1: 'mono', 2: 'stereo', 6: '5.1', 8: '7.1' };
const ext = (n) => (/\.([a-z0-9]{1,10})$/i.exec(n || '')?.[1] || '').toLowerCase();
const isLocalHost = () => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname);
const toast = (t) => A()?.toast?.(t);

/* ---------- pencere ---------- */
const S = { d: null, title: null, body: null, backBtn: null, stack: [], cur: null, clean: [] };
function build() {
  if (S.d) return;
  const d = el('dialog', { className: 'fs pvDlg', id: 'previewDlg', 'data-title': '#Önizleme', 'aria-label': 'Dosya önizleme' });
  S.body = el('div', { className: 'dlg pvBody' });
  S.backBtn = el('button', { type: 'button', className: 'pvBack', title: 'Geri (önceki dosya)', 'aria-label': 'Geri', html: IC.back, hidden: true, onclick: () => back() });
  S.title = el('b', { text: '#Önizleme' });
  const bar = el('div', { className: 'fsBar' }, el('span', { className: 'pvBarL' }, S.backBtn, S.title), el('button', { type: 'button', title: 'Kapat (Esc)', 'aria-label': 'Kapat (Esc)', html: IC.close, onclick: () => close() }));
  d.append(S.body, bar); document.body.append(d);
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  d.addEventListener('close', () => { cleanup(); S.stack = []; S.cur = null; S.body.replaceChildren(); });
  S.d = d;
}
function cleanup() { for (const f of S.clean.splice(0)) { try { f(); } catch {} } }
export function close() { if (S.d?.open) S.d.close(); }
function back() { const prev = S.stack.pop(); if (prev) show(prev); }

/** src: File | Blob | { blob, name, type, url, size } — url verilirse (ör. sunucudaki dönüşüm sonucu) indirilip açılır.
    { push: true } verilirse açık dosya geri yığınına konur (ZIP içindeki dosya, dönüştürülmüş kopya). */
export async function open(src, { push = false } = {}) {
  build();
  let f = await normalize(src);
  if (!f) return;
  if (push && S.cur) S.stack.push(S.cur); else if (!push) S.stack = [];
  if (!S.d.open) S.d.showModal();
  show(f);
}
async function normalize(src) {
  if (!src) return null;
  if (src instanceof Blob) return { blob: src, name: src.name || 'dosya', type: src.type || '', size: src.size, lastModified: src.lastModified };
  if (src.blob instanceof Blob) return { blob: src.blob, name: src.name || src.blob.name || 'dosya', type: src.type || src.blob.type || '', size: src.blob.size, lastModified: src.lastModified || src.blob.lastModified };
  if (src.url) {
    try { const r = await fetch(src.url); if (!r.ok) throw new Error(`HTTP ${r.status}`); const b = await r.blob(); return { blob: b, name: src.name || decodeURIComponent(src.url.split('/').pop().split('?')[0]) || 'dosya', type: src.type || b.type, size: b.size, url: src.url }; }
    catch (e) { toast(`Dosya alınamadı: ${e.message || e}`); return null; }
  }
  return null;
}

async function show(f) {
  cleanup(); S.cur = f; S.backBtn.hidden = !S.stack.length;
  S.title.textContent = '#Önizleme';
  const url = URL.createObjectURL(f.blob); S.clean.push(() => URL.revokeObjectURL(url));
  const head = new Uint8Array(await f.blob.slice(0, 65536).arrayBuffer());
  const s = sniff(head, f.name, f.type, f.size);
  const ctx = { f, s, url, head, blob: f.blob, name: f.name, size: f.size, read: async (o, n) => new Uint8Array(await f.blob.slice(o, o + n).arrayBuffer()) };
  const stage = el('div', { className: `pvStage pv-${s.kind}` });
  const tools = el('div', { className: 'pvTools' });
  const side = el('div', { className: 'pvSide' });
  const acts = el('div', { className: 'pvActs' });
  const status = el('div', { className: 'pvStatus', role: 'status' });
  ctx.stage = stage; ctx.tools = tools; ctx.side = side; ctx.acts = acts; ctx.status = status;
  const ico = el('span', { className: 'pvIco', text: (ext(f.name) || s.ext || '?').slice(0, 5).toUpperCase() });
  const headEl = el('div', { className: 'pvHead' }, ico, el('div', { className: 'pvT' }, el('b', { text: f.name, title: f.name }), el('small', { text: `${s.fmt} · ${fmtB(f.size)}` })));
  S.body.replaceChildren(headEl, el('div', { className: 'pvWrap' }, el('div', { className: 'pvMain' }, tools, stage, status, acts), side));
  S.body.scrollTop = 0;
  ctx.probeP = (['video', 'audio', 'image', 'model'].includes(s.kind) ? probe(ctx.read, f.size, s) : Promise.resolve(null)).catch((e) => ({ tracks: [], tags: {}, notes: [`Çözümlenemedi: ${e.message || e}`] }));
  actions(ctx);
  infoPanel(ctx);
  const R = { image: rImage, video: rMedia, audio: rMedia, pdf: rPdf, text: rText, doc: rDoc, zip: rZip, archive: rArchive, font: rFont, model: rModel, empty: rEmpty }[s.kind] || rHex;
  try { await R(ctx); } catch (e) { stage.replaceChildren(fail('Önizleme açılamadı', String(e?.message || e), ctx)); }
}

/* ---------- ortak parçalar ---------- */
const tbtn = (html, title, onclick, extra = {}) => el('button', { type: 'button', className: 'pvTb', html, title, 'aria-label': title, onclick, ...extra });
function fail(title, why, ctx, more = []) {
  return el('div', { className: 'pvFail' }, el('span', { className: 'pvFailIc', html: IC.file }), el('b', { text: title }), why ? el('p', { text: why }) : null, ...more,
    el('div', { className: 'pvFailActs' }, el('a', { className: 'btn sm', href: ctx.url, download: ctx.name, html: `${IC.down}<span>İndir</span>` })));
}
function actions(ctx) {
  const { f, s, url } = ctx;
  ctx.acts.append(el('a', { className: 'btn sm', href: url, download: f.name, html: `${IC.down}<span>İndir</span>` }));
  /* yeni sekme: tür dosyanın içinden bulunur; betik çalıştırabilecek türler (HTML, SVG) metin olarak açılır */
  const safe = s.kind === 'text' ? 'text/plain;charset=utf-8' : /^(image\/(png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)|video\/|audio\/|application\/pdf$)/.test(s.mime) ? s.mime : '';
  if (safe) ctx.acts.append(el('button', { type: 'button', className: 'btn sm', html: `${IC.open}<span>Yeni sekmede aç</span>`, onclick: () => { const u = URL.createObjectURL(new Blob([f.blob], { type: safe })); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); } }));
  try { const file = f.blob instanceof File ? f.blob : new File([f.blob], f.name, { type: f.type || s.mime }); if (navigator.canShare?.({ files: [file] })) ctx.acts.append(el('button', { type: 'button', className: 'btn sm', html: `${IC.share}<span>Paylaş</span>`, onclick: () => navigator.share({ files: [file], title: f.name }).catch(() => {}) })); } catch {}
}

/* ---------- bilgi paneli ---------- */
function kv(rows) { return el('dl', { className: 'pvKv' }, rows.filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== '').map(([k, v, cls]) => [el('dt', { text: k }), el('dd', { className: cls || null }, v instanceof Node ? v : String(v))])); }
const sec = (title, ...kids) => el('section', { className: 'pvSec' }, el('h4', { text: title }), ...kids);
const warn = (t, kind = '') => el('p', { className: `pvWarn ${kind}`, text: t });
function infoPanel(ctx) {
  const { f, s, side } = ctx;
  const reported = f.type && f.type !== s.mime ? `${s.mime} (tarayıcının bildirdiği: ${f.type})` : s.mime;
  side.append(sec('Dosya', kv([
    ['Uzantı', ext(f.name) ? `.${ext(f.name)}` : 'yok'], ['Gerçek biçim', s.fmt], ['MIME', reported], ['Boyut', `${fmtB(f.size)}${f.size >= 1024 ? ` (${nf(f.size)} bayt)` : ''}`],
    f.lastModified ? ['Değiştirilme', new Date(f.lastModified).toLocaleString('tr-TR')] : null,
  ]), s.mismatch ? warn(`${s.mismatch}. Tür dosyanın içine bakılarak bulundu; uzantı yanlış olabilir.`, 'pvWarnHi') : null));
  ctx.probeP.then((i) => { if (i) mediaInfo(ctx, i); });
  if (s.sys) {
    /* sistem dosyası ayrıntıları: ISO kök klasörü, açılış, mimari, SFX, paket adı, bölümler… (gerekirse birkaç küçük parça daha okunur) */
    const box = sec('Ayrıntılar', ...s.sys.details.map((d) => el('p', { className: 'pvMuted', text: d })));
    side.append(box);
    if (s.sys.wants?.length) sysProbe(ctx.read, f.size, f.name).then((r) => { if (r?.details?.length) box.replaceWith(sec('Ayrıntılar', ...r.details.map((d) => el('p', { className: 'pvMuted', text: d })))); }).catch(() => {});
  }
  side.append(hashSec(ctx));
}
function hashSec(ctx) {
  const out = el('code', { className: 'pvHash' });
  const b = el('button', { type: 'button', className: 'btn sm', text: 'SHA-256 hesapla' });
  b.onclick = async () => {
    if (ctx.size > 1 << 30) { out.textContent = '1 GB üstü dosyalarda hesaplanmaz (bellek).'; return; }
    b.disabled = true; b.textContent = 'Hesaplanıyor…';
    try { const h = await crypto.subtle.digest('SHA-256', await ctx.blob.arrayBuffer()); out.textContent = [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join(''); b.replaceWith(el('button', { type: 'button', className: 'btn sm', html: `${IC.copy}<span>Kopyala</span>`, onclick: () => navigator.clipboard?.writeText(out.textContent).then(() => toast('Özet kopyalandı.')) })); }
    catch (e) { out.textContent = `Hesaplanamadı: ${e.message || e}`; b.disabled = false; b.textContent = 'SHA-256 hesapla'; }
  };
  return el('section', { className: 'pvSec pvSecHash' }, el('h4', { text: 'Bütünlük' }), el('p', { className: 'pvMuted', text: 'Dosyanın parmak izi: aynı dosya her yerde aynı özeti verir.' }), el('div', { className: 'pvRow' }, b), out);
}
const TT = { video: 'Video', audio: 'Ses', text: 'Altyazı', timecode: 'Zaman kodu', meta: 'Meta veri', other: 'Diğer' };
function canPlay(t) {
  const q = codecQuery(t); if (!q) return null;
  const v = document.createElement(t.type === 'audio' ? 'audio' : 'video'); const a = v.canPlayType(q);
  let ms = ''; try { ms = window.MediaSource?.isTypeSupported?.(q) ? 'probably' : ''; } catch {}
  return { q, ans: a || ms ? (a === 'probably' || ms ? 'evet' : 'muhtemelen') : 'hayır' };
}
function mediaInfo(ctx, i) {
  const { side, s } = ctx; ctx.info = i;
  const box = el('div');
  if (s.kind === 'video' || s.kind === 'audio') {
    const v = i.tracks.find((t) => t.type === 'video');
    box.append(sec(s.kind === 'video' && !i.audioOnly ? 'Video' : 'Ses', kv([
      ['Süre', i.duration ? fmtT(i.duration) : 'başlıkta yok'], v ? ['Çözünürlük', `${i.width}×${i.height}${ratio(i.width, i.height) ? ` (${ratio(i.width, i.height)})` : ''}${v.dispW && v.dispW !== v.width ? ` · gösterim ${v.dispW}×${v.dispH}` : ''}`] : null,
      v?.fps ? ['Kare hızı', `${nf(v.fps, 3)} fps${v.vfr ? ' (değişken)' : ''}`] : null, i.bitrate ? ['Toplam bit hızı', fmtBr(i.bitrate)] : null,
      i.docType ? ['Kapsayıcı', i.docType] : null, i.audioOnly ? ['Not', 'Video kapsayıcısında yalnız ses izi var'] : null,
    ])));
    if (i.tracks.length) box.append(sec(`İzler (${i.tracks.length})`, ...i.tracks.map((t, k) => trackCard(t, k))));
  }
  if (s.kind === 'image' && i.image) imageInfo(box, ctx, i.image);
  if (s.kind === 'model' && i.model) modelInfo(box, i.model);
  const tags = Object.entries(i.tags || {}).filter(([k, v]) => v && v !== true && !['id3', 'id3v1', 'location'].includes(k));
  const TN = { title: 'Başlık', artist: 'Sanatçı', albumArtist: 'Albüm sanatçısı', album: 'Albüm', date: 'Tarih', genre: 'Tür', encoder: 'Kodlayıcı', encodedBy: 'Kodlayan', comment: 'Yorum', composer: 'Besteci', make: 'Cihaz üreticisi', model: 'Cihaz', software: 'Yazılım', description: 'Açıklama', copyright: 'Telif', muxer: 'Paketleyici' };
  if (tags.length) box.append(sec('Etiketler', kv(tags.map(([k, v]) => [TN[k] || k, String(v).slice(0, 300)])), i.tags.id3 ? el('p', { className: 'pvMuted', text: `${i.tags.id3}${i.tags.id3v1 ? ' + ID3v1' : ''} etiketi` }) : null));
  if (i.tags?.location) box.append(warn(`Bu dosyada konum bilgisi var (${i.tags.location === 'var' ? 'koordinat' : i.tags.location}). Paylaşırsan çekildiği yer görülebilir.`, 'pvWarnHi'));
  if (i.notes?.length) box.append(sec('Notlar', ...i.notes.map((n) => warn(n))));
  side.children[0].after(...box.children);
}
function trackCard(t, k) {
  const cp = t.type === 'video' || t.type === 'audio' ? canPlay(t) : null;
  const rows = [
    ['Codec', t.codec], t.profile ? ['Profil', `${t.profile}${t.level ? ` · seviye ${t.level}` : ''}`] : null,
    t.type === 'video' && t.width ? ['Boyut', `${t.width}×${t.height}`] : null, t.bitDepth ? ['Renk derinliği', `${t.bitDepth} bit${t.chroma ? ` · ${t.chroma}` : ''}`] : t.chroma ? ['Kroma', t.chroma] : null,
    t.hdr ? ['HDR', t.hdr] : null, t.gamut ? ['Renk alanı', t.gamut] : null, t.dolbyVision ? ['Dolby Vision', t.dolbyVision] : null, t.par ? ['Piksel oranı', t.par] : null,
    t.sampleRate ? ['Örnekleme', `${nf(t.sampleRate)} Hz${t.inputRate && t.inputRate !== t.sampleRate ? ` (kaynak ${nf(t.inputRate)} Hz)` : ''}`] : null,
    t.channels ? ['Kanal', `${t.channels}${CH[t.channels] ? ` (${CH[t.channels]})` : ''}${t.mode && t.mode !== 'Stereo' && t.mode !== 'Mono' ? ` · ${t.mode}` : ''}`] : null,
    t.bits && t.type === 'audio' ? ['Örnek boyu', `${t.bits} bit`] : null,
    t.bitrate || t.declaredBitrate ? ['Bit hızı', `${fmtBr(t.bitrate || t.declaredBitrate)}${t.vbr ? ' (değişken)' : t.vbr === false ? ' (sabit)' : ''}${t.approx ? ' (yaklaşık)' : ''}`] : null,
    t.duration ? ['Süre', fmtT(t.duration)] : null, t.lang ? ['Dil', t.lang] : null, t.name ? ['Ad', t.name] : null, t.encoder ? ['Kodlayıcı', t.encoder] : null,
    t.mpeg ? ['Akış', t.mpeg] : null, t.fourcc && t.fourcc.trim() ? ['FourCC', t.fourcc] : t.codecId ? ['Codec kimliği', t.codecId] : null,
    t.codecs ? ['Tür dizgisi', el('code', { text: t.codecs })] : null,
    cp ? ['Tarayıcı desteği', cp.ans === 'evet' ? 'Bu tarayıcı çözebilir (beyan)' : cp.ans === 'muhtemelen' ? 'Muhtemelen çözebilir (beyan)' : 'Bu tarayıcı bu codec’i çözemiyor', cp.ans === 'hayır' ? 'pvBad' : 'pvOk'] : null,
    t.drm ? ['Koruma', `Şifreli (DRM${t.scheme ? ` · ${t.scheme}` : ''}): oynatılamaz`, 'pvBad'] : null,
  ];
  return el('div', { className: 'pvTrack' }, el('div', { className: 'pvTrackH' }, el('span', { className: `pvTag pvTag-${t.type}`, text: TT[t.type] || t.type }), el('b', { text: `#${k + 1}` })), kv(rows));
}
function imageInfo(box, ctx, im) {
  box.append(sec('Görsel', kv([
    im.width ? ['Boyut', `${im.width}×${im.height} piksel${ratio(im.width, im.height) ? ` (${ratio(im.width, im.height)})` : ''} · ${nf((im.width * im.height) / 1e6, 1)} MP`] : null,
    im.bitDepth ? ['Bit derinliği', `${im.bitDepth} bit`] : null, im.color ? ['Renk', im.color] : null, im.chroma ? ['Kroma', im.chroma] : null,
    im.codec ? ['Kodlama', im.codec] : null, im.compression ? ['Sıkıştırma', im.compression] : null,
    im.lossless != null ? ['Sıkıştırma', im.lossless ? 'kayıpsız' : 'kayıplı'] : null, im.progressive ? ['Yükleme', 'ilerlemeli (progressive)'] : null, im.interlaced ? ['Yükleme', 'geçmeli (Adam7)'] : null,
    im.animated ? ['Hareket', `animasyonlu${im.frames ? ` · ${im.frames} kare` : ''}`] : null, im.alpha ? ['Saydamlık', 'var'] : null,
    im.icc ? ['Renk profili', im.icc] : null, im.dpi ? ['Çözünürlük', `${im.dpi} dpi`] : null, im.grid ? ['Yapı', 'karo ızgara (HEIC grid)'] : null,
    im.c2pa ? ['İçerik kimliği', 'C2PA bloğu var (imza doğrulanmadı)'] : null, im.mpf ? ['Ek görüntüler', 'MPF (derinlik / önizleme)'] : null, im.comment ? ['Yorum', im.comment] : null,
  ])));
  if (im.texts?.length) box.append(sec('Gömülü metin', ...im.texts.map(([k, v]) => el('details', { className: 'pvDet' }, el('summary', { text: k }), el('pre', { className: 'pvPre', text: v })))));
  if (im.exif && /jpeg|png|webp/.test(ctx.s.mime)) exifSec(box, ctx);
  else if (im.exif) box.append(warn('EXIF bilgisi var; bu biçimde ayrıntısı okunmuyor.'));
}
async function cc() { if (!window.ClassConvert) { try { await import('./convert.js'); } catch {} } return window.ClassConvert; }
async function exifSec(box, ctx) {
  const C = await cc(); if (!C?.exifInfo) return;
  const rows = C.exifInfo(new Uint8Array(await ctx.blob.slice(0, 4 << 20).arrayBuffer())) || [];
  if (!rows.length) return;
  const priv = rows.some((r) => r[2]);
  const s = sec('EXIF', kv(rows.map(([k, v, p]) => [k, v, p ? 'pvPriv' : ''])));
  if (priv) {
    s.append(warn(rows.some((r) => r[0] === 'Konum') ? 'Bu fotoğrafta konum (GPS) var. Paylaşırsan çekildiği yer görülebilir.' : 'Bu fotoğrafta cihaz / zaman gibi kişisel bilgi var.', 'pvWarnHi'));
    s.append(el('div', { className: 'pvRow' }, el('button', { type: 'button', className: 'btn sm', html: `${IC.shield}<span>Meta verisi temiz kopyayı indir</span>`, onclick: async () => {
      try { const r = C.stripMeta(new Uint8Array(await ctx.blob.arrayBuffer())); if (!r) throw new Error('bu biçimde desteklenmiyor'); const a = el('a', { href: URL.createObjectURL(r.blob), download: ctx.name.replace(/(\.[^.]+)?$/, '-temiz$1') }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(r.how); }
      catch (e) { toast(`Temizlenemedi: ${e.message || e}`); }
    } })));
  }
  const h = ctx.side.querySelector('.pvSecHash'); if (h) h.before(s); else ctx.side.append(s);
}
const GSIZE = (n) => (n >= 1e9 ? `${nf(n / 1e9, 2)} milyar` : n >= 1e6 ? `${nf(n / 1e6, 1)} milyon` : nf(n));
function modelInfo(box, m) {
  const types = Object.entries(m.types || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ×${v}`).join(', ');
  box.append(sec('Model', kv([
    ['Biçim', m.format], m.name ? ['Ad', m.name] : null, m.arch ? ['Mimari', m.arch] : null, m.params ? ['Parametre', GSIZE(m.params)] : null,
    ['Tensör', nf(m.tensors)], types ? ['Tensör türleri', types] : null, m.ctx ? ['Bağlam uzunluğu', `${nf(m.ctx)} token`] : null,
    m.layers ? ['Katman', m.layers] : null, m.embd ? ['Gömme boyutu', m.embd] : null, m.vocab ? ['Sözlük', `${nf(m.vocab)} token`] : null,
    m.kv?.['tokenizer.ggml.model'] ? ['Tokenizer', m.kv['tokenizer.ggml.model']] : null, m.template != null && m.format.startsWith('GGUF') ? ['Sohbet şablonu', m.template ? 'var' : 'yok'] : null,
    m.kv?.['general.license'] ? ['Lisans', m.kv['general.license']] : null,
  ])));
  const keys = Object.entries(m.kv || {}).filter(([, v]) => typeof v !== 'object' || v === null);
  if (keys.length) box.append(el('details', { className: 'pvDet' }, el('summary', { text: `Tüm anahtarlar (${keys.length})` }), kv(keys.map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 400) : String(v)]))));
}

/* ---------- görsel ---------- */
function rImage(ctx) {
  const img = el('img', { src: ctx.url, alt: ctx.name, draggable: 'false' });
  const box = el('div', { className: 'pvImgBox pvCheck' }, img);
  const pct = el('span', { className: 'pvPct', text: '' });
  const st = { s: 1, x: 0, y: 0, r: 0, fit: 1 };
  const apply = () => { img.style.transform = `translate(-50%,-50%) translate(${st.x}px,${st.y}px) rotate(${st.r}deg) scale(${st.s})`; pct.textContent = `%${Math.round(st.s * 100)}`; };
  const fitScale = () => { const W = box.clientWidth || 1, H = box.clientHeight || 1; const rot = st.r % 180 !== 0; const w = rot ? img.naturalHeight : img.naturalWidth, h = rot ? img.naturalWidth : img.naturalHeight; return Math.min(1, W / (w || 1), H / (h || 1)); };
  const fit = () => { st.fit = fitScale(); st.s = st.fit; st.x = st.y = 0; apply(); };
  const zoomAt = (k, cx = 0, cy = 0) => { const ns = Math.min(32, Math.max(0.02, st.s * k)); const f = ns / st.s; st.x = cx - (cx - st.x) * f; st.y = cy - (cy - st.y) * f; st.s = ns; apply(); };
  img.onload = () => { fit(); ctx.status.textContent = ''; const ro = new ResizeObserver(() => { if (Math.abs(st.s - st.fit) < 1e-3) fit(); }); ro.observe(box); S.clean.push(() => ro.disconnect());
    ctx.probeP.then((i) => { if (i?.image?.width) return; const d = ctx.side.querySelector('.pvSec'); d?.querySelector('dl')?.append(el('dt', { text: 'Görüntü' }), el('dd', { text: `${img.naturalWidth}×${img.naturalHeight} piksel` })); }); };
  img.onerror = () => { const k = ctx.s.sub; ctx.tools.replaceChildren(); ctx.stage.replaceChildren(fail(`Bu tarayıcı ${ctx.s.fmt} görüntüsünü çözemiyor`, k === 'heif' ? 'HEIC / HEIF yalnız Safari’de (iPhone, Mac) gösterilir. Bilgiler sağdaki panelde; JPG’ye çevirmek için telefonun “En Uyumlu” fotoğraf ayarını ya da bir dönüştürücüyü kullan.' : k === 'raw' ? 'Kamera RAW dosyaları tarayıcıda gösterilmez; Lightroom, darktable gibi bir programla aç.' : k === 'psd' ? 'Photoshop dosyaları tarayıcıda gösterilmez.' : k === 'tiff' ? 'TIFF yalnız Safari’de gösterilir.' : 'Dosya bozuk olabilir ya da bu biçim desteklenmiyor.', ctx)); };
  const local = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  box.addEventListener('wheel', (e) => { e.preventDefault(); const [cx, cy] = local(e); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, cx, cy); }, { passive: false });
  const pts = new Map(); let last = null, pinch = 0;
  box.addEventListener('pointerdown', (e) => { box.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  box.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { const r = box.getBoundingClientRect(); zoomAt(dd / pinch, (a[0] + b[0]) / 2 - r.left - r.width / 2, (a[1] + b[1]) / 2 - r.top - r.height / 2); } pinch = dd; return; }
    if (last && st.s > st.fit + 1e-3) { st.x += e.clientX - last[0]; st.y += e.clientY - last[1]; apply(); } last = [e.clientX, e.clientY];
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (!pts.size) last = null; };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('dblclick', (e) => { if (Math.abs(st.s - st.fit) < 1e-3) { const [cx, cy] = local(e); zoomAt(1 / st.s, cx, cy); } else fit(); });
  ctx.tools.append(tbtn(IC.minus, 'Uzaklaştır', () => zoomAt(1 / 1.25)), pct, tbtn(IC.plus, 'Yakınlaştır', () => zoomAt(1.25)), tbtn(IC.fit, 'Sığdır', fit), el('button', { type: 'button', className: 'pvTb pvTxt', text: '1:1', title: 'Gerçek boyut', onclick: () => { st.s = 1; st.x = st.y = 0; apply(); } }),
    tbtn(IC.rot, 'Döndür', () => { st.r = (st.r + 90) % 360; fit(); }), tbtn(IC.grid, 'Damalı zemin (saydamlığı göster)', () => box.classList.toggle('pvCheck')));
  ctx.stage.append(box);
  ctx.status.textContent = 'Yükleniyor…';
}

/* ---------- video / ses ---------- */
async function rMedia(ctx) {
  const info = await ctx.probeP;
  const hasVideo = !!info?.tracks?.some((t) => t.type === 'video') || (ctx.s.kind === 'video' && !info?.tracks?.length);
  const tag = hasVideo && !info?.audioOnly ? 'video' : 'audio';
  const m = el(tag, { controls: true, preload: 'metadata', playsinline: true, src: ctx.url });
  S.clean.push(() => { try { m.pause(); m.removeAttribute('src'); m.load(); } catch {} });
  const wrap = el('div', { className: `pvMedia pv-${tag}` });
  if (tag === 'audio') {
    const cover = info?.cover ? URL.createObjectURL(new Blob([info.cover.data], { type: info.cover.mime })) : '';
    if (cover) S.clean.push(() => URL.revokeObjectURL(cover));
    wrap.append(el('div', { className: 'pvAud' }, cover ? el('img', { className: 'pvCover', src: cover, alt: 'Kapak' }) : el('span', { className: 'pvCover pvCoverE', html: sv('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', 40) }),
      el('div', { className: 'pvAudT' }, el('b', { text: info?.tags?.title || ctx.name }), info?.tags?.artist ? el('span', { text: info.tags.artist }) : null, info?.tags?.album ? el('small', { text: info.tags.album }) : null)));
  }
  wrap.append(m);
  ctx.stage.append(wrap);
  /* araçlar: hız, döngü, kare kaydet, resim içinde resim */
  const rate = el('select', { className: 'pvSel', 'aria-label': 'Oynatma hızı', title: 'Oynatma hızı' }, ...[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => el('option', { value: String(r), text: `${String(r).replace('.', ',')}×` })));
  rate.value = '1'; rate.onchange = () => { m.playbackRate = +rate.value; };
  const loop = tbtn(sv('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>', 16), 'Döngü', () => { m.loop = !m.loop; loop.classList.toggle('on', m.loop); });
  ctx.tools.append(rate, loop);
  if (tag === 'video') {
    ctx.tools.append(tbtn(IC.cam, 'Bu kareyi PNG olarak kaydet', () => {
      if (!m.videoWidth) { toast('Görüntü çözülmediği için kare alınamıyor.'); return; }
      const c = el('canvas'); c.width = m.videoWidth; c.height = m.videoHeight; c.getContext('2d').drawImage(m, 0, 0);
      c.toBlob((b) => { if (!b) return; const a = el('a', { href: URL.createObjectURL(b), download: `${ctx.name.replace(/\.[^.]+$/, '')}-${m.currentTime.toFixed(2).replace('.', ',')}sn.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
    }));
    if (document.pictureInPictureEnabled) ctx.tools.append(tbtn(IC.pip, 'Resim içinde resim', () => m.requestPictureInPicture?.().catch(() => {})));
  } else if (ctx.size <= 40 << 20) wave(ctx, m, wrap);
  /* oynatma sonucu: beyan değil gerçek sonuç */
  const res = (t, bad) => { ctx.status.textContent = t; ctx.status.classList.toggle('pvBadT', !!bad); };
  res('Açılıyor…');
  m.addEventListener('loadedmetadata', () => {
    const vOk = tag !== 'video' || m.videoWidth > 0;
    /* görüntü oynasa da ses izi çözülemiyorsa (ör. MKV içinde AC-3 / DTS) video sessiz oynar: açıkça yazılır */
    const badA = (info?.tracks || []).filter((t) => t.type === 'audio' && canPlay(t)?.ans === 'hayır').map((t) => t.codec);
    res(!vOk ? 'Ses çalıyor ama görüntü çözülemedi (video codec’i bu tarayıcıda yok).' : badA.length && tag === 'video' ? `Görüntü oynuyor ama ses izi (${badA.join(', ')}) bu tarayıcıda çözülemiyor; video sessiz oynar.` : `Oynatılabilir · ${fmtT(m.duration)}${tag === 'video' ? ` · ${m.videoWidth}×${m.videoHeight}` : ''}`, !vOk || (badA.length && tag === 'video'));
    if (!vOk) unplayable(ctx, info, 'video'); else if (badA.length && tag === 'video') unplayable(ctx, info, 'audio');
  });
  m.addEventListener('error', () => {
    const code = m.error?.code; const why = { 1: 'yükleme durduruldu', 2: 'ağ hatası', 3: 'çözme hatası (dosya bozuk ya da codec desteklenmiyor)', 4: 'bu tarayıcı bu biçimi ya da codec’i desteklemiyor' }[code] || 'bilinmeyen hata';
    res(`Oynatılamadı: ${why}.`, true); unplayable(ctx, info, 'all');
  });
}
function unplayable(ctx, info, what) {
  if (ctx.failShown) return; ctx.failShown = true;
  const bad = (info?.tracks || []).filter((t) => (t.type === 'video' || t.type === 'audio') && canPlay(t)?.ans === 'hayır').map((t) => `${TT[t.type]}: ${t.codec}`);
  const cont = (info?.notes || []).find((n) => /tarayıcıda (doğrudan )?oynamaz/.test(n));
  const why = [bad.length ? `Bu tarayıcıda çözülemeyen: ${bad.join(', ')}.` : '', cont || '', info?.tracks?.some((t) => t.drm) ? 'Dosya şifreli (DRM).' : ''].filter(Boolean).join(' ') || 'Tarayıcı bu dosyayı açamadı.';
  const box = el('div', { className: 'pvConv' }, el('b', { text: what === 'video' ? 'Görüntü bu tarayıcıda çözülemiyor' : what === 'audio' ? 'Ses izi bu tarayıcıda çözülemiyor' : 'Bu tarayıcı oynatamıyor' }), el('p', { text: why }));
  ctx.stage.append(box);
  convertOffer(ctx, box, info);
}
async function convertOffer(ctx, box, info) {
  const video = info?.tracks?.some((t) => t.type === 'video') && !info?.audioOnly;
  let st = null; if (isLocalHost()) { try { st = await (await fetch('/api/convert/status')).json(); } catch {} }
  if (!st?.ok || !st.ffmpeg) {
    box.append(el('p', { className: 'pvMuted', text: st?.ok ? 'Bilgisayarındaki Class sunucusunda ffmpeg yok; kurarsan buradan MP4 / MP3’e çevirebilirsin (Windows: winget install Gyan.FFmpeg · macOS: brew install ffmpeg).' : 'Dönüştürmek için Class’ı bilgisayarında yerel sunucuyla aç (ffmpeg gerekir) ya da dosyayı indirip VLC gibi bir oynatıcıyla aç.' }));
    return;
  }
  const go = async (o, label) => {
    const pb = el('progress', { max: 100, value: 0, className: 'pvProg' }); const t = el('small', { text: `${label}…` }); const row = el('div', { className: 'pvConvRun' }, pb, t);
    box.querySelectorAll('button').forEach((b) => { b.disabled = true; }); box.append(row);
    const poll = setInterval(async () => { try { const p = await (await fetch('/api/convert/progress')).json(); if (p.active) { pb.value = p.percent || 0; t.textContent = `${label} · %${Math.round(p.percent || 0)}`; } } catch {} }, 700);
    S.clean.push(() => clearInterval(poll));
    try {
      const r = await fetch(`/api/convert/media?name=${encodeURIComponent(ctx.name)}&opts=${encodeURIComponent(JSON.stringify(o))}`, { method: 'POST', body: ctx.blob, headers: { 'Content-Type': 'application/octet-stream' } });
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      clearInterval(poll); t.textContent = `Hazır: ${j.name} · ${fmtB(j.size || 0)}`;
      await open({ url: j.url, name: j.name }, { push: true });
    } catch (e) { clearInterval(poll); t.textContent = `Dönüştürülemedi: ${e.message || e}`; box.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
  };
  const row = el('div', { className: 'pvRow' });
  if (video) row.append(el('button', { type: 'button', className: 'btn sm primary', html: `${IC.conv}<span>MP4’e çevir (H.264 + AAC)</span>`, onclick: () => go({ kind: 'video', format: 'mp4', quality: 'high' }, 'MP4’e çevriliyor') }));
  row.append(el('button', { type: 'button', className: `btn sm${video ? '' : ' primary'}`, html: `${IC.conv}<span>${video ? 'Yalnız sesi MP3’e çevir' : 'MP3’e çevir'}</span>`, onclick: () => go({ kind: 'audio', format: 'mp3', bitrate: 192 }, 'MP3’e çevriliyor') }));
  box.append(row, el('p', { className: 'pvMuted', text: `Bilgisayarındaki ffmpeg ${st.version || ''} ile; dosya internete gönderilmez. Sonuç “Geri” ile karşılaştırılabilir.` }));
}
async function wave(ctx, m, wrap) {
  const c = el('canvas', { className: 'pvWave', height: 64, title: 'Dalga biçimi: tıklayınca o noktaya gider' }); wrap.append(c);
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ac.decodeAudioData(await ctx.blob.arrayBuffer()); ac.close?.();
    const N = 600, d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / N)); const peaks = new Float32Array(N);
    for (let i = 0; i < N; i++) { let mx = 0; for (let j = i * step, e = Math.min(d.length, j + step); j < e; j += 4) { const v = Math.abs(d[j]); if (v > mx) mx = v; } peaks[i] = mx; }
    const draw = () => {
      const w = c.clientWidth || 600, h = 64, dpr = devicePixelRatio || 1; c.width = w * dpr; c.height = h * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
      const cs = getComputedStyle(c), ac2 = cs.getPropertyValue('--ac').trim() || '#60cdff', mu = cs.getPropertyValue('--mu').trim() || '#888';
      const p = m.duration ? m.currentTime / m.duration : 0; const bw = w / N;
      for (let i = 0; i < N; i++) { const bh = Math.max(1, peaks[i] * (h - 4)); g.fillStyle = i / N < p ? ac2 : mu; g.globalAlpha = i / N < p ? 1 : 0.5; g.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 0.5), bh); }
    };
    draw(); m.addEventListener('timeupdate', draw); const ro = new ResizeObserver(draw); ro.observe(c); S.clean.push(() => ro.disconnect());
    c.onclick = (e) => { const r = c.getBoundingClientRect(); if (m.duration) m.currentTime = ((e.clientX - r.left) / r.width) * m.duration; };
  } catch { c.remove(); }
}

/* ---------- PDF ---------- */
async function rPdf(ctx, password) {
  ctx.status.textContent = 'PDF açılıyor…';
  const pdfjs = await import('./vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
  let doc;
  try { doc = await pdfjs.getDocument({ data: new Uint8Array(await ctx.blob.arrayBuffer()), password, isEvalSupported: false }).promise; }
  catch (e) {
    if (e?.name === 'PasswordException') {
      const inp = el('input', { type: 'password', className: 'pvInp', placeholder: 'PDF parolası', 'aria-label': 'PDF parolası', autocomplete: 'off' });
      const go = () => { ctx.stage.replaceChildren(); ctx.tools.replaceChildren(); rPdf(ctx, inp.value).catch((x) => ctx.stage.replaceChildren(fail('PDF açılamadı', x.message, ctx))); };
      inp.onkeydown = (k) => { if (k.key === 'Enter') go(); };
      ctx.status.textContent = '';
      ctx.stage.replaceChildren(el('div', { className: 'pvFail' }, el('b', { text: password ? 'Parola yanlış' : 'Bu PDF parolalı' }), el('p', { text: 'Parola yalnız bu cihazda, PDF’i açmak için kullanılır; kaydedilmez.' }), el('div', { className: 'pvRow' }, inp, el('button', { type: 'button', className: 'btn sm primary', text: 'Aç', onclick: go }))));
      setTimeout(() => inp.focus(), 50); return;
    }
    throw new Error(`PDF okunamadı (${e?.message || e}).`);
  }
  S.clean.push(() => doc.destroy());
  const n = doc.numPages; const pages = el('div', { className: 'pvPdf' }); ctx.stage.append(pages);
  let scale = 0, fitW = true; const cur = el('span', { className: 'pvPct', text: `1 / ${n}` }); const zl = el('span', { className: 'pvPct', text: '' });
  const p1 = await doc.getPage(1); const vp1 = p1.getViewport({ scale: 1 });
  const fitScale = () => Math.max(0.2, Math.min(4, ((pages.clientWidth || 600) - 24) / vp1.width));
  const rendered = new Map(); const tasks = new Map();
  const slots = []; const MAX = Math.min(n, 2000);
  for (let i = 1; i <= MAX; i++) { const s = el('div', { className: 'pvPage', 'data-p': i }, el('span', { className: 'pvPageN', text: String(i) })); slots.push(s); pages.append(s); }
  if (n > MAX) pages.append(el('p', { className: 'pvMuted', text: `İlk ${MAX} sayfa gösteriliyor (toplam ${n}).` }));
  const size = () => { for (const s of slots) { if (!rendered.get(+s.dataset.p)) { s.style.width = `${vp1.width * scale}px`; s.style.height = `${vp1.height * scale}px`; } } };
  const render = async (i) => {
    const s = slots[i - 1]; if (!s || rendered.get(i) === scale) return; rendered.set(i, scale); tasks.get(i)?.cancel?.();
    const pg = await doc.getPage(i); const vp = pg.getViewport({ scale }); const dpr = Math.min(2, devicePixelRatio || 1);
    const c = el('canvas'); c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr); c.style.width = `${vp.width}px`; c.style.height = `${vp.height}px`;
    s.style.width = `${vp.width}px`; s.style.height = `${vp.height}px`;
    const t = pg.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }); tasks.set(i, t);
    try { await t.promise; s.querySelector('canvas')?.remove(); s.prepend(c); } catch { rendered.delete(i); }
  };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) render(+e.target.dataset.p); }, { root: pages, rootMargin: '600px 0px' });
  slots.forEach((s) => io.observe(s)); S.clean.push(() => io.disconnect());
  const vis = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && e.intersectionRatio > 0.3) cur.textContent = `${e.target.dataset.p} / ${n}`; }, { root: pages, threshold: [0.3] });
  slots.forEach((s) => vis.observe(s)); S.clean.push(() => vis.disconnect());
  const setScale = (v, fit = false) => { fitW = fit; scale = v; zl.textContent = `%${Math.round(scale * 100)}`; rendered.clear(); slots.forEach((s) => s.querySelector('canvas')?.remove()); size(); slots.forEach((s) => { io.unobserve(s); io.observe(s); }); };
  setScale(fitScale(), true);
  const ro = new ResizeObserver(() => { if (fitW && Math.abs(fitScale() - scale) > 0.02) setScale(fitScale(), true); }); ro.observe(pages); S.clean.push(() => ro.disconnect());
  const jump = (d) => { const k = Math.min(MAX, Math.max(1, (parseInt(cur.textContent, 10) || 1) + d)); slots[k - 1].scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  ctx.tools.append(tbtn(sv('<path d="m15 18-6-6 6-6"/>', 16), 'Önceki sayfa', () => jump(-1)), cur, tbtn(sv('<path d="m9 18 6-6-6-6"/>', 16), 'Sonraki sayfa', () => jump(1)),
    el('span', { className: 'pvSep' }), tbtn(IC.minus, 'Uzaklaştır', () => setScale(Math.max(0.2, scale / 1.2))), zl, tbtn(IC.plus, 'Yakınlaştır', () => setScale(Math.min(5, scale * 1.2))), tbtn(IC.fit, 'Genişliğe sığdır', () => setScale(fitScale(), true)));
  ctx.status.textContent = '';
  try {
    const md = await doc.getMetadata(); const I = md?.info || {};
    const d = (v) => { const m = /^D:(\d{4})(\d{2})?(\d{2})?/.exec(v || ''); return m ? `${m[3] || '01'}.${m[2] || '01'}.${m[1]}` : ''; };
    ctx.side.children[0].after(sec('Belge', kv([['Sayfa', nf(n)], ['Sayfa boyutu', `${Math.round((vp1.width / 72) * 25.4)}×${Math.round((vp1.height / 72) * 25.4)} mm`], I.Title ? ['Başlık', I.Title] : null, I.Author ? ['Yazar', I.Author] : null, I.Subject ? ['Konu', I.Subject] : null, I.Creator ? ['Oluşturan', I.Creator] : null, I.Producer ? ['Üreten', I.Producer] : null, I.CreationDate ? ['Oluşturma', d(I.CreationDate)] : null, I.PDFFormatVersion ? ['PDF sürümü', I.PDFFormatVersion] : null, password ? ['Koruma', 'parolalı'] : null, I.IsLinearized ? ['Web için', 'hızlı görüntüleme (linearized)'] : null])));
  } catch {}
}

/* ---------- metin ---------- */
const ENCS = [['utf-8', 'UTF-8'], ['windows-1254', 'Windows-1254 (Türkçe)'], ['iso-8859-9', 'ISO-8859-9 (Türkçe)'], ['windows-1252', 'Windows-1252 (Batı)'], ['utf-16le', 'UTF-16 LE'], ['utf-16be', 'UTF-16 BE']];
function decode(u, enc) {
  if (enc === 'auto') { try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(u, { stream: true }), enc: 'utf-8' }; } catch { return { text: new TextDecoder('windows-1254').decode(u), enc: 'windows-1254', guessed: true }; } }
  return { text: new TextDecoder(enc).decode(u).replace(/^﻿/, ''), enc };
}
export function parseCsv(t, delim) {
  const first = t.slice(0, 4000).split(/\r?\n/)[0] || '';
  const d = delim || [['\t', (first.match(/\t/g) || []).length], [';', (first.match(/;/g) || []).length], [',', (first.match(/,/g) || []).length], ['|', (first.match(/\|/g) || []).length]].sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length && rows.length <= 5000; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === d) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return { rows, delim: d };
}
export function parseSubs(t) {
  const out = []; const blocks = t.replace(/\r/g, '').split(/\n\s*\n/);
  for (const b of blocks) { const m = /(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}/.exec(b); if (!m) continue; const lines = b.split('\n'); const k = lines.findIndex((l) => l.includes('-->')); out.push([m[0].replace(/\s+/g, ' '), lines.slice(k + 1).join('\n').replace(/<[^>]+>/g, '').trim()]); }
  return out;
}
/* RTF → düz metin: grup derinliği izlenir; yazı tipi / renk tablosu, resim ve \* hedefleri atlanır; \'hh ve \uN çözülür */
const RTF_SKIP = /^(fonttbl|colortbl|stylesheet|info|pict|object|header[lrf]?|footer[lrf]?|footnote|themedata|colorschememapping|latentstyles|datastore|xmlnstbl|listtable|listoverridetable|rsidtbl|generator|filetbl|revtbl|bkmkstart|bkmkend|fldinst)$/;
export function rtfText(t) {
  let out = '', i = 0, depth = 0, skipAt = -1, uc = 1, pend = 0, dec = null; const ucs = [];
  const cpm = /\\ansicpg(\d+)/.exec(t.slice(0, 400)); try { dec = new TextDecoder(cpm ? `windows-${cpm[1]}` : 'windows-1254'); } catch { dec = new TextDecoder('windows-1254'); }
  const put = (x) => { if (skipAt >= 0) return; if (pend > 0) { pend--; return; } out += x; };
  while (i < t.length) {
    const c = t[i];
    if (c === '{') { depth++; ucs.push(uc); i++; continue; }
    if (c === '}') { if (depth === skipAt) skipAt = -1; depth--; uc = ucs.pop() ?? 1; i++; continue; }
    if (c === '\r' || c === '\n') { i++; continue; }
    if (c !== '\\') { put(c); i++; continue; }
    const n = t[i + 1];
    if (n === '\\' || n === '{' || n === '}') { put(n); i += 2; continue; }
    if (n === "'") { const h = parseInt(t.substr(i + 2, 2), 16); if (!isNaN(h)) put(dec.decode(new Uint8Array([h]))); i += 4; continue; }
    if (n === '*') { if (skipAt < 0) skipAt = depth; i += 2; continue; }
    if (n === '~') { put('\u00a0'); i += 2; continue; }
    if (n === '-' || n === '_') { i += 2; continue; }
    const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(t.slice(i + 1, i + 48));
    if (!m) { i += 2; continue; }
    i += 1 + m[0].length; const w = m[1], a = m[2];
    if (skipAt >= 0) continue;
    if (RTF_SKIP.test(w)) { skipAt = depth; continue; }
    if (w === 'par' || w === 'line' || w === 'sect' || w === 'page' || w === 'row') out += '\n';
    else if (w === 'tab' || w === 'cell') out += '\t';
    else if (w === 'uc') uc = +a || 0;
    else if (w === 'u') { out += String.fromCharCode(+a < 0 ? 65536 + +a : +a); pend = uc; }
    else if (w === 'emdash') out += '—'; else if (w === 'endash') out += '–'; else if (w === 'bullet') out += '•';
    else if (w === 'lquote') out += '‘'; else if (w === 'rquote') out += '’'; else if (w === 'ldblquote') out += '“'; else if (w === 'rdblquote') out += '”';
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
async function rText(ctx) {
  const { s } = ctx; const MAX = 2 << 20; const cut = ctx.size > MAX;
  const raw = new Uint8Array(await ctx.blob.slice(0, MAX).arrayBuffer());
  let { text, enc, guessed } = decode(raw, s.enc && s.enc !== 'auto' ? s.enc : 'auto');
  const view = el('div', { className: 'pvTextV' });
  const encSel = el('select', { className: 'pvSel', 'aria-label': 'Karakter kodlaması', title: 'Karakter kodlaması' }, ...ENCS.map(([v, l]) => el('option', { value: v, text: l })));
  encSel.value = enc; encSel.onchange = () => { ({ text } = decode(raw, encSel.value)); draw(); stats(); };
  const wrapB = tbtn(sv('<path d="M3 6h18M3 12h15a3 3 0 0 1 0 6h-4M3 18h7"/><path d="m16 16-2 2 2 2"/>', 16), 'Satırları kaydır', () => { view.classList.toggle('pvNoWrap'); wrapB.classList.toggle('on', !view.classList.contains('pvNoWrap')); });
  /* kod ve yapılı metinde satır numaraları görünsün diye kaydırma kapalı başlar */
  if (['code', 'json', 'xml', 'html', 'css', 'yaml'].includes(s.sub)) view.classList.add('pvNoWrap'); else wrapB.classList.add('on');
  const copyB = tbtn(IC.copy, 'Metni kopyala', () => navigator.clipboard?.writeText(text).then(() => toast('Metin kopyalandı.')).catch(() => toast('Kopyalanamadı.')));
  const MODES = { md: ['Görünüm', 'Kaynak'], html: ['Kaynak', 'Görünüm'], svg: ['Görünüm', 'Kaynak'], json: ['Biçimli', 'Ham'], csv: ['Tablo', 'Kaynak'], tsv: ['Tablo', 'Kaynak'], srt: ['Altyazı', 'Kaynak'], vtt: ['Altyazı', 'Kaynak'], rtf: ['Metin', 'Kaynak'] };
  const modes = MODES[s.sub] || null; let mode = 0;
  const seg = modes ? el('div', { className: 'pvSeg', role: 'tablist' }, ...modes.map((l, k) => el('button', { type: 'button', role: 'tab', className: k ? '' : 'on', text: l, onclick: (e) => { mode = k; [...seg.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget)); draw(); } }))) : null;
  ctx.tools.append(...[seg, encSel, wrapB, copyB].filter(Boolean));
  const code = (t, lang) => {
    const lines = t.split('\n'); const many = lines.length > 30000;
    if (many) return el('pre', { className: 'pvPre', text: t });
    const html = lang ? highlightCode(t, lang) : null;
    const pre = el('pre', { className: 'pvCode' }); const gut = el('div', { className: 'pvGut', 'aria-hidden': 'true', text: lines.map((_, k) => k + 1).join('\n') });
    const body = el('code'); if (html) body.innerHTML = html; else body.textContent = t; pre.append(body);
    return el('div', { className: 'pvCodeW' }, gut, pre);
  };
  const draw = () => {
    view.replaceChildren(); const k = s.sub;
    if (k === 'md' && mode === 0) { const d = el('div', { className: 'pvMd' }); d.innerHTML = A()?.md ? A().md(text) : ''; if (!A()?.md) d.textContent = text; view.append(d); return; }
    if (k === 'html' && mode === 1) { view.append(el('iframe', { className: 'pvFrame', sandbox: '', srcdoc: text, title: 'HTML görünümü (betikler kapalı)' }), el('p', { className: 'pvMuted', text: 'Güvenli görünüm: betikler, formlar ve dış bağlantılar çalışmaz.' })); return; }
    if (k === 'svg' && mode === 0) { view.append(el('div', { className: 'pvImgBox pvCheck pvSvg' }, el('img', { src: ctx.url, alt: ctx.name }))); return; }
    if (k === 'json' && mode === 0) { try { view.append(code(JSON.stringify(JSON.parse(text), null, 2), 'javascript')); } catch (e) { view.append(warn(`Geçersiz JSON: ${e.message}`, 'pvWarnHi'), code(text)); } return; }
    if ((k === 'csv' || k === 'tsv') && mode === 0) { const { rows, delim } = parseCsv(text, k === 'tsv' ? '\t' : ''); const cols = Math.max(0, ...rows.map((r) => r.length)); view.append(el('p', { className: 'pvMuted', text: `${nf(rows.length)}${rows.length > 5000 ? '+' : ''} satır · ${cols} sütun · ayraç “${delim === '\t' ? 'sekme' : delim}”` }), table(rows.slice(0, 1000))); if (rows.length > 1000) view.append(el('p', { className: 'pvMuted', text: 'İlk 1000 satır gösteriliyor.' })); return; }
    if ((k === 'srt' || k === 'vtt') && mode === 0) { const cues = parseSubs(text); view.append(el('p', { className: 'pvMuted', text: `${nf(cues.length)} altyazı satırı` }), table([['Zaman', 'Metin'], ...cues.slice(0, 3000)], true)); return; }
    if (k === 'rtf' && mode === 0) { view.append(el('pre', { className: 'pvPre pvDocT', text: rtfText(text) }), el('p', { className: 'pvMuted', text: 'Yalnız metin; yazı tipi ve düzen gösterilmez.' })); return; }
    const lang = detectLanguage(ctx.name, k === 'code' ? text : '')?.id || '';
    view.append(k === 'text' && !lang ? el('pre', { className: 'pvPre', text }) : code(text, lang));
  };
  const statBox = el('div');
  const stats = () => {
    const lines = text.split('\n').length, crlf = /\r\n/.test(text.slice(0, 100000)), words = (text.slice(0, 2e6).match(/\S+/g) || []).length;
    statBox.replaceChildren(sec('Metin', kv([['Kodlama', `${ENCS.find((e) => e[0] === encSel.value)?.[1] || encSel.value}${guessed ? ' (UTF-8 değil; tahmin)' : ''}${raw[0] === 0xef && raw[1] === 0xbb ? ' · BOM var' : ''}`], ['Satır', nf(lines)], ['Kelime', nf(words)], ['Karakter', nf(text.length)], ['Satır sonu', crlf ? 'CRLF (Windows)' : /\r/.test(text.slice(0, 100000)) ? 'CR (eski Mac)' : 'LF (Unix)']]), cut ? warn(`Dosya büyük: ilk ${fmtB(MAX)} gösteriliyor.`) : null));
  };
  stats(); ctx.side.children[0].after(statBox);
  if (guessed) ctx.status.textContent = 'UTF-8 olarak okunamadı; Windows-1254 (Türkçe) varsayıldı. Bozuk görünürse üstten kodlamayı değiştir.';
  ctx.stage.append(view); draw();
}
function table(rows, head = true) {
  const t = el('table', { className: 'pvTable' });
  if (!rows.length) return t;
  const [h, ...b] = head ? rows : [[], ...rows];
  if (head) t.append(el('thead', {}, el('tr', {}, ...h.map((c) => el('th', { text: c })))));
  t.append(el('tbody', {}, ...b.map((r) => el('tr', {}, ...r.map((c) => el('td', { text: c }))))));
  return el('div', { className: 'pvTableW' }, t);
}

/* ---------- Office / e-kitap ---------- */
async function rDoc(ctx) {
  ctx.status.textContent = 'Belge okunuyor…';
  const { readDoc } = await import('./extract.js');
  const file = ctx.blob instanceof File && ctx.blob.name ? ctx.blob : new File([ctx.blob], ctx.name);
  const name = /\.(docx|pptx|xlsx|odt|odp|ods|epub)$/i.test(file.name) ? file : new File([ctx.blob], `${ctx.name}.${ctx.s.ext}`);
  const t = await readDoc(name);
  ctx.status.textContent = '';
  if (ctx.s.ext === 'xlsx') {
    const parts = t.split(/^## /m).filter(Boolean);
    for (const p of parts) { const [title, ...rows] = p.split('\n'); ctx.stage.append(el('h5', { className: 'pvSheet', text: title }), table(rows.filter((r) => r.trim()).slice(0, 1000).map((r) => r.split('\t')), false)); }
  } else ctx.stage.append(el('pre', { className: 'pvPre pvDocT', text: t || '(metin bulunamadı)' }));
  ctx.stage.append(el('p', { className: 'pvMuted', text: 'Yalnız metin gösterilir; yazı tipi, düzen, tablo biçimi ve görseller korunmaz. Aslını görmek için indir.' }));
  try { const z = await zipList(ctx); const media = z.entries.filter((e) => /\/media\/|Pictures\/|\.(png|jpe?g|gif|svg|emf|wmf)$/i.test(e.name)).length; ctx.side.children[0].after(sec('Belge', kv([['Kelime', nf((t.match(/\S+/g) || []).length)], ['Karakter', nf(t.length)], ['İç dosya', nf(z.entries.length)], media ? ['Gömülü görsel', nf(media)] : null]))); } catch {}
}

/* ---------- ZIP / TAR / GZIP ---------- */
async function zipList(ctx) {
  const tailN = Math.min(ctx.size, 65557); const tail = await ctx.read(ctx.size - tailN, tailN);
  let e = -1; for (let i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { e = i; break; }
  if (e < 0) throw new Error('ZIP dizini bulunamadı (dosya bozuk ya da yarım).');
  const dv = new DataView(tail.buffer, tail.byteOffset); const count = dv.getUint16(e + 10, true), cdSize = dv.getUint32(e + 12, true), cdOff = dv.getUint32(e + 16, true);
  if (count === 0xffff || cdOff === 0xffffffff) throw new Error('ZIP64 arşivleri (4 GB üstü / çok dosyalı) listelenemiyor.');
  const cd = await ctx.read(cdOff, cdSize); const v = new DataView(cd.buffer, cd.byteOffset); const dec = new TextDecoder();
  const entries = []; let p = 0;
  for (let k = 0; k < count && p + 46 <= cd.length; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), time = v.getUint16(p + 12, true), date = v.getUint16(p + 14, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = (flags & 0x800 ? dec : new TextDecoder('ibm866')).decode(cd.subarray(p + 46, p + 46 + nl));
    entries.push({ name, method, csize, usize, off, enc: !!(flags & 1), dir: name.endsWith('/'), at: new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63) });
    p += 46 + nl + xl + cl;
  }
  return { entries };
}
async function zipEntry(ctx, e) {
  const h = await ctx.read(e.off, 30); const dv = new DataView(h.buffer, h.byteOffset); const start = e.off + 30 + dv.getUint16(26, true) + dv.getUint16(28, true);
  const data = ctx.blob.slice(start, start + e.csize);
  if (e.method === 0) return data;
  if (e.method !== 8) throw new Error(`Desteklenmeyen sıkıştırma yöntemi (${e.method}).`);
  return await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
}
function listView(ctx, rows, onOpen, note) {
  const q = el('input', { type: 'search', className: 'pvInp', placeholder: 'Dosya ara', 'aria-label': 'Arşivde dosya ara' });
  const body = el('tbody');
  const draw = () => {
    const f = q.value.trim().toLowerCase(); const vis = rows.filter((r) => !f || r.name.toLowerCase().includes(f)).slice(0, 3000);
    body.replaceChildren(...vis.map((r) => { const b = el('button', { type: 'button', className: 'pvLink', text: r.name, disabled: r.dir || r.enc, title: r.enc ? 'Parolalı' : r.dir ? 'Klasör' : 'Önizle' }); b.onclick = () => onOpen(r, b); return el('tr', {}, el('td', {}, b), el('td', { className: 'pvNum', text: r.dir ? '' : fmtB(r.usize) }), el('td', { className: 'pvNum', text: r.dir || !r.usize ? '' : `%${Math.round((1 - r.csize / r.usize) * 100)}` }), el('td', { className: 'pvNum', text: r.at ? r.at.toLocaleDateString('tr-TR') : '' })); }));
  };
  q.oninput = draw; draw();
  const files = rows.filter((r) => !r.dir); const total = files.reduce((n, r) => n + (r.usize || 0), 0);
  ctx.tools.append(q);
  ctx.stage.append(el('p', { className: 'pvMuted', text: `${nf(files.length)} dosya · açılınca ${fmtB(total)}${note ? ` · ${note}` : ''}` }), el('div', { className: 'pvTableW' }, el('table', { className: 'pvTable pvList' }, el('thead', {}, el('tr', {}, el('th', { text: 'Ad' }), el('th', { text: 'Boyut' }), el('th', { text: 'Sıkışma' }), el('th', { text: 'Tarih' }))), body)));
  ctx.side.children[0].after(sec('Arşiv', kv([['Dosya', nf(files.length)], ['Klasör', nf(rows.length - files.length)], ['Açılınca', fmtB(total)], ['Sıkıştırma oranı', total ? `%${Math.max(0, Math.round((1 - ctx.size / total) * 100))}` : '']]), rows.some((r) => r.enc) ? warn('Bazı dosyalar parolalı; önizlenemez.') : null));
}
async function rZip(ctx) {
  const { entries } = await zipList(ctx);
  listView(ctx, entries, async (r, b) => {
    if (r.usize > 512 << 20) { toast('512 MB üstü iç dosya önizlenmez; arşivi indirip aç.'); return; }
    b.disabled = true; try { const blob = await zipEntry(ctx, r); await open({ blob, name: r.name.split('/').pop() }, { push: true }); } catch (e) { toast(`Açılamadı: ${e.message || e}`); } finally { b.disabled = false; }
  });
}
async function tarList(ctx) {
  const rows = []; let p = 0, long = '';
  while (p + 512 <= ctx.size && rows.length < 20000) {
    const h = await ctx.read(p, 512); if (h.every((x) => x === 0)) break;
    const str = (a, n) => { let s = ''; for (let i = a; i < a + n && h[i]; i++) s += String.fromCharCode(h[i]); return s; };
    const size = parseInt(str(124, 12).trim() || '0', 8) || 0; const type = String.fromCharCode(h[156] || 48);
    let name = new TextDecoder().decode(h.subarray(0, 100)).replace(/\0.*$/s, ''); const pre = new TextDecoder().decode(h.subarray(345, 500)).replace(/\0.*$/s, '');
    if (pre && str(257, 5) === 'ustar') name = `${pre}/${name}`;
    if (long) { name = long; long = ''; }
    const data = p + 512;
    if (type === 'L') long = new TextDecoder().decode(await ctx.read(data, size)).replace(/\0.*$/s, '');
    else if (type !== 'x' && type !== 'g') rows.push({ name, usize: size, csize: size, dir: type === '5', start: data, at: new Date((parseInt(str(136, 12).trim() || '0', 8) || 0) * 1000) });
    p = data + Math.ceil(size / 512) * 512;
  }
  return rows;
}
async function rArchive(ctx) {
  const { s } = ctx;
  if (s.sub === 'tar') { const rows = await tarList(ctx); listView(ctx, rows, (r) => open({ blob: ctx.blob.slice(r.start, r.start + r.usize), name: r.name.split('/').pop() }, { push: true }), 'TAR (sıkıştırmasız)'); return; }
  if (s.sub === 'gz') {
    const h = ctx.head; let inner = ctx.name.replace(/\.tgz$/i, '.tar').replace(/\.gz$/i, '') || 'icerik';
    if (h[3] & 8) { let p = 10; if (h[3] & 4) p += 2 + (h[10] | (h[11] << 8)); let n = ''; while (p < h.length && h[p]) n += String.fromCharCode(h[p++]); if (n) inner = n; }
    const b = el('button', { type: 'button', className: 'btn sm primary', text: `İçindekini aç: ${inner}` });
    b.onclick = async () => { if (ctx.size > 300 << 20) { toast('300 MB üstü GZIP tarayıcıda açılmaz.'); return; } b.disabled = true; b.textContent = 'Açılıyor…'; try { const blob = await new Response(ctx.blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob(); await open({ blob, name: inner }, { push: true }); } catch (e) { toast(`Açılamadı: ${e.message || e}`); } b.disabled = false; b.textContent = `İçindekini aç: ${inner}`; };
    ctx.stage.append(el('div', { className: 'pvFail' }, el('span', { className: 'pvFailIc', html: IC.file }), el('b', { text: 'GZIP ile sıkıştırılmış tek dosya' }), el('p', { text: `İçindeki: ${inner}` }), el('div', { className: 'pvRow' }, b)));
    return;
  }
  ctx.stage.append(fail(`${s.fmt} tarayıcıda açılamıyor`, 'Bu arşiv türü için tarayıcıda çözücü yok. İndirip 7-Zip, Keka ya da işletim sisteminin arşiv aracıyla aç.', ctx));
}

/* ---------- yazı tipi ---------- */
function fontNames(u) {
  try {
    const n = (u[4] << 8) | u[5]; let off = -1;
    for (let i = 0; i < n; i++) { const r = 12 + i * 16; if (String.fromCharCode(u[r], u[r + 1], u[r + 2], u[r + 3]) === 'name') { off = ((u[r + 8] << 24) | (u[r + 9] << 16) | (u[r + 10] << 8) | u[r + 11]) >>> 0; break; } }
    if (off < 0) return {};
    const cnt = (u[off + 2] << 8) | u[off + 3], so = off + ((u[off + 4] << 8) | u[off + 5]); const out = {};
    for (let i = 0; i < cnt; i++) {
      const r = off + 6 + i * 12, pid = (u[r] << 8) | u[r + 1], nid = (u[r + 6] << 8) | u[r + 7], len = (u[r + 8] << 8) | u[r + 9], o = so + ((u[r + 10] << 8) | u[r + 11]);
      if (![1, 2, 4, 5, 8, 9, 13].includes(nid) || out[nid]) continue; const b = u.subarray(o, o + len);
      out[nid] = pid === 3 || pid === 0 ? new TextDecoder('utf-16be').decode(b) : new TextDecoder('latin1').decode(b);
    }
    return out;
  } catch { return {}; }
}
async function rFont(ctx) {
  const buf = await ctx.blob.arrayBuffer(); const fam = `pvFont${Date.now()}`;
  const ff = new FontFace(fam, buf); await ff.load(); document.fonts.add(ff); S.clean.push(() => document.fonts.delete(ff));
  const sample = el('div', { className: 'pvFontEd', contenteditable: 'true', spellcheck: 'false', text: 'Pijamalı hasta yağız şoföre çabucak güvendi.', style: `font-family:${fam}` });
  const sizes = [14, 20, 28, 40, 64].map((px) => el('div', { className: 'pvFontL', style: `font-family:${fam};font-size:${px}px` }, el('small', { text: `${px}px` }), el('span', { text: 'Çok güzel bir gün, İğdır’da ışıl ışıl öğle.' })));
  const glyphs = el('div', { className: 'pvGlyphs', style: `font-family:${fam}`, text: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ abcçdefgğhıijklmnoöprsştuüvyz 0123456789 .,;:!?\'"()[]{}@#₺$€%&*+-=/\\' });
  ctx.stage.append(el('div', { className: 'pvFont' }, sample, ...sizes, glyphs));
  const n = /^(ttf|otf)/.test(ctx.s.mime.split('/')[1]) || ctx.s.mime === 'font/ttf' || ctx.s.mime === 'font/otf' ? fontNames(new Uint8Array(buf)) : {};
  ctx.side.children[0].after(sec('Yazı tipi', kv([['Aile', n[1]], ['Stil', n[2]], ['Tam ad', n[4]], ['Sürüm', n[5]], ['Üretici', n[8]], ['Tasarımcı', n[9]], ['Lisans', (n[13] || '').slice(0, 300)]]), ctx.s.mime.includes('woff') ? el('p', { className: 'pvMuted', text: 'WOFF içindeki ad tablosu sıkıştırılmış olabilir; ayrıntılar okunmadı.' }) : null));
}

/* ---------- model / boş / ikili ---------- */
async function rModel(ctx) {
  const i = await ctx.probeP; const m = i?.model;
  ctx.stage.append(el('div', { className: 'pvFail pvModel' }, el('span', { className: 'pvFailIc', html: sv('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>', 28) }),
    el('b', { text: m?.name || ctx.name }), el('p', { text: m ? [m.arch, m.params ? `${GSIZE(m.params)} parametre` : '', m.ctx ? `${nf(m.ctx)} token bağlam` : ''].filter(Boolean).join(' · ') : 'Başlık okunamadı.' }),
    ctx.s.sub === 'gguf' ? el('div', { className: 'pvRow' }, el('button', { type: 'button', className: 'btn sm primary', text: 'Ajan olarak yükle…', onclick: () => ggufLoad(ctx) })) : null,
    ctx.s.sub === 'gguf' ? el('p', { className: 'pvMuted', text: 'Model penceresinde “diskten seç” alanına bu dosya konur; “Yükle”ye basınca tarayıcıda ajan olarak açılır. Büyük modeller cihaz belleğine sığmayabilir.' }) : null));
}
/* GGUF: Model penceresindeki dosya alanına koyar; yükleme kullanıcının "Yükle" onayıyla başlar */
function ggufLoad(ctx) {
  const inp = document.getElementById('ggufFile');
  try {
    if (!inp) throw new Error('model penceresi bulunamadı');
    const dt = new DataTransfer(); dt.items.add(ctx.blob instanceof File ? ctx.blob : new File([ctx.blob], ctx.name)); inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true })); close(); A()?.openModel?.();
    toast('Model penceresinde dosya seçildi; “Yükle” ile ajan olarak açılır.');
  } catch (e) { toast(`Dosya model penceresine aktarılamadı (${e.message || e}); Model → “diskten seç” ile kendin seç.`); }
}
function rEmpty(ctx) { ctx.stage.append(fail('Dosya boş', 'Bu dosyada hiç bayt yok (0 B).', ctx)); }
function rHex(ctx) {
  let n = 0; const pre = el('pre', { className: 'pvHex' });
  const more = el('button', { type: 'button', className: 'btn sm', text: 'Devamını göster' });
  const add = async () => {
    const u = await ctx.read(n, 4096); let s = '';
    for (let i = 0; i < u.length; i += 16) { const r = u.subarray(i, i + 16); s += `${(n + i).toString(16).padStart(8, '0')}  ${[...r].map((b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(47)}  ${[...r].map((b) => (b > 31 && b < 127 ? String.fromCharCode(b) : '·')).join('')}\n`; }
    pre.textContent += s; n += u.length; if (n >= ctx.size || n >= 1 << 20) more.remove();
  };
  more.onclick = add; add();
  ctx.stage.append(el('p', { className: 'pvMuted', text: `${ctx.s.fmt}: tarayıcıda içerik olarak gösterilemiyor. Aşağıda dosyanın ilk baytları (onaltılık döküm) var.` }), pre, el('div', { className: 'pvRow' }, more));
}

if (typeof window !== 'undefined') window.classPreview = { open, close };
