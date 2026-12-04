/* Sohbetten ayar yönetimi ve ajan onayı için saf (DOM'suz) çözümleyiciler. Node'da test edilir.
   Güvenlik: sohbet kutusuna yapıştırılan API anahtarı findSecret ile yakalanır; anahtar modele gönderilmez,
   sohbet geçmişine yazılmaz, yalnız güvenli karttaki parola alanına taşınır. */

export const PROVIDER_IDS = ['gemini', 'openai', 'openrouter', 'groq', 'ollama', 'lmstudio', 'hf'];
export const PROVIDER_NAMES = { gemini: 'Gemini', openai: 'OpenAI', openrouter: 'OpenRouter', groq: 'Groq', ollama: 'Ollama', lmstudio: 'LM Studio', hf: 'Hugging Face' };
const PROVIDER_RX = [
  ['openrouter', /open\s*router/i],
  ['gemini', /gemini|google(?:\s*ai)?(?:\s*studio)?/i],
  ['openai', /open\s*ai|chat\s*gpt|\bgpt\b/i],
  ['groq', /\bgroq/i],
  ['ollama', /\bollama/i],
  ['lmstudio', /lm\s*studio/i],
  ['hf', /hugging\s*face|\bhf\b/i],
];
/** Metinde geçen sağlayıcı (ilk eşleşen); yoksa ''. */
export function findProvider(t) {
  for (const [id, rx] of PROVIDER_RX) if (rx.test(String(t || ''))) return id;
  return '';
}

/* Bilinen anahtar biçimleri. Sıra önemli: sk-or- ve sk-ant- genel sk- kalıbından önce. */
const SECRET_RX = [
  ['gemini', /\bAIza[0-9A-Za-z_-]{30,}/],
  ['openrouter', /\bsk-or-v1-[0-9A-Za-z]{32,}/],
  ['anthropic', /\bsk-ant-[0-9A-Za-z_-]{20,}/],
  ['openai', /\bsk-(?:proj-|svcacct-)?[0-9A-Za-z_-]{20,}/],
  ['groq', /\bgsk_[0-9A-Za-z]{20,}/],
  ['hf', /\bhf_[0-9A-Za-z]{20,}/],
  ['xai', /\bxai-[0-9A-Za-z]{20,}/],
];
/** Metinde API anahtarına benzeyen dize: { provider, value } ya da null. */
export function findSecret(t) {
  const s = String(t || '');
  for (const [provider, rx] of SECRET_RX) { const m = s.match(rx); if (m) return { provider, value: m[0] }; }
  return null;
}
/** Anahtarı göstermeden iz bırakmak için: yalnız sağlayıcı adı, uzunluk yok, karakter yok. */
export const redactSecrets = (t) => SECRET_RX.reduce((s, [, rx]) => s.replace(new RegExp(rx.source, 'g'), '[gizli anahtar]'), String(t || ''));

const END = '\\s*[.!?]*$';
const MEDIA_RX = [
  ['stt', '(?:yazıya\\s+dök(?:me)?|transkript|ses\\s+tanıma)\\s+model(?:i|ini)?'],
  ['tts', '(?:ses|seslendirme)\\s+model(?:i|ini)?'],
  ['voice2', 'ikinci\\s+ses(?:i)?'],
  ['voice', '(?:birinci\\s+)?ses(?:i)?'],
];
const num = (s) => Number(String(s).replace(',', '.'));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Sohbet cümlesini ayar komutuna çevirir; ayar değilse null.
 * Dönenler: {op:'secret', provider, value} | {op:'key', provider} | {op:'forget', provider} | {op:'provider', provider}
 *  | {op:'model', model} | {op:'imageModel', model} | {op:'show'} | {op:'temperature', value}
 *  | {op:'maxTokens', value} | {op:'persist'} | {op:'media', kind, model} | {op:'base', provider, url}
 *  | {op:'pick'} | {op:'models'}
 */
