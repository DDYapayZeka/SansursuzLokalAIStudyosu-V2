/* Sohbet kutusunda mikrofon (sesli sohbet), ekran paylaşımı ve kamera.
   - Mikrofon/kamera/ekran yalnız düğmeye basınca, tarayıcının izin penceresiyle açılır; izin yoksa hiçbir şey başlatılmaz.
   - Ses yalnız yazıya dökülene kadar bellekte tutulur; ekran/kamera tek kare alınır ve akış hemen kapatılır. Kalıcı kayıt yok.
   - Sesli sohbet modülerdir (dinle → Whisper/tarayıcı konuşma tanıma → sohbet → Türkçe ses); tam çift yönlü değildir ve bunu söyler.
   - Konuşurken söylenenler şeritte canlı yazılır; cevap model yazarken cümle cümle seslendirilir; ekran açık tutulur (Wake Lock). */
import { createVoiceSession, createSilenceTracker, pickTurkishVoice, VSTATE, VLABEL } from './voice.js';

const A = () => window.defterApp;
const $ = (s) => document.querySelector(s);
const toast = (t) => A()?.toast?.(t);
const sv = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  mic: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  screen: sv('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  cam: sv('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
};

/* ---------- bağdaştırıcılar ---------- */
let stream = null;
const sttMode = async () => {
  const H = window.defterHub;
  if (H?.gen?.apiCaps?.().stt) return 'whisper';
  try { if ((await H?.server?.())?.ok) return 'whisper'; } catch {}
  return (window.SpeechRecognition || window.webkitSpeechRecognition) ? 'browser' : '';
};
const abortErr = () => new DOMException('İptal edildi', 'AbortError');
const transient = (msg) => Object.assign(new Error(msg), { transient: true });
/* sekme arka plandayken mikrofon açılmaz: öne gelene kadar bekle */
const whenVisible = (signal) => (document.visibilityState !== 'hidden' ? Promise.resolve() : new Promise((resolve, reject) => {
  const on = () => { if (document.visibilityState !== 'hidden') { document.removeEventListener('visibilitychange', on); resolve(); } };
  document.addEventListener('visibilitychange', on);
  signal.addEventListener('abort', () => { document.removeEventListener('visibilitychange', on); reject(abortErr()); }, { once: true });
}));
const audioName = (type) => `ses.${/mp4|m4a|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : /wav/.test(type) ? 'wav' : 'webm'}`;

async function listenWhisper({ signal }) {
  await whenVisible(signal);
  if (!stream || stream.getAudioTracks().every((t) => t.readyState === 'ended')) stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const rec = new MediaRecorder(stream); const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const an = ac.createAnalyser(); an.fftSize = 1024;
  ac.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize); const t0 = performance.now();
  /* ilk 0,4 sn ortam gürültüsü ölçülür; eşik ona göre (gürültülü odada da susunca biter) */
  let tr = null; let noise = 0; let nN = 0;
  const blob = await new Promise((resolve, reject) => {
    let done = false;
    const finish = (err) => { if (done) return; done = true; clearInterval(iv); signal.removeEventListener('abort', onAbort); rec.onstop = () => { ac.close().catch(() => {}); err ? reject(err) : resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); }; try { rec.stop(); } catch { rec.onstop(); } };
    const onAbort = () => finish(abortErr());
    signal.addEventListener('abort', onAbort, { once: true });
    rec.start(250);
    const iv = setInterval(() => {
      an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; const lvl = Math.sqrt(sum / buf.length);
      level(lvl);
      const t = performance.now() - t0;
      if (!tr) { noise += lvl; nN++; if (t >= 400) tr = createSilenceTracker({ threshold: Math.min(0.08, Math.max(0.02, (noise / nN) * 2.5)), silenceMs: 1100 }); return; }
      if (tr.feed(lvl, t) || t > 30000 || (!tr.heardSpeech && t > 12000)) finish();
    }, 100);
  });
  level(0);
  if (!blob.size || !tr?.heardSpeech) return ''; /* sessizlik Whisper'a gönderilmez (sessizlikte altyazı uydurur) */
  try { return await A().transcribe(blob, { name: audioName(blob.type), language: 'tr' }); }
  catch (e) { if (signal.aborted) throw abortErr(); throw transient(`Yazıya dökülemedi: ${e?.message || e}`); }
}

