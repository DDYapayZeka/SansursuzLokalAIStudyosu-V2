import { fileRequest } from './filemake.js';

/* Türkçe niyet çözümleyici (saf, DOM'suz; Node'da test edilir).
   Amaç kararlılık: görsel üret / video üret / fotoğraf düzenle istekleri küçük yerel modelin araç çağırmasına
   bırakılmaz, kurallarla yakalanır. Kibar biçimler de tanınır: "çizer misin", "oluşturabilir misin", "yap lütfen",
   "… resmi lazım". Soru cümleleri ("resim nasıl çizilir?") eşleşmez. */

const ASK = /(?:^|\s)(?:nedir|ne\s+demek|nasıl|neden|niçin|niye|kaç|hangi|kimdir)(?:\s|$|[?.!])/i;
/* emir ya da kibar istek eki: çiz / çizer misin / çizebilir misin / çizsene / çizin / çizermisin */
const POLITE = String.raw`(?:y?[ae]bil[iı]r(?:\s*m[ıiuü]s[ıiuü]n(?:[ıiuü]z)?)?|[ıiuüae]r\s*m[ıiuü]s[ıiuü]n(?:[ıiuü]z)?|[ıiuüae]rm[ıiuü]s[ıiuü]n|sene|s[ae]n[ae]|[ıiuü]n(?:[ıiuü]z)?)?`;
const TAIL = String.raw`(?:\s+(?:lütfen|bana|benim\s+için|hemen|şimdi))*\s*[.!?]*$`;
const verb = (stems) => `(?:${stems.join('|')})${POLITE}`;

const IMG_VERBS = verb(['çiz', 'oluştur', 'üret', 'yap', 'hazırla', 'tasarla', 'göster']);
const IMG_NOUN = String.raw`(?:resim|resmi|görsel|fotoğraf|foto|çizim|illüstrasyon|poster|afiş|logo|duvar\s+kağıdı|kapak\s+görseli)(?:[ıiuü]|y[ıiuü]|s[ıiuü])?(?:n[ıiuü]|y[ıiuü])?`;
const NEED = String.raw`(?:lazım|gerek(?:li)?|istiyorum|isterim|ister\s+misin)`;

const IMG_RX = [
  new RegExp(String.raw`^(?:bana\s+|bir\s+|lütfen\s+)*()${IMG_NOUN}\s+${IMG_VERBS}${TAIL}`, 'i'),
  new RegExp(String.raw`^(.{2,}?)\s+(${IMG_NOUN})\s+${IMG_VERBS}${TAIL}`, 'i'),
  new RegExp(String.raw`^(?:bana\s+|bir\s+|lütfen\s+)*${IMG_NOUN}\s+${IMG_VERBS}\s*[:,-]?\s*(.{2,})$`, 'i'),
  new RegExp(String.raw`^(.{2,}?)\s+(?:${IMG_NOUN}\s+)?çiz${POLITE}${TAIL}`, 'i'),
  new RegExp(String.raw`^(.{2,}?)\s+${IMG_NOUN}\s+${NEED}${TAIL}`, 'i'),
];
const VID_VERBS = verb(['oluştur', 'üret', 'yap', 'çek', 'hazırla', 'canlandır']);
const VID_NOUN = String.raw`(?:video|videosu|videosunu|animasyon|animasyonu|animasyonunu|klip|klibi|klibini)`;
const VID_RX = [
  new RegExp(String.raw`^(.{2,}?)\s+${VID_NOUN}\s+${VID_VERBS}${TAIL}`, 'i'),
  new RegExp(String.raw`^(?:bana\s+|bir\s+|lütfen\s+)*${VID_NOUN}\s+${VID_VERBS}\s*[:,-]?\s*(.{2,})$`, 'i'),
  new RegExp(String.raw`^(.{2,}?)\s+${VID_NOUN}\s+${NEED}${TAIL}`, 'i'),
];

const FILLER = /^(?:lütfen|bana|bir|benim\s+için|şöyle|bu|şu|o|güzel\s+bir)$/i;
const clean = (s) => { const x = String(s || '').replace(/^(?:(?:lütfen|bana|bir|benim\s+için|şöyle)\s+)+/i, '').replace(/\s+(?:bir|şöyle)$/i, '').replace(/[.!?]+$/, '').trim(); return FILLER.test(x) || new RegExp(`^${IMG_NOUN}$`, 'i').test(x) ? '' : x; };
/* logo / poster / afiş gibi türler konunun parçasıdır: "kahve dükkanı için logo" */
const KIND = /^(logo|poster|afiş|duvar\s+kağıdı|kapak\s+görseli)/i;

