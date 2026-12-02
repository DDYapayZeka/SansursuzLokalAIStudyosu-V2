/* Bulut sağlayıcı ayrıntıları — tarayıcı tarafı (sunucudaki karşılığı scripts/server/serve.cjs).
   Ana depo (DDYapayZeka/SansursuzLokalAIStudyosu-V2) v2.0.3 notuna ve Google'ın model sayfalarına göre:
   Gemini 2.5 Flash/Pro yeni API anahtarlarına kapalı, yeni projelerde HTTP 404 döner. Bir Gemini modeli 404
   verirse istek bir kez yedek modelle yinelenir; kullanıcıya hangi modelle devam edildiği söylenir. */
import { isLocalBase } from './roles.js';

export const GEMINI_CHAT_FALLBACK = 'gemini-3.8-flash';
export const GEMINI_DEFAULT_CHAT = 'gemini-3.5-flash-lite';
export const GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image';

export const isGeminiBase = (b) => /generativelanguage\.googleapis\.com/i.test(String(b || ''));
export const isOpenRouterBase = (b) => /openrouter\.ai/i.test(String(b || ''));
/* Kim yapıyor: yerel model (tarayıcıdaki GGUF, yerel sunucu, Ollama / LM Studio, aynı ağdaki bilgisayar) "ajan";
   çevrimiçi API (Gemini, OpenAI, OpenRouter, Groq…) "yapay zekâ". Görsel, yazı ya da ses fark etmez. */
export { isLocalBase }; /* tek tanım roles.js'te */
/** Motorun tarafı: 'local' (ajan) ya da 'ai' (yapay zekâ); model yoksa ya da demo kipindeyse ''. */
export const engineSide = (kind, base) => (kind === 'wllama' || kind === 'server' ? 'local' : kind === 'openai' && base ? (isLocalBase(base) ? 'local' : 'ai') : '');
export const SIDE_NAME = { local: 'Ajan', ai: 'Yapay zekâ' };

/** Sağlayıcı hata gövdesinden okunur mesaj. Google'ın OpenAI uyumlu ucu hatayı diziye sarar: [{"error":{…}}]. */
export function cloudErrorMessage(text, status) {
  const fallback = `HTTP ${status}`;
  if (!text) return fallback;
  try {
    let j = JSON.parse(text);
    if (Array.isArray(j)) j = j[0];
    const e = j?.error;
    const m = (typeof e === 'string' ? e : e?.message) || j?.message || j?.detail;
    return m ? String(m).slice(0, 400) : fallback;
  } catch {
    return `${fallback}: ${String(text).replace(/\s+/g, ' ').slice(0, 240)}`;
  }
}

/** Gemini tabanında 404 alan model için bir kez yedek modelle dener. call(model) bir fetch Response döndürmeli.
    Dönen { res, model, fellBack }: fellBack doğruysa istek yedek modelle yapılmıştır. */
export async function geminiFallback(base, model, call, fallback = GEMINI_CHAT_FALLBACK) {
  const res = await call(model);
  if (res.status !== 404 || !isGeminiBase(base) || !model || model === fallback) return { res, model, fellBack: false };
  try { await res.body?.cancel?.(); } catch {}
  return { res: await call(fallback), model: fallback, fellBack: true };
}

/* API sağlayıcıları: OpenAI uyumlu adres, önerilen model ve (varsa) görsel / ses / yazıya dök modelleri.
   Model adları öneridir; Ayarlar'daki "Modelleri getir" sağlayıcının güncel listesini gösterir. Ayarlar ve sohbet komutları aynı listeyi kullanır. */
export const PROVIDER_PRESETS = [
  { id: 'gemini', name: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite', key: 'aistudio.google.com/apikey', media: {} },
  { id: 'openai', name: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini', key: 'platform.openai.com/api-keys', media: { image: 'gpt-image-1', tts: 'tts-1', voice: 'nova', voice2: 'onyx', stt: 'whisper-1' } },
  { id: 'openrouter', name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'google/gemma-3-4b-it:free', key: 'openrouter.ai/keys', media: {} },
  { id: 'groq', name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'llama-3.1-8b-instant', key: 'console.groq.com/keys', media: { stt: 'whisper-large-v3-turbo' } },
  { id: 'ollama', name: 'Ollama (çevrimdışı)', base: 'http://localhost:11434/v1', model: 'gemma3:1b', key: '', media: {} },
  { id: 'lmstudio', name: 'LM Studio (çevrimdışı)', base: 'http://localhost:1234/v1', model: '', key: '', media: {} },
  { id: 'other', name: 'Diğer', base: '', model: '', key: '', media: {} },
];