async function listenBrowser({ signal, onPartial }) {
  await whenVisible(signal);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  return new Promise((resolve, reject) => {
    const r = new SR(); r.lang = 'tr-TR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let fin = ''; let mid = ''; let settled = false; let idle = 0;
    const text = () => `${fin} ${mid}`.replace(/\s+/g, ' ').trim();
    const done = (fn) => { if (settled) return; settled = true; clearTimeout(idle); clearTimeout(cap); clearTimeout(kill); signal.removeEventListener('abort', onAbort); fn(); };
    /* bazı telefonlarda onend gecikir ya da hiç gelmez: son sözden sonra kendimiz bitiririz */
    const quiet = (ms) => { clearTimeout(idle); idle = setTimeout(() => { try { r.stop(); } catch {} }, ms); };
    const cap = setTimeout(() => { try { r.stop(); } catch {} }, 25000);
    const kill = setTimeout(() => { try { r.abort(); } catch {} done(() => resolve(text())); }, 28000);
    const onAbort = () => { try { r.abort(); } catch {} done(() => reject(abortErr())); };
    signal.addEventListener('abort', onAbort, { once: true });
    r.onresult = (e) => {
      fin = ''; mid = '';
      for (const x of e.results) { const t = x[0]?.transcript || ''; if (x.isFinal) fin += ` ${t}`; else mid += ` ${t}`; }
      onPartial?.(text());
      quiet(mid.trim() ? 2500 : 900);
    };
    r.onerror = (e) => {
      const c = e.error;
      if (c === 'no-speech' || c === 'aborted') return; /* sessizlik: onend boş metinle biter, yeniden dinlenir */
      if (c === 'not-allowed') return done(() => reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })));
      if (c === 'service-not-allowed') return done(() => reject(new Error('Bu tarayıcıda konuşma tanıma hizmeti kapalı. PC’de yerel sunucuyla (Whisper) ya da başka bir tarayıcıyla dene; yazıyla sohbet çalışıyor.')));
      if (c === 'network') return done(() => reject(transient('Konuşma tanıma internete ulaşamadı. Telefon tarayıcısının konuşma tanıması çevrim içi çalışır; çevrimdışı konuşmak için PC’de yerel sunucuyu (Whisper) kullan.')));
      if (c === 'audio-capture') return done(() => reject(new Error('Mikrofon bulunamadı ya da başka bir uygulama kullanıyor.')));
      if (c === 'language-not-supported') return done(() => reject(new Error('Bu tarayıcının konuşma tanıması Türkçeyi desteklemiyor.')));
      done(() => reject(transient(`Konuşma tanıma hatası: ${c}`)));
    };
    r.onend = () => done(() => resolve(text()));
    try { r.start(); } catch (e) { done(() => reject(transient(`Konuşma tanıma başlatılamadı: ${e?.message || e}`))); }
  });
}

