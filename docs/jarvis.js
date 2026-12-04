/* Jarvis: yazarak ya da konuşarak uygulamayı yönetme (saf, DOM'suz; Node'da sınanır: tests/jarvis.test.mjs).
   Komutlar modele gitmez: çözümleyici anında karar verir, cevap da anında söylenir. Böylece yerel model yavaş olsa bile
   "dur", "koyu temaya geç", "5 dakika sonra hatırlat", "12 çarpı 7" gibi işler beklemeden yapılır.
   Yalnız kısa ve kalıba tam uyan cümleler komut sayılır; geri kalan her şey sohbete (modele / ajanlara) gider. */

const norm = (t) => String(t || '').toLocaleLowerCase('tr').replace(/[’'`]/g, "'").replace(/[.!?…]+\s*$/u, '').replace(/\s+/g, ' ').trim();
/** "Jarvis, …", "hey class …", "lütfen …" öneklerini ve "lütfen", "rica etsem" eklerini atar. */
export function stripWake(t) {
  let s = norm(t);
  s = s.replace(/^(?:hey\s+|hi\s+|ok\s+)?(?:jarvis|class|asistan)\s*[,:-]?\s*/u, '');
  s = s.replace(/^(?:lütfen|hadi|şimdi)\s+/u, '').replace(/\s+(?:lütfen|rica\s+etsem|hemen)$/u, '');
  return s.trim();
}

/* ---------- sayılar (rakam ya da sözcük) ---------- */
const NUM = { sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90, yüz: 100, bin: 1000 };
/** "yirmi beş" → 25, "15" → 15, "yarım" → 0.5; tanınmazsa NaN */
export function trNumber(s) {
  s = String(s || '').trim().replace(',', '.');
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if (s === 'yarım') return 0.5;
  if (s === 'çeyrek') return 0.25;
  let total = 0, cur = 0, any = false;
  for (const w of s.split(/\s+/)) {
    const n = NUM[w]; if (n === undefined) return NaN; any = true;
    if (n === 100) cur = (cur || 1) * 100; else if (n === 1000) { total += (cur || 1) * 1000; cur = 0; } else cur += n;
  }
  return any ? total + cur : NaN;
}

/* ---------- güvenli hesap (eval yok) ---------- */
const OPS = [[/\s*(?:artı|\+)\s*/gu, '+'], [/\s*(?:eksi|−|-)\s*/gu, '-'], [/\s*(?:çarpı|kere|x|×|\*)\s*/gu, '*'], [/\s*(?:bölü|÷|\/)\s*/gu, '/'], [/\s*(?:üssü|üzeri|\^)\s*/gu, '^'], [/\s*(?:mod)\s*/gu, '%']];
/** "12 çarpı 7", "(3+4)*2", "yüz bölü dört", "2 üssü 10" → sayı; ifade değilse null */
export function calc(text) {
  let s = norm(text).replace(/^(?:hesapla|hesap\s+yap|söyle)\s*[:,]?\s*/u, '').replace(/\s*(?:kaç\s+eder|kaçtır|kaç|eder|ediyor|=)\s*\??$/u, '').trim();
  if (!s || !/\d|sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|yüz|bin/u.test(s)) return null;
  s = s.replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2'); /* 1.000 → 1000 */
  for (const [rx, op] of OPS) s = s.replace(rx, op);
  /* sözcük sayıları → rakam */
  s = s.replace(/[a-zçğıöşü]+(?:\s+[a-zçğıöşü]+)*/gu, (w) => { const n = trNumber(w); return Number.isNaN(n) ? '§' : String(n); });
  s = s.replace(/,/g, '.').replace(/\s+/g, '');
  if (s.includes('§') || !/^[\d.+\-*/^%()]+$/.test(s) || !/[+\-*/^%]/.test(s.replace(/^-/, ''))) return null;
  let i = 0;
  const peek = () => s[i];
  const num = () => { const m = /^\d+(?:\.\d+)?/.exec(s.slice(i)); if (!m) throw new Error('sayı'); i += m[0].length; return Number(m[0]); };
  const atom = () => { if (peek() === '(') { i++; const v = expr(); if (s[i++] !== ')') throw new Error(')'); return v; } if (peek() === '-') { i++; return -atom(); } return num(); };
  const pow = () => { const b = atom(); if (peek() === '^') { i++; return b ** pow(); } return b; };
  const term = () => { let v = pow(); while ('*/%'.includes(peek()) && peek()) { const o = s[i++]; const r = pow(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; };
  const expr = () => { let v = term(); while ('+-'.includes(peek()) && peek()) { const o = s[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; };
  try { const v = expr(); if (i !== s.length || !Number.isFinite(v)) return null; return Math.round(v * 1e10) / 1e10; } catch { return null; }
}
export const fmtNum = (n) => (Number.isInteger(n) ? n.toLocaleString('tr-TR') : n.toLocaleString('tr-TR', { maximumFractionDigits: 6 }));

/* ---------- zamanlayıcı ---------- */
const UNIT = { saniye: 1, sn: 1, dakika: 60, dk: 60, saat: 3600 };
const NUMW = '(\\d+(?:[.,]\\d+)?|yarım|çeyrek|(?:(?:sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz)\\s*)+)';
/** "5 dakika sonra çayı hatırlat", "10 saniyelik zamanlayıcı kur", "yarım saat sonra uyar" → { seconds, label } */
export function parseTimer(text) {
  const s = stripWake(text);
  const m = new RegExp(`^(?:(.+?)\\s+(?:için\\s+)?)?${NUMW}\\s*(saniye|sn|dakika|dk|saat)\\s*(?:lık|lik|luk|lük)?\\s*(?:sonra\\s+)?(.*)$`, 'u').exec(s);
  if (!m) return null;
  const [, pre = '', nRaw, unit, rest] = m;
  if (!/(?:zamanlayıcı|alarm|hatırlat|uyar|haber\s+ver|söyle|sayaç|geri\s+say)/u.test(`${pre} ${rest}`)) return null;
  const n = trNumber(nRaw.trim()); if (!(n > 0)) return null;
  const seconds = Math.round(n * UNIT[unit]); if (seconds > 24 * 3600) return null;
  let label = `${pre} ${rest}`.replace(/(?:bana\s+)?(?:bir\s+)?(?:zamanlayıcı(?:\s+(?:kur|başlat|ayarla))?|alarm(?:\s+(?:kur|ayarla))?|sayaç(?:\s+(?:kur|başlat))?|geri\s+say(?:ım)?|haber\s+ver|söyle|hatırlat(?:ır\s*mısın)?|uyar)/gu, '').replace(/\s+/g, ' ').trim();
  /* ek atılmaz: "çay-ı" ile "toplantı-yı" kurala bağlanamıyor; söylendiği gibi kalır */
  return { seconds, label };
}
export function fmtDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return [h && `${h} saat`, m && `${m} dakika`, s && `${s} saniye`].filter(Boolean).join(' ') || '0 saniye';
}

/* ---------- komutlar ---------- */
const OPEN = '(?:aç|göster|getir|git|geç|gir)';
const RULES = [
  ['stop', /^(?:dur|durdur|sus|kes|yeter|stop|sessiz\s+ol|konuşmayı\s+kes|iptal\s+et|bırak)$/u],
  ['help', /^(?:neler\s+yapabilirsin|ne\s+yapabilirsin|komutlar(?:ı\s+(?:göster|say))?|hangi\s+komutlar\s+var|yardım(?:\s+et)?)$/u],
  ['theme', /^(?:(karanlık|koyu|gece|siyah|dark)|(aydınlık|açık|gündüz|beyaz|light))\s+(?:tema|mod|görünüm)(?:[a-zçğıöşü]*)?(?:\s+(?:geç|aç|yap|olsun|kullan))?$/u],
  ['theme', /^(?:temayı|modu|görünümü)\s+(?:(karanlık|koyu|gece|siyah|dark)|(aydınlık|açık|gündüz|beyaz|light))\s*(?:yap|olsun|geç)?$/u],
  ['screenOff', /^(?:ekran(?:ı|ımı)?\s+(?:paylaşımını|paylaşmayı|izlemeyi|izleme)|jarvis(?:\s+modunu|['’]?i)?|paylaşımı|ekran\s+modunu)\s+(?:kapat|bırak|durdur|bitir|sonlandır)$/u],
  ['screenOn', /^(?:ekran(?:ımı|ı)\s+(?:izle|paylaş|gör|takip\s+et|oku|incele)|ekran\s+paylaşım(?:ı|ını)?\s+(?:aç|başlat)|jarvis(?:\s+modunu|['’]?i)?\s+(?:aç|başlat|çalıştır)|ekranıma\s+bak)$/u],
  ['camOff', /^kamera(?:yı)?\s+(?:kapat|durdur|bırak)$/u],
  ['camOn', /^kamera(?:yı)?\s+(?:aç|başlat|izle)|kameraya\s+bak$/u],
  ['voiceOff', /^(?:sesli\s+(?:sohbeti?|konuşmayı|modu)|mikrofonu)\s+(?:kapat|bitir|durdur)$/u],
  ['voiceOn', /^(?:sesli\s+(?:sohbeti?|konuşmayı|modu)|mikrofonu)\s+(?:aç|başlat)$|^(?:benimle\s+)?konuşalım$/u],
  ['readLast', /^(?:son\s+)?(?:cevabı|yanıtı|mesajı)\s+(?:sesli\s+)?(?:oku|seslendir|söyle)$|^(?:bunu|onu)\s+sesli\s+oku$/u],
  ['copyLast', /^(?:son\s+)?(?:cevabı|yanıtı|mesajı)\s+kopyala$|^(?:bunu|onu)\s+kopyala$/u],
  ['time', /^(?:saat\s+kaç|saati\s+söyle|şu\s+an\s+saat\s+kaç|saat\s+kaç\s+oldu)$/u],
  ['date', /^(?:bugün\s+(?:günlerden\s+ne|ayın\s+kaçı|hangi\s+gün|ne\s+günü)|tarih\s+ne|bugünün\s+tarihi(?:\s+ne)?|hangi\s+gündeyiz)$/u],
  ['home', /^ana\s*sayfa(?:ya)?\s*(?:dön|git|aç)?$|^(?:ana\s+ekrana|başa)\s+dön$/u],
  ['newNb', /^yeni\s+(?:bir\s+)?(?:not\s+)?defter\s*(?:aç|oluştur|başlat|yap)?$/u],
  ['newChat', /^yeni\s+(?:bir\s+)?sohbet\s*(?:aç|başlat|oluştur)?$|^sohbeti\s+(?:sıfırla|temizle)$/u],
  ['settings', new RegExp(`^ayarlar(?:ı|a)?\\s*${OPEN}?$`, 'u')],
  ['models', new RegExp(`^(?:modeller(?:i|e)?\\s*${OPEN}?|model\\s+seç|modeli\\s+değiştir)$`, 'u')],
  ['sources', new RegExp(`^kaynaklar(?:ı|a)?\\s*${OPEN}$`, 'u')],
  ['chat', new RegExp(`^sohbet(?:i|e)\\s*${OPEN}$`, 'u')],
  ['top', /^(?:en\s+)?(?:yukarı|üste|başa)\s+(?:çık|git|kaydır)$/u],
  ['bottom', /^(?:en\s+)?(?:aşağı|alta|sona)\s+(?:in|git|kaydır)$/u],
  ['fullscreen', /^tam\s+ekran(?:\s+(?:yap|aç|ol))?$/u],
  ['exitFullscreen', /^tam\s+ekrandan\s+çık$|^tam\s+ekranı\s+kapat$/u],
];

/* ---------- hızlı not ve yapılacaklar (Hermes Agent'taki görev planlama fikri; kod alınmadı) ---------- */
const WAKE_RAW = /^(?:hey\s+)?(?:jarvis|class|asistan)\s*[,:-]?\s*/i;
const clean = (x) => String(x || '').trim().replace(/^["“”'‘’]+|["“”'‘’]+$/g, '').replace(/[.!]+$/, '').trim();
/** Not / yapılacak komutları; içerik yazıldığı gibi (büyük harfler korunur) döner. */
export function parseNoteTodo(text) {
  const raw = String(text || '').trim().replace(WAKE_RAW, '').replace(/^(?:lütfen)\s+/i, '');
  const s = stripWake(text);
  let m;
  if ((m = /^(?:hızlı\s+)?not\s*(?:al|et|ekle|yaz|düş)?\s*[:,-]\s*([\s\S]+)$/iu.exec(raw)) || (m = /^([\s\S]+?)\s*[,-]?\s*(?:diye\s+)?(?:not\s+(?:al|et|düş)|notlara\s+ekle|nota\s+ekle)$/iu.exec(raw))) {
    const t = clean(m[1]); return t && !/^(?:bir|bunu|şunu)$/iu.test(t) ? { act: 'note', text: t } : null;
  }
  if ((m = /^(?:yapılacaklar(?:a|ıma)?|yapılacaklar\s+listesine|yapılacaklar\s+listeme|görevlere|görevlerime|todo)\s*(?:ekle)?\s*[:,-]\s*([\s\S]+)$/iu.exec(raw))
    || (m = /^([\s\S]+?)\s+(?:yapılacaklara|yapılacaklarıma|yapılacaklar\s+listesine|yapılacaklar\s+listeme|görevlerime|görevlere)\s+ekle$/iu.exec(raw))
    || (m = /^(?:yapılacak|görev)\s+ekle\s*[:,-]?\s*([\s\S]+)$/iu.exec(raw))) {
    const t = clean(m[1]); return t ? { act: 'todoAdd', text: t } : null;
  }
  if ((m = /^([\s\S]+?)\s+için\s+(?:bir\s+)?(?:plan|yapılacaklar\s+listesi|adım\s+adım\s+plan)\s+(?:yap|çıkar|hazırla|oluştur)$/iu.exec(raw)) || (m = /^([\s\S]+?)(?:['’]?[ıiuü]|y[ıiuü])?\s+adımlara\s+böl$/iu.exec(raw))) {
    const t = clean(m[1]); return t ? { act: 'todoPlan', goal: t } : null;
  }
  if (/^(?:yapılacaklar(?:ım)?(?:\s+listesi)?(?:ni|nı|ı|mı)?(?:\s+(?:göster|aç|neler|ne|oku))?|görevlerim(?:i\s+göster)?|neler\s+yapacaktım|bugün\s+ne\s+yapacağım|listemi\s+göster)$/u.test(s)) return { act: 'todoList' };
  if ((m = /^(\d+)\s*(?:\.|numaralı)?\s*(?:iş|görev|madde)?[a-zçğıöşü]*\s+(?:tamam(?:landı)?|bitti|yapıldı|tamamla|işaretle)$/u.exec(s))) return { act: 'todoDone', ref: Number(m[1]) };
  if ((m = /^([\s\S]+?)\s+(?:tamamlandı|bitti|yapıldı)\s+(?:olarak\s+)?işaretle$/iu.exec(raw))) return { act: 'todoDone', ref: clean(m[1]) };
  if ((m = /^(\d+)\s*(?:\.|numaralı)?\s*(?:iş|görev|madde)?[a-zçğıöşü]*\s+(?:sil|çıkar)$/u.exec(s))) return { act: 'todoDel', ref: Number(m[1]) };
  if ((m = /^([\s\S]+?)\s+yapılacaklardan\s+(?:sil|çıkar)$/iu.exec(raw))) return { act: 'todoDel', ref: clean(m[1]).replace(/['’]?(?:y?[ıiuü])$/u, '') };
  if (/^(?:tamamlananları|bitenleri|yapılanları)\s+(?:sil|temizle)$/u.test(s)) return { act: 'todoClear', done: true };
  if (/^(?:yapılacakları|yapılacaklar\s+listesini|listeyi)\s+(?:temizle|sil|sıfırla|boşalt)$/u.test(s)) return { act: 'todoClear', done: false };
  return null;
}
/** "süt al, ekmek al; faturayı öde" → üç madde (yalnız virgül/noktalı virgül/satır ile; "ve" bölünmez) */
export const splitItems = (t) => String(t || '').split(/\s*(?:[,;\n]|^\s*[-*•]\s*)\s*/u).map(clean).filter((x) => x.length > 1).slice(0, 30);
let seq = 0;
export function todoAdd(list, text, now = Date.now()) {
  const have = new Set(list.map((x) => x.text.toLocaleLowerCase('tr')));
  const add = splitItems(text).filter((t) => !have.has(t.toLocaleLowerCase('tr'))).map((t) => ({ id: `t${now.toString(36)}${(seq++).toString(36)}`, text: t, done: false, at: now }));
  return { list: [...list, ...add], added: add };
}
/** Sıra numarası (1'den) ya da metin parçasıyla madde bulur. */
export function todoFind(list, ref) {
  if (typeof ref === 'number') return list[ref - 1] || null;
  const q = String(ref || '').toLocaleLowerCase('tr').trim(); if (!q) return null;
  return list.find((x) => x.text.toLocaleLowerCase('tr') === q) || list.find((x) => x.text.toLocaleLowerCase('tr').includes(q)) || list.find((x) => q.includes(x.text.toLocaleLowerCase('tr'))) || null;
}
export const todoMarkdown = (list) => list.map((x) => `- [${x.done ? 'x' : ' '}] ${x.text}`).join('\n');
export const todoSummary = (list) => { const open = list.filter((x) => !x.done).length; return list.length ? `${list.length} madde, ${open} açık` : 'liste boş'; };
/** Modelin yazdığı plandan maddeler: numaralı/madde işaretli satırlar, en çok 8. */
export function planSteps(text) {
  return String(text || '').split('\n').map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•]|\[[ x]\])\s*/u, '').replace(/\*\*/g, '').trim())
    .filter((l) => l.length > 2 && l.length < 160 && !/:$/.test(l) && !/^(?:umarım|başarılar|iyi\s+çalışmalar|kolay\s+gelsin|bu\s+adımlar|başka\s+bir|herhangi\s+bir|not:)/iu.test(l)).slice(0, 8);
}

/** Komutsa { act, ... } döner; değilse null (cümle sohbete gider). */
export function parseJarvis(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  if (raw.length > 120 || /\n/.test(raw)) { if (raw.length > 4000) return null; const nt = parseNoteTodo(raw); return nt && ['note', 'todoAdd'].includes(nt.act) ? nt : null; }
  const s = stripWake(raw); if (!s) return null;
  const nt = parseNoteTodo(raw); if (nt) return nt;
  const full = norm(raw).replace(/^(?:lütfen|hadi)\s+/u, ''); /* "Jarvis modunu aç": uyandırma sözcüğü komutun parçası */
  for (const [act, rx] of RULES) {
    const m = rx.exec(s) || rx.exec(full); if (!m) continue;
    if (act === 'theme') return { act, theme: m[1] ? 'dark' : 'light' };
    return { act };
  }
  const url = /^(https?:\/\/\S+)\s+(?:aç|adresini\s+aç|sitesini\s+aç)$|^(?:aç|git)\s+(https?:\/\/\S+)$/u.exec(raw.trim());
  if (url) return { act: 'openUrl', url: url[1] || url[2] };
  const t = parseTimer(raw); if (t) return { act: 'timer', ...t };
  const v = calc(s); if (v !== null) return { act: 'calc', value: v, expr: s };
  return null;
}

const GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const timeText = (d = new Date()) => `Saat ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}.`;
export const dateText = (d = new Date()) => `Bugün ${d.getDate()} ${AY[d.getMonth()]} ${d.getFullYear()}, ${GUN[d.getDay()]}.`;

export const HELP = [
  'Modeli beklemeden, anında yaptıklarım (yaz ya da söyle; başına “Jarvis” demen gerekmez):',
  '- **Dur / sus**: süren işi ve konuşmayı keser',
  '- **Ekranımı izle** / **ekran paylaşımını kapat**: ekranı canlı izlerim; sorduğunda o anki ekrana bakarak cevaplarım',
  '- **Kamerayı aç** / **kamerayı kapat**',
  '- **Sesli sohbeti aç / kapat**, **cevabı sesli oku**, **cevabı kopyala**',
  '- **Koyu temaya geç**, **açık temaya geç**, **tam ekran**',
  '- **Ayarları aç**, **modelleri aç**, **kaynakları aç**, **ana sayfaya dön**, **yeni defter**, **yeni sohbet**',
  '- **5 dakika sonra çayı hatırlat**, **30 saniyelik zamanlayıcı kur**',
  '- **not al: …** (hızlı not, Notlar’a düşer), **… yapılacaklara ekle**, **yapılacaklar**, **2. madde bitti**, **tamamlananları sil**',
  '- **… için plan yap**: model hedefi adımlara böler, adımlar yapılacaklara eklenir',
  '- **Saat kaç**, **bugün günlerden ne**, **12 çarpı 7 kaç**',
  '- **en üste çık** / **en alta in**, bir adres + **aç**',
  'Bunların dışındaki her şey (soru, görsel, araştırma, dosya…) sohbete ve ajanlara gider; ajanlar yine önce onay sorar.',
].join('\n');

/* ---------- ekran izleme: değişim algılama ---------- */
/** Küçük gri tonlu iki kare arasındaki ortalama fark (0-1). Ekran değişmediyse yeniden incelenmez. */
export function frameDiff(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 1;
  let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / (a.length * 255);
}
/** RGBA piksellerinden gri tonlu dizi (frameDiff için). */
export function toGray(rgba) {
  const g = new Uint8Array(rgba.length >> 2);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j++) g[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  return g;
}

/* ---------- yerel görsel model (GGUF + mmproj) ---------- */
/** Hugging Face depo dosyalarından görüntü kodlayıcıyı (mmproj) seçer: F16 > Q8 > BF16 > F32 > ilk bulunan. */
export function pickMmproj(files) {
  const mm = (files || []).map((f) => (typeof f === 'string' ? f : f?.rfilename || f?.path || '')).filter((f) => /(^|\/)mmproj[^/]*\.gguf$/i.test(f));
  if (!mm.length) return '';
  const rank = (f) => (/f16/i.test(f) && !/bf16/i.test(f) ? 0 : /q8/i.test(f) ? 1 : /bf16/i.test(f) ? 2 : /f32/i.test(f) ? 3 : 4);
  return mm.sort((a, b) => rank(a) - rank(b) || a.length - b.length)[0];
}
/** Ekran sorusu için sistem notu: model ekranı görüyorsa ne yapması, görmüyorsa ne söylemesi gerektiği. */
export function screenNote({ sees, source = 'ekran' }) {
  return sees
    ? `Kullanıcı ${source === 'kamera' ? 'kamerasını' : 'ekranını'} paylaşıyor; ekteki görüntü şu anki ${source === 'kamera' ? 'kamera karesi' : 'ekran'}. Soruyu bu görüntüye bakarak, kısa ve Türkçe cevapla. Görüntüde olmayan şeyi uydurma; okunamıyorsa söyle.`
    : '';
}