/** "kedi resmi çizer misin" → { subject: 'kedi' }; görsel isteği değilse null */
export function imageRequest(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 400 || ASK.test(t)) return null;
  if (editRequest(t)) return null;
  for (const rx of IMG_RX) {
    const m = t.match(rx); if (!m) continue;
    let subject = clean(m[1]); const k = String(m[2] || '').match(KIND);
    if (subject && k) subject += ' ' + k[1].toLowerCase();
    return { subject };
  }
  return null;
}
/** "bana denizin videosunu oluşturur musun" → { subject: 'denizin' } */
export function videoRequest(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 400 || ASK.test(t)) return null;
  for (const rx of VID_RX) { const m = t.match(rx); if (m) return { subject: clean(m[1]) }; }
  return null;
}

/* ---------- fotoğraf düzenleme ---------- */
const PHOTO = String.raw`(?:bu\s+|şu\s+|son\s+|o\s+)?(?:fotoğraf|foto|resim|resmi|görsel|görüntü|kare)(?:[ıiuü]|y[ıiuü])?(?:n[ıiuü])?`;
const num = (s) => Number(String(s).replace(',', '.'));
/* Yerel (cihazda, modelsiz) yapılabilen düzenlemeler. Sıra: kullanıcının yazdığı sırayla değil, kararlı sabit sırayla uygulanır. */
const LOCAL = [
  [/(?:siyah\s*(?:-|ve)?\s*beyaz|gri\s*ton|renksiz)/i, () => ({ op: 'gray' })],
  [/sepya|eski\s+(?:fotoğraf|tarz|görünüm)|nostaljik/i, () => ({ op: 'sepia' })],
  [/negatif|renkleri\s+ters/i, () => ({ op: 'invert' })],
  [/(?:daha\s+)?(?:parlak|aydınlık|açık\s+renk)|parlaklığ[ıi]\s+(?:art|yüksel)|aydınlat/i, () => ({ op: 'brightness', v: 0.2 })],
  [/(?:daha\s+)?(?:karanlık|koyu)(?!\s*mod)|parlaklığ[ıi]\s+(?:azalt|düşür)|karart/i, () => ({ op: 'brightness', v: -0.2 })],
  [/kontrast[ıi]?\s+(?:art|yüksel)|daha\s+kontrast|kontrastl[ıi]/i, () => ({ op: 'contrast', v: 0.25 })],
  [/kontrast[ıi]?\s+(?:azalt|düşür)|daha\s+yumuşak\s+ton/i, () => ({ op: 'contrast', v: -0.25 })],
  [/(?:renkleri?\s+)?(?:daha\s+)?canl[ıi]|doygunlu[ğk]u?\s+(?:art|yüksel)|renkleri\s+(?:art|güçlendir|patlat)/i, () => ({ op: 'saturate', v: 0.35 })],
  [/soluk|doygunlu[ğk]u?\s+(?:azalt|düşür)|renkleri\s+(?:azalt|soldur)/i, () => ({ op: 'saturate', v: -0.35 })],
  [/sıcak\s+(?:ton|renk|yap)|daha\s+sıcak/i, () => ({ op: 'warm' })],
  [/soğuk\s+(?:ton|renk|yap)|daha\s+soğuk/i, () => ({ op: 'cool' })],
  [/bulan[ıi]k|bulanıklaştır|blur/i, () => ({ op: 'blur', r: 3 })],
  [/keskin|netleştir|net\s+yap|sharpen/i, () => ({ op: 'sharpen' })],
];
const GEOM = [
  [/(?:yatay|soldan\s+sağa)\s+(?:çevir|aynala)|aynala|ayna\s+görüntüsü/i, () => ({ op: 'flip', axis: 'h' })],
  [/(?:dikey|baş\s+aşağı|tepetaklak)\s*(?:çevir)?/i, () => ({ op: 'flip', axis: 'v' })],
];
const ROT = /(?:(\d{2,3})\s*(?:°|derece)\s*)?(sola|sağa|saat\s+yönün(?:e|ün\s+tersine))?\s*döndür/i;
const CROP = /(kare|1\s*[:/x]\s*1|16\s*[:/x]\s*9|9\s*[:/x]\s*16|4\s*[:/x]\s*3|3\s*[:/x]\s*4|dikey|yatay)?\s*(?:olarak\s+|şeklinde\s+)?kırp/i;
const RESIZE = /(?:yüzde\s*(\d{1,3})|%\s*(\d{1,3})|(\d{2,4})\s*(?:px|piksel))\s*(?:boyut|küçült|büyüt|yap|ölçekle)|(yarıya|yarı\s+boyut)|(?:küçült|boyutunu\s+düşür)/i;
/* modelsiz yapılamayan, görsel üretim modeli isteyen düzenlemeler */
const GEN = /arka\s*plan|arkaplan|sil(?:\s|$|[.!])|kaldır(?:\s|$|[.!])|çıkar(?:\s|$|[.!])|ekle(?:\s|$|[.!])|koy(?:\s|$|[.!])|giydir|takı?(?:\s|$|[.!])|tarzında|tarzına|stiline|stilinde|anime|çizgi\s*film|karikatür|yağlı\s*boya|sulu\s*boya|piksel\s*art|gülümse|yaşlandır|gençleştir|değiştir/i;
const EDIT_VERB = /(?:yap|çevir|döndür|kırp|küçült|büyüt|ayarla|düzelt|düzenle|aynala|aydınlat|karart|netleştir|bulanıklaştır|sil|kaldır|çıkar|ekle|koy|değiştir|dönüştür|giydir|ver)(?:[ıiuüae]r\s*m[ıiuü]s[ıiuü]n|y?[ae]bil[iı]r\s*m[ıiuü]s[ıiuü]n|sene|[ıiuü]n)?(?:\s+lütfen)?\s*[.!?]*$/i;