/* ---------- konuşma (TTS) ---------- */
let tts = ''; let audioEl = null; let trVoice; let voiceWarned = false; let prep = Promise.resolve();
const hasSynth = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
const SILENT_WAV = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
/* telefonda ses ancak dokunuşla açılır: ilk dokunuşta sessiz bir ses çalınır, sonraki cevaplar aynı oynatıcıdan çalar */
function unlockAudio() {
  try { audioEl = audioEl || new Audio(); audioEl.src = SILENT_WAV; audioEl.play()?.catch?.(() => {}); } catch {}
  try { if (hasSynth()) { speechSynthesis.resume?.(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch {}
}
const ttsRoute = async () => {
  const G = window.defterHub?.gen;
  try { if (G?.speech && (G.apiCaps?.().tts || (await window.defterHub.server?.())?.ok)) return 'gen'; } catch {}
  return hasSynth() ? 'browser' : '';
};
async function turkishVoice() {
  if (trVoice !== undefined) return trVoice;
  let vs = speechSynthesis.getVoices();
  if (!vs.length) {
    await new Promise((r) => { const t = setTimeout(r, 1500); speechSynthesis.addEventListener?.('voiceschanged', () => { clearTimeout(t); r(); }, { once: true }); });
    vs = speechSynthesis.getVoices();
  }
  if (!vs.length) return null; /* listeyi henüz vermedi: sonra yeniden sorulur */
  trVoice = pickTurkishVoice(vs);
  if (!trVoice && !voiceWarned) { voiceWarned = true; toast('Bu cihazda Türkçe okuma sesi bulunamadı; cevaplar başka bir sesle okunabilir. Cihaz ayarlarından Türkçe metin okuma sesi yükleyebilirsin.'); }
  return trVoice;
}
/* cümleler sırayla hazırlanır (sunucuya aynı anda yığılmaz), oynatma bir öncekini beklerken sonraki hazırlanır */
function prepareSpeech(text, { signal }) {
  const t = String(text).slice(0, 600);
  const job = prep.then(async () => {
    if (signal.aborted) throw abortErr();
    if (tts === 'gen') {
      try { const r = await window.defterHub.gen.speech({ text: t }, () => {}, signal); if (r?.audio || r?.blob) return { audio: r.audio, blob: r.blob, text: t }; }
      catch (e) { if (signal.aborted) throw abortErr(); }
      if (tts === 'gen' && hasSynth()) { tts = 'browser'; toast('Ses modeli yanıt vermedi; tarayıcının sesiyle devam ediyorum.'); }
    }
    return { text: t };
  });
  prep = job.catch(() => {});
  return job;
}
function playAudio(h, signal) {
  const url = h.audio || URL.createObjectURL(h.blob); const au = audioEl || (audioEl = new Audio());
  return new Promise((resolve, reject) => {
    const end = (fn) => { au.onended = au.onerror = null; signal.removeEventListener('abort', ab); if (h.blob) URL.revokeObjectURL(url); fn(); };
    const ab = () => { try { au.pause(); } catch {} end(() => reject(abortErr())); };
    au.onended = () => end(resolve);
    au.onerror = () => end(() => reject(new Error('Ses çalınamadı.')));
    signal.addEventListener('abort', ab, { once: true });
    au.src = url;
    Promise.resolve(au.play()).catch((e) => end(() => reject(e)));
  });
}
async function speakBrowser(text, signal) {
  if (!hasSynth()) return;
  const v = await turkishVoice();
  if (signal.aborted) throw abortErr();
  await new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text); u.lang = v?.lang || 'tr-TR'; if (v) u.voice = v;
    let over = false;
    const fin = (fn) => { if (over) return; over = true; clearTimeout(dog); signal.removeEventListener('abort', ab); fn(); };
    const ab = () => { speechSynthesis.cancel(); fin(() => reject(abortErr())); };
    u.onend = () => fin(resolve); u.onerror = () => fin(resolve);
    const dog = setTimeout(() => { speechSynthesis.cancel(); fin(resolve); }, 4000 + text.length * 110); /* bazı tarayıcılar onend göndermez */
    signal.addEventListener('abort', ab, { once: true });
    if (speechSynthesis.paused) speechSynthesis.resume();
    speechSynthesis.speak(u);
  });
}
async function playSpeech(h, { signal }) {
  if (h.audio || h.blob) {
    try { return await playAudio(h, signal); }
    catch (e) { if (signal.aborted || e?.name === 'AbortError') throw abortErr(); } /* çalınamadıysa (ör. otomatik oynatma engeli) tarayıcı sesiyle söyle */
  }
  return speakBrowser(h.text, signal);
}
/* cevap: sohbete yazılır (kullanıcının sözü de balon olur); model yazarken metin cümle cümle seslendirilir */
async function replyVoice(t, { signal, onText }) {
  const onLive = (e) => { const d = e.detail || {}; onText(d.text || '', d.id); };
  const cut = () => A()?.abortTasks?.('Söz kesildi'); /* söz kesilince model de dursun, sonraki tur "işlem sürüyor"a takılmasın */
  window.addEventListener('defter:live', onLive);
  signal.addEventListener('abort', cut, { once: true });
  try { return await A().submitText(t, { voice: true }); }
  catch (e) { if (e?.code === 'BUSY') throw Object.assign(new Error('Önceki iş hâlâ sürüyor; bitince yeniden söyle ya da “Kes”e bas.'), { soft: true }); throw e; }
  finally { window.removeEventListener('defter:live', onLive); signal.removeEventListener('abort', cut); }
}