export function parseSettingCommand(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const secret = findSecret(t);
  if (secret) return { op: 'secret', provider: secret.provider, value: secret.value };
  if (t.length > 120) return null;
  const KEY = '(?:api\\s+)?(?:anahtar(?:ım(?:ı)?|ı(?:nı)?)?|key(?:im(?:i)?|i)?|token(?:ım(?:ı)?|ı(?:nı)?)?)';
  let m = t.match(new RegExp(`^(?:(.{0,40}?)\\s+)?${KEY}\\s+(?:kaydet|ekle|gir(?:eyim)?|ayarla|değiştir|güncelle|yapıştır(?:ayım)?|tanımla)${END}`, 'i'));
  if (m) return { op: 'key', provider: findProvider(m[1] || '') };
  m = t.match(new RegExp(`^(?:(.{0,40}?)\\s+)?${KEY}\\s+(?:sil|kaldır|unut)${END}`, 'i'));
  if (m) return { op: 'forget', provider: findProvider(m[1] || '') };
  m = t.match(new RegExp(`^(?:sağlayıcı(?:yı)?|api(?:['’]?(?:yi|yı))?)\\s*(?:[:=]\\s*|\\s+)(.+?)(?:\\s+(?:yap|olsun|seç))?${END}`, 'i'))
    || t.match(new RegExp(`^(.+?)['’]?(?:y?[ae])?\\s+geç${END}`, 'i'))
    || t.match(new RegExp(`^(.+?)\\s+(?:sağlayıcısını|api['’]?sini)\\s+kullan${END}`, 'i'));
  if (m) { const p = findProvider(m[1]); if (p && p !== 'hf' && m[1].split(/\s+/).length <= 3) return { op: 'provider', provider: p }; }
  m = t.match(new RegExp(`^görsel\\s+model(?:i|ini)?\\s*(?:[:=]\\s*|\\s+)(\\S+)(?:\\s+(?:yap|olsun|seç))?${END}`, 'i'));
  if (m) return /^kapat$/i.test(m[1]) ? { op: 'media', kind: 'image', model: '' } : { op: 'imageModel', model: m[1] };
  /* ses / yazıya dök modelleri ve iki ses (eskiden Ayarlar'daki API kutusundaydı) */
  for (const [kind, rx] of MEDIA_RX) {
    m = t.match(new RegExp(`^${rx}\\s*(?:[:=]\\s*|\\s+)(\\S+)(?:\\s+(?:yap|olsun|seç))?${END}`, 'i'));
    if (!m) continue;
    if (kind.startsWith('voice') && /^(?:aç|kapat|kıs|yükselt|çal|durdur|dinle|artır|azalt)$/i.test(m[1])) return null; /* "sesi kapat" ses ayarı değil */
    return { op: 'media', kind, model: /^kapat$/i.test(m[1]) ? '' : m[1] };
  }
  /* OpenAI uyumlu adres: "ollama adresini http://192.168.1.5:11434/v1 yap", "api adresi: https://…/v1" */
  m = t.match(new RegExp(`^(?:(.{0,30}?)\\s+)?(?:api\\s+|sunucu\\s+)?adres(?:i|ini)?\\s*(?:[:=]\\s*|\\s+)(https?:\\/\\/[^\\s]+?)(?:\\s+(?:yap|olsun|kullan))?${END}`, 'i'));
  if (m) return { op: 'base', provider: findProvider(m[1] || ''), url: m[2].replace(/\/+$/, '') };
  /* sağlayıcı seçme kartı */
  if (new RegExp(`^(?:(?:api\\s+)?sağlayıcı(?:(?:yı|mı)?\\s+(?:seç|değiştir|ayarla|göster))?|(?:api(?:['’]?(?:yi|yı))?|yapay\\s+zekâ(?:yı)?|yapay\\s+zeka(?:yı)?|motoru?)\\s+(?:seç|bağla|değiştir|ayarla)|api\\s+ayarları(?:nı)?(?:\\s+aç)?|api\\s+bağla(?:ntısı)?)${END}`, 'i').test(t)) return { op: 'pick' };
  /* modelleri listele (sağlayıcının /models ucu) */
  if (new RegExp(`^(?:(?:api\\s+)?modelleri(?:mi)?\\s+(?:listele|göster|getir|say)|hangi\\s+modeller\\s+var|model\\s+listesi|bağlantıyı\\s+(?:test\\s+et|dene|sına))${END}`, 'i').test(t)) return { op: 'models' };
  m = t.match(new RegExp(`^(?:sohbet\\s+)?model(?:i|imi)?\\s*(?:[:=]\\s*|\\s+)(\\S+)\\s+(?:yap|olsun|seç)${END}`, 'i'))
    || t.match(new RegExp(`^(?:sohbet\\s+)?model\\s*[:=]\\s*(\\S+)${END}`, 'i'));
  if (m) return { op: 'model', model: m[1] };
  if (new RegExp(`^(?:ayarlar(?:ım)?(?:ı)?(?:\\s+(?:göster|neler|ne))?|ayarlarımı\\s+göster|hangi\\s+(?:model(?:i)?|sağlayıcı(?:yı)?|motoru?)\\s+kullanıyorum|şu\\s+an(?:ki)?\\s+(?:model|motor)\\s+ne|motor\\s+durumu|bağlı\\s+(?:model|motor)\\s+ne)${END}`, 'i').test(t)) return { op: 'show' };
  m = t.match(new RegExp(`^(?:sıcaklı(?:k|ğı)|temperature)\\s*(?:[:=]\\s*|\\s+)(\\d+(?:[.,]\\d+)?)(?:\\s+(?:yap|olsun))?${END}`, 'i'));
  if (m) return { op: 'temperature', value: clamp(num(m[1]), 0, 2) };
  m = t.match(new RegExp(`^(?:yanıt\\s+uzunluğu(?:nu)?|cevap\\s+uzunluğu(?:nu)?|max(?:imum)?\\s*token|en\\s+fazla\\s+token)\\s*(?:[:=]\\s*|\\s+)(\\d{2,5})(?:\\s+(?:token|yap|olsun))*${END}`, 'i'));
  if (m) return { op: 'maxTokens', value: clamp(Math.round(num(m[1])), 64, 8192) };
  if (new RegExp(`^(?:kalıcı\\s+depolama(?:yı)?\\s+(?:aç|iste|etkinleştir|ver)|verilerimi\\s+kalıcı\\s+(?:yap|sakla))${END}`, 'i').test(t)) return { op: 'persist' };
  return null;
}

