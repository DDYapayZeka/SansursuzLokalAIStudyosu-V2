/* Sesli sohbet denetleyicisi (modüler: dinle → yazıya dök → cevap → konuş).
   Gerçek zamanlı tam çift yönlü değil: konuşurken dinlemez; kullanıcı söz kesmek için mikrofona dokunur (bargeIn).
   Bağdaştırıcılar ayrı: listen (mikrofon + STT), reply (sohbet modeli/ajanlar), prepare/play ya da speak (TTS).
   Kararlılık kuralları:
   - Model cevabı yazarken biten her cümle hemen seslendirilir (bütün cevabı beklemez); sıradaki cümlenin sesi önceden hazırlanır.
   - Sessizlik hata değildir: sessizce yeniden dinlenir; üst üste çok sessizlikte "Beklemede"ye geçilir (pil ve mikrofon boşa harcanmaz).
   - Geçici hatalar (ağ, sunucu) birkaç kez yeniden denenir; yumuşak hatalar söylenir ve dinlemeye dönülür.
   DOM'a dokunmaz; Node'da test edilir. */
export const VSTATE = Object.freeze({ idle: 'idle', listening: 'listening', thinking: 'thinking', speaking: 'speaking', paused: 'paused', error: 'error', denied: 'denied' });
export const VLABEL = { idle: 'Kapalı', listening: 'Dinliyor', thinking: 'Düşünüyor', speaking: 'Konuşuyor', paused: 'Beklemede', error: 'Hata', denied: 'Mikrofon izni yok' };

/** Seviye akışından "konuşma bitti mi" kararı: konuşma duyulduktan sonra silenceMs boyunca eşik altı kalırsa biter. */
export function createSilenceTracker({ threshold = 0.04, silenceMs = 1200 } = {}) {
  let quietSince = null;
  const t = {
    heardSpeech: false,
    feed(level, now) {
      if (level >= threshold) { t.heardSpeech = true; quietSince = null; return false; }
      if (!t.heardSpeech) return false;
      if (quietSince == null) { quietSince = now; return false; }
      return now - quietSince > silenceMs;
    },
  };
  return t;
}

/** Markdown cevabı sesli okunacak düz metne çevirir. Akış sırasında (final=false) kapanmamış kod bloğu ve yarım bağlantı atılır.
    Satır sonları korunur (cümle sınırı sayılır). */
export function speakable(text, final = true) {
  let s = String(text || '');
  s = s.replace(/```[\s\S]*?```/g, ' ').replace(/```[\s\S]*$/, ''); /* kapanmamış kod bloğu (akışta ya da yarıda kesilmiş cevapta) okunmaz */
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\d+\](?:\[\d+\])*/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+•]|\d{1,3}[.)])\s+/gm, '')
    .replace(/[*_`#>|~]/g, '')
    .replace(/\p{Extended_Pictographic}️?/gu, '')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ +([.,!?…;:])/g, '$1')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n');
  return final ? s.trim() : s.replace(/^\s+/, '');
}

/** Metnin `from` konumundan sonrasında biten cümleleri ayırır. final=true ise kalan her şey de verilir.
    Rakamdan sonraki nokta ("3. sınıf") cümle sonu sayılmaz; çok kısa parçalar sonrakiyle birleşir; sınırsız uzun parça virgülden bölünür. */