/* ekran kararmasın (telefonda konuşurken ekran kapanınca mikrofon da kapanır) */
let wake = null;
async function keepAwake(on) {
  try {
    if (on && !wake && navigator.wakeLock && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener?.('release', () => { wake = null; }); }
    else if (!on && wake) { const w = wake; wake = null; await w.release(); }
  } catch { wake = null; }
}

/* ---------- arayüz ---------- */
let session = null; let bar = null;
const level = (l) => { const m = bar?.querySelector('.vcLvl i'); if (m) m.style.transform = `scaleX(${Math.min(1, l * 8).toFixed(3)})`; };
function ensureBar() {
  if (bar) return bar;
  bar = document.createElement('div'); bar.className = 'vcBar'; bar.hidden = true; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
  bar.innerHTML = '<span class="vcDot" aria-hidden="true"></span><b class="vcS"></b><span class="vcLvl" aria-hidden="true" hidden><i></i></span><span class="vcT"></span><button type="button" class="vcInfo">Modüler mod · tam çift yönlü değil</button><button type="button" class="vcCut" hidden>Kes</button><button type="button" class="vcOff">Kapat</button>';
  bar.querySelector('.vcInfo').onclick = () => window.defterModels?.open('live');
  bar.querySelector('.vcCut').onclick = () => session?.bargeIn();
  bar.querySelector('.vcOff').onclick = () => stop();
  $('#composer')?.before(bar);
  return bar;
}
const IDLE_STATES = [VSTATE.idle, VSTATE.error, VSTATE.denied, VSTATE.paused];
function paint(s) {
  const b = ensureBar(); const btn = $('#micBtn');
  b.hidden = s.state === VSTATE.idle; b.dataset.s = s.state;
  b.querySelector('.vcS').textContent = VLABEL[s.state] || s.state;
  const tx = b.querySelector('.vcT');
  const live = s.state === VSTATE.listening && !!s.partial;
  tx.classList.toggle('live', live);
  tx.textContent = live ? `“${s.partial}”`
    : [VSTATE.error, VSTATE.denied, VSTATE.paused].includes(s.state) ? s.message
    : s.state === VSTATE.thinking ? `“${s.heard}”`
    : s.state === VSTATE.listening ? (s.message || 'Konuş; susunca gönderilir.')
    : s.state === VSTATE.speaking ? 'Söz kesmek için mikrofona ya da “Kes”e bas.' : '';
  b.querySelector('.vcLvl').hidden = !(s.state === VSTATE.listening && b.dataset.mode === 'whisper');
  b.querySelector('.vcCut').hidden = !(s.state === VSTATE.speaking || s.state === VSTATE.thinking);
  if (btn) { btn.classList.toggle('on', !IDLE_STATES.includes(s.state)); btn.setAttribute('aria-pressed', String(btn.classList.contains('on'))); }
}
function releaseMic() { stream?.getTracks().forEach((t) => t.stop()); stream = null; }
function stop() {
  session?.stop(); session = null; releaseMic(); keepAwake(false);
  try { if (hasSynth()) speechSynthesis.cancel(); } catch {}
  A()?.abortTasks?.('Sesli sohbet kapatıldı'); paint({ state: VSTATE.idle });
}
async function start() {
  if (!A()?.current?.()) { toast('Sesli sohbet için önce bir not defteri aç.'); return; }
  if (['none', 'demo'].includes(A().engine.kind)) { toast('Sesli sohbet gerçek bir model ister: Model’den seç.'); window.defterModels?.open('chat'); return; }
  unlockAudio(); /* dokunuş anında, beklemeden önce */
  const mode = await sttMode();
  if (!mode) { paint({ state: VSTATE.error, message: 'Yazıya dökme yok: yerel sunucu (Whisper), API yazıya dökme modeli ya da tarayıcının konuşma tanıması gerekir. Yazıyla sohbet çalışıyor.' }); return; }
  if (mode === 'whisper' && !navigator.mediaDevices?.getUserMedia) { paint({ state: VSTATE.error, message: 'Bu tarayıcı mikrofona erişemiyor.' }); return; }
  tts = await ttsRoute();
  ensureBar().dataset.mode = mode;
  session = createVoiceSession({
    listen: mode === 'whisper' ? listenWhisper : listenBrowser,
    reply: replyVoice,
    prepare: prepareSpeech,
    play: playSpeech,
    gapMs: 300, minListenMs: 400, maxEmpty: 8, retries: 2,
    onState: (s) => { paint(s); if (IDLE_STATES.includes(s.state)) { releaseMic(); keepAwake(false); } },
  });
  keepAwake(true);
  session.start();
}
function toggleMic() {
  if (!session || IDLE_STATES.includes(session.state)) return start();
  if (session.state === VSTATE.speaking || session.state === VSTATE.thinking) return session.bargeIn();
  stop();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && session && !IDLE_STATES.includes(session.state)) keepAwake(true); });

