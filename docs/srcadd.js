/* Kaynak ekle ve sohbet için ortak çözümleyici (saf; Node'da sınanır).
   Yazılan / yapıştırılan şey ne? → DOI, magnet, .torrent, arşiv (Wayback) bağlantısı, web adresi, künye (kaynakça satırı), uzun metin ya da konu.
   Aynı karar hem "Kaynak ekle" penceresindeki tek kutuda hem sohbette ("… kaynak ekle") kullanılır; böylece ikisi aynı davranır. */
import { extractDoi, cleanDoi, DOI_RX, parseName, normalizeCite } from './citation.js';
import { findMagnet, fmtSize } from './torrent.js';

const URL_RX = /https?:\/\/[^\s<>"'`]+/i;
const WAYBACK_RX = /(?:https?:\/\/)?(?:web\.)?archive\.org\/web\/\S+/i;
const trimUrl = (u) => String(u || '').replace(/[.,;:!?)\]»”'’]+$/, '');

/**
 * Bir girdinin türü.
 * Dönen: { kind: 'empty'|'magnet'|'wayback'|'doi'|'url'|'cite'|'text'|'topic', value, label }
 *  - label: kullanıcıya gösterilecek kısa açıklama ("DOI · künye Crossref'ten gelir")
 */
export function detectSource(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return { kind: 'empty', value: '', label: '' };
  const mag = findMagnet(raw);
  if (mag) return { kind: 'magnet', value: mag, label: 'Magnet bağlantısı · torrent bilgisi kaynak olur' };
  const wb = raw.match(WAYBACK_RX);
  if (wb) return { kind: 'wayback', value: trimUrl(wb[0]), label: 'Arşiv bağlantısı · Wayback kopyası kaynak olur' };
  const doi = extractDoi(raw);
  if (doi && DOI_RX.test(doi)) {
    const ref = parseReference(raw);
    return { kind: 'doi', value: doi, label: 'DOI · künye Crossref’ten (yoksa OpenAlex’ten) gelir', ...(ref ? { ref } : {}) };
  }
  const u = raw.match(URL_RX);
  if (u && raw.replace(u[0], '').trim().length <= 60) return { kind: 'url', value: trimUrl(u[0]), label: /youtu\.?be/i.test(u[0]) ? 'YouTube bağlantısı · desteklenmiyor' : 'Web adresi · sayfanın metni kaynak olur' };
  const ref = parseReference(raw);
  if (ref) return { kind: 'cite', value: raw, ref, label: 'Künye · bilgileri kontrol edip ekle' };
  if (raw.length > 240 || /\n.*\n/.test(raw)) return { kind: 'text', value: raw, label: `Metin · ${raw.length.toLocaleString('tr-TR')} karakter not olarak eklenir` };
  if (u) return { kind: 'url', value: trimUrl(u[0]), label: 'Web adresi · sayfanın metni kaynak olur' };
  return { kind: 'topic', value: raw.slice(0, 200), label: 'Konu · web’de kaynak aranır, seçtiklerin eklenir' };
}

/**
 * APA / Harvard benzeri tek satırlık künye: "Soyad, A., & Soyad, B. (2020). Başlık. Dergi, 12(3), 45–67. https://doi.org/…"
 * Yalnız açıkça okunabilen alanlar alınır; okunamazsa null (tahmin yok).
 */
export function parseReference(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length < 20 || s.length > 1200) return null;
  const m = s.match(/^(.{2,600}?)\s*\((\d{4})[a-z]?(?:,[^)]{0,40})?\)\.?\s+(.+)$/);
  if (!m) return null;
  const [, who, year, rest0] = m;
  if (+year < 1450 || +year > new Date().getFullYear() + 1) return null;
  const rest = rest0.replace(/\s*(?:https?:\/\/\S+|doi:\s*\S+)\s*$/i, '').trim();
  /* başlık: ilk ". " / "? " / "! " öncesi */
  const tm = rest.match(/^(.+?[^A-ZÇĞİÖŞÜ.\s]\.)(?:\s+|$)(.*)$/) || rest.match(/^(.+?[?!])(?:\s+|$)(.*)$/);
  if (!tm) return null;
  const title = tm[1].replace(/\.$/, '').trim();
  if (title.length < 3) return null;
  const tail = tm[2].trim().replace(/\.$/, '');
  const authors = splitAuthors(who);
  if (!authors.length) return null;
  const cite = { type: 'article', authors, year, title };
  const jm = tail.match(/^([^,]{2,200}?),\s*(\d+[A-Za-z]?)\s*(?:\((\d+[\w–-]*)\))?\s*(?:,\s*([\deA-Z]+(?:\s*[–-]\s*[\deA-Z]+)?))?\s*$/);
  if (jm) Object.assign(cite, { container: jm[1].trim(), volume: jm[2], ...(jm[3] ? { issue: jm[3] } : {}), ...(jm[4] ? { pages: jm[4].replace(/\s*[–-]\s*/, '–') } : {}) });
  else if (tail && tail.length <= 200) { cite.type = /üniversite|university|enstitü/i.test(tail) ? 'thesis' : 'book'; cite.publisher = tail; }
  else if (!tail) cite.type = 'book';
  const doi = extractDoi(s); if (doi) cite.doi = doi;
  const url = s.match(URL_RX); if (url && !/doi\.org/i.test(url[0])) cite.url = trimUrl(url[0]);
  const c = normalizeCite(cite);
  return c ? { ...c, title } : null;
}
function splitAuthors(who) {
  const w = who.replace(/\s*(?:,?\s*&|,?\s+ve|,?\s+and)\s+/gi, ', ').replace(/\s*\.\.\.\s*/g, ', ').replace(/,\s*$/, '').trim();
  const out = [];
  /* "Soyad, A. B., Soyad2, C." → çiftler; kurum adı tek parça */
  const parts = w.split(/,\s*/);
  for (let i = 0; i < parts.length; i++) {
    const fam = parts[i]; const giv = parts[i + 1] || '';
    if (!fam) continue;
    if (/^(?:[A-ZÇĞİÖŞÜ][a-zçğıöşü]?\.\s*-?)+$/.test(giv.replace(/\s+/g, ' ').trim())) { out.push(parseName(`${fam}, ${giv}`)); i++; }
    else if (parts.length === 1) out.push(parseName(`{${fam}}`) || { literal: fam });
    else return [];
  }
  return out.filter((a) => a && (a.family || a.literal)).slice(0, 100);
}