export function takeSentences(text, from = 0, final = false, { min = 14, max = 220 } = {}) {
  const parts = []; let pos = from; const s = String(text || '');
  const END = /(?:[.!?…]+["'”’)\]]*)(?=\s)|\n/g;
  let start = pos;
  END.lastIndex = pos;
  for (let m; (m = END.exec(s));) {
    const at = m.index + m[0].length;
    if (m[0][0] === '.' && /\d/.test(s[m.index - 1] || '') && m[0] !== '\n') continue;
    if (s.slice(start, at).trim().length < min && !(m[0] === '\n' && s.slice(start, at).trim().length >= 3)) continue;
    const p = s.slice(start, at).trim(); if (p) parts.push(p);
    start = at; pos = at;
  }
  if (final) { const p = s.slice(start).trim(); if (p) parts.push(p); return { parts, next: s.length }; }
  /* uzun ve hâlâ bitmemiş: gecikme olmasın diye virgülden ya da boşluktan böl */
  while (s.length - start > max) {
    const win = s.slice(start, start + max);
    let cut = Math.max(win.lastIndexOf(', '), win.lastIndexOf('; '), win.lastIndexOf(': '));
    if (cut < min) cut = win.lastIndexOf(' ');
    if (cut < min) break;
    parts.push(win.slice(0, cut + 1).trim()); start += cut + 1;
  }
  return { parts, next: start };
}

/** Whisper sessiz/gürültülü kayıtta altyazı kalıpları uydurur; bunlar kullanıcının sözü sayılmaz. */
export function isSttHallucination(text) {
  const t = String(text || '').trim().toLocaleLowerCase('tr-TR'); /* büyük "İ" /i bayrağıyla eşleşmez */
  if (!t) return true;
  if (/^[\s.,!?…\-–—"'()[\]]*$/.test(t)) return true;
  return [
    /altyaz[ıi]\s*m\.?\s*k\.?/i, /altyaz[ıi]lar?\s*(?:by|:)/i, /izlediğiniz\s+için\s+teşekkür/i, /abone\s+ol(?:mayı|un|ursanız)/i,
    /beğen(?:meyi|in)\s+ve\s+abone/i, /thanks?\s+(?:you\s+)?for\s+watching/i, /subtitles?\s+by/i, /^\s*[[(]?(?:müzik|music|alkış|applause|sessizlik|silence)[\])]?\.?\s*$/i,
  ].some((rx) => rx.test(t));
}

/** Türkçe TTS sesi seçer: cihazdaki (çevrimdışı) ses ve doğal/nöral sesler öne alınır. Türkçe ses yoksa null. */
export function pickTurkishVoice(voices) {
  const tr = [...(voices || [])].filter((v) => /^tr(?:[-_]|$)/i.test(v?.lang || ''));
  if (!tr.length) return null;
  const score = (v) => (v.localService ? 2 : 0) + (/natural|neural|enhanced|premium|online|google/i.test(v.name || '') ? 1 : 0) + (/^tr[-_]tr$/i.test(v.lang) ? 0.5 : 0);
  return tr.sort((a, b) => score(b) - score(a))[0];
}

/** Sıralı ses kuyruğu: prepare (ör. sunucudan ses dosyası) hemen başlar, play sırayla yapılır. */
export function createSpeechQueue({ prepare = (t) => t, play, signal, onStart = () => {} }) {
  const items = []; let running = null; let error = null; let started = false; let count = 0;
  const pump = async () => {
    try {
      while (items.length && !error) {
        const h = await items.shift();
        if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');
        if (!started) { started = true; onStart(); }
        await play(h, { signal });
      }
    } catch (e) { error = e; items.length = 0; }
    finally { running = null; }
  };
  return {
    push(text) {
      if (error || signal?.aborted || !String(text || '').trim()) return;
      count++;
      const p = Promise.resolve().then(() => prepare(text, { signal })); p.catch(() => {});
      items.push(p);
      if (!running) running = pump();
    },
    get count() { return count; },
    async drain() { while (running) await running; if (error) throw error; },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* iptal edilince bağdaştırıcının bitmesi beklenmez (takılan model ya da tanıyıcı oturumu kilitlemesin) */
const race = (p, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(new DOMException('İptal edildi', 'AbortError'));
  const ab = () => reject(new DOMException('İptal edildi', 'AbortError'));
  signal.addEventListener('abort', ab, { once: true });
  Promise.resolve(p).then(resolve, reject).finally(() => signal.removeEventListener('abort', ab));
});
const isAbort = (e) => e?.name === 'AbortError';
/* tarayıcının İngilizce mikrofon hataları kullanıcıya Türkçe ve ne yapacağını söyleyerek gösterilir */
const NO_MIC = 'Mikrofon bulunamadı. Cihazda çalışan bir mikrofon olduğundan emin olup yeniden dene; yazıyla sohbet çalışmaya devam eder.';
const BUSY_MIC = 'Mikrofon şu an başka bir uygulamada kullanılıyor (ör. arama ya da kayıt). O uygulamayı kapatıp yeniden dene.';
const MIC_ERR = { NotFoundError: NO_MIC, DevicesNotFoundError: NO_MIC, OverconstrainedError: NO_MIC, NotReadableError: BUSY_MIC, TrackStartError: BUSY_MIC };
export const voiceErrorText = (e) => MIC_ERR[e?.name] || String(e?.message || e || 'Bilinmeyen hata');
const isDenied = (e) => e?.name === 'NotAllowedError' || e?.name === 'SecurityError' || /permission|izin/i.test(String(e?.message || ''));

export function createVoiceSession({
  listen, reply, speak, prepare, play, onState = () => {},
  gapMs = 0, minListenMs = 0, maxEmpty = 8, retries = 2,
}) {
  const doPlay = play || ((h, o) => speak(h, o));
  let ctl = null; let alive = false; let empty = 0; let fails = 0;
  const s = { state: VSTATE.idle, message: '', heard: '', partial: '', answer: '' };
  const set = (state, extra = {}) => { Object.assign(s, { state, ...extra }); onState({ ...s }); };
  const turn = async (signal) => {
    set(VSTATE.listening, { message: s.state === VSTATE.listening ? s.message : '', partial: '' });
    const t0 = Date.now();
    const raw = String(await race(listen({ signal, onPartial: (p) => { if (alive && !signal.aborted && s.state === VSTATE.listening) set(VSTATE.listening, { partial: String(p || '') }); } }), signal) || '').trim();
    if (!alive || signal.aborted) return;
    fails = 0;
    if (isSttHallucination(raw)) {
      if (++empty >= maxEmpty) { alive = false; set(VSTATE.paused, { partial: '', message: 'Bir süredir ses duyulmadı; devam etmek için mikrofona dokun.' }); return; }
      if (Date.now() - t0 < minListenMs) await sleep(minListenMs); /* hemen biten dinleme döngüyü kızdırmasın */
      return;
    }
    empty = 0;
    set(VSTATE.thinking, { heard: raw, partial: '', answer: '', message: '' });
    const q = createSpeechQueue({ prepare, play: doPlay, signal, onStart: () => { if (alive && !signal.aborted) set(VSTATE.speaking); } });
    /* akış: hangi balonun metni, ne kadarı söylendi */
    let key = null; let raw0 = ''; let said = 0; let text = '';
    const feed = (t, k, final) => {
      if (k !== key) { if (key != null && raw0) feed(raw0, key, true); key = k; said = 0; }
      raw0 = t; text = speakable(t, final);
      if (text.length < said) said = 0; /* metin baştan yazıldı */
      const r = takeSentences(text, said, final); said = r.next;
      if (r.parts.length) s.answer = text;
      r.parts.forEach((p) => q.push(p));
    };
    const answer = String(await race(reply(raw, { signal, onText: (t, k = 'live') => { if (alive && !signal.aborted) feed(String(t || ''), k, false); } }), signal) || '').trim();
    if (!alive || signal.aborted) return;
    if (answer) {
      const fin = speakable(answer, true);
      /* aynı balonsa yalnız kalan kısım söylenir; farklı bir mesajsa (ör. araç/komut sonucu) önceki akış bitirilir, sonra bu söylenir */
      if (key != null && fin.startsWith(text.slice(0, said || text.length).trim())) feed(answer, key, true);
      else feed(answer, '__final', true);
      s.answer = fin;
    } else if (key != null && raw0) feed(raw0, key, true);
    await q.drain();
    if (gapMs) await sleep(gapMs); /* hoparlörün kuyruğu mikrofona girmesin */
  };
  const loop = async () => {
    while (alive) {
      ctl = new AbortController(); const { signal } = ctl;
      try { await turn(signal); }
      catch (e) {
        if (!alive) return;
        if (signal.aborted) continue; /* söz kesme: yeniden dinle */
        if (isAbort(e)) { await sleep(150); continue; } /* oynatma yarıda kesildi vb.: döngü boşa dönmesin */
        if (isDenied(e)) { alive = false; set(VSTATE.denied, { partial: '', message: 'Mikrofon izni verilmedi. Tarayıcının adres çubuğundan izin verip yeniden dene; yazıyla sohbet çalışmaya devam eder.' }); return; }
        if (e?.soft) { set(VSTATE.listening, { partial: '', message: String(e.message || e) }); continue; }
        if (e?.transient && fails < retries) { fails++; set(VSTATE.listening, { partial: '', message: `Bağlantı aksadı, yeniden deneniyor (${fails}/${retries})…` }); await sleep(600 * fails); continue; }
        alive = false;
        set(VSTATE.error, { partial: '', message: voiceErrorText(e) });
        return;
      }
    }
  };
  return {
    get state() { return s.state; },
    get message() { return s.message; },
    get partial() { return s.partial; },
    start() { if (alive) return; alive = true; empty = 0; fails = 0; loop(); },
    stop() { alive = false; ctl?.abort(); set(VSTATE.idle, { message: '', partial: '' }); },
    /** konuşurken ya da düşünürken: o anki cevabı/oynatmayı kes ve hemen dinlemeye geç */
    bargeIn() { if (alive && (s.state === VSTATE.speaking || s.state === VSTATE.thinking)) ctl?.abort(); },
  };
}
