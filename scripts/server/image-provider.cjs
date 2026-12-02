'use strict';
/* /api/images/generate için istem doğrulama ve isteğe bağlı bulut görsel sağlayıcısı.
   Yerel Stable Diffusion (sd.cpp) ya da OpenVINO modeli yoksa, ortam değişkenleriyle yapılandırılmış
   OpenAI uyumlu bir /images/generations uç noktası kullanılır. Anahtar yalnız sunucuda durur; tarayıcıya,
   yanıtlara ve loglara yazılmaz. Sağlayıcının ham hata metni kullanıcıya gösterilmez (yalnız sunucu loguna,
   anahtar maskelenerek ve kısaltılarak yazılır). */

class ImageError extends Error {
  constructor(status, message, extra = {}) { super(message); this.name = 'ImageError'; this.status = status; Object.assign(this, extra); }
}

const MAX_PROMPT = 1000;
const clamp64 = (v, d) => Math.max(256, Math.min(1536, Math.round((Number(v) || d) / 64) * 64));

/** Tarayıcıdan gelen gövdeyi doğrular ve normalleştirir. Geçersizse 400'lük ImageError atar. */
function validateImageRequest(body = {}) {
  const raw = String(body.prompt ?? '');
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(raw)) throw new ImageError(400, 'Görsel isteminde geçersiz karakter var.');
  const prompt = raw.replace(/\s+/g, ' ').trim();
  if (!prompt) throw new ImageError(400, 'Görsel istemi boş. Ne çizileceğini yaz (ör. “dağ resmi çiz”).');
  if (prompt.length > MAX_PROMPT) throw new ImageError(400, `Görsel istemi en fazla ${MAX_PROMPT} karakter olabilir.`);
  const negativePrompt = String(body.negative_prompt ?? body.negativePrompt ?? body.neg ?? '').replace(/\s+/g, ' ').trim();
  if (negativePrompt.length > MAX_PROMPT) throw new ImageError(400, `Olumsuz istem en fazla ${MAX_PROMPT} karakter olabilir.`);
  return { prompt, negativePrompt, width: clamp64(body.width, 512), height: clamp64(body.height, 512) };
}

