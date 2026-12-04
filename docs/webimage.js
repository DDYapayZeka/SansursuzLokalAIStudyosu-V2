/* Tarayıcıda görsel üretimi (WebGPU): yerel sunucu, Ollama ya da API anahtarı gerekmez.
   Model: DeepSeek Janus-Pro-1B, ONNX sürümü (onnx-community/Janus-Pro-1B-ONNX), transformers.js 3.8.1 ile; çıktı 384×384.
   Lisans: kitaplık Apache-2.0; Janus kodu MIT; model ağırlıkları DeepSeek Model License (ticari kullanıma izin verir, kullanım kısıtları var).
   İlk kullanımda model bir kez indirilir (1 GB'tan büyük) ve tarayıcı önbelleğinde kalır; sonraki görseller internetsiz de üretilir.
   Kitaplık jsDelivr'dan, model Hugging Face'ten iner; görsel ve istem cihazdan çıkmaz.
   NOT: Bu yol geliştirme ortamında gerçek GPU ve model indirmesi olmadan yazıldı; gerçek cihazda doğrulanmadı. */

export const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
export const WEBIMG_MODEL = 'onnx-community/Janus-Pro-1B-ONNX';
export const WEBIMG = { model: WEBIMG_MODEL, label: 'Janus-Pro 1B (tarayıcıda, WebGPU)', size: 384, note: 'İlk kullanımda 1 GB’tan büyük model bir kez indirilir.' };
const OK_KEY = 'class-webimg-ok';

export const webImageSupported = () => typeof navigator !== 'undefined' && !!navigator.gpu;
/** navigator.gpu bazı cihazlarda var ama ekran kartı vermez (Linux Chrome, bazı Android'ler): indirme onayından önce sorulur. */
let adapterOk = null;
export function webImageReady() {
  if (!webImageSupported()) return Promise.resolve(false);
  adapterOk ??= Promise.resolve().then(() => navigator.gpu.requestAdapter()).then((a) => !!a, () => false);
  return adapterOk;
}
export const webImageAccepted = () => { try { return localStorage.getItem(OK_KEY) === '1'; } catch { return false; } };
export const acceptWebImage = (v = true) => { try { v ? localStorage.setItem(OK_KEY, '1') : localStorage.removeItem(OK_KEY); } catch { /* yok say */ } };

const mb = (n) => `${Math.round(n / (1 << 20))} MB`;
/** İndirme ilerlemesi: dosya başına {loaded,total} toplanır (saf; sınanır). */
export function progressTracker(set) {
  const files = new Map();
  return (p) => {
    if (!p || p.status !== 'progress' || !p.total) return;
    files.set(p.file, [p.loaded || 0, p.total]);
    let a = 0, b = 0; for (const [l, t] of files.values()) { a += l; b += t; }
    set(`Görsel modeli indiriliyor (yalnız ilk seferde)… ${mb(a)} / ${mb(b)}`, b ? (a / b) * 100 : undefined);
  };
}
/** WebGPU'da yarım duyarlık (fp16) varsa küçük ve hızlı dtype seti; yoksa fp32 (daha büyük). */
export function janusOptions(fp16, progress_callback) {
  return {
    dtype: fp16
      ? { prepare_inputs_embeds: 'q4', language_model: 'q4f16', lm_head: 'fp16', gen_head: 'fp16', gen_img_embeds: 'fp16', image_decode: 'fp32' }
      : { prepare_inputs_embeds: 'fp32', language_model: 'q4', lm_head: 'fp32', gen_head: 'fp32', gen_img_embeds: 'fp32', image_decode: 'fp32' },
    device: { prepare_inputs_embeds: 'wasm', language_model: 'webgpu', lm_head: 'webgpu', gen_head: 'webgpu', gen_img_embeds: 'webgpu', image_decode: 'webgpu' },
    progress_callback,
  };
}

let loading = null;
async function load(set, importer) {
  if (!loading) {
    loading = (async () => {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) throw new Error('WebGPU açık ama ekran kartına ulaşılamadı (sürücü ya da tarayıcı ayarı). Chrome/Edge’i güncelleyip yeniden dene.');
      const fp16 = !!adapter.features?.has?.('shader-f16');
      set('Görsel kitaplığı yükleniyor…');
      const tf = await (importer ? importer() : import(/* @vite-ignore */ TF_URL));
      if (!tf?.MultiModalityCausalLM || !tf?.AutoProcessor) throw new Error('Görsel kitaplığı beklenen biçimde yüklenmedi (transformers.js).');
      const progress = progressTracker(set);
      const processor = await tf.AutoProcessor.from_pretrained(WEBIMG_MODEL, { progress_callback: progress });
      const model = await tf.MultiModalityCausalLM.from_pretrained(WEBIMG_MODEL, janusOptions(fp16, progress));
      return { tf, processor, model };
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

const toDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

/** İstemden görsel üretir; data: URL (PNG) döner. set(metin, yüzde) ilerlemeyi gösterir. */
export async function webImage(prompt, set = () => {}, signal, { importer } = {}) {
  if (!webImageSupported()) throw new Error('Bu tarayıcıda WebGPU yok, bu yüzden görsel tarayıcıda üretilemiyor. Güncel Chrome ya da Edge gerekir (telefonda Android Chrome 121+).');
  const abort = () => { if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError'); };
  abort();
  const { processor, model } = await load(set, importer);
  abort();
  set('Tarayıcıda görsel üretiliyor…', 0);
  const inputs = await processor([{ role: '<|User|>', content: String(prompt || '').slice(0, 600) }], { chat_template: 'text_to_image' });
  const total = processor.num_image_tokens || 576;
  let n = 0;
  /* her üretilen görüntü parçasında ilerleme; iptal edilirse üretim durur */
  const streamer = { put() { n++; abort(); if (n % 8 === 0 || n >= total) set(`Tarayıcıda görsel üretiliyor… ${Math.min(n, total)}/${total}`, Math.min(100, (n / total) * 100)); }, end() {} };
  const out = await model.generate_images({ ...inputs, min_new_tokens: total, max_new_tokens: total, do_sample: true, streamer });
  const img = Array.isArray(out) ? out[0] : out;
  if (!img?.toBlob) throw new Error('Model görsel döndürmedi.');
  return toDataUrl(await img.toBlob());
}
