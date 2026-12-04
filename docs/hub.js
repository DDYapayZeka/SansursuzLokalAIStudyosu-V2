/* Class Stüdyoları: eski stüdyonun (Sansürsüz Lokal AI Stüdyosu) yerel sunucu özellikleri, Plus UI panelleri olarak.
   Görsel (Stable Diffusion), Ses (Kokoro/EMA TTS), Yazıya dök (Whisper), Müzik, Video, Web (arama + adres), Modeller, Sistem.
   Her panel bir kez oluşturulur; hem "Stüdyolar" penceresinde hem çalışma alanında (dock) aynı öğe kullanılır. */
import { pi } from './icons.js';
import { isGeminiBase, isOpenRouterBase, isLocalBase, geminiFallback, cloudErrorMessage, GEMINI_IMAGE_MODEL } from './providers.js';
import { pConvert, ICON as CONVERT_ICON } from './convert.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(p)) { if (v == null || v === false) continue; if (n.includes('-') || n === 'list' || n === 'for') e.setAttribute(n, v === true ? '' : v); else e[n] = v; } e.append(...k.filter((x) => x != null && x !== false)); return e; };
const A = () => window.defterApp;
const sv = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  image: sv('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L7 20"/>'),
  speak: sv('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>'),
  mic: sv('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>'),
  music: sv('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  video: pi('youtube'), web: pi('search-normal-1'), models: pi('labs'), system: pi('speedometer'),
};
const isLocal = () => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname);
async function J(url, opt = {}) {
  const o = { ...opt }; if (o.body && typeof o.body !== 'string' && !(o.body instanceof Blob)) { o.body = JSON.stringify(o.body); o.headers = { 'Content-Type': 'application/json', ...(o.headers || {}) }; }
  const r = await fetch(url, o); const t = await r.text(); let j = {};
  try { j = JSON.parse(t || '{}'); } catch { throw new Error('Yerel sunucu yanıt vermedi ya da bu uç yok.'); }
  if (!r.ok || j.ok === false) throw Object.assign(new Error(j.error || j.detail || `HTTP ${r.status}`), { code: j.code || '', status: r.status }); return j;
}
let srvState = null, srvCheckedAt = 0;
const OFF = 'Yerel sunucu bağlı değil';
const clearServer = () => { srvState = null; srvCheckedAt = 0; };
async function server(force = false) {
  if (!force && srvState?.ok) return srvState;
  if (!isLocal()) return (srvState = { ok: false, why: 'pages' });
  if (!force && srvState && Date.now() - srvCheckedAt < 5000) return srvState;
  srvCheckedAt = Date.now();
  /* /api/health kurulum denetimidir (eksik taşınabilir araçta ok:false döner); burada yalnız "Class sunucusu yanıt veriyor mu" sorulur */
  try {
    const r = await fetch('/api/health'); const h = await r.json().catch(() => ({}));
    const up = r.ok && (h.ok === true || typeof h.build === 'string' || Array.isArray(h.checks));
    return (srvState = up ? { ok: true, h } : { ok: false, why: 'down' });
  } catch { return (srvState = { ok: false, why: 'down' }); }
}
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new DOMException('İptal edildi', 'AbortError'));
  const t = setTimeout(() => { signal?.removeEventListener?.('abort', onAbort); resolve(); }, ms);
  const onAbort = () => { clearTimeout(t); reject(new DOMException('İptal edildi', 'AbortError')); };
  signal?.addEventListener?.('abort', onAbort, { once: true });
});

/* ---------- ortak arayüz parçaları ---------- */
const btn = (label, onclick, cls = '') => el('button', { type: 'button', className: 'btn ' + cls, textContent: label, onclick });
const sec = (title, ...k) => el('section', { className: 'hbSec' }, el('h4', { textContent: title }), ...k);
const field = (label, ctrl, sub) => el('label', { className: 'hbF' }, el('span', {}, label, sub ? el('small', { textContent: sub }) : null), ctrl);
const input = (p) => el('input', { className: 'stIn', ...p });
const area = (p) => el('textarea', { className: 'stIn', rows: 3, ...p });
const select = (opts, p = {}) => el('select', { className: 'stIn', ...p }, ...opts.map(([v, l, dis]) => el('option', { value: v, textContent: l, disabled: !!dis })));
function chips(opts, cur, on) { const w = el('div', { className: 'stSeg' }); opts.forEach(([v, l]) => { const b = el('button', { type: 'button', className: 'stSegB' + (v === cur ? ' on' : ''), textContent: l }); b.onclick = () => { [...w.children].forEach((x) => x.classList.toggle('on', x === b)); on(v); }; w.append(b); }); return w; }
function rangeF(min, max, step, val, fmt, on) { const o = el('output', { textContent: fmt(val) }); const r = el('input', { type: 'range', className: 'stRange', min, max, step, value: val }); r.oninput = () => { o.textContent = fmt(+r.value); on(+r.value); }; return el('span', { className: 'stRg' }, r, o); }
function status() { const s = el('div', { className: 'hbStat', role: 'status' }); s.set = (t, kind = '') => { if (t === OFF) return; s.textContent = t || ''; s.dataset.k = kind; }; return s; }
function bar() { const b = el('div', { className: 'hbBar', hidden: true }, el('i')); b.set = (pct) => { b.hidden = pct == null; b.firstChild.style.width = Math.max(0, Math.min(100, pct || 0)) + '%'; }; return b; }
/* Sunucu yokken: panelin ayar menüsü yine görünür; üstte ince bir durum şeridi, üretim düğmeleri pasif */
const offBar = () => el('div', { className: 'hbOff', role: 'note' }, el('i', { 'aria-hidden': 'true' }),
  el('span', {}, el('b', { textContent: OFF }), el('small', { textContent: 'Ayarlar hazır; üretim sunucu açılınca çalışır.' })));
const needSrv = (what) => el('div', { className: 'hbList' }, offBar(), el('p', { className: 'muted', textContent: `${what} sunucu bağlanınca çalışır.` }));
async function gate(root, what, build, viaApi) {
  const s = await server(); const ui = build();
  if (s.ok) { root.replaceChildren(ui); return; }
  if (viaApi?.()) { root.replaceChildren(el('div', { className: 'hbOff hbApi', role: 'note' }, el('i', { 'aria-hidden': 'true' }), el('span', {}, el('b', { textContent: 'API ile çalışıyor' }), el('small', { textContent: 'Yerel sunucu yok; bu stüdyo sohbette seçilen API modeliyle çalışır (“ayarlarımı göster”).' }))), ui); return; }
  ui.querySelectorAll('.btn.primary').forEach((b) => { b.disabled = true; b.title = OFF; });
  ui.querySelectorAll('select').forEach((x) => { if (x.options.length === 1 && /yükleniyor/i.test(x.options[0].textContent)) x.options[0].textContent = 'Sunucu bağlanınca listelenir'; });
  ui.querySelectorAll('.hbList:empty, .hbKV:empty').forEach((x) => x.append(el('p', { className: 'muted', textContent: 'Sunucu bağlanınca görünür.' })));
  root.classList.add('isOff'); root.replaceChildren(offBar(), ui);
}
function saveBlobLink(url, name) { const a = el('a', { className: 'btn', href: url, download: name, textContent: 'İndir' }); return a; }

/* ---------- Stüdyo işleri: paneller, yazılan emirler ve Araçlar aynı fonksiyonları kullanır ----------
   Not defteri açıksa her iş sohbete düşer: emir balonu → canlı ilerleme → sonuç (görsel / ses / video / metin). */
const cut = (t, n = 140) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
async function task(cmd, via, label, run, st, pb) {
  const local = (t, pct) => { st?.set(t); if (pct != null) pb?.set(pct); };
  const app = A();
  if (app?.current?.() && app.chatTask) return app.chatTask({ cmd, via, label, run: (chatSet, signal) => run((t, pct) => { local(t, pct); chatSet(t); }, signal) });
  return run(local);
}
const done = (st, msg = 'Hazır') => st.set(A()?.current?.() ? `${msg} · sonuç sohbete eklendi.` : `${msg}. Sonucun sohbete düşmesi için bir not defteri aç.`, 'ok');
async function need(what, api) { const s = await server(); if (!s.ok) throw Object.assign(new Error(`Yerel sunucu bağlı değil — ${what} Class yerel sunucuyla (başlatıcı) açılınca${api ? ' ya da sohbette bir API sağlayıcısı seçilince (“sağlayıcı seç” yaz)' : ''} çalışır.`), { off: true }); }
/* ---------- API üzerinden stüdyolar (yerel sunucu yokken): OpenAI uyumlu /images, /audio uçları ---------- */
const apiC = () => { const C = A()?.CFG || {}; return { base: String(C.api?.base || '').replace(/\/+$/, ''), key: C.api?.key || '', m: C.media || {} }; };
/* Görsel: seçili görsel modeli ya da (anahtar varsa) Gemini "Nano Banana" / OpenRouter görsel çıktısı */
export function apiCaps() { const a = apiC(); return { image: !!(a.base && (a.m.image || (a.key && (isGeminiBase(a.base) || isOpenRouterBase(a.base))))), tts: !!(a.base && a.m.tts), stt: !!(a.base && a.m.stt) }; }
/* Tarayıcıdan, Ayarlar'daki API anahtarıyla görsel üretir. Gemini: generateContent (responseModalities IMAGE);
   OpenRouter: chat/completions (modalities image); diğerleri: OpenAI uyumlu /images/generations. */