/* Ekran / kamera: tek kare → ek olarak sohbet kutusuna. Akış hemen kapatılır. */
async function grab(kind) {
  const md = navigator.mediaDevices;
  if (kind === 'screen' ? !md?.getDisplayMedia : !md?.getUserMedia) { toast(kind === 'screen' ? 'Bu tarayıcı ekran paylaşımını desteklemiyor (telefonda çoğu tarayıcı desteklemez).' : 'Bu tarayıcı kameraya erişemiyor.'); return; }
  let s;
  try { s = kind === 'screen' ? await md.getDisplayMedia({ video: true, audio: false }) : await md.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
  catch (e) { toast(e?.name === 'NotAllowedError' ? (kind === 'screen' ? 'Ekran paylaşımına izin verilmedi.' : 'Kamera izni verilmedi.') : `Açılamadı: ${e?.message || e}`); return; }
  try {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = s; await v.play();
    await new Promise((r) => setTimeout(r, kind === 'screen' ? 300 : 700));
    const c = document.createElement('canvas'); c.width = v.videoWidth || 1280; c.height = v.videoHeight || 720; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const name = `${kind === 'screen' ? 'ekran' : 'kamera'}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    A().attach([new File([blob], name, { type: 'image/png' })]);
  } finally { s.getTracks().forEach((t) => t.stop()); }
}

/* Ekran düğmesi: Jarvis varsa canlı izleme aç/kapat (sonuç sohbete yazılır); yoksa tek kare */
async function screenToggle() {
  const J = window.defterJarvis; if (!J) return grab('screen');
  const r = J.watching() ? (J.unwatch(), { text: 'Ekran paylaşımı kapandı; artık ekranını görmüyorum.' }) : await J.watch('screen');
  if (r?.text) A()?.say?.(r.text);
  $('#screenBtn')?.classList.toggle('on', J.watching());
}
function wire() {
  const att = $('#attBtn'); if (!att || $('#micBtn')) return;
  const mk = (id, ic, label, run) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'cmpChip cmpIc'; b.innerHTML = ic; b.title = label; b.setAttribute('aria-label', label); b.onclick = run; return b; };
  att.after(mk('micBtn', IC.mic, 'Sesli sohbet (mikrofon)', toggleMic), mk('screenBtn', IC.screen, 'Ekranı paylaş (Jarvis: canlı izler, sorunca o anki ekrana bakar)', screenToggle), mk('camBtn', IC.cam, 'Kamera (tek kare ekler)', () => grab('cam')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && session && session.state !== VSTATE.idle) stop(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
window.defterVoice = { start, stop, toggle: toggleMic, grab };