/* ---------- torrent bilgisinden kaynak metni (dosya indirilmez) ---------- */
/** info: parseMagnet ya da parseTorrent çıktısı. Dönen: { title, text } */
export function torrentSource(info, { from = 'magnet', magnet = '' } = {}) {
  const name = info.name || (info.infoHash ? `Torrent ${info.infoHash.slice(0, 8)}` : 'Torrent');
  const lines = [
    `Torrent: ${name}`,
    from === 'magnet' ? 'Tür: magnet bağlantısı' : `Tür: .torrent dosyası${info.version ? ` (${info.version})` : ''}`,
    info.infoHash ? `Bilgi kimliği (v1): ${info.infoHash}` : '',
    info.infoHashV2 ? `Bilgi kimliği (v2): ${info.infoHashV2}` : '',
    info.length != null ? `Toplam boyut: ${fmtSize(info.length)}` : '',
    info.fileCount != null ? `Dosya sayısı: ${info.fileCount}` : '',
    info.private ? 'Özel torrent: evet (yalnız izleyici üzerinden paylaşılır)' : '',
    info.comment ? `Açıklama: ${info.comment}` : '',
    info.trackers?.length ? `İzleyiciler:\n${info.trackers.slice(0, 20).map((t) => `- ${t}`).join('\n')}` : '',
    info.webSeeds?.length ? `Web kaynakları:\n${info.webSeeds.slice(0, 10).map((t) => `- ${t}`).join('\n')}` : '',
    info.files?.length ? `Dosyalar:\n${info.files.slice(0, 300).map((f) => `- ${(f.path || []).join('/')} (${fmtSize(f.length)})`).join('\n')}${info.files.length > 300 ? `\n… ve ${info.files.length - 300} dosya daha` : ''}` : '',
    magnet || info.magnet ? `Magnet: ${magnet || info.magnet}` : '',
    '',
    from === 'magnet' ? 'Not: Magnet yalnız kimliği taşır; dosya listesi ve içerik bu kaynakta yok. Class torrent indirmez.' : 'Not: Bu kaynak torrentin içindekilerin listesidir, dosyaların kendisi değildir. Class torrent indirmez.',
  ];
  return { title: `Torrent · ${name}`.slice(0, 300), text: lines.filter((x) => x !== '').join('\n') };
}

