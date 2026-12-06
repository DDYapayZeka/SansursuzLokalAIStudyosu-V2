/* Model seçimi: Google AI Studio "Model selection" görünümü + Google Edge Gallery özellikleri
   (göreve göre kategoriler, boyut/durum, indir/kullan, ölçüm, kendi GGUF'unu içe aktar).
   Yalnız gerçekten bilinen bilgi gösterilir: fiyat ve çıkış tarihi yalnız sağlayıcı verirse (ör. OpenRouter),
   yetenek etiketleri yalnız doğrulanınca. Canlı ses adayları kaynaklı doğrulama durumuyla, seçilemez biçimde listelenir. */
import { isLocalBase, SIDE_NAME } from './providers.js';

const A = () => window.defterApp;
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'className') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e[k] = v; else if (k === 'value' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
};
const sv = (d, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  search: sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 16),
  star: sv('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
  copy: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  open: sv('<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>'),
  info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', 15),
  size: sv('<path d="M4 7h16M4 12h16M4 17h10"/>', 15),
  speed: sv('<path d="M12 14l4-4"/><path d="M3.5 18a9 9 0 1 1 17 0"/>', 15),
  price: sv('<path d="M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6"/>', 15),
  date: sv('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>', 15),
  spark: sv('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>', 22),
  chip: sv('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>', 22),
  cloud: sv('<path d="M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.5 1.5A3.5 3.5 0 0 1 17.5 18z"/>', 22),
  mic: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', 22),
  bot: sv('<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4M9 12h.01M15 12h.01"/>', 22),
  media: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>', 22),
};
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const FAV = 'class-model-favs', BENCH = 'class-model-bench', VERK = 'class-model-verified';
const isLocal = () => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(location.hostname);
const toast = (t) => A()?.toast?.(t);
const getJSON = async (url, opt = {}) => { const r = await fetch(url, opt); const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw new Error(j.error?.message || j.error || `HTTP ${r.status}`); return j; };

/* Canlı ses adayları: GOREVLER.md doğrulama matrisiyle aynı bilgiler (kaynaklı). Hiçbiri bu sürümde bağlı değil. */
const LIVE = [
  { name: 'MiniCPM-o 4.5', id: 'openbmb/MiniCPM-o-4_5', url: 'https://huggingface.co/openbmb/MiniCPM-o-4_5', desc: 'Tam çift yönlü ses + görüntü (Omni-Flow), 9B, Apache-2.0. Sesli sohbet yalnız İngilizce ve Çince; Türkçe konuşma yok. llama.cpp ses yolu doğrulanmadı.', badges: ['Tam çift yönlü', 'Türkçe konuşma yok'] },
  { name: 'Haru-4B', id: 'higurashi/Haru-4B', url: 'https://huggingface.co/hyperakrep/Haru-4B', desc: 'Tam çift yönlü konuşma temel modeli (Qwen3.5-4B tabanlı). Asistan değil, talimat izlemez; Türkçe desteği doğrulanmadı.', badges: ['Tam çift yönlü', 'Doğrulanmadı'] },
  { name: 'LFM3-Audio-2B', id: 'LiquidAI/LFM3-Audio-2B', url: 'https://huggingface.co/LiquidAI/LFM3-Audio-2B', desc: '2B ses modeli; 18 dilde konuşma tanıma, sentez ve çeviri. Dil listesi ve Türkçe doğrulanmadı. Lisans: LFM Open License v1.0.', badges: ['Ses giriş/çıkış', 'Doğrulanmadı'] },
  { name: 'Gemma 3n (ses)', id: 'google/gemma-3n', url: 'https://ai.google.dev/gemma/docs/gemma-3n/model_card', desc: 'Ses ve görüntü girişi (≤30 sn klip), yalnız metin çıkışı: çift yönlü değil. Türkçe ses kalitesi doğrulanmadı. Metin modeli olarak Tarayıcı / Yerel listesinde.', badges: ['Yalnız ses girişi', 'Doğrulanmadı'] },
];

const S = { d: null, list: null, chips: null, q: null, cat: 'featured', side: '', items: [], loading: false, task: '', head: null };