/** Düzenleme komutunu işlemlere çevirir.
 *  Dönen: null (düzenleme değil) ya da { ops: [...yerel işlemler], generative: bool, prompt: string } */
export function editRequest(text, { hasImage = false } = {}) {
  const t = String(text || '').trim();
  if (!t || t.length > 300 || ASK.test(t)) return null;
  const mentionsPhoto = new RegExp(PHOTO, 'i').test(t);
  if (!mentionsPhoto && !hasImage) return null;
  if (!EDIT_VERB.test(t) && !/\b(?:filtre|efekt)\b/i.test(t)) return null;
  const ops = [];
  for (const [rx, mk] of GEOM) if (rx.test(t)) ops.push(mk());
  const r = t.match(ROT);
  if (r) { let deg = r[1] ? num(r[1]) : 90; if (r[2] && /sola|tersine/i.test(r[2])) deg = -deg; deg = ((Math.round(deg / 90) * 90) % 360 + 360) % 360; if (deg) ops.push({ op: 'rotate', deg }); }
  const c = t.match(CROP);
  if (c) { const k = String(c[1] || 'kare').replace(/\s+/g, '').replace(/[/x]/, ':'); const ratio = { kare: '1:1', dikey: '4:5', yatay: '16:9' }[k] || k; ops.push({ op: 'crop', ratio }); }
  const z = t.match(RESIZE);
  if (z) { const pct = num(z[1] || z[2] || 0), px = num(z[3] || 0); ops.push(px ? { op: 'resize', width: Math.min(4096, px) } : { op: 'resize', scale: pct ? Math.min(4, Math.max(0.05, pct / 100)) : 0.5 }); }
  for (const [rx, mk] of LOCAL) if (rx.test(t)) { const o = mk(); if (!ops.some((x) => x.op === o.op)) ops.push(o); }
  /* yerel işlem bulunduysa üretken sayılmaz ("fotoğrafı siyah beyaz yap"); bulunamadıysa ve üretken bir şey isteniyorsa modele gider */
  const generative = !ops.length && GEN.test(t);
  if (!ops.length && !generative) return null;
  const prompt = generative ? t.replace(new RegExp(`^${PHOTO}\\s*`, 'i'), '').replace(EDIT_VERB, (m) => m.replace(/\s+lütfen/i, '')).trim() : '';
  return { ops, generative, prompt };
}

/** Ekli dosya bir görsel mi */
export const isImageFile = (f) => /^image\//.test(f?.type || f?.file?.type || '') || /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(f?.name || f?.file?.name || '');

/** Ajan eşleştiricisi için puan (agents/core.js): ajan tanımlarında yalnız niyet adı durur (kopyalanabilir, kaydedilebilir). */
export function intentPoints(kind, text, files = []) {
  const img = files.some(isImageFile);
  if (kind === 'image') return !img && imageRequest(text) ? 20 : 0;
  if (kind === 'video') return videoRequest(text) ? 20 : 0;
  if (kind === 'edit') return editRequest(text, { hasImage: img }) ? 30 : 0;
  if (kind === 'file') return !files.length && fileRequest(text) ? 25 : 0;
  return 0;
}