/* ---------- sohbet: "… kaynak ekle" ---------- */
const ASK = '(?:\\s*(?:[aeıiuü]?r\\s*m[ıiuü]s[ıiuü]n|y?[ae]bilir\\s*m[ıi]s[ıi]n))?';
const ADD_RX = new RegExp(`(?:^|\\s)(?:kaynak(?:\\s+olarak)?\\s+ekle|kaynağa\\s+ekle|kaynaklara\\s+ekle|kaynaklarıma\\s+ekle|kaynak\\s+yap)${ASK}\\s*[.!?]*$`, 'i');
const SHARE_RX = /(?:^|\s)(?:kaynak(?:lar[ıi]m[ıi]z?[ıi]?|lar[ıi]m[ıi]|lar[ıi]n[ıi]|lar[ıi])\s+torrent(?:\s+olarak)?\s*(?:['’]?\s*(?:y?[ae]))?\s+(?:paylaş|yap|hazırla|oluştur|dönüştür|çevir)|kaynaklardan\s+torrent\s+(?:yap|oluştur|hazırla)|kaynaklar[ıi](?:mı)?\s+torrentle\s+paylaş)/i;
/* "doi", "künye", "doi ile kaynak ekle", "künye nasıl girilir" → yardım; "künyeyi elle gir", "künye formunu aç" → boş form.
   Yalnız bu sözlerden oluşan kısa istekler sayılır: "DOI nedir?" gibi sorular sohbete (modele) gider. */
const CITE_W = /^(?:do[iı]|künye)(?:y?le|ile|y?[iı]|ler(?:i|le|den)?|den|li|si(?:yle|ni)?|y?e)?$/;
const CITE_FORM_W = new Set(['elle', 'form', 'formu', 'formunu', 'formuna', 'formla', 'aç', 'açar', 'açın', 'tek', 'alan', 'alanları', 'alanlarını', 'alanlarla', 'manuel']);
const CITE_OK_W = new Set(['ile', 'ya', 'da', 'yada', 'veya', 've', 'kaynak', 'kaynağı', 'kaynaklar', 'kaynakları', 'kaynağa', 'kaynaklara', 'olarak', 'makale', 'makaleyi', 'makaleler', 'makaleleri', 'yayın', 'yayını', 'bir',
  'ekle', 'ekleyin', 'eklerim', 'eklenir', 'ekleme', 'eklemek', 'ekleyeyim', 'ekler', 'ekleyebilir', 'ekleyebilirim', 'gir', 'girin', 'girerim', 'girilir', 'girmek', 'gireyim', 'girer', 'yaz', 'yazın', 'yazarım', 'yazılır', 'yazmak',
  'kullan', 'kullanılır', 'kullanırım', 'nasıl', 'yardım', 'yardımı', 'örnek', 'örneği', 'örnekler', 'örnekleri', 'göster', 'kullanım', 'kullanımı', 'lütfen', 'misin', 'mısın', 'mi', 'mı', 'bana', 'şimdi', 'yapılır', 'yaparım', 'yapmalıyım']);
/** "help" | "form" | null */
export function citeCommand(text) {
  const w = String(text || '').toLocaleLowerCase('tr').replace(/[’'`]/g, '').replace(/[?!.,;:/()–-]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!w.length || w.length > 8 || !w.some((x) => CITE_W.test(x))) return null;
  if (!w.every((x) => CITE_W.test(x) || CITE_FORM_W.has(x) || CITE_OK_W.has(x))) return null;
  return w.some((x) => CITE_FORM_W.has(x)) ? 'form' : 'help';
}
const KUNYE_RX = /^künye\s*[:：]\s*/i;

/**
 * Sohbetteki kaynak isteği. files: ekli dosyalar ({name,type}).
 * Dönen: { kind: 'doi'|'magnet'|'torrentFile'|'cite'|'shareTorrent'|'citeHelp'|'citeForm', value?, ref?, title? } ya da null.
 *  - citeHelp: DOI / künyeyle eklemenin yazıyla yolları; citeForm: künye formu (title: okunamayan "künye: …" satırı)
 * Web adresi ve arşiv bağlantısı burada değil: onları Web ve Wayback yolları zaten karşılar.
 */
export function sourceIntent(text, files = []) {
  const t = String(text || '').trim(); if (!t || t.length > 1500) return null;
  if (SHARE_RX.test(t) && !files.length) return { kind: 'shareTorrent' };
  const bare = t.replace(ADD_RX, '').trim();
  const asked = ADD_RX.test(t);
  if (files.length) return asked && files.every((f) => /\.torrent$/i.test(f?.name || '') || f?.type === 'application/x-bittorrent') ? { kind: 'torrentFile' } : null;
  if (WAYBACK_RX.test(t)) return null;
  const mag = findMagnet(t);
  if (mag) return asked ? { kind: 'magnet', value: mag } : null;
  /* "künye: …" ile başlayan satır açık bir istektir ("kaynak ekle" gerekmez) */
  const kunye = KUNYE_RX.test(t) && bare.replace(KUNYE_RX, '').trim() !== '';
  const line = bare.replace(KUNYE_RX, '').trim();
  const doi = extractDoi(t);
  if (doi && DOI_RX.test(doi)) {
    /* yalnız DOI (ya da doi.org adresi) yapıştırıldıysa da eklenir; cümle içinde geçen DOI ise "kaynak ekle" gerekir */
    const only = /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?10\.\d{4,9}\/\S+$/i.test(bare);
    if (asked || only || kunye) { const ref = parseReference(line); return { kind: 'doi', value: cleanDoi(doi), ...(ref ? { ref } : {}) }; }
    return null;
  }
  const cc = citeCommand(t);
  if (cc) return { kind: cc === 'form' ? 'citeForm' : 'citeHelp' };
  if (asked || kunye) { const ref = parseReference(line); if (ref) return { kind: 'cite', value: bare, ref }; }
  /* okunamayan künye satırı tahminle doldurulmaz: form, yazılan satır başlık alanında açılır */
  if (kunye) return { kind: 'citeForm', title: line.slice(0, 300) };
  return null;
}

/* ---------- kaynak → sohbet eş zamanlama ---------- */
/** Kaynak penceresinden eklenenlerin sohbetteki tek satırlık notu */
export function syncNote(items) {
  const list = items.filter(Boolean);
  if (!list.length) return '';
  const one = (s) => `${s.title}${s.kind ? ` · ${s.kind}` : ''}`;
  if (list.length === 1) return `**Kaynak eklendi:** ${one(list[0])}`;
  const shown = list.slice(0, 6).map((s) => `- ${one(s)}`).join('\n');
  return `**${list.length} kaynak eklendi**\n${shown}${list.length > 6 ? `\n- … ve ${list.length - 6} kaynak daha` : ''}`;
}
/** Kaynaklardan torrent için dosya adları: çakışmasız, güvenli */
export function sourceFileName(title, used, ext = 'txt') {
  let base = String(title || 'kaynak').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '') || 'kaynak';
  let name = `${base}.${ext}`, n = 2;
  while (used.has(name.toLocaleLowerCase('tr'))) name = `${base} (${n++}).${ext}`;
  used.add(name.toLocaleLowerCase('tr')); return name;
}