async function apiImage(prompt, signal) {
  const a = apiC(); const h = a.key ? { Authorization: 'Bearer ' + a.key } : {};
  const fail = async (r, who) => { let m = `HTTP ${r.status}`; try { m = cloudErrorMessage(await r.text(), r.status); } catch {} if (r.status === 429) m = 'Kota ya da hız sınırı doldu; biraz sonra yeniden dene.'; if (r.status === 401 || r.status === 403) m = 'API anahtarı reddedildi ya da bu model için yetki yok.'; throw new Error(`${who} görsel üretemedi: ${String(m).replace(/sk-[A-Za-z0-9_-]{6,}/g, 'sk-***').slice(0, 220)}`); };
  /* Gemini: görsel modeli seçilmemişse ya da bir gemini-* görsel modeliyse generateContent; imagen-* ise aşağıdaki /images/generations */
  if (isGeminiBase(a.base) && (!a.m.image || /^gemini-/i.test(a.m.image))) {
    const root = a.base.replace(/\/openai\/?$/, '');
    const call = (model) => fetch(`${root}/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': a.key }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }) });
    const { res: r } = await geminiFallback(a.base, a.m.image || GEMINI_IMAGE_MODEL, call, GEMINI_IMAGE_MODEL); if (!r.ok) await fail(r, 'Gemini');
    const j = await r.json(); const part = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData?.data || p.inline_data?.data); const inl = part?.inlineData || part?.inline_data;
    if (!inl?.data) throw new Error('Gemini görsel döndürmedi (içerik filtresi ya da kota olabilir).');
    return `data:${inl.mimeType || inl.mime_type || 'image/png'};base64,${inl.data}`;
  }
  if (!a.m.image && isOpenRouterBase(a.base)) {
    const r = await fetch(a.base + '/chat/completions', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ model: 'google/gemini-2.5-flash-image', messages: [{ role: 'user', content: prompt }], modalities: ['image', 'text'] }) });
    if (!r.ok) await fail(r, 'OpenRouter');
    const img = (await r.json()).choices?.[0]?.message?.images?.[0]; const url = typeof img === 'string' ? img : img?.image_url?.url || img?.image_url || '';
    if (!url) throw new Error('OpenRouter görsel döndürmedi.');
    return url;
  }
  const m = a.m.image; const body = { model: m, prompt, n: 1 }; if (/^dall-e/i.test(m)) body.response_format = 'b64_json';
  const r = await fetch(a.base + '/images/generations', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body) });
  if (!r.ok) await fail(r, 'API');
  const it = (await r.json()).data?.[0] || {};
  const img = it.b64_json ? 'data:image/png;base64,' + it.b64_json : it.url; if (!img) throw new Error('API görsel döndürmedi.');
  return img;
}
async function apiFetch(path, body, form, signal) {
  const a = apiC(); const h = a.key ? { Authorization: 'Bearer ' + a.key } : {};
  const r = await fetch(a.base + path, { method: 'POST', headers: form ? h : { 'Content-Type': 'application/json', ...h }, body: form || JSON.stringify(body), signal });
  if (!r.ok) { let m = `HTTP ${r.status}`; try { const j = await r.json(); m = j.error?.message || j.error || j.message || m; if (typeof m !== 'string') m = JSON.stringify(m); } catch {} throw new Error(`API: ${m}`); }
  return r;
}
const srvOk = async () => !!(await server()).ok;
/* İşi kim yapsın (sohbetteki onay kartında seçilir, CFG.route[iş] olarak kalır): 'local' = ajan (yerel sunucu ya da
   yerel adresli API: Ollama / LM Studio), 'ai' = yapay zekâ (çevrimiçi API). Seçilen taraf hazır değilse öteki
   kullanılır ve ilerleme satırında söylenir. Görselde ajanın üçüncü yolu tarayıcının kendisidir (WebGPU, docs/webimage.js).
   Dönen: 'server' | 'api' | 'browser' | '' (hiçbiri yok). */
/* Görsel modülü (webimage.js) yüklenemezse (site o an güncelleniyor, bağlantı koptu…) bu yalnız "tarayıcı yolu yok" demektir;
   onay kartı ve yönlendirme hata vermeden öteki yollara bakar. */
const loadWebImage = () => import('./webimage.js').catch((e) => { throw Object.assign(new Error('Görsel modülü (webimage.js) indirilemedi: site o an güncelleniyor ya da bağlantı koptu. Sayfayı yenileyip yeniden dene.'), { cause: e }); });
export const browserImageOk = async () => { if (typeof navigator === 'undefined' || !navigator.gpu) return false; try { return !!(await (await loadWebImage()).webImageReady()); } catch { return false; } };
export async function route(kind) {
  const srv = await srvOk(); const api = !!apiCaps()[kind]; const apiLocal = api && isLocalBase(apiC().base);
  const gpu = kind === 'image' && !srv && (await browserImageOk());
  const want = A()?.CFG?.route?.[kind] || '';
  if (want === 'ai' && api && !apiLocal) return 'api';
  if (want === 'local') { if (srv) return 'server'; if (apiLocal) return 'api'; if (gpu) return 'browser'; }
  return srv ? 'server' : api ? 'api' : gpu ? 'browser' : '';
}
const sideNote = (kind, got) => { const want = A()?.CFG?.route?.[kind]; if (!want || !got) return ''; const isAi = got === 'api' && !isLocalBase(apiC().base); /* 'server' ve 'browser' ajandır */ return (want === 'ai') === isAi ? '' : (want === 'ai' ? ' (yapay zekâ bağlı değil; ajan yapıyor)' : ' (ajan bağlı değil; yapay zekâ yapıyor)'); };
const apiWho = () => (isLocalBase(apiC().base) ? 'Ajan (yerel API)' : 'Yapay zekâ');
async function apiSpeech(text, voice, signal) {
  const a = apiC(); const r = await apiFetch('/audio/speech', { model: a.m.tts, input: text, voice: voice || a.m.voice || 'alloy', response_format: 'mp3' }, null, signal);
  const b = await r.blob(); return /^audio\//.test(b.type) ? b : new Blob([b], { type: 'audio/mpeg' });
}
export async function apiTranscribe(blob, { language = 'auto', name = 'ses.wav', signal } = {}) {
  const a = apiC(); const fd = new FormData(); fd.append('file', blob, name); fd.append('model', a.m.stt); if (language && language !== 'auto') fd.append('language', language);
  const j = await (await apiFetch('/audio/transcriptions', null, fd, signal)).json(); return String(j.text || '').trim();
}
/* bir web sayfasının metni: yerel sunucu her siteyi okur; yoksa tarayıcı dener (CORS izin verirse) */
export async function fetchPage(u) {
  if (await srvOk()) { const j = await J('/api/fetch-url', { method: 'POST', body: { url: u } }); if (!j.text) throw new Error('Sayfada okunabilir metin bulunamadı.'); return { title: j.title || u, text: j.text }; }
  let html; try { html = await (await fetch(u)).text(); } catch { throw new Error('Tarayıcı bu siteyi doğrudan okuyamadı (CORS). Yerel sunucuyla açınca her site okunur.'); }
  const h = new DOMParser().parseFromString(html, 'text/html'); h.querySelectorAll('script,style,nav,footer,header,aside,noscript').forEach((n) => n.remove());
  const text = (h.body?.innerText || h.body?.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); if (!text) throw new Error('Sayfada okunabilir metin bulunamadı.');
  return { title: (h.title || u).trim(), text };
}
async function firstModel(url, what, ok = (m) => m.installed !== false, signal) { const ms = (await J(url, { signal })).models || []; const m = ms.find(ok); if (!m) throw new Error(`${what} modeli yok — Stüdyo › Modeller’den indir.`); return m; }

export async function genImage({ prompt, neg = '', model, w = 512, h = 512, steps = 0, cfg = 0, seed = -1 }, set = () => {}, signal) {
  const via = await route('image');
  if (via === 'browser') {
    /* sunucu yok (ya da ajan seçildi ve yalnız tarayıcı var): WebGPU'lu tarayıcıda cihazın kendisinde üret (Janus-Pro 1B; ilk seferde model iner) */
    const wi = await loadWebImage();
    if (!wi.webImageAccepted()) {
      const go = typeof confirm === 'function' && confirm('Görsel bu cihazda, tarayıcının içinde üretilecek: yerel sunucu, Ollama ya da API anahtarı gerekmez.\n\nİlk seferde Janus-Pro 1B görsel modeli (1 GB’tan büyük) bir kez indirilip tarayıcıda saklanacak; Wi-Fi önerilir. Görsel 384×384 olur.\n\nİndirip başlatılsın mı?');
      if (!go) throw Object.assign(new Error('Tarayıcıda görsel üretimi başlatılmadı: model indirmesi onaylanmadı.'), { off: true });
      wi.acceptWebImage();
    }
    set('Ajan (tarayıcıda, WebGPU) görsel üretiyor…' + sideNote('image', via));
    return { img: await wi.webImage(prompt, set, signal), text: prompt, via: 'browser' };
  }
  if (via === 'api') {
    set(`${apiWho()} görsel üretiyor…${sideNote('image', via)}`);
    return { img: await apiImage(prompt, signal), text: prompt };
  }
  if (!via) await need(`Görsel stüdyosu (${typeof navigator !== 'undefined' && navigator.gpu ? 'bu tarayıcıda WebGPU var ama ekran kartına ulaşılamadı' : 'bu tarayıcıda WebGPU yok'}; bu yüzden tarayıcı içinde de üretilemiyor)`, true);
  await need('Görsel stüdyosu');
  set('Ajan (yerel sunucu) görsel modelini hazırlıyor…' + sideNote('image', via), 2);
  let over = false;
  const poll = setInterval(async () => {
    if (signal?.aborted) { over = true; clearInterval(poll); return; }
    try {
      const g = await J('/api/generation-progress', { signal });
      if (over) return;
      const tot = g.totalSteps || g.steps || steps;
      const p = g.progress ?? (tot ? (g.step / tot) * 100 : undefined);
      if (g.active || g.step) set(g.step ? `Görsel üretiliyor… ${g.step}/${tot || '?'}` : 'Görsel üretiliyor…', p);
    } catch {}
  }, 800);
  try {
    const j = await J('/api/images/generate', {
      method: 'POST',
      body: {
        prompt,
        negative_prompt: neg,
        model: model || undefined,
        width: w,
        height: h,
        steps: steps > 0 ? steps : undefined,
        cfg_scale: cfg > 0 ? cfg : undefined,
        seed,
      },
      signal,
    });
    const raw = String(j.image || j.images?.[0] || '').trim();
    if (!raw) throw new Error('Sunucu görsel döndürmedi.');
    const img = raw.startsWith('data:') ? raw : ('data:image/png;base64,' + raw);
    return { img, text: prompt };
  } catch (e) {
    /* sunucuda yerel model ve bulut anahtarı yok: Ayarlar'daki API anahtarıyla tarayıcıdan üret */
    if (e?.code === 'NO_IMAGE_PROVIDER' && apiCaps().image && !signal?.aborted) { over = true; set(`${apiWho()} görsel üretiyor… (sunucuda görsel modeli yok)`); return { img: await apiImage(prompt, signal), text: prompt }; }
    throw e;
  } finally { over = true; clearInterval(poll); }
}
/* kaynaklardan ya da verilen metinden tek bir İngilizce görsel istemi */
export async function imagePrompt(text) {
  const t = await A().complete([{ role: 'system', content: 'Write ONE vivid, concise English prompt (max 60 words) for a Stable Diffusion illustration that represents the main idea of the text. Output only the prompt.' }, { role: 'user', content: String(text).slice(0, 3500) }], { maxTokens: 160, temperature: 0.7 });
  return t.trim().replace(/^"|"$/g, '');
}
export async function genSpeech({ text, voice, model, speed = 1 }, set = () => {}, signal) {
  const via = await route('tts');
  if (via !== 'server') { if (!via) await need('Ses stüdyosu', true); set(`${apiWho()} seslendiriyor…${sideNote('tts', via)}`); return { blob: await apiSpeech(text, voice, signal), text: cut(text, 120), name: 'class-ses.mp3' }; }
  await need('Ses stüdyosu'); set('Ajan (yerel sunucu) seslendiriyor…' + sideNote('tts', via));
  const o = await speak(text, { voice: voice || undefined, model: model || undefined, speed, signal });
  return { audio: o.url, text: cut(text, 120), name: o.audioFile || 'class-ses.wav' };
}
export async function genMusic({ prompt, model, duration = 10, mode = 'music' }, set = () => {}, signal) {
  await need('Müzik stüdyosu');
  if (!model) model = (await firstModel('/api/music/models', 'Müzik', undefined, signal)).id;
  set('Müzik üretiliyor… (modele göre 1-5 dakika)');
  const j = await J('/api/audio/music', { method: 'POST', body: { prompt, model, duration, mode }, signal });
  return { audio: j.audioUrl || j.url, text: prompt, name: j.filename || 'class-muzik.wav', note: j.message };
}
export async function genVideo({ prompt, engine, duration = 3, res = '512x512' }, set = () => {}, signal) {
  await need('Video stüdyosu');
  if (!engine) engine = (await firstModel('/api/video/models', 'Video', undefined, signal)).id;
  set('Video hazırlanıyor…', 0);
  await J('/api/video/generate', { method: 'POST', body: { prompt, mode: 't2v', engine, duration, fps: 16, resolution: res }, signal });
  for (let i = 0; i < 3600; i++) {
    await sleep(1500, signal); const s = await J('/api/video/status', { signal });
    set(`${s.phase || 'Video üretiliyor'}${s.step ? ` · ${s.step}/${s.totalSteps || '?'}` : ''}${s.progress != null ? ` · %${Math.round(s.progress)}` : ''}`, s.progress);
    if (s.error) throw new Error(s.error);
    if (!s.active) { const url = s.video?.url; if (!url) throw new Error('Video adresi gelmedi.'); return { video: url, text: prompt, name: s.video?.name || 'class-video.mp4' }; }
  }
  throw new Error('Video çok uzun sürdü.');
}
export async function webSearch(query, set = () => {}, signal) {
  /* yerel sunucu yokken: tarayıcıdan Vikipedi (CORS açık, anahtarsız); tüm web değil */
  if (!(await srvOk())) { set('Vikipedi’de aranıyor (yerel sunucu yok)…'); const { browserSearch } = await import('./agents/webanswer.js'); return browserSearch(query, { signal }); }
  set('Aranıyor ve sayfalar okunuyor…');
  const j = await J('/api/web-search', { method: 'POST', body: { query, resultLimit: 6, fetchLimit: 4 }, signal }); return j.sources || [];
}
/* web sonuçları sohbet mesajı olarak (içerik kısaltılarak saklanır; "Kaynak ekle" düğmesiyle eklenir) */
export const webMsg = (q, src) => ({ kind: 'web', web: src.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet || '', content: (r.content || '').slice(0, 8000) })), text: src.length ? `**“${q}”** için ${src.length} sonuç` : `“${q}” için sonuç bulunamadı.` });
/* iki sesli sesli özet: Ayşe kadın, Can erkek sesiyle; sesler birleştirilip tek WAV olur */
export function podVoices(vs) {
  const fem = (vs.find((v) => /ema_kadin|^tr.*f|female/i.test(v.id + ' ' + v.gender)) || vs[0])?.id;
  const mal = (vs.find((v) => /ema_erkek|antalia|^tr.*m|male/i.test(v.id + ' ' + v.gender) && !/female/i.test(v.gender || '')) || vs[1] || vs[0])?.id;
  return [fem, mal];
}
export async function podcastAudio(turns, { va, vb } = {}, set = () => {}, signal) {
  if ((await route('tts')) === 'api') {
    const m = apiC().m, urls = [];
    try {
      for (const [k, t] of turns.entries()) { if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError'); set(`${apiWho()} seslendiriyor… ${k + 1}/${turns.length}`, ((k + 1) / turns.length) * 100); urls.push(URL.createObjectURL(await apiSpeech(t.text, t.speaker === 'Can' ? m.voice2 || 'onyx' : m.voice || 'nova', signal))); }
      set('Sesler birleştiriliyor…'); return await window.ClassExtract.joinAudio(urls, 0.35);
    } finally { urls.forEach((u) => URL.revokeObjectURL(u)); }
  }
  await need('Ses stüdyosu', true);
  if (!va || !vb) { const [f, m] = podVoices((await ttsVoices()).voices || []); va = va || f; vb = vb || m; }
  const urls = [];
  for (const [k, t] of turns.entries()) { if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError'); set(`Ses stüdyosu seslendiriyor… ${k + 1}/${turns.length}`, ((k + 1) / turns.length) * 100); urls.push((await speak(t.text, { voice: t.speaker === 'Can' ? vb : va, signal })).url); }
  set('Sesler birleştiriliyor…'); return window.ClassExtract.joinAudio(urls, 0.35);
}

/* ---------- Görsel (Stable Diffusion) ---------- */
function pImage() {
  const root = el('div', { className: 'hbP' });
  gate(root, 'Görsel üretimi', () => {
    const st = status(), pb = bar(), grid = el('div', { className: 'hbGrid' });
    const model = select([['', 'Modeller yükleniyor…']]); const prompt = area({ placeholder: 'Ne çizilsin? (İngilizce istem daha iyi sonuç verir)', rows: 4 }); const neg = input({ placeholder: 'İstenmeyenler (ör. blurry, text, watermark)' });
    let ratio = '1:1', base = 512, steps = 20, cfg = 7; const seed = input({ type: 'number', value: -1, style: 'max-width:140px' });
    J('/api/models').then((j) => { const ms = j.models || []; model.replaceChildren(...(ms.length ? ms.map((m) => el('option', { value: m.filename || m.name, textContent: (m.name || m.filename) + (m.size ? ` · ${m.size}` : '') })) : [el('option', { value: '', textContent: 'Görsel modeli yok — Modeller sekmesinden indirin' })])); }).catch((e) => st.set(e.message, 'err'));
    const wh = () => { const [a, b] = ratio.split(':').map(Number); const k = Math.sqrt(a / b); return [Math.round((base * k) / 64) * 64, Math.round(base / k / 64) * 64]; };
    const suggest = btn('Kaynaklardan istem öner', async () => {
      const on = A().enabledSources(); if (!on.length) { st.set('Önce bir not defterinde kaynak seçin.', 'err'); return; }
      st.set('İstem yazılıyor…'); try { prompt.value = await imagePrompt(on.map((s) => s.text.slice(0, 1500)).join('\n\n')); st.set(''); } catch (e) { st.set(e.message, 'err'); }
    });
    const go = btn('Üret', async () => {
      if (!prompt.value.trim()) { st.set('Bir istem yazın.', 'err'); return; } if (!model.value && srvState?.ok) { st.set('Önce bir görsel modeli indirin.', 'err'); return; }
      const [w, h] = wh(), cap = prompt.value.trim(); go.disabled = true; pb.set(0);
      try {
        const r = await task(`/ciz ${cut(cap)}`, 'Görsel', 'Görsel üretiliyor', (set, signal) => genImage({ prompt: cap, neg: neg.value.trim(), model: model.value, w, h, steps, cfg, seed: +seed.value }, set, signal), st, pb);
        grid.prepend(el('figure', { className: 'hbImg' }, el('img', { src: r.img, alt: cap }), el('figcaption', {}, el('small', { textContent: `${w}×${h} · ${steps} adım` }), el('span', { className: 'stBtns' }, saveBlobLink(r.img, `class-gorsel-${Date.now()}.png`)))));
        done(st);
      } catch (e) { st.set('Üretilemedi: ' + e.message, 'err'); } finally { pb.set(null); go.disabled = false; }
    }, 'primary');
    return el('div', {}, sec('İstem', field('Model', model), prompt, el('div', { className: 'stBtns' }, suggest), field('Olumsuz istem', neg)),
      sec('Boyut ve kalite', field('Oran', chips([['1:1', '1:1 Kare'], ['4:3', '4:3'], ['16:9', '16:9 Yatay'], ['9:16', '9:16 Dikey']], ratio, (v) => (ratio = v))), field('Çözünürlük', chips([[512, '512'], [768, '768'], [1024, '1024 HD']], base, (v) => (base = v))),
        field('Adım', rangeF(4, 50, 1, steps, (v) => v + ' adım', (v) => (steps = v))), field('İstem bağlılığı (CFG)', rangeF(1, 15, 0.5, cfg, (v) => v.toFixed(1), (v) => (cfg = v))), field('Tohum', seed, '-1 rastgele')),
      el('div', { className: 'stBtns' }, go), pb, st, grid);
  }, () => apiCaps().image);
  return root;
}

/* ---------- Ses (TTS) ---------- */
let voicesCache = null;
async function ttsVoices() { if (voicesCache) return voicesCache; const [s, m] = await Promise.all([J('/api/tts/status').catch(() => ({})), J('/api/tts/models').catch(() => ({}))]); voicesCache = { voices: s.voices || m.voices || [], models: m.models || [], settings: s.settings || {} }; return voicesCache; }
export async function speak(text, { voice, model, speed = 1, signal } = {}) { const j = await J('/api/tts/speak', { method: 'POST', body: { text, voice, model, speed }, signal }); return j.output; }
function pTts() {
  const root = el('div', { className: 'hbP' });
  gate(root, 'Seslendirme', () => {
    const st = status(), out = el('div', { className: 'hbOut' }); let speed = 1, lastAudio = null;
    const voice = select([['', 'Sesler yükleniyor…']]); const model = select([['', 'Sunucunun varsayılanı']]);
    ttsVoices().then(({ voices, models }) => {
      voice.replaceChildren(...(voices.length ? voices.map((v) => el('option', { value: v.id, textContent: `${v.name || v.id}${v.language ? ' · ' + v.language : ''}${v.gender ? ' · ' + (v.gender === 'Female' ? 'Kadın' : v.gender === 'Male' ? 'Erkek' : v.gender) : ''}` })) : [el('option', { value: '', textContent: srvState?.ok ? 'Ses bulunamadı' : 'Sunucu bağlanınca listelenir' })]));
      model.append(...models.map((m) => el('option', { value: m.filename || m.id, textContent: (m.name || m.id) + (m.installed === false ? ' (indirilmemiş)' : ''), disabled: m.installed === false })));
    }).catch((e) => st.set(e.message, 'err'));
    const text = area({ rows: 6, placeholder: 'Seslendirilecek metin' });
    const go = btn('Seslendir', async () => {
      if (!text.value.trim()) { st.set('Metin yazın.', 'err'); return; } go.disabled = true; st.set('Ses üretiliyor…');
      const t = text.value.trim();
      try { const r = await task(`/seslendir ${cut(t)}`, 'Ses', 'Seslendiriliyor', (set, signal) => genSpeech({ text: t, voice: voice.value, model: model.value, speed }, set, signal), st); const u = r.audio || URL.createObjectURL(r.blob); if (lastAudio && lastAudio.startsWith('blob:')) URL.revokeObjectURL(lastAudio); lastAudio = u; out.replaceChildren(el('audio', { controls: true, src: u }), el('div', { className: 'stBtns' }, saveBlobLink(u, r.name))); done(st); }
      catch (e) { st.set('Seslendirilemedi: ' + e.message, 'err'); } finally { go.disabled = false; }
    }, 'primary');
    return el('div', {}, sec('Ses', field('Ses', voice), field('Model', model), field('Hız', rangeF(0.5, 1.6, 0.05, 1, (v) => v.toFixed(2) + '×', (v) => (speed = v)))), sec('Metin', text, el('div', { className: 'stBtns' }, go)), st, out);
  }, () => apiCaps().tts);
  return root;
}

/* ---------- Yazıya dök (Whisper) ---------- */
function pStt() {
  const root = el('div', { className: 'hbP' });
  gate(root, 'Yazıya dökme', () => {
    const st = status(); let blob = null, name = 'kayit.wav', rec = null, chunks = [];
    const file = input({ type: 'file', accept: 'audio/*,video/*' }); file.onchange = () => { blob = file.files[0] || null; name = blob?.name || name; st.set(blob ? `${name} seçildi.` : ''); };
    const lang = select([['auto', 'Otomatik algıla'], ['tr', 'Türkçe'], ['en', 'İngilizce'], ['de', 'Almanca'], ['fr', 'Fransızca'], ['es', 'İspanyolca'], ['it', 'İtalyanca'], ['ru', 'Rusça'], ['ar', 'Arapça'], ['ja', 'Japonca'], ['ko', 'Korece'], ['zh', 'Çince']]);
    const micB = btn('Mikrofonla kaydet', async () => {
      if (rec) { rec.stop(); return; }
      try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); rec = new MediaRecorder(s); chunks = []; rec.ondataavailable = (e) => chunks.push(e.data); rec.onstop = () => { s.getTracks().forEach((t) => t.stop()); blob = new Blob(chunks, { type: rec.mimeType }); name = 'mikrofon.webm'; rec = null; micB.textContent = 'Mikrofonla kaydet'; st.set('Kayıt hazır.', 'ok'); }; rec.start(); micB.textContent = 'Kaydı durdur'; st.set('Kaydediliyor…'); }
      catch (e) { st.set('Mikrofon açılamadı: ' + e.message, 'err'); }
    });
    const out = area({ rows: 8, placeholder: 'Metin burada görünecek', readOnly: false });
    const go = btn('Yazıya dök', async () => {
      if (!blob) { st.set('Önce bir ses/video dosyası seçin ya da kaydedin.', 'err'); return; } go.disabled = true;
      try {
        await task(`/dok ${name}`, 'Yazıya dök', 'Yazıya dökülüyor', async (set) => { out.value = await A().transcribe(blob, { language: lang.value, name, onPhase: (t) => set(t) }); return { text: out.value ? `**Yazıya döküm · ${name}**\n\n${out.value}` : `${name}: konuşma bulunamadı.` }; }, st);
        if (out.value) done(st); else st.set('Konuşma bulunamadı.', 'err');
      }
      catch (e) { st.set(e.message, 'err'); } finally { go.disabled = false; }
    }, 'primary');
    const add = btn('Kaynak olarak ekle', async () => { if (!out.value.trim()) return; try { await A().addSource(name.replace(/\.[^.]+$/, '') + ' (yazıya döküm)', out.value, 'Ses/Video'); st.set('Kaynak eklendi.', 'ok'); } catch (e) { st.set(e.message, 'err'); } });
    const copy = btn('Kopyala', () => navigator.clipboard?.writeText(out.value));
    return el('div', {}, sec('Ses ya da video', file, el('div', { className: 'stBtns' }, micB), field('Dil', lang)), el('div', { className: 'stBtns' }, go), st, sec('Sonuç', out, el('div', { className: 'stBtns' }, add, copy)));
  }, () => apiCaps().stt);
  return root;
}

/* ---------- Müzik / ses efekti ---------- */
function pMusic() {
  const root = el('div', { className: 'hbP' });
  gate(root, 'Müzik üretimi', () => {
    const st = status(), out = el('div', { className: 'hbOut' }); let dur = 10, mode = 'music';
    const model = select([['', 'Modeller yükleniyor…']]);
    J('/api/music/models').then((j) => { const ms = j.models || []; model.replaceChildren(...ms.map((m) => el('option', { value: m.id, textContent: m.name + (m.installed ? '' : ' (indirilmemiş)') }))); }).catch((e) => st.set(e.message, 'err'));
    const prompt = area({ rows: 4, placeholder: 'ör. calm lo-fi piano with soft rain, 80 bpm' });
    const go = btn('Üret', async () => {
      if (!prompt.value.trim()) { st.set('Bir istem yazın.', 'err'); return; } go.disabled = true; st.set('Üretiliyor… (modele göre 1-5 dakika)');
      const p = prompt.value.trim();
      try { const r = await task(`/muzik ${cut(p)}`, 'Müzik', 'Müzik üretiliyor', (set, signal) => genMusic({ prompt: p, model: model.value, duration: dur, mode }, set, signal), st); out.replaceChildren(el('audio', { controls: true, src: r.audio }), el('div', { className: 'stBtns' }, saveBlobLink(r.audio, r.name))); done(st, r.note || 'Hazır'); }
      catch (e) { st.set(e.message, 'err'); } finally { go.disabled = false; }
    }, 'primary');
    return el('div', {}, sec('Müzik', field('Model', model), field('Tür', chips([['music', 'Müzik'], ['sfx', 'Ses efekti']], mode, (v) => (mode = v))), field('Süre', chips([[5, '5 sn'], [10, '10 sn'], [20, '20 sn'], [30, '30 sn']], dur, (v) => (dur = v))), prompt), el('div', { className: 'stBtns' }, go), st, out);
  });
  return root;
}

/* ---------- Video ---------- */
function pVideo() {
  const root = el('div', { className: 'hbP' });
  gate(root, 'Video üretimi', () => {
    const st = status(), pb = bar(), out = el('div', { className: 'hbOut' }); let dur = 3, res = '512x512';
    const model = select([['', 'Modeller yükleniyor…']]);
    J('/api/video/models').then((j) => { const ms = j.models || []; model.replaceChildren(...ms.map((m) => el('option', { value: m.id, textContent: `${m.name}${m.tierLabel ? ' · ' + m.tierLabel : ''}${m.installed === false ? ' (indirilmemiş)' : ''}` }))); }).catch((e) => st.set(e.message, 'err'));
    const prompt = area({ rows: 4, placeholder: 'ör. a paper boat drifting on a calm lake at sunset' });
    const go = btn('Üret', async () => {
      if (!prompt.value.trim()) { st.set('Bir istem yazın.', 'err'); return; } go.disabled = true; pb.set(0); const p = prompt.value.trim();
      try {
        const r = await task(`/video ${cut(p)}`, 'Video', 'Video üretiliyor', (set, signal) => genVideo({ prompt: p, engine: model.value, duration: dur, res }, set, signal), st, pb);
        out.replaceChildren(el('video', { controls: true, src: r.video, playsInline: true }), el('div', { className: 'stBtns' }, saveBlobLink(r.video, r.name))); done(st);
      } catch (e) { st.set(e.message, 'err'); } finally { pb.set(null); go.disabled = false; }
    }, 'primary');
    return el('div', {}, sec('Video', field('Motor', model), field('Süre', chips([[2, '2 sn'], [3, '3 sn'], [5, '5 sn']], dur, (v) => (dur = v))), field('Çözünürlük', chips([['512x512', 'Kare'], ['768x432', 'Yatay'], ['432x768', 'Dikey']], res, (v) => (res = v))), prompt), el('div', { className: 'stBtns' }, go), pb, st, out);
  });
  return root;
}

/* ---------- Web: kaynak keşfet + adresten ekle ---------- */
function pWeb() {
  const root = el('div', { className: 'hbP' }); const st = status(); const list = el('div', { className: 'hbList' });
  const q = input({ placeholder: 'Konu ara (ör. Osmanlı’da kölelik tarihi)', type: 'search' });
  const url = input({ placeholder: 'https://… sayfa adresi', type: 'url' });
  const search = btn('Ara', async () => {
    if (!q.value.trim()) return; const s = await server(); if (!s.ok) { list.replaceChildren(needSrv('Web araması')); return; }
    search.disabled = true; const qq = q.value.trim();
    try {
      await task(`/ara ${cut(qq)}`, 'Web', 'Aranıyor', async (set, signal) => {
        const src = await webSearch(qq, set, signal);
        list.replaceChildren(...src.map((r) => { const cb = el('input', { type: 'checkbox', checked: !!r.content }); const row = el('label', { className: 'hbRes' }, cb, el('span', {}, el('b', { textContent: r.title || r.url }), el('small', { textContent: r.url }), el('span', { textContent: (r.snippet || '').slice(0, 220) }), el('em', { textContent: r.content ? `${r.content.length} karakter içerik okundu` : 'yalnızca özet' }))); row._r = r; row._cb = cb; return row; }));
        if (src.length) list.append(el('div', { className: 'stBtns' }, btn('Seçilenleri kaynak ekle', async () => { let n = 0; await (A().srcBatch || ((f) => f()))(async () => { for (const row of list.querySelectorAll('.hbRes')) if (row._cb.checked) { const r = row._r; await A().addSource(r.title || r.url, `Kaynak: ${r.url}\n\n${r.content || r.snippet || ''}`, 'Web'); n++; } }); st.set(`${n} kaynak eklendi.`, 'ok'); }, 'primary')));
        st.set(src.length ? `${src.length} sonuç.` : 'Sonuç bulunamadı.', src.length ? 'ok' : 'err');
        return webMsg(qq, src);
      }, st);
    } catch (e) { st.set(e.message, 'err'); } finally { search.disabled = false; }
  }, 'primary');
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') search.click(); });
  const addUrl = btn('Sayfayı ekle', async () => {
    const u = url.value.trim(); if (!/^https?:\/\//i.test(u)) { st.set('http(s) ile başlayan bir adres yazın.', 'err'); return; }
    if (/youtu\.?be/i.test(u)) { st.set('YouTube için: videonun sesini indirip “Yazıya dök” sekmesine ekleyin; altyazı varsa metni yapıştırın.', 'err'); return; }
    addUrl.disabled = true; st.set('Sayfa okunuyor…');
    try {
      let title = u, text = '';
      const s = await server();
      if (s.ok) { const j = await J('/api/fetch-url', { method: 'POST', body: { url: u } }); title = j.title; text = j.text; }
      else { const r = await fetch(u); const h = new DOMParser().parseFromString(await r.text(), 'text/html'); h.querySelectorAll('script,style,nav,footer,header,aside').forEach((n) => n.remove()); title = h.title || u; text = (h.body?.innerText || h.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim(); }
      if (!text) throw new Error('Sayfada okunabilir metin bulunamadı.');
      await A().addSource(title, `Kaynak: ${u}\n\n${text}`, 'Web', '', { silent: true }); st.set(`“${title}” kaynak olarak eklendi.`, 'ok'); url.value = '';
      if (A()?.current?.()) A().chatTask({ via: 'Web', label: 'Kaynak eklendi', run: async () => ({ text: `**Kaynak eklendi:** [${title.replace(/[[\]]/g, '')}](${u}) · ${text.length} karakter` }) }).catch(() => {});
    } catch (e) { st.set(srvState?.ok ? 'Eklenemedi: ' + e.message : 'Tarayıcı bu siteyi doğrudan okuyamadı (CORS). Yerel sunucuyla açınca her site eklenebilir.', 'err'); }
    finally { addUrl.disabled = false; }
  }, 'primary');
  /* Wayback arşivi: bölüm açılınca yüklenir (wayback-ui.js) */
  const wb = el('div', { className: 'wbBox' });
  import('./wayback-ui.js').then((m) => m.mountWayback(wb, { el, btn, field, input, chips, status, bar }))
    .catch(() => wb.append(el('p', { className: 'hbNeed', textContent: 'Wayback aracı yüklenemedi; sayfayı yenileyip yeniden dene.' })));
  root.append(sec('Kaynak keşfet (web araması)', el('div', { className: 'hbRow' }, q, search)), list, sec('Adresten kaynak ekle', el('div', { className: 'hbRow' }, url, addUrl)), st, sec('Wayback arşivi (Internet Archive)', wb));
  return root;
}

/* ---------- Model Merkezi ---------- */
function pModels() {
  const root = el('div', { className: 'hbP' });
  gate(root, 'Model Merkezi', () => {
    const st = status(), pb = bar(), dl = el('div', { className: 'hbDl' });
    const inst = el('div', { className: 'hbList' }), rec = el('div', { className: 'hbList' }), res = el('div', { className: 'hbList' }), hw = el('div', { className: 'hbKV' }), other = el('div', { className: 'hbList' });
    const fmtB = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(0) + ' MB' : '');
    const loadInst = () => J('/api/llm/models').then((j) => {
      const rows = (j.models || []).map((m) => {
        const f = typeof m === 'string' ? m : m.filename || m.name;
        const isCloud = Boolean(m.isCloud) || String(f).startsWith('cloud:');
        const use = btn('Kullan', async () => { st.set('Model başlatılıyor…'); try { await J('/api/llm/start', { method: 'POST', body: { model: f, contextSize: A().CFG.ctx } }); for (let i = 0; i < 150; i++) { const s = await J('/api/llm/status'); if (s.ready) break; if (s.error) throw new Error(s.error); await sleep(1200); } A().CFG.engine = 'server'; A().saveCfg(); A().setEngine('server', 'Yerel sunucu · ' + (m.displayName || f), A().CFG.ctx); st.set('Sohbet artık bu modelle çalışır.', 'ok'); } catch (e) { st.set(e.message, 'err'); } });
        const del = isCloud ? null : btn('Sil', async () => { if (!confirm(`${f} silinsin mi?`)) return; try { await J('/api/llm/delete-model', { method: 'POST', body: { filename: f } }); loadInst(); } catch (e) { st.set(e.message, 'err'); } }, 'danger');
        return el('div', { className: 'hbItem' }, el('span', {}, el('b', { textContent: m.displayName || f }), el('small', { textContent: m.size || fmtB(m.sizeBytes) || '' })), el('span', { className: 'stBtns' }, use, del));
      });
      inst.replaceChildren(...(rows.length ? rows : [el('p', { className: 'muted', textContent: 'Henüz model yok.' })]));
    }).catch((e) => st.set(e.message, 'err'));
    const download = async (url, filename, extra = {}) => { try { const j = await J('/api/llm/download-model', { method: 'POST', body: { url, filename, ...extra } }); st.set(j.message || 'İndirme sıraya alındı.', 'ok'); track(); } catch (e) { st.set(e.message, 'err'); } };
    let tracking = false;
    async function track() {
      if (tracking) return; tracking = true;
      try { for (;;) { const p = await J('/api/download-progress'); if (!p.active && !(p.queue || []).length) { pb.set(null); dl.replaceChildren(); if (p.error) st.set('İndirme hatası: ' + p.error, 'err'); loadInst(); break; } pb.set(p.percent ?? p.progress); dl.replaceChildren(el('span', { textContent: `${p.displayName || p.filename || ''} · %${Math.round(p.percent ?? p.progress ?? 0)} · ${p.speed_mb_s ? p.speed_mb_s + ' MB/s' : p.speed || ''}${(p.queue || []).length ? ` · sırada ${p.queue.length}` : ''}` }), btn('İptal', () => J('/api/cancel-download', { method: 'POST', body: { cancelAll: false } }).catch(() => {}), 'sm')); if (!root.isConnected) break; await sleep(1500); } }
      catch {}
      finally { tracking = false; }
    }
    const edgePack = el('div', { className: 'hbList' });
    J('/api/compatible-models').then((c) => {
      const ms = c.models || [];
      edgePack.replaceChildren(...(ms.length ? ms.map((m) => el('div', { className: 'hbItem' },
        el('span', {}, el('b', { textContent: `${m.domainLabel || m.kind}: ${m.name}` }), el('small', { textContent: [m.approxSize, m.reason].filter(Boolean).join(' · ') })),
        m.installed ? el('em', { textContent: 'yüklü' }) : btn('İndir', async () => {
          try {
            const r = await J('/api/download-default-models', { method: 'POST', body: { models: [m.filename || m.kind] } });
            st.set(r.message || 'İndirme sıraya alındı.', 'ok');
            track();
          } catch (e) { st.set(e.message, 'err'); }
        }))) : [el('p', { className: 'muted', textContent: 'Model listesi alınamadı.' })]));
    }).catch(() => {});
    J('/api/llm/recommend?useCase=chat&limit=8').then((j) => { const r = j.recommendations || []; rec.replaceChildren(...(r.length ? r.map((m) => el('div', { className: 'hbItem' }, el('span', {}, el('b', { textContent: m.name || m.displayName || m.id || m.filename }), el('small', { textContent: [m.size || m.approxSize, m.fit || m.reason || m.note, m.params].filter(Boolean).join(' · ') })), m.url ? btn('İndir', () => download(m.url, m.filename)) : null)) : [el('p', { className: 'muted', textContent: 'Öneri yok.' })])); }).catch(() => rec.replaceChildren(el('p', { className: 'muted', textContent: 'Öneriler alınamadı.' })));
    const q = input({ type: 'search', placeholder: 'Hugging Face’te GGUF ara (ör. gemma 3 1b gguf)' });
    const find = btn('Ara', async () => { find.disabled = true; st.set('Aranıyor…'); try { const j = await J('/api/huggingface/models?query=' + encodeURIComponent(q.value.trim()) + '&page=1'); const ms = j.models || []; res.replaceChildren(...ms.slice(0, 30).map((m) => el('div', { className: 'hbItem' }, el('span', {}, el('b', { textContent: m.name || m.filename }), el('small', { textContent: [m.repositoryFilename || m.filename, m.size || fmtB(m.sizeBytes), m.downloads ? m.downloads + ' indirme' : ''].filter(Boolean).join(' · ') })), m.url ? btn('İndir', () => download(m.url, m.filename, { projectorUrl: m.projectorUrl || '', projectorFilename: m.projectorFilename || '' })) : null))); st.set(ms.length ? `${ms.length} sonuç.` : 'Sonuç yok.', ms.length ? 'ok' : ''); } catch (e) { st.set(e.message, 'err'); } finally { find.disabled = false; } }, 'primary');
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') find.click(); });
    J('/api/hardware-specs').then((h) => { const L = { cpu_name: 'İşlemci', cpu_cores_physical: 'Fiziksel çekirdek', cpu_cores_logical: 'Mantıksal çekirdek', ram_total_gb: 'RAM (GB)', gpu_name: 'Ekran kartı', gpu_vram_gb: 'VRAM (GB)', tier: 'Donanım sınıfı' }, T = { low: 'Giriş', mid: 'Orta', high: 'Yüksek' }; const kv = Object.entries(h).filter(([k, v]) => k !== 'ok' && ['string', 'number'].includes(typeof v)).map(([k, v]) => [L[k] || k, k === 'tier' ? T[v] || v : v]).slice(0, 12); hw.replaceChildren(...kv.map(([k, v]) => el('div', {}, el('small', { textContent: k }), el('b', { textContent: String(v) })))); }).catch(() => hw.replaceChildren(el('small', { textContent: 'Donanım bilgisi alınamadı.' })));
    const kindList = async (label, list, dlUrl) => { try { const j = await J(list); const ms = j.models || []; other.append(el('h5', { textContent: label }), ...ms.map((m) => el('div', { className: 'hbItem' }, el('span', {}, el('b', { textContent: m.name || m.id || m.filename }), el('small', { textContent: [m.approxSize || m.size, m.language].filter(Boolean).join(' · ') })), m.installed ? el('em', { textContent: 'yüklü' }) : btn('İndir', async () => { try { const r = await J(dlUrl, { method: 'POST', body: { model: m.id || m.filename } }); st.set(r.message || 'İndirme başladı.', 'ok'); track(); } catch (e) { st.set(e.message, 'err'); } })))); } catch {} };
    loadInst(); track(); kindList('Konuşma (Whisper · En Hafif)', '/api/speech/models', '/api/speech/download-model'); kindList('Seslendirme (TTS · En Hafif)', '/api/tts/models', '/api/tts/download-model');
    return el('div', {}, sec('Donanım', hw), pb, dl, st, sec('Edge Gallery En Hafif Paket (Görsel, Metin, Ses, Video)', edgePack), sec('Yüklü metin modelleri', inst), sec('Önerilen Edge GGUF modelleri', rec), sec('Hugging Face’te ara', el('div', { className: 'hbRow' }, q, find), res), sec('Ses modelleri', other));
  });
  return root;
}

/* ---------- Sistem ---------- */
function pSystem() {
  const root = el('div', { className: 'hbP' });
  gate(root, 'Sistem', () => {
    const st = status(), diag = el('pre', { className: 'cite stDiag', textContent: '…' }), upd = el('div', { className: 'hbList' }), clean = el('div', { className: 'hbList' });
    J('/api/diagnostics').then((d) => (diag.textContent = JSON.stringify(d, null, 2).slice(0, 6000))).catch((e) => (diag.textContent = e.message));
    const tok = input({ type: 'password', placeholder: 'hf_… (kilitli modelleri indirmek için)', autocomplete: 'off' });
    const tokState = el('small', { className: 'stMsg' }); J('/api/hf-token').then((j) => (tokState.textContent = j.hasToken || j.token || j.configured ? 'Kayıtlı bir anahtar var.' : 'Kayıtlı anahtar yok.')).catch(() => {});
    const loadClean = () => J('/api/cleanup-candidates').then((j) => { const c = j.candidates || j.items || []; clean.replaceChildren(...(c.length ? c.map((x) => { const cb = el('input', { type: 'checkbox' }); const r = el('label', { className: 'hbRes' }, cb, el('span', {}, el('b', { textContent: x.label || x.name || x.id }), el('small', { textContent: [x.size || x.sizeLabel, x.path || x.reason].filter(Boolean).join(' · ') }))); r._id = x.id; r._cb = cb; return r; }) : [el('p', { className: 'muted', textContent: 'Temizlenecek bir şey yok.' })])); }).catch(() => {});
    loadClean();
    return el('div', {}, st,
      sec('Güncelleme', el('div', { className: 'stBtns' }, btn('Güncelleme var mı?', async () => { try { const j = await J('/api/updater/check'); upd.replaceChildren(el('p', { textContent: j.message || (j.updateAvailable ? `Yeni sürüm: ${j.latestVersion || j.latest || ''}` : 'Güncel.') })); if (j.updateAvailable) upd.append(btn('Güncelle', async () => { if (!confirm('Güncelleme uygulansın mı?')) return; try { const r = await J('/api/updater/apply', { method: 'POST', body: {} }); clearServer(); st.set((r.message || 'Uygulandı.') + (r.restartRequired ? '' : ' · sayfayı yenile.'), 'ok'); } catch (e) { st.set(e.message, 'err'); } }, 'primary')); } catch (e) { st.set(e.message, 'err'); } })), upd),
      sec('Hugging Face anahtarı', tok, el('div', { className: 'stBtns' }, btn('Kaydet', async () => { try { await J('/api/hf-token', { method: 'POST', body: { token: tok.value.trim() } }); tok.value = ''; tokState.textContent = 'Kaydedildi (yalnızca bu bilgisayarda).'; } catch (e) { st.set(e.message, 'err'); } }, 'primary'), btn('Sil', async () => { try { await J('/api/hf-token', { method: 'DELETE' }); tokState.textContent = 'Silindi.'; } catch (e) { st.set(e.message, 'err'); } })), tokState),
      sec('Disk temizliği', clean, el('div', { className: 'stBtns' }, btn('Seçilenleri temizle', async () => { const ids = [...clean.querySelectorAll('.hbRes')].filter((r) => r._cb.checked).map((r) => r._id); if (!ids.length) return; try { const j = await J('/api/cleanup', { method: 'POST', body: { ids } }); st.set(j.message || 'Temizlendi.', 'ok'); loadClean(); } catch (e) { st.set(e.message, 'err'); } }, 'danger'))),
      sec('Tanılama', diag));
  });
  return root;
}

/* ---------- panel kaydı + Stüdyolar penceresi ---------- */
export const PANELS = [
  { id: 'image', title: 'Görsel', icon: IC.image, make: pImage },
  { id: 'tts', title: 'Ses', icon: IC.speak, make: pTts },
  { id: 'stt', title: 'Yazıya dök', icon: IC.mic, make: pStt },
  { id: 'music', title: 'Müzik', icon: IC.music, make: pMusic },
  { id: 'video', title: 'Video', icon: IC.video, make: pVideo },
  { id: 'convert', title: 'Dönüştür', icon: CONVERT_ICON, make: pConvert },
  { id: 'web', title: 'Web', icon: IC.web, make: pWeb },
  { id: 'models', title: 'Modeller', icon: IC.models, make: pModels },
  { id: 'system', title: 'Sistem', icon: IC.system, make: pSystem },
];
const made = {};
export function panelEl(id) { const p = PANELS.find((x) => x.id === id); if (!p) return null; if (!made[id]) { made[id] = el('div', { className: 'hbPanel', 'data-panel': id }, p.make()); } return made[id]; }
let H = null;
function hubDialog() {
  if (H) return H;
  const d = el('dialog', { className: 'fs set hub', id: 'hubDlg', 'data-title': '#Stüdyolar' });
  const tabs = el('div', { className: 'hbTabs', role: 'tablist', 'aria-label': 'Stüdyolar' });
  const body = el('div', { className: 'hbBody' }); const chip = el('span', { className: 'ctChip' }, el('i'), 'Sunucu');
  const bar2 = el('div', { className: 'fsBar' }, el('b', { textContent: '#Stüdyolar' }), chip, el('button', { type: 'button', title: 'Kapat (Esc)', 'aria-label': 'Kapat (Esc)', innerHTML: sv('<path d="M18 6 6 18M6 6l12 12"/>'), onclick: () => d.close() }));
  d.append(el('div', { className: 'dlg stBody hbWrap' }, tabs, body), bar2); document.body.append(d);
  PANELS.forEach((p) => { const b = el('button', { type: 'button', className: 'hbTab', role: 'tab', 'data-id': p.id, innerHTML: p.icon }, el('span', { textContent: p.title })); b.onclick = () => show(p.id); tabs.append(b); });
  function show(id) { try { localStorage.setItem('class-hub-tab', id); } catch {} tabs.querySelectorAll('.hbTab').forEach((b) => { const on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); const pe = panelEl(id); if (pe.isConnected && pe.closest('#dkWrap')) { body.replaceChildren(el('p', { className: 'hint', textContent: 'Bu stüdyo pencere düzeninde açık.' })); return; } body.replaceChildren(pe); }
  server().then((s) => { chip.lastChild.textContent = s.ok ? 'Yerel sunucu bağlı' : 'Sunucu yok'; chip.classList.toggle('off', !s.ok); });
  H = { d, show }; return H;
}
export function openHub(id) {
  let t = id; if (!t) { try { t = localStorage.getItem('class-hub-tab'); } catch {} }
  /* "convert:torrent" gibi: stüdyo + içindeki araç */
  const [pid, sub] = String(t || '').split(':'); t = pid; if (sub && pid === 'convert') window.ClassConvert?.showTool?.(sub);
  if (sub === 'wayback' && pid === 'web') setTimeout(() => { const n = panelEl('web')?.querySelector('.wbBox'); n?.closest('.hbSec')?.scrollIntoView({ block: 'start' }); n?.querySelector('input')?.focus({ preventScroll: true }); }, 120);
  if (!PANELS.some((p) => p.id === t)) t = 'image';
  if (window.defterDock?.openHub(t)) { try { localStorage.setItem('class-hub-tab', t); } catch {} return; } /* pencere düzeni açıksa sekme olarak açılır */
  if (innerWidth <= 900 && window.defterSlide?.openHub(t)) return; /* telefonda alttan docker sayfası */
  /* PC: Stüdyo sütunu kaldırıldı; "ses stüdyosunu aç" gibi yazınca stüdyonun ayar paneli pencerede açılır */
  const h = hubDialog(); h.show(t); if (!h.d.open) h.d.showModal();
}
window.defterHub = { open: openHub, panelEl, PANELS, speak, server, refreshServer: () => server(true), ttsVoices, gen: { need, apiCaps, route, browserImage: browserImageOk, transcribe: apiTranscribe, page: fetchPage, image: genImage, imagePrompt, speech: genSpeech, music: genMusic, video: genVideo, web: webSearch, webMsg, podcast: podcastAudio, podVoices } };

/* Stüdyolar düğme olarak görünmez: sohbete ne yazılırsa ilgili ajan/üretici çalışır ve sonucu sohbete gönderir.
   Bir stüdyonun ayar paneli gerekirse "ses stüdyosunu aç" gibi yazarak açılır. */
const BY_TEXT = ['image', 'tts', 'stt', 'music', 'video', 'web', 'convert', 'models', 'system'];
/* ---------- Sohbetten Modeller ve Sistem: yazılan iş burada çalışır, sonuç sohbete düşer (düğme yok) ---------- */
let modelPool = [];
const mSize = (m) => m.size || m.approxSize || (m.sizeBytes > 1e9 ? (m.sizeBytes / 1e9).toFixed(1) + ' GB' : m.sizeBytes > 1e6 ? Math.round(m.sizeBytes / 1e6) + ' MB' : '');
const mNorm = (x) => String(x || '').toLocaleLowerCase('tr').replace(/\.gguf$/, '').replace(/[^a-z0-9ğüşıöç.]+/g, ' ').trim();
const pickModel = (q, list) => { const w = mNorm(q).split(' ').filter(Boolean); if (!w.length) return null; return list.find((m) => { const h = mNorm(`${m.name} ${m.filename || ''} ${m.key || ''}`); return w.every((x) => h.includes(x)); }) || null; };
const mLine = (m) => `- **${m.name}**${m.size ? ` · ${m.size}` : ''}`;
const installedModels = async (signal) => ((await J('/api/llm/models', { signal })).models || []).map((m) => (typeof m === 'string' ? { name: m, filename: m } : { name: m.displayName || m.filename || m.name, filename: m.filename || m.name, size: mSize(m) }));
async function chatModels(set, signal) {
  await need('Model Merkezi'); set('Modeller listeleniyor…');
  const [inst, rec, comp] = await Promise.all([installedModels(signal).catch(() => []), J('/api/llm/recommend?useCase=chat&limit=8', { signal }).catch(() => ({})), J('/api/compatible-models', { signal }).catch(() => ({}))]);
  const recs = (rec.recommendations || []).map((m) => ({ name: m.name || m.displayName || m.filename, filename: m.filename, url: m.url, size: mSize(m) }));
  const edge = (comp.models || []).filter((m) => !m.installed).map((m) => ({ name: `${m.domainLabel || m.kind}: ${m.name}`, key: m.filename || m.kind, size: m.approxSize || '', edge: true }));
  modelPool = [...recs, ...edge];
  return { text: [`**Yüklü modeller (${inst.length})**`, inst.length ? inst.map(mLine).join('\n') : '_Henüz yok._', '', `**İndirilebilir (${modelPool.length})**`, modelPool.length ? modelPool.map(mLine).join('\n') : '_Liste alınamadı._', '', 'İndirmek için “<ad> modelini indir”, kullanmak için “<ad> modelini kullan”, aramak için “hugging face’te … ara” yaz.'].join('\n') };
}
async function chatHfSearch(q, set, signal) {
  await need('Model Merkezi'); set(`Hugging Face’te “${q}” aranıyor…`);
  const ms = ((await J('/api/huggingface/models?query=' + encodeURIComponent(q) + '&page=1', { signal })).models || []).slice(0, 10).map((m) => ({ name: m.name || m.id || m.filename, filename: m.filename, url: m.url, size: mSize(m) }));
  modelPool = [...ms, ...modelPool.filter((x) => !ms.some((y) => y.filename === x.filename))];
  return { text: ms.length ? `**“${q}” için ${ms.length} GGUF**\n${ms.map(mLine).join('\n')}\n\nİndirmek için “<ad> modelini indir” yaz.` : `“${q}” için GGUF bulunamadı.` };
}
async function chatDownload(q, set, signal) {
  await need('Model Merkezi');
  if (!modelPool.length) await chatModels(() => {}, signal);
  const m = pickModel(q, modelPool); if (!m) throw new Error(`“${q}” indirilebilir listede yok. Önce “modelleri listele” ya da “hugging face’te ${q} ara” yaz.`);
  const r = m.edge ? await J('/api/download-default-models', { method: 'POST', body: { models: [m.key] }, signal }) : await J('/api/llm/download-model', { method: 'POST', body: { url: m.url, filename: m.filename }, signal });
  set(r.message || `${m.name} indiriliyor…`);
  for (let i = 0; i < 20000; i++) {
    await sleep(1500, signal);
    const p = await J('/api/download-progress', { signal });
    if (!p.active && !(p.queue || []).length) { if (p.error) throw new Error('İndirme hatası: ' + p.error); break; }
    set(`${p.displayName || m.name} indiriliyor… %${Math.round(p.percent ?? p.progress ?? 0)}${p.speed_mb_s ? ` · ${p.speed_mb_s} MB/sn` : ''}`);
  }
  return { text: `**${m.name} indirildi.** Kullanmak için “${String(m.name).split(':').pop().trim()} modelini kullan” yaz.` };
}
async function chatUse(q, set, signal) {
  await need('Model Merkezi');
  const m = pickModel(q, await installedModels(signal)); if (!m) throw new Error(`“${q}” yüklü değil. Yüklü modeller için “modelleri listele” yaz.`);
  set(`${m.name} başlatılıyor…`);
  await J('/api/llm/start', { method: 'POST', body: { model: m.filename, contextSize: A().CFG.ctx }, signal });
  for (let i = 0; i < 150; i++) { const s = await J('/api/llm/status', { signal }); if (s.ready) break; if (s.error) throw new Error(s.error); await sleep(1200, signal); }
  A().CFG.engine = 'server'; A().saveCfg(); A().setEngine('server', 'Yerel sunucu · ' + (m.name || m.filename), A().CFG.ctx);
  return { text: `**${m.name} hazır.** Sohbet artık bu modelle (yerel sunucu) çalışıyor.` };
}
async function chatUpdateCheck(set, signal) {
  await need('Sistem'); set('Güncelleme denetleniyor…');
  const j = await J('/api/updater/check', { signal });
  return { text: j.updateAvailable ? `**Yeni sürüm var:** ${j.latestVersion || j.latest || ''}\n\n${j.message || ''}\n\nUygulamak için “güncellemeyi uygula” yaz.` : `**Class güncel.** ${j.message && j.message !== 'Güncel.' ? j.message : ''}`.trim() };
}
async function chatUpdateApply(set, signal) {
  await need('Sistem');
  if (!confirm('Class güncellemesi indirilip uygulanacak; yerel sunucu yeniden başlayabilir. Devam edilsin mi?')) return { text: 'Güncelleme uygulanmadı (onay verilmedi).' };
  set('Güncelleme uygulanıyor…');
  const j = await J('/api/updater/apply', { method: 'POST', body: {}, signal });
  return { text: j.message || 'Güncelleme başlatıldı.' };
}
async function chatCleanup(set, signal) {
  await need('Sistem'); set('Temizlenebilecekler aranıyor…');
  const c = (await J('/api/cleanup-candidates', { signal })).candidates || [];
  if (!c.length) return { text: 'Temizlenecek bir şey yok.' };
  const list = c.map((x) => `${x.label || x.name || x.id}${x.size ? ` (${x.size})` : ''}`);
  if (!confirm(`Şunlar silinecek:\n\n${list.join('\n')}\n\nOnaylıyor musun?`)) return { text: `**Temizlenebilecekler:**\n${list.map((l) => '- ' + l).join('\n')}\n\nSilinmedi (onay verilmedi).` };
  const j = await J('/api/cleanup', { method: 'POST', body: { ids: c.map((x) => x.id) }, signal });
  return { text: `**Temizlendi:**\n${list.map((l) => '- ' + l).join('\n')}${j.message ? `\n\n${j.message}` : ''}` };
}
async function chatSystemInfo(set, signal) {
  await need('Sistem'); set('Sistem bilgisi alınıyor…');
  const [h, d] = await Promise.all([J('/api/hardware-specs', { signal }).catch(() => ({})), J('/api/diagnostics', { signal }).catch(() => ({}))]);
  const T = { low: 'Giriş', mid: 'Orta', high: 'Yüksek' };
  const rows = [['İşlemci', h.cpu_name], ['Çekirdek', h.cpu_cores_physical && `${h.cpu_cores_physical} fiziksel / ${h.cpu_cores_logical || '?'} mantıksal`], ['RAM', h.ram_total_gb && `${h.ram_total_gb} GB`], ['Ekran kartı', h.gpu_name], ['VRAM', h.gpu_vram_gb && `${h.gpu_vram_gb} GB`], ['NPU', h.npu ? (h.npu.available ? 'var' : 'yok') : ''], ['Donanım sınıfı', T[h.tier] || h.tier], ['Node', d.node], ['Platform', d.platform]].filter(([, v]) => v);
  return { text: rows.length ? `**Sistem**\n${rows.map(([k, v]) => `- ${k}: ${v}`).join('\n')}` : 'Sistem bilgisi alınamadı.' };
}
Object.assign(window.defterHub, { byText: BY_TEXT, chat: { models: chatModels, hf: chatHfSearch, download: chatDownload, use: chatUse, updateCheck: chatUpdateCheck, updateApply: chatUpdateApply, cleanup: chatCleanup, sysInfo: chatSystemInfo } });
function wire() {
  $('#addWeb')?.addEventListener('click', () => openHub('web'));
  $('#dlgWeb')?.addEventListener('click', () => { $('#srcDlg')?.close(); openHub('web'); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