/** Ortam değişkenlerinden bulut sağlayıcı yapılandırması. Eksikse { config: null, reason } döner. */
function cloudConfigFromEnv(env = process.env) {
  const key = String(env.CLASS_IMAGE_API_KEY || '').trim();
  const model = String(env.CLASS_IMAGE_MODEL || '').trim();
  const base = String(env.CLASS_IMAGE_API_BASE || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  if (!key) return { config: null, reason: 'Bulut görsel sağlayıcısı yapılandırılmamış (CLASS_IMAGE_API_KEY ve CLASS_IMAGE_MODEL ayarlı değil).' };
  if (!model) return { config: null, reason: 'CLASS_IMAGE_API_KEY ayarlı ama CLASS_IMAGE_MODEL eksik (ör. gpt-image-1 ya da dall-e-3).' };
  if (!/^https?:\/\//i.test(base)) throw new ImageError(500, 'CLASS_IMAGE_API_BASE http(s) ile başlamalı.');
  const timeoutMs = Math.max(5000, Math.min(600000, Number(env.CLASS_IMAGE_TIMEOUT_MS) || 120000));
  return { config: { base, key, model, size: String(env.CLASS_IMAGE_SIZE || '1024x1024').trim(), timeoutMs }, reason: '' };
}

const redact = (s, key) => String(s || '').split(key || '\u0000').join('***').replace(/sk-[A-Za-z0-9_-]{6,}/g, 'sk-***').slice(0, 300);
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** OpenAI uyumlu /images/generations çağrısı; { image: dataURL, images: [b64], backend: 'cloud' } döner. */
async function generateCloudImage(cfg, { prompt }, { fetchImpl = globalThis.fetch, log = (m) => console.warn(m), sleep = defaultSleep, signal } = {}) {
  const url = `${cfg.base}/images/generations`;
  const body = { model: cfg.model, prompt, n: 1, size: cfg.size };
  if (/^dall-e/i.test(cfg.model)) body.response_format = 'b64_json';
  const call = async (target, init) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), cfg.timeoutMs);
    const onAbort = () => ctl.abort(); signal?.addEventListener?.('abort', onAbort, { once: true });
    try { return await fetchImpl(target, { ...init, signal: ctl.signal }); }
    catch (e) {
      if (signal?.aborted) throw new ImageError(499, 'Görsel üretimi iptal edildi.');
      if (e?.name === 'AbortError') throw new ImageError(504, `Görsel sağlayıcısı ${Math.round(cfg.timeoutMs / 1000)} sn içinde yanıt vermedi (zaman aşımı).`);
      log(`[görsel] sağlayıcıya ulaşılamadı: ${redact(e?.message, cfg.key)}`);
      throw new ImageError(502, 'Görsel sağlayıcısına ulaşılamadı (ağ hatası).');
    } finally { clearTimeout(t); signal?.removeEventListener?.('abort', onAbort); }
  };
  for (let attempt = 0; ; attempt++) {
    const r = await call(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key}` }, body: JSON.stringify(body) });
    if (r.status === 429) {
      const ra = Number(r.headers?.get?.('retry-after'));
      const wait = Number.isFinite(ra) && ra >= 0 ? ra : 30;
      if (attempt === 0 && wait <= 10) { await sleep(wait * 1000); continue; }
      log(`[görsel] sağlayıcı hız sınırı (429), Retry-After=${wait}`);
      throw new ImageError(429, `Görsel sağlayıcısı hız sınırına ulaştı; yaklaşık ${wait} sn sonra yeniden dene.`, { retryAfter: wait });
    }
    if (!r.ok) {
      let detail = ''; try { detail = await r.text(); } catch {}
      log(`[görsel] sağlayıcı HTTP ${r.status}: ${redact(detail, cfg.key)}`);
      if (r.status === 401 || r.status === 403) throw new ImageError(502, 'Görsel sağlayıcısı anahtarı reddetti; sunucudaki CLASS_IMAGE_API_KEY değerini ve yetkisini denetle.');
      if (r.status === 400 || r.status === 422) throw new ImageError(422, 'Görsel sağlayıcısı istemi reddetti (içerik politikası ya da geçersiz parametre, ör. CLASS_IMAGE_SIZE). İstemi değiştirip yeniden dene.');
      if (r.status === 404) throw new ImageError(502, 'Görsel sağlayıcısında model ya da uç bulunamadı; CLASS_IMAGE_MODEL ve CLASS_IMAGE_API_BASE değerlerini denetle.');
      throw new ImageError(502, `Görsel sağlayıcısı hatası (HTTP ${r.status}). Biraz sonra yeniden dene.`);
    }
    let j; try { j = await r.json(); } catch { throw new ImageError(502, 'Görsel sağlayıcısı geçersiz yanıt verdi.'); }
    const item = j?.data?.[0] || {};
    if (item.b64_json) return { image: `data:image/png;base64,${item.b64_json}`, images: [item.b64_json], backend: 'cloud', model: cfg.model };
    if (item.url && /^https?:\/\//i.test(item.url)) {
      const ir = await call(item.url, { method: 'GET' });
      if (!ir.ok) throw new ImageError(502, 'Üretilen görsel indirilemedi.');
      const mime = String(ir.headers?.get?.('content-type') || 'image/png').split(';')[0];
      const b64 = Buffer.from(await ir.arrayBuffer()).toString('base64');
      return { image: `data:${/^image\//.test(mime) ? mime : 'image/png'};base64,${b64}`, images: [b64], backend: 'cloud', model: cfg.model };
    }
    throw new ImageError(502, 'Görsel sağlayıcısı görsel döndürmedi.');
  }
}

/** Aynı anda tek görsel üretimi: tekrarlanan tıklamalar yerel GPU'yu ya da sağlayıcı kotasını boğmasın. */
function createImageGate() {
  let busy = false;
  return {
    get busy() { return busy; },
    async run(fn) {
      if (busy) throw new ImageError(429, 'Zaten bir görsel üretiliyor; bitince yeniden dene.');
      busy = true;
      try { return await fn(); } finally { busy = false; }
    },
  };
}

/* Arayüzdeki "Hibrit API & Bulut" ayarlarında (app/config/api-providers.json) kayıtlı anahtarlardan görsel modeli seçer.
   Dönen ad /api/cloud-image'ın beklediği "sağlayıcı:model" biçimindedir. Anahtar yoksa null. */
const PROVIDER_IMAGE_DEFAULTS = [['gemini', 'gemini:gemini-2.5-flash-image'], ['openai', 'openai:gpt-image-1'], ['openrouter', 'openrouter:google/gemini-2.5-flash-image'], ['minimax', 'minimax:image-01']];
function pickProviderImageModel(cfg) {
  const keys = (cfg && cfg.keys) || {};
  const has = (p) => typeof keys[p] === 'string' && keys[p].trim().length > 0;
  const pref = String((cfg && cfg.imageModel) || '').replace(/^cloud:/, '');
  if (pref && has(pref.split(/[:/]/)[0].toLowerCase())) return pref;
  for (const [p, model] of PROVIDER_IMAGE_DEFAULTS) if (has(p)) return model;
  return null;
}

module.exports = { ImageError, validateImageRequest, cloudConfigFromEnv, generateCloudImage, createImageGate, pickProviderImageModel, MAX_PROMPT };
