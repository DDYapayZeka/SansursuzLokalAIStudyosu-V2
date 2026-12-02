/* Bulut sağlayıcı ayrıntıları — tarayıcı tarafı (sunucudaki karşılığı scripts/server/serve.cjs).
   Ana depo (DDYapayZeka/SansursuzLokalAIStudyosu-V2) v2.0.3 notuna ve Google'ın model sayfalarına göre:
   Gemini 2.5 Flash/Pro yeni API anahtarlarına kapalı, yeni projelerde HTTP 404 döner. Bir Gemini modeli 404
   verirse istek bir kez yedek modelle yinelenir; kullanıcıya hangi modelle devam edildiği söylenir. */
export const GEMINI_CHAT_FALLBACK = 'gemini-3.8-flash';
export const GEMINI_DEFAULT_CHAT = 'gemini-3.5-flash-lite';
export const GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image';

export const isGeminiBase = (b) => /generativelanguage\.googleapis\.com/i.test(String(b || ''));
export const isOpenRouterBase = (b) => /openrouter\.ai/i.test(String(b || ''));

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