/* ---------- cihaz: telefon mu bilgisayar mı, ne kadar bellek (tarayıcının bildirdiği kadar) ---------- */
const DEV = (() => {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const short = Math.min(screen.width || innerWidth, screen.height || innerHeight);
  return { phone: coarse && short <= 820, mem: navigator.deviceMemory || 0, gpu: !!navigator.gpu };
})();
const devLine = () => `Bu cihaz: ${DEV.phone ? 'telefon' : 'bilgisayar'} · ${DEV.mem ? `≈${DEV.mem} GB bellek` : 'bellek bilinmiyor'}${DEV.gpu ? ' · WebGPU var' : ''}`;
const sizeGB = (t) => { const m = String(t || '').match(/([\d.,]+)\s*([MG])B/i); return m ? parseFloat(m[1].replace(',', '.')) / (m[2].toUpperCase() === 'M' ? 1024 : 1) : 0; };
/* Tarayıcıda çalışan model bu cihaza sığar mı: telefonda ≈1 GB'a kadar, bilgisayarda belleğin yarısına kadar (kaba sınır) */
function fits(gb) {
  if (!gb) return null;
  const mem = DEV.mem || (DEV.phone ? 4 : 8);
  return gb <= (DEV.phone ? Math.min(1.2, mem * 0.3) : Math.max(1.5, mem * 0.45));
}
const FIT_OK = () => (DEV.phone ? 'Telefonuna uygun' : 'Bilgisayarına uygun');
const fitBadge = (f) => (f === true ? FIT_OK() : f === false ? 'Bu cihaz için ağır' : '');
/* Sağlayıcıya bağlan (sohbette anahtar kartı ya da doğrudan geçiş) */
const connect = (id) => { close(); if (!A()?.connectProvider?.(id)) toast('Bir not defteri aç, sohbete “sağlayıcı seç” yaz.'); };
/* İşe göre yollar: o işi bu uygulamada gerçekten yapan seçenekler (API sağlayıcısı ya da yerel sunucu) */
function routeItems() {
  const C = A()?.CFG || {}; const keyed = (id) => !!(C.apiKeys?.[id] || (C.api?.provider === id && C.api?.key));
  const srv = isLocal() ? 'Bu bilgisayarda yerel sunucu açıkken çalışır.' : 'Class’ı bilgisayarında başlatıcıyla (windows.bat / linux.sh / mac.sh) açınca çalışır.';
  const swap = (id) => (C.api?.provider && C.api.provider !== id ? ' Sağlayıcı değişir: sohbet de bununla çalışır.' : '');
  const cloud = (key, cat, name, id, prov, desc) => ({ key: 'route:' + key, cat, side: 'ai', name, id, icon: IC.cloud, desc: desc + swap(prov), fit: true,
    badges: ['Yapay zekâ', FIT_OK(), C.api?.provider === prov ? 'Bağlı' : keyed(prov) ? 'Anahtar kayıtlı' : ''].filter(Boolean),
    act: C.api?.provider === prov ? null : { label: keyed(prov) ? 'Geç' : 'Bağla', run: () => connect(prov) } });
  const local = (key, cat, name, id, desc) => ({ key: 'route:' + key, cat, side: 'local', name, id, icon: IC.chip, desc: `${desc} ${srv}`, fit: !DEV.phone,
    badges: ['Ajan', 'Yerel sunucu', DEV.phone ? 'Telefonda çalışmaz' : 'Bilgisayarında'] });
  return [
    { ...cloud('gemini-chat', ['chat'], 'Gemini ile sohbet', 'gemini-3.5-flash-lite', 'gemini', 'Çevrimiçi çalışır, cihazı yormaz; telefonda büyük model gücü. Ücretsiz Gemini anahtarı yeter.'), featured: !C.api?.base },
    cloud('gemini-image', ['image'], 'Gemini ile görsel', 'gemini-3.1-flash-image', 'gemini', 'Görseli çevrimiçi üretir; telefonda en kolay yol.'),
    cloud('openai-image', ['image'], 'OpenAI ile görsel', 'gpt-image-1', 'openai', 'OpenAI anahtarıyla çevrimiçi görsel.'),
    local('sd', ['image'], 'Stable Diffusion', 'yerel sunucu · görsel', 'Bilgisayarının GPU’suyla, internetsiz görsel.'),
    cloud('openai-tts', ['audio'], 'OpenAI seslendirme', 'tts-1 · nova / onyx', 'openai', 'Metni iki sesle seslendirir; yazıya dökme için whisper-1.'),
    cloud('groq-stt', ['audio'], 'Groq ile yazıya dök', 'whisper-large-v3-turbo', 'groq', 'Ses kaydını hızlı yazıya döker.'),
    local('audio', ['audio'], 'Türkçe seslendirme + Whisper', 'yerel sunucu · ses', 'Seslendirme ve yazıya dökme bilgisayarında, internetsiz.'),
    local('music', ['music'], 'Müzik üretimi', 'yerel sunucu · müzik', 'Müzik yalnız yerel sunucuyla üretilir.'),
    local('video', ['video'], 'Video üretimi', 'yerel sunucu · video', 'Video yalnız yerel sunucuyla üretilir.'),
  ];
}
const favs = () => new Set(lsGet(FAV, []));
const toggleFav = (id) => { const f = favs(); if (f.has(id)) f.delete(id); else f.add(id); lsSet(FAV, [...f]); };