/* Onay kartına yazıyla cevap: "tamam", "evet", "çağır" → onay; "hayır", "gerek yok" → sohbet et */
export const YES_RX = /^(?:tamam|tamamdır|evet|olur|ok(?:ey)?|çağır|başlat|devam|yap|onaylıyorum|tabi(?:i)?|elbette)\s*[.!]*$/i;
export const NO_RX = /^(?:hayır|yok|gerek\s+yok|istemiyorum|vazgeç|iptal|sohbet\s+et)\s*[.!]*$/i;
/* İşi kim yapsın: "ajan" = yerel model (tarayıcıdaki GGUF, yerel sunucu, Ollama / LM Studio);
   "yapay zekâ" = çevrimiçi API (Gemini, OpenAI, OpenRouter, Groq…). Kartta yazıyla ya da sesle seçilir. */
export const AGENT_RX = /^(?:ajan(?:a|la|ı)?|yerel(?:de)?|cihazda|çevrimdışı|gguf)(?:\s+(?:yapsın|olsun|yap|ile|kullan|çalışsın))?\s*[.!]*$/i;
export const AI_RX = /^(?:yapay\s*zek[aâ](?:ya|yla|ile)?|yz|ai|online|çevrimiçi|internetten|bulut(?:ta|tan)?)(?:\s+(?:yapsın|olsun|yap|ile|kullan|çalışsın))?\s*[.!]*$/i;
/* Taraf değiştirme: "ajanla değil yapay zekâ ile devam et", "yapay zekâ değil ajanla devam et", "yapay zekâya geç",
   "bundan sonra ajan yapsın". Bekleyen onay kartı varsa o iş, yoksa sonraki işler seçilen tarafa geçer.
   Soru ya da başka cümle (ör. "yapay zekâ ile devam etmek ne demek?") komut sayılmaz. */
