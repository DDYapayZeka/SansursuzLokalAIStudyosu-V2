/* Sohbet yönlendiricisinin saf parçaları (DOM'suz; Node'da derlemle sınanır: tests/route.test.mjs).
   app.js › routeCmd bu tabloları ve eşleştiricileri kullanır; sıra routeCmd'deki sırayla aynıdır:
   bilimsel araştırma → araç (zihin haritası, quiz…) → model/sistem → stüdyo aç → yazıya dök → adres ekle
   → fotoğraf düzenle → ajanlar (agents/core.js › match) → doğal stüdyo emirleri → sohbet. */
import { trRestore } from './trfix.js';
import { editRequest, imageRequest, videoRequest } from './intent.js';
import { sciIntent } from '../scholar.js';
import { chatOptions as wbChatOptions } from '../wayback.js';
import { sourceIntent } from '../srcadd.js';

export { trRestore, sourceIntent };

/* ---------- Araçlar: "zihin haritası çıkar", "sesli özet hazırla", "SSS hazırlar mısın"… ---------- */
export const TOOL_NAT = [
  [/sesli\s+özet|podcast/i, 'podcast'],
  [/zihin\s+harita/i, 'map'],
  [/görsel\s+özet|infografi[kğ]|bilgi\s+grafiğ/i, 'infographic'],
  [/bilgi\s+kart|flash\s*card|ezber\s+kart/i, 'cards'],
  [/quiz|kısa\s+sınav|çoktan\s+seçmeli|(?:^|\s)test(?=\s+(?:hazırla|oluştur|üret))/i, 'quiz'],
  [/ana\s+fik(?:ir|ri)/i, 'fikir'],
  [/(?:^|\s)sss(?:\s|$|[.!?]|'|’)|sık\s+sorulan\s+soru/i, 'sss'],
  [/çalışma\s+rehber/i, 'rehber'],
];
export const TOOL_VERB = /(?:^|\s)(?:çıkar|oluştur|hazırla|yap|üret|ver|göster|yaz|getir|başlat)(?:[ıiuü]?r\s*m[ıiuü]s[ıiuü]n(?:[ıiuü]z)?|ar\s*m[ıi]s[ıi]n(?:[ıi]z)?|er\s*mis[i]n(?:iz)?|y?[ae]bil[iı]r\s*m[ıiuü]s[ıiuü]n|sene|[ıiuü]n)?(?:\s+(?:lütfen|bana|hemen))*\s*[.!?]*$/i;
export const TOOL_ASK = /(?:^|\s)(?:nedir|ne\s+demek|nasıl|neden|niçin|niye|kaç|hangi)(?:\s|$|[?.!])/i;
/** Araç kimliği ya da null. Ad + emir kipi (ya da "… mısın") gerekir; soru cümleleri sohbete gider. */
export function toolMatch(t) {
  if (t.length > 160 || TOOL_ASK.test(t)) return null;
  for (const [rx, id] of TOOL_NAT) {
    const m = t.match(rx); if (!m) continue;
    const rest = t.slice(m.index + m[0].length).replace(/^\S*/, '').replace(/[.!]+$/, '').trim();
    const words = (x) => x.split(/\s+/).filter(Boolean).length;
    const verb = TOOL_VERB.test(t) && words(rest.replace(TOOL_VERB, '')) <= 2;
    if (verb || (!rest && words(t.slice(0, m.index)) <= 2 && !/\?$/.test(t))) return id;
  }
  return null;
}

/* ---------- Modeller ve Sistem: iş sohbette çalışır ---------- */
export const MODELISH = /gemma|qwen|llama|phi|mistral|deepseek|smol|granite|minicpm|lfm|\.gguf|\b\d+(?:\.\d+)?b\b/i;
/** { kind: 'models'|'hf'|'download'|'use'|'updateCheck'|'updateApply'|'cleanup'|'sysInfo'|'hfKey', arg } ya da null */
export function hubMatch(t) {
  if (/^(?:modelleri?\s+(?:listele|göster|getir)|yüklü\s+modeller(?:i\s+göster)?|model\s+listesi|hangi\s+modeller\s+var)\s*[.!?]*$/i.test(t)) return { kind: 'models' };
  let m = t.match(/^(?:hugging\s*face['’]?(?:te|de|ta|da)?|hf['’]?(?:de|te)?|gguf)\s+(.+?)\s+(?:ara|bul)\s*[.!]*$/i);
  if (m) return { kind: 'hf', arg: m[1] };
  m = t.match(/^(.+?)\s+modelini\s+indir\s*[.!]*$/i) || (MODELISH.test(t) && t.match(/^(.+?)\s+indir\s*[.!]*$/i));
  if (m) return { kind: 'download', arg: m[1] };
  m = t.match(/^(.+?)\s+modelini\s+(?:kullan|yükle|başlat|seç)\s*[.!]*$/i) || (MODELISH.test(t) && t.match(/^(.+?)\s+(?:kullan|yükle|başlat)\s*[.!]*$/i));
  if (m) return { kind: 'use', arg: m[1] };
  if (/^(?:güncelleme\s+var\s+m[ıi]|güncellemeleri?\s+(?:denetle|kontrol\s+et)|sürüm\s+güncel\s+mi)\s*[.!?]*$/i.test(t)) return { kind: 'updateCheck' };
  if (/^(?:güncellemeyi\s+uygula|class['’]?[ıi]\s+güncelle)\s*[.!]*$/i.test(t)) return { kind: 'updateApply' };
  if (/^(?:diski\s+temizle|önbelleği\s+temizle|temizlik\s+yap|gereksiz\s+dosyaları\s+temizle)\s*[.!]*$/i.test(t)) return { kind: 'cleanup' };
  if (/^(?:sistem\s+(?:durumu|bilgisi)|tanılama|donanım(?:ım)?(?:\s+ne)?|bilgisayarım(?:ın)?\s+özellikleri)\s*[.!?]*$/i.test(t)) return { kind: 'sysInfo' };
  if (/(?:hugging\s*face|\bhf)\s+(?:anahtar|token)/i.test(t)) return { kind: 'hfKey' };
  return null;
}

/* ---------- Stüdyolar yazıyla: "ses stüdyosunu aç", dosyasız "yazıya dök", "<adres> kaynak ekle" ---------- */
export const STUDIO_NAMES = [[/^torrent/i, 'convert:torrent'], [/^(?:görsel|resim)/i, 'image'], [/^ses|^seslendirme/i, 'tts'], [/^yazıya\s+dök|^whisper|^transkripsiyon/i, 'stt'], [/^müzik/i, 'music'], [/^video/i, 'video'], [/^dönüştür/i, 'convert'], [/^web/i, 'web'], [/^model/i, 'models'], [/^sistem/i, 'system']];
export const STUDIO_OPEN = /^((?:görsel|resim|ses|seslendirme|yazıya\s+dökme?|whisper|transkripsiyon|müzik|video|dönüştür(?:me|ücü)?|torrent|web|model(?:ler)?|sistem))\s+(?:stüdyosu(?:nu)?|ayarları(?:nı)?|paneli(?:ni)?|sayfası(?:nı)?)(?:\s+(?:aç|göster|getir))?\s*[.!]*$/i;
export const studioOpen = (t) => { const o = t.match(STUDIO_OPEN); return o ? STUDIO_NAMES.find(([rx]) => rx.test(o[1]))?.[1] || null : null; };
export const STT_BARE = /^(?:bir\s+)?(?:(?:sesi|sesimi|videoyu|kaydı|dosyayı|ses dosyasını)\s+)?(?:yazıya\s+dök|transkripsiyon(?:\s+yap)?)(?:[ae]r\s*m[ıi]s[ıi]n|[üu]n|sene)?\s*[.!]*$/i;
export const URL_ADD = /(https?:\/\/[^\s<>"']+)/i;
export const URL_VERB = /(?:^|\s)(?:kaynak(?:\s+olarak)?\s+ekle|kaynağa\s+ekle|ekle|içe\s+aktar|oku|kaydet)\s*[.!]*$/i;
/* ---------- Torrent: ekli dosyalar + "torrent yap", .torrent + "aç / içinde ne var", yapıştırılmış magnet ---------- */
const ASK = '(?:\\s*(?:[aeıiuü]r\\s*m[ıiuü]s[ıiuü]n|[ae]bilir\\s*m[ıi]s[ıi]n))?';
export const TORRENT_MAKE = new RegExp(`(?:^|\\s)torrent(?:\\s+dosyası)?\\s*['’]?\\s*(?:y?[ae])?\\s+(?:yap|oluştur|hazırla|üret|çevir|dönüştür)${ASK}\\s*[.!?]*$|(?:^|\\s)torrent\\s+olarak\\s+(?:paylaş|hazırla|kaydet)${ASK}\\s*[.!?]*$`, 'i');
const TORRENT_INFO = /(?:^|\s)(?:aç|göster|incele|oku|listele|bilgi(?:si|leri|lerini)?|içinde(?:\s+ne)?|ne\s+var|nedir|bu\s+ne|ne\s+bu)(?=[\s.!?]|$)/i;
const isTorrentF = (f) => /\.torrent$/i.test(f?.name || '') || f?.type === 'application/x-bittorrent';
/** 'make' | 'info' | 'magnet' | 'studio' | null */
export function torrentIntent(text, files = []) {
  const t = String(text || '').trim();
  if (files.length) {
    if (files.every(isTorrentF)) return TORRENT_INFO.test(t) || /torrent/i.test(t) ? 'info' : null;
    return !files.some(isTorrentF) && TORRENT_MAKE.test(t) ? 'make' : null;
  }
  if (/magnet:\?/i.test(t)) return t.replace(/magnet:\?\S+/gi, '').trim().length <= 80 ? 'magnet' : null;
  return TORRENT_MAKE.test(t) ? 'studio' : null;
}
/* ---------- Wayback (Internet Archive): "example.com'u wayback'ten indir", "bu sayfanın arşivini kaynak ekle", web.archive.org bağlantısı ---------- */
const WB_WORD = /wayback|(?:web\.)?archive\.org|internet\s+arşiv|web\s+arşiv|arşiv(?:den|ten|indeki|lenmiş|deki|teki|ini|i|indeki\s+hali)(?![a-zçğıöşü])|(?:eski|geçmiş|önceki)\s+hal(?:i|ini|inden|leri(?:ni)?)(?![a-zçğıöşü])|(?:19|20)\d\d\S*\s+(?:yılındaki\s+|senesindeki\s+|tarihindeki\s+)?hal(?:i|ini)(?![a-zçğıöşü])/i;
const WB_DL = new RegExp(`(?:^|\\s)(?:indir|çek|kaydet|yedekle|getir|al|zip(?:le)?|zip\\s+yap|zip\\s+olarak\\s+(?:indir|ver))${ASK}\\s*[.!?]*$`, 'i');
const WB_SRC = new RegExp(`(?:^|\\s)(?:kaynak(?:\\s+olarak)?\\s+ekle|kaynağa\\s+ekle|kaynaklara\\s+ekle)${ASK}\\s*[.!?]*$`, 'i');
const WB_OPEN = /^(?:wayback|wayback\s+machine|web\s+arşivi|internet\s+arşivi)(?:\s+(?:indirici(?:si|sini|yi)?|stüdyosu(?:nu)?|paneli(?:ni)?|aracı(?:nı)?))?(?:\s+(?:aç|göster|getir))?\s*[.!]*$/i;
const WB_SITE = /(?:^|[\s'’])(?:site(?:yi|sini|nin|si)?|tamamını|tümünü|bütününü|komple|tüm\s+(?:site|sayfalar)|bütün\s+(?:site|sayfalar)|sayfaları(?:nı)?)(?![a-zçğıöşü])/i;
const WB_PAGE = /(?:^|[\s'’])(?:bu\s+)?sayfa(?:yı|sını|nın|sı)?(?![a-zçğıöşü])|(?:^|\s)tek\s+sayfa/i;
const WB_HOST = /https?:\/\/\S+|(?:^|[\s(«"“'])(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}|\d{1,3}(?:\.\d{1,3}){3}|localhost)(?:[/:'’]\S*)?/i;
const WB_LIST = /hangi\s+(?:tarih|yıl|gün|zaman)|ne\s+zaman(?:lar)?\s+(?:arşivlen|kaydedil|kopyalan)|kaç\s+(?:kopya|kez|defa|kere|kayıt)|(?:kopya|kayıt|tarih|sürüm)(?:lar|ler)?(?:ı|i|ını|ini)?\s+(?:listele|göster|sırala|say)|arşiv\s+(?:geçmiş|tarih|kopya|takvim)\S*|(?:geçmiş|takvim)(?:i|ini)\s+(?:göster|listele)/i;
const WB_HELP = /^(?:wayback|wayback\s+machine|web\s+arşivi|internet\s+arşivi)(?:['’]?(?:i|ı|te|ten|e|a))?\s+(?:nasıl\s+(?:kullanılır|çalışır)|ne\s+yapabilir|yardım|komutlar(?:ı)?)\s*[?.!]*$/i;
const KIND_WORDS = { assets: /görsel|resim|foto|(?:^|\s)stil|css|betik/i, docs: /pdf|belge|doküman|döküman|makale/i, media: /podcast|mp3|(?:^|\s)ses(?:ler|leri|li)?(?![a-zçğıöşü])|video/i };
const KIND_ALONG = /(?:pdf|belge|doküman|döküman|makale|görsel|resim|foto|ses|video|podcast|mp3)\S*?(?:y?la|y?le)(?![a-zçğıöşü])|(?:ile|birlikte|dahil|beraber)(?![a-zçğıöşü])/i;
/** Yazılandan dosya türleri (adres çıkarılmış metinden). "PDF'leri indir" → yalnız belgeler; "PDF'leriyle indir" → sayfalar + belgeler. */
function wbKinds(t) {
  if (/her\s+şey|tüm\s+dosya|bütün\s+dosya/i.test(t)) return null;
  if (/(?:yalnız(?:ca)?|sadece)\s+(?:sayfa|metin|html)/i.test(t)) return ['pages'];
  const found = Object.keys(KIND_WORDS).filter((k) => KIND_WORDS[k].test(t));
  if (!found.length) return ['pages', 'assets'];
  const set = new Set(KIND_ALONG.test(t) ? ['pages', 'assets', ...found] : found);
  return ['pages', 'assets', 'docs', 'media'].filter((k) => set.has(k));
}
/**
 * Dönen: { mode: 'site' | 'page' | 'source' | 'list' | 'help', kinds?: string[] | null, last?: true } ya da null
 *  last: adres yazılmamış; sohbetteki son adres kullanılır ("2010 halini indir", "hangi tarihler var")
 */
export function waybackIntent(text) {
  const t = String(text || '').trim(); if (!t || t.length > 400) return null;
  if (WB_OPEN.test(t) || WB_HELP.test(t)) return { mode: 'help' };
  const wbUrl = /(?:web\.)?archive\.org\/web\/\S+/i.test(t);
  const listy = WB_LIST.test(t) && (WB_WORD.test(t) || /arşiv\s+(?:geçmiş|tarih|kopya|takvim)/i.test(t) || wbUrl);
  if (!wbUrl && !WB_WORD.test(t) && !listy) return null;
  /* adres en sonda olabilir ("… kaynak ekle https://…"); seçenekler de ("… indir, bağlantıları düzeltme") */
  const bare = wbChatOptions(t).rest.replace(/\s+(?:https?:\/\/|(?:web\.)?archive\.org\/web\/)\S+\s*$/i, '').replace(/[\s,;]+$/, '').trim();
  const src = WB_SRC.test(bare), dl = !src && WB_DL.test(bare);
  if (!src && !dl && !listy) return null;
  const rest = t.replace(/(?:https?:\/\/)?(?:web\.)?archive\.org(?!\/web\/)/gi, ' ');
  const host = rest.match(WB_HOST);
  if (src) return host ? { mode: 'source' } : { mode: 'source', last: true }; /* "bu sayfanın arşivini kaynak ekle": sohbetteki son adres */
  if (listy && !dl) return host ? { mode: 'list' } : { mode: 'list', last: true };
  const words = host ? rest.replace(host[0], ' ') : rest;
  const kinds = wbKinds(words);
  if (!host) return { mode: WB_PAGE.test(t) ? 'page' : 'site', kinds: WB_PAGE.test(t) ? null : kinds, last: true };
  const pathy = (() => { const u = host[0].trim().replace(/^[(«"“']/, ''); const m = u.replace(/^https?:\/\//i, '').replace(/^(?:web\.)?archive\.org\/web\/[^/]*\/+(?:https?:\/+)?/i, '').match(/^[^/]+(\/\S*)?$/); return m?.[1] && m[1] !== '/' ? m[1] : ''; })();
  let scope = WB_SITE.test(t) || (kinds && !kinds.includes('pages')) ? 'site' : WB_PAGE.test(t) ? 'page' : pathy && !/\/$/.test(pathy.replace(/[.,;:!?)'’]+$/, '')) ? 'page' : wbUrl && pathy === '' ? 'page' : 'site';
  if (wbUrl && !WB_SITE.test(t)) scope = 'page';
  return { mode: scope, kinds: scope === 'page' ? null : kinds };
}
export const CONV_RX = /(?:^|\s)(png|jpe?g|webp|pdf|txt|md|wav|metne|metin|markdown)\s*['’]?\s*(?:y?[ae]|ya|ye|e|a|a?\s*olarak)?\s+(?:çevir|dönüştür)\s*[.!]*$/i;

/* ---------- Doğal stüdyo emirleri (ajan eşleşmezse son çare) ---------- */
export const NAT = [
  [/^(?:görsel|resim|fotoğraf|illüstrasyon|çizim)\s+(?:üret|oluştur|çiz|yap)(?=[\s:,-]|$)\s*[:,-]?\s*(.*)$/i, 'image'],
  [/^(.{3,}?)\s+(?:resmi(?:ni)?|görseli(?:ni)?|fotoğrafı(?:nı)?|çizimi(?:ni)?)\s+(?:çiz|oluştur|üret|yap)\s*[.!]*$/i, 'image'],
  [/^(.{3,}?)\s+çiz\s*[.!]*$/i, 'image'],
  [/^(.{3,}?)\s+(?:videosu(?:nu)?)\s+(?:oluştur|üret|yap|çek)\s*[.!]*$/i, 'video'],
  [/^(.{3,}?)\s+(?:müziği(?:ni)?|müzik|şarkısı(?:nı)?|şarkı)\s+(?:oluştur|üret|yap|bestele)\s*[.!]*$/i, 'music'],
  [/^(?:bunu|son cevabı|cevabı|onu)\s+seslendir\s*[.!]*$/i, 'tts', ''],
  [/^seslendir\s*[:,-]\s*(.+)$/i, 'tts'],
  [/^(?:web(?:'?de|’?de)|internette|google'?da)\s+(.{2,}?)\s+(?:ara|araştır)\s*[.!]*$/i, 'web'],
];
export function natMatch(t) {
  for (const [rx, kind, fixed] of NAT) { const m = t.match(rx); if (m) return { kind, arg: fixed ?? m[1].trim() }; }
  return null;
}

/** Yönlendiricinin vereceği kararı söyler (sınamalar ve tanılama için; app.js aynı sırayı izler).
 *  ctx: { files: [{name,type,img}], hasChatImage, sciMode: 'off'|'fast'|'deep', match: (t,{files}) => {pluginId,score} }
 *  Dönen: 'sci:fast' | 'tool:map' | 'hub:models' | 'studio:tts' | 'stt' | 'url' | 'edit:chat' | 'agent:<id>' | 'nat:<kind>' | 'chat' */
export function classify(text, ctx = {}) {
  const t = ctx.noRestore ? String(text || '').trim() : trRestore(String(text || '').trim());
  const files = ctx.files || [];
  if (!t || t.length > 400) return 'chat';
  if (/^(?:görev|kodlama görevi|yeni görev)\s*[:：]\s*\S/i.test(t)) return 'task';
  const sci = files.length ? null : ctx.sciMode && ctx.sciMode !== 'off' ? ctx.sciMode : sciIntent(t);
  if (sci) return 'sci:' + sci;
  if (!files.length) { const tool = toolMatch(t); if (tool) return 'tool:' + tool; }
  const imgs = files.filter((f) => f.img || /^image\//.test(f.type || ''));
  const src = sourceIntent(t, files); if (src) return 'source:' + src.kind;
  const tor = torrentIntent(t, files); if (tor) return 'torrent:' + tor;
  const wb = files.length ? null : waybackIntent(t); if (wb) return 'wayback:' + wb.mode;
  if (imgs.length && !CONV_RX.test(t) && !editRequest(t, { hasImage: true }) && ctx.vision) return 'vision';
  if (files.length && CONV_RX.test(t)) return 'convert';
  const hub = hubMatch(t); if (hub) return 'hub:' + hub.kind;
  const so = studioOpen(t); if (so) return 'studio:' + so;
  if (!files.length && STT_BARE.test(t)) return 'stt';
  const u = t.match(URL_ADD); if (u && URL_VERB.test(t) && !/youtu\.?be/i.test(u[1])) return 'url';
  if (!imgs.length && ctx.hasChatImage && editRequest(t, { hasImage: true })) return 'edit:chat';
  const route = ctx.match?.(t, { files });
  if (route && route.score >= 8) return 'agent:' + route.pluginId;
  const nat = natMatch(t); if (nat) return 'nat:' + nat.kind;
  return 'chat';
}

/* sınamalarda kullanılan ayrıntılı çözümleyiciler */
export { imageRequest, videoRequest, editRequest };