/* ---------- kaynaklar ---------- */
function browserItems() {
  const cur = A()?.engine; const last = A()?.lastModel?.();
  return (A()?.presets || []).map((p, i) => { const fit = fits(sizeGB(p.note)); const using = cur?.kind === 'wllama' && cur.label?.includes(p.name.split(' (')[0]) && !p.vision === !/Görür/.test(cur.label || ''); return { fit,
    key: 'wllama:' + p.file + (p.vision ? ':gorur' : ''), cat: ['chat'], side: 'local', name: p.name.replace(/\s*\(.*\)$/, ''), id: p.file, icon: IC.chip,
    desc: `${p.note}. Ajan olarak tarayıcıda (WebAssembly, GGUF) çalışır; bir kez indirilir, sonra çevrimdışı ve her açılışta kaldığı yerden açılır.`, size: (p.note.match(/≈[\d.,]+\s*[MG]B/) || [''])[0],
    badges: ['Ajan', i === 1 ? 'Önerilen' : '', p.vision ? 'Görür' : '', 'Tarayıcı · GGUF', fitBadge(fit), using ? 'Kullanılıyor' : last?.url?.endsWith('/' + p.file) ? 'Son model' : ''].filter(Boolean),
    link: `https://huggingface.co/${p.repo}`, featured: fit !== false && i <= 3,
    act: { label: 'İndir ve kullan', run: () => A().loadPreset(p.id) },
  }; });
}
async function serverItems() {
  if (!isLocal()) return [];
  try {
    const st = await getJSON('/api/llm/status').catch(() => ({}));
    const cur = String(st.settings?.model || '').split(/[\\/]/).pop();
    const ms = (await getJSON('/api/llm/models')).models || [];
    return ms.map((m) => { const f = typeof m === 'string' ? m : m.filename || m.name; const name = (m.displayName || f).replace(/\.gguf$/i, ''); return {
      key: 'server:' + f, cat: ['chat'], side: 'local', name, id: f, icon: IC.chip, desc: 'Ajan: bu bilgisayarda yerel sunucuda (llama-server, GGUF) çalışır; GPU kullanabilir.', size: m.size || '',
      badges: ['Ajan', 'Yerel sunucu', 'Yüklü', f.split(/[\\/]/).pop() === cur && st.ready && A().engine.kind === 'server' ? 'Kullanılıyor' : ''].filter(Boolean), featured: false,
      act: { label: 'Kullan', run: async () => { toast(`${name} başlatılıyor…`); await window.defterHub.chat.use(name, (t) => toast(t)); } },
    }; });
  } catch { return []; }
}
async function apiItems() {
  const C = A()?.CFG; const base = String(C?.api?.base || '').replace(/\/+$/, ''); if (!base) return [];
  const host = (() => { try { return new URL(base).host; } catch { return base; } })();
  const side = isLocalBase(base) ? 'local' : 'ai'; /* Ollama / LM Studio = ajan, çevrimiçi API = yapay zekâ */
  try {
    const j = await getJSON(base + '/models', { headers: C.api.key ? { Authorization: 'Bearer ' + C.api.key } : {} });
    const rows = (j.data || j.models || []).slice(0, 400);
    return rows.map((m) => {
      const id = String(m.id || m.name || '').replace(/^models\//, ''); if (!id) return null;
      const pr = m.pricing && Number(m.pricing.prompt) >= 0 ? m.pricing : null;
      const per = (x) => `$${(Number(x) * 1e6).toFixed(2)}`;
      const cats = ['chat'];
      if (/image|dall-e|imagen|flux|sdxl/i.test(id)) cats.push('image');
      if (/tts|audio|whisper|speech|voice/i.test(id)) cats.push('audio');
      if (/video|veo|sora/i.test(id)) cats.push('video');
      if (/music|lyria/i.test(id)) cats.push('music');
      if (/live|realtime|native-audio/i.test(id)) cats.push('live');
      return {
        key: 'api:' + id, cat: cats, side, name: m.name || m.display_name || m.displayName || id, id, icon: side === 'local' ? IC.chip : IC.cloud,
        desc: m.description ? String(m.description).slice(0, 260) : side === 'local' ? `Ajan: ${host} üzerinden, bu cihazda / yerel ağda çalışır (Ollama / LM Studio).` : `Yapay zekâ: ${host} üzerinden çevrimiçi (OpenAI uyumlu API).`,
        price: pr ? `Girdi: ${per(pr.prompt)} / Çıktı: ${per(pr.completion)} (1M token)` : '',
        date: m.created ? new Date((m.created > 1e12 ? m.created : m.created * 1000)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
        ctx: m.context_length ? `${Math.round(m.context_length / 1000)}K bağlam` : '',
        badges: [SIDE_NAME[side], side === 'local' ? 'Yerel API' : 'API', C.api.model === id && A().engine.kind === 'openai' ? 'Kullanılıyor' : '', /:free$/.test(id) ? 'Ücretsiz' : '', lsGet(VERK, {})[`openai:${id}`]?.image ? 'Görüntü girişi ✓' : ''].filter(Boolean),
        link: /openrouter\.ai/.test(base) ? `https://openrouter.ai/${id}` : '', featured: C.api.model === id,
        act: { label: 'Kullan', run: () => { C.engine = 'openai'; C.api.model = id; A().saveCfg(); A().setEngine('openai', `API · ${id}`, C.ctx); toast(`Sohbet artık ${id} ile çalışıyor.`); } },
      };
    }).filter(Boolean);
  } catch (e) { return [{ key: 'api:err', cat: [], side, name: 'API modelleri alınamadı', id: host, icon: IC.cloud, desc: `${host}/models: ${e.message}. Anahtarı ve adresi sohbette denetle: “ayarlarımı göster”, “anahtarımı kaydet”.`, badges: ['Bağlantı yok'] }]; }
}
async function mediaItems() {
  if (!isLocal()) return [];
  const kinds = [['image', 'Görsel', '/api/models'], ['audio', 'Ses (TTS)', '/api/tts/models'], ['audio', 'Yazıya dökme', '/api/speech/models'], ['music', 'Müzik', '/api/music/models'], ['video', 'Video', '/api/video/models']];
  const out = [];
  await Promise.all(kinds.map(async ([cat, label, url]) => {
    try {
      const ms = (await getJSON(url)).models || [];
      ms.slice(0, 20).forEach((m) => { const id = m.id || m.filename || m.name; out.push({ key: `media:${url}:${id}`, cat: [cat], side: 'local', name: m.name || id, id, icon: IC.media, desc: `${label} stüdyosunun yerel modeli. Sohbete yazarak kullanılır (ör. “${{ image: 'bir kedi resmi çiz', audio: 'seslendir: merhaba', music: 'sakin piyano müziği yap', video: 'gün batımı videosu oluştur' }[cat]}”).`, size: m.size || m.tierLabel || '', badges: ['Ajan', label, m.installed === false ? 'Yüklü değil' : 'Yüklü'], act: { label: 'Stüdyoyu aç', run: () => window.defterHub?.open({ image: 'image', audio: label.startsWith('Yazı') ? 'stt' : 'tts', music: 'music', video: 'video' }[cat]) } }); });
    } catch {}
  }));
  return out;
}
function agentItems() {
  const ps = window.defterAgents?.plugins?.() || [];
  return ps.map((p) => ({ key: 'agent:' + p.id, cat: ['agents'], name: p.name, id: p.id, icon: IC.bot, desc: p.description || '', badges: ['Görev', p.offline ? 'Çevrimdışı' : ''].filter(Boolean),
    act: (p.triggers?.any || [])[0] ? { label: 'Dene', run: () => { const q = document.getElementById('q'); if (q) { q.value = p.triggers.any[0] + ' '; q.dispatchEvent(new Event('input')); } close(); A().setTab?.('chat'); setTimeout(() => q?.focus(), 80); } } : null }));
}
function liveItems() {
  return [
    { key: 'live:modular', cat: ['live', 'audio'], name: 'Modüler sesli sohbet', id: 'whisper → model → ses', icon: IC.mic, featured: true,
      desc: 'Çalışan yol: mikrofon → Whisper (yerel sunucu ya da API) → seçili sohbet modeli → Türkçe ses (Ses stüdyosu / tarayıcı). Söz kesme var; gerçek zamanlı tam çift yönlü değil.', badges: ['Çalışıyor', 'Yarı çift yönlü'],
      act: { label: 'Başlat', run: () => { close(); window.defterVoice?.start(); } } },
    ...LIVE.map((m) => ({ key: 'live:' + m.id, cat: ['live'], name: m.name, id: m.id, icon: IC.mic, desc: m.desc, badges: ['Aday', ...m.badges], link: m.url, act: null })),
  ];
}

/* ---------- ölçüm (Edge Gallery "benchmark"): seçili modelle gerçek istek ---------- */
async function bench(btn) {
  const app = A(); if (!app || ['none', 'demo'].includes(app.engine.kind)) { toast('Önce bir model seç.'); return; }
  btn.disabled = true; btn.textContent = 'Ölçülüyor…'; const t0 = performance.now();
  try {
    const out = await app.complete([{ role: 'user', content: 'Türkçe olarak 1’den 30’a kadar sayıları virgülle yaz.' }], { maxTokens: 96, temperature: 0 });
    const sec = (performance.now() - t0) / 1000; const tok = app.usage?.estimate ? app.usage.estimate(out) : Math.round(String(out).length / 4);
    const all = lsGet(BENCH, {}); all[`${app.engine.kind}:${app.engine.label}`] = { tps: tok / Math.max(sec, 0.01), sec, tok, at: Date.now() }; lsSet(BENCH, all);
    const v = lsGet(VERK, {}); v[`${app.engine.kind}:${app.engine.kind === 'openai' ? (app.CFG.api.model || 'API modeli') : (app.engine.label || '').replace(/^(Yerel sunucu · |API · )/, '')}`] = { text: Date.now(), ms: Math.round(sec * 1000) }; lsSet(VERK, v);
    toast(`≈ ${(tok / Math.max(sec, 0.01)).toFixed(1)} token/sn (${tok} token, ${sec.toFixed(1)} sn)`);
  } catch (e) { toast('Ölçüm başarısız: ' + (e.message || e)); }
  render();
}

/* Görüntü girişi testi (Edge Gallery "Ask Image" için ön koşul): bilinen bir sayı çizilir, model okursa doğrulanır */
async function visionTest(btn) {
  const app = A(); if (app?.engine.kind !== 'openai') { toast('Görüntü girişi testi yalnız API modellerinde yapılır.'); return; }
  btn.disabled = true; btn.textContent = 'Test ediliyor…';
  try {
    const c = document.createElement('canvas'); c.width = 240; c.height = 120; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 240, 120); x.fillStyle = '#000'; x.font = 'bold 84px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('73', 120, 64);
    const out = await app.complete([{ role: 'user', content: [{ type: 'text', text: 'Bu görselde yazan sayıyı yalnızca rakamlarla yaz.' }, { type: 'image_url', image_url: { url: c.toDataURL('image/png') } }] }], { maxTokens: 16, temperature: 0 });
    const key = `openai:${app.CFG.api.model || 'API modeli'}`; const v = lsGet(VERK, {});
    if (/\b73\b/.test(String(out))) { v[key] = { ...(v[key] || {}), image: Date.now() }; lsSet(VERK, v); toast('Görüntü girişi doğrulandı: görseller bu modele gönderilecek.'); }
    else { if (v[key]) { delete v[key].image; lsSet(VERK, v); } toast(`Model görseli okuyamadı (“${String(out).slice(0, 40)}”); görüntü girişi doğrulanmadı.`); }
  } catch (e) { toast('Görüntü girişi desteklenmiyor ya da hata: ' + (e.message || e)); }
  load();
}

/* ---------- arayüz ---------- */
const CATS = [['all', 'Tümü'], ['featured', 'Öne çıkan'], ['godmode', '⚡ GodMode'], ['chat', 'Sohbet'], ['gemma', 'Gemma'], ['live', 'Canlı'], ['image', 'Görsel'], ['video', 'Video'], ['audio', 'Ses'], ['music', 'Müzik'], ['agents', 'Görevler']];
/* Taraf: ajan = yerel (tarayıcıdaki GGUF, yerel sunucu, Ollama / LM Studio); yapay zekâ = çevrimiçi API. Kategoriyle birlikte süzer. */
const SIDES = [['', 'Hepsi', 'Ajan ve yapay zekâ'], ['local', 'Ajan', 'Yerel: GGUF (tarayıcı), yerel sunucu, Ollama / LM Studio — görsel, yazı ya da ses'], ['ai', 'Yapay zekâ', 'Çevrimiçi: Gemini, OpenAI, OpenRouter, Groq…']];
function card(it) {
  const f = favs().has(it.key);
  const bm = lsGet(BENCH, {}); const app = A(); const curKey = app ? `${app.engine.kind}:${app.engine.label}` : '';
  const isCur = (it.badges || []).includes('Kullanılıyor');
  const b = isCur ? bm[curKey] : null;
  return el('article', { className: 'msCard' + (isCur ? ' on' : '') },
    el('div', { className: 'msTop' },
      el('span', { className: 'msIc', html: it.icon || IC.spark }),
      el('div', { className: 'msName' },
        el('div', { className: 'msT' }, el('b', { text: it.name }), ...(it.badges || []).map((x) => el('span', { className: 'msB' + (x === 'Ajan' ? ' sdL' : x === 'Yapay zekâ' ? ' sdA' : /Kullanılıyor|Çalışıyor|Yüklü$|Önerilen|✓|uygun|Bağlı$|Son model/.test(x) ? ' ok' : /Doğrulanmadı|yok|Bağlantı|ağır|çalışmaz/.test(x) ? ' warn' : ''), text: x }))),
        el('code', { text: it.id })),
      el('div', { className: 'msActs' },
        el('button', { type: 'button', className: 'msA' + (f ? ' on' : ''), title: f ? 'Yıldızı kaldır' : 'Yıldızla', 'aria-label': 'Yıldızla', 'aria-pressed': String(f), html: IC.star, onclick: () => { toggleFav(it.key); render(); } }),
        el('button', { type: 'button', className: 'msA', title: 'Kimliği kopyala', 'aria-label': 'Kimliği kopyala', html: IC.copy, onclick: async () => { try { await navigator.clipboard.writeText(it.id); toast('Kopyalandı: ' + it.id); } catch { toast(it.id); } } }),
        it.link ? el('a', { className: 'msA', href: it.link, target: '_blank', rel: 'noopener noreferrer', title: 'Model sayfası', 'aria-label': 'Model sayfası', html: IC.open }) : null)),
    it.desc ? el('p', { className: 'msL' }, el('span', { html: IC.info }), el('span', { text: it.desc })) : null,
    it.size || it.ctx ? el('p', { className: 'msL' }, el('span', { html: IC.size }), el('span', { text: [it.size, it.ctx].filter(Boolean).join(' · ') })) : null,
    it.price ? el('p', { className: 'msL' }, el('span', { html: IC.price }), el('span', { text: it.price })) : null,
    it.date ? el('p', { className: 'msL' }, el('span', { html: IC.date }), el('span', { text: 'Çıkış: ' + it.date })) : null,
    b ? el('p', { className: 'msL' }, el('span', { html: IC.speed }), el('span', { text: `≈ ${b.tps.toFixed(1)} token/sn · ${b.tok} token ${b.sec.toFixed(1)} sn (bu cihazda ölçüldü)` })) : null,
    it.act || isCur ? el('div', { className: 'msRow' },
      it.act && !isCur ? el('button', { type: 'button', className: 'btn primary sm', text: it.act.label, onclick: async (e) => { e.currentTarget.disabled = true; try { await it.act.run(); } catch (er) { toast(er.message || String(er)); } render(); } }) : null,
      isCur ? el('button', { type: 'button', className: 'btn sm', text: 'Hızı ölç', onclick: (e) => bench(e.currentTarget) }) : null,
      isCur && A()?.engine.kind === 'openai' ? el('button', { type: 'button', className: 'btn sm', text: 'Görüntü girişini test et', onclick: (e) => visionTest(e.currentTarget) }) : null) : null);
}
/* cihaza uygun olan önde, ağır olan sonda; API listesi araya karışmasın diye yollar ve tarayıcı modelleri ondan önce */
const rank = (it) => (it.fit === true ? 2 : it.fit === false ? -1 : 0) + ((it.badges || []).includes('Önerilen') ? 1 : 0) + (String(it.key).startsWith('api:') ? -0.5 : 0);
function filtered() {
  const q = S.q.value.trim().toLocaleLowerCase('tr'); const f = favs();
  return S.items.filter((it) => {
    if (S.cat === 'featured' && !(it.featured || f.has(it.key) || (it.badges || []).includes('Kullanılıyor'))) return false;
    if (S.cat === 'fav' && !f.has(it.key)) return false;
    if (S.cat === 'gemma' && !/gemma/i.test(it.name + it.id)) return false;
    if (S.side && it.side !== S.side) return false;
    if (!['all', 'featured', 'fav', 'gemma'].includes(S.cat) && !(it.cat || []).includes(S.cat)) return false;
    return !q || `${it.name} ${it.id} ${it.desc}`.toLocaleLowerCase('tr').includes(q);
  }).sort((a, b) => (f.has(b.key) - f.has(a.key)) || ((b.badges || []).includes('Kullanılıyor') - (a.badges || []).includes('Kullanılıyor'))
    || (rank(b) - rank(a)));
}
function render() {
  if (!S.d) return;
  const f = favs();
  S.chips.replaceChildren(
    el('button', { type: 'button', className: 'msChip msCount' + (S.cat === 'fav' ? ' on' : ''), title: 'Yıldızlılar', onclick: () => { S.cat = 'fav'; render(); } }, el('span', { text: String(f.size) })),
    ...CATS.map(([id, label]) => el('button', { type: 'button', className: 'msChip' + (S.cat === id ? ' on' : ''), 'aria-pressed': String(S.cat === id), text: label, onclick: () => { S.cat = id; render(); } })));
  const rows = filtered();
  const qVal = S.q.value.trim().toLocaleLowerCase('tr');
  const gmCard = (['godmode', 'featured', 'chat', 'all'].includes(S.cat) && (!S.side || S.side === 'ai')
    && (!qVal || /god|çoklu|multi|paralel/.test(qVal)))
    ? window.defterGodmode?.renderModelSelectorCard?.({ onRefresh: render, closeDialog: close })
    : null;
  const what = S.side ? SIDE_NAME[S.side].toLocaleLowerCase('tr') : 'model';
  S.head.replaceChildren(el('b', { text: S.task ? `${S.task} için ${what} seç` : 'Model seçimi' }), el('small', { text: `${devLine()} — ${DEV.phone ? 'telefonuna' : 'bilgisayarına'} uygun olanlar önde.` }),
    el('div', { className: 'msSide', role: 'group', 'aria-label': 'Kim yapsın' }, ...SIDES.map(([id, label, tip]) => el('button', { type: 'button', className: 'msSideB' + (S.side === id ? ' on' : ''), 'aria-pressed': String(S.side === id), title: tip, text: label, onclick: () => { S.side = id; render(); } }))));
  S.list.replaceChildren(...(S.loading ? [el('p', { className: 'msEmpty', text: 'Modeller yükleniyor…' })] : []),
    gmCard,
    ...rows.map(card),
    ...(!S.loading && !rows.length && !gmCard ? [el('p', { className: 'msEmpty', text: S.cat === 'fav' ? 'Henüz yıldızlı model yok.' : S.side ? `Bu kategoride ${SIDE_NAME[S.side].toLocaleLowerCase('tr')} yok.` : 'Bu kategoride model yok.' })] : []),
    el('div', { className: 'msFoot' },
      el('button', { type: 'button', className: 'btn sm', text: 'Kendi GGUF dosyamı içe aktar', onclick: () => { close(); A().openModel?.(); setTimeout(() => { const d = document.querySelector('#modelDlg details'); if (d) d.open = true; document.getElementById('ggufFile')?.focus(); }, 80); } }),
      el('button', { type: 'button', className: 'btn sm', text: 'API sağlayıcısı ekle', onclick: () => { close(); if (!A().pickProvider?.()) toast('Bir not defteri aç, sohbete “sağlayıcı seç” yaz.'); } })));
}
async function load() {
  S.loading = true; render();
  const parts = await Promise.all([routeItems(), browserItems(), serverItems(), apiItems(), mediaItems(), agentItems(), liveItems()].map((p) => Promise.resolve(p).catch(() => [])));
  S.items = parts.flat(); S.loading = false; render();
}
function build() {
  if (S.d) return;
  const d = el('dialog', { className: 'fs set msDlg', id: 'modelsDlg', 'data-title': '#Model seçimi', 'aria-label': 'Model seçimi' });
  S.q = el('input', { type: 'search', className: 'msQ', placeholder: 'Model ya da ajan ara', 'aria-label': 'Model ya da ajan ara' });
  S.q.oninput = () => render();
  S.chips = el('div', { className: 'msChips', role: 'toolbar', 'aria-label': 'Kategoriler' });
  /* Kategoriler tek satır: fareyle tutup yana sürükleyerek, tekerlekle ya da dokunarak kaydırılır; sürükleme tıklama sayılmaz */
  { let x0 = 0, s0 = 0, id = null, moved = false;
    S.chips.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button) return; id = e.pointerId; x0 = e.clientX; s0 = S.chips.scrollLeft; moved = false; });
    S.chips.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const dx = e.clientX - x0; if (!moved && Math.abs(dx) > 4) { moved = true; S.chips.setPointerCapture(id); S.chips.classList.add('drag'); } if (moved) S.chips.scrollLeft = s0 - dx; });
    const end = (e) => { if (e.pointerId !== id) return; id = null; S.chips.classList.remove('drag'); };
    S.chips.addEventListener('pointerup', end); S.chips.addEventListener('pointercancel', end);
    S.chips.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    S.chips.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && S.chips.scrollWidth > S.chips.clientWidth) { S.chips.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false }); }
  S.list = el('div', { className: 'msList' });
  S.head = el('div', { className: 'msH msTask' });
  const body = el('div', { className: 'dlg msBody' }, S.head, el('div', { className: 'msSearch', role: 'search' }, el('span', { className: 'msSi', html: IC.search }), S.q), S.chips, S.list);
  const bar = el('div', { className: 'fsBar' }, el('b', { text: '#Model seçimi' }), el('button', { type: 'button', title: 'Kapat (Esc)', 'aria-label': 'Kapat (Esc)', html: sv('<path d="M18 6 6 18M6 6l12 12"/>'), onclick: () => close() }));
  d.append(body, bar); document.body.append(d);
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  S.d = d;
}
function close() { if (S.d?.open) S.d.close(); }
/** Model seçimi; cat verilirse o işin kategorisinde, task verilirse başlıkta "X için model seç" yazar;
    side ('local' ajan / 'ai' yapay zekâ) verilirse yalnız o taraf gösterilir (üstteki düğmelerle değişir). */
export function open(cat, { task = '', side = '' } = {}) { build(); S.cat = cat || 'featured'; S.task = task; S.side = side || ''; if (!S.d.open) S.d.showModal(); S.q.value = ''; load(); setTimeout(() => { if (!DEV.phone) S.q.focus(); }, 60); }
window.defterModels = { open, close, reload: load, device: () => ({ ...DEV }), fits };
/* Sohbet kutusundaki "Model" düğmesi bu ekranı açar (alttaki "API sağlayıcısı ekle" sohbette sağlayıcı kartını açar).
   settings.js düğmeye sonradan kendi işleyicisini bağladığı için tıklama belge düzeyinde, yakalama aşamasında alınır. */
document.addEventListener('click', (e) => { if (e.target?.closest?.('#tuneBtn')) { e.preventDefault(); e.stopPropagation(); open(); } }, true);