const SIDE_AI = String.raw`(?:yapay\s*zek[aâ]|yz|ai|online|çevrimiçi|internet|bulut)`;
const SIDE_LOCAL = String.raw`(?:ajan|yerel|cihaz|çevrimdışı|offline|gguf)`;
const SIDE_SUF = String.raw`(?:\s*(?:ile|yla|yle|la|le|ya|ye|a|e|da|de|ta|te|dan|den|tan|ten|ı|i|ın|in|nın|nin))?`;
const SIDE_VERB = String.raw`\s+(?:devam(?:\s+et(?:sin)?)?|geç|geçelim|geçsin|çalış|çalışsın|kullan|yapsın|olsun|sürdür|ilerle|ilerleyelim)`;
const sideOf = (w) => (new RegExp(`^${SIDE_AI}`, 'i').test(w) ? 'ai' : new RegExp(`^${SIDE_LOCAL}`, 'i').test(w) ? 'local' : '');
export function parseSideSwitch(text) {
  let t = String(text || '').trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ').replace(/[.!]+$/, '').trim();
  t = t.replace(/^(?:tamam|peki|o zaman|lütfen|bundan sonra|artık|şimdi|şu andan itibaren)[, ]+/g, '').replace(/^(?:bundan sonra|artık|şimdi)[, ]+/g, '').replace(/,? ?lütfen$/, '');
  const target = new RegExp(`^(${SIDE_AI}|${SIDE_LOCAL})${SIDE_SUF}${SIDE_VERB}$`, 'i');
  const m = /^(.+?)\s+değil,?\s+(.+)$/i.exec(t);
  if (m) {
    const from = sideOf(m[1].trim()), x = target.exec(m[2].trim()); const to = x ? sideOf(x[1]) : '';
    return to && from !== to && new RegExp(`^(?:${SIDE_AI}|${SIDE_LOCAL})${SIDE_SUF}$`, 'i').test(m[1].trim()) ? to : '';
  }
  const x = target.exec(t); return x ? sideOf(x[1]) : '';
}
/** "Görsel ajanı" → "Görsel" (kartta "Görsel işini kim yapsın?" için) */
export const jobName = (label) => String(label || '').replace(/\s*ajanı?$/i, '').trim() || 'Bu';

/** Ajan adı ve türü: onay kartında "X ajanını çağırayım mı?" için. */
export function agentLabel(name) {
  const n = String(name || '').trim() || 'Ajan';
  const base = /ajan(?:ı)?$/i.test(n) ? n.replace(/ajanı$/i, 'ajanı') : `${n} ajanı`;
  return base.charAt(0).toLocaleUpperCase('tr') + base.slice(1);
}
/** "Görsel ajanı" → "Görsel ajanını" (belirtme hâli). Tanınmayan adlarda adı olduğu gibi bırakır. */
export const accusative = (label) => (/ajanı$/i.test(label) ? label.replace(/ajanı$/i, 'ajanını') : label);
/** Ajan adından iş türü: onay kartında işi kimin (yerel sunucu / API / tarayıcı) yapacağını göstermek için. */
export function agentKind(name) {
  const n = String(name || '');
  if (/görsel soru|görme/i.test(n)) return 'vision';
  if (/görsel|resim|image/i.test(n)) return 'image';
  if (/video/i.test(n)) return 'video';
  if (/müzik/i.test(n)) return 'music';
  if (/seslendir|tts/i.test(n)) return 'tts';
  if (/yazıya|transkript|whisper/i.test(n)) return 'stt';
  if (/web|arama|araştırma/i.test(n)) return 'web';
  if (/dönüştür|torrent|wayback|^kaynak ajan/i.test(n)) return 'convert'; /* model gerektirmez: tarayıcıda çalışır */
  if (/model|sistem/i.test(n)) return 'system';
  return 'text';
}

/* Sohbete şerit düşüren istekler: "komutlar" → komut şeridi, "konular" → önceki sohbetler şeridi (modele gitmez).
   Yalnız kısa, kalıba tam uyan cümleler: "konular hakkında bilgi ver" gibi istekler sohbete gider. */
const SLIDE_RX = [
  ['cmds', /^(?:komutlar(?:ı\s+(?:göster|listele|aç))?|komut\s+listesi|komut\s+şeridi|hangi\s+komutlar\s+var|komutlar\s+neler)$/u],
  ['topics', /^(?:konular(?:ı\s+(?:göster|listele|aç))?|konu\s+listesi|eski\s+(?:sohbetler|konular)(?:ı|i)?(?:\s+(?:göster|listele|aç))?|sohbet\s+geçmişi(?:ni\s+(?:göster|aç))?|geçmiş\s+sohbetler(?:i\s+(?:göster|aç))?)$/u],
];
/** "cmds" | "topics" | null */
export function slideIntent(text) {
  const t = String(text || '').toLocaleLowerCase('tr').replace(/[.!?…]+$/u, '').replace(/\s+/g, ' ').trim().replace(/^(?:lütfen|hadi)\s+/u, '');
  if (!t || t.length > 40) return null;
  for (const [k, rx] of SLIDE_RX) if (rx.test(t)) return k;
  return null;
}
