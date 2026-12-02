/* Sohbet kutusunda mikrofon (sesli sohbet), ekran paylaşımı ve kamera.
   - Mikrofon/kamera/ekran yalnız düğmeye basınca, tarayıcının izin penceresiyle açılır; izin yoksa hiçbir şey başlatılmaz.
   - Ses yalnız yazıya dökülene kadar bellekte tutulur; ekran/kamera tek kare alınır ve akış hemen kapatılır. Kalıcı kayıt yok.
   - Sesli sohbet modülerdir (dinle → Whisper/tarayıcı konuşma tanıma → sohbet → Türkçe ses); tam çift yönlü değildir ve bunu söyler. */
import { createVoiceSession, createSilenceTracker, VSTATE, VLABEL } from './voice.js';

const A = () => window.defterApp;
const $ = (s) => document.querySelector(s);
const toast = (t) => A()?.toast?.(t);
const sv = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  mic: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  screen: sv('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  cam: sv('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
};
const plain = (t) => String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/\[(\d+)\]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`#>|]/g, '').replace(/\s+/g, ' ').trim();

/* ---------- bağdaştırıcılar ---------- */
let stream = null;
const sttMode = async () => {
  const H = window.defterHub;
  if (H?.gen?.apiCaps?.().stt) return 'whisper';
  try { if ((await H?.server?.())?.ok) return 'whisper'; } catch {}
  return (window.SpeechRecognition || window.webkitSpeechRecognition) ? 'browser' : '';
};
const abortErr = () => new DOMException('İptal edildi', 'AbortError');
async function listenWhisper({ signal, onLevel }) {
  if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const rec = new MediaRecorder(stream); const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const an = ac.createAnalyser(); an.fftSize = 1024;
  ac.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize); const tr = createSilenceTracker({ threshold: 0.03, silenceMs: 1200 }); const t0 = performance.now();
  const blob = await new Promise((resolve, reject) => {
    let done = false;
    const finish = (err) => { if (done) return; done = true; clearInterval(iv); signal.removeEventListener('abort', onAbort); rec.onstop = () => { ac.close().catch(() => {}); err ? reject(err) : resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); }; try { rec.stop(); } catch { rec.onstop(); } };
    const onAbort = () => finish(abortErr());
    signal.addEventListener('abort', onAbort, { once: true });
    rec.start(250);
    const iv = setInterval(() => {
      an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; const lvl = Math.sqrt(sum / buf.length);
      onLevel?.(lvl);
      const t = performance.now() - t0;
      if (tr.feed(lvl, t) || t > 30000 || (!tr.heardSpeech && t > 12000)) finish();
    }, 100);
  });
  if (!blob.size) return '';
  onLevel?.(0);
  return A().transcribe(blob, { name: 'ses.webm', language: 'tr' });
}
function listenBrowser({ signal }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  return new Promise((resolve, reject) => {
    const r = new SR(); r.lang = 'tr-TR'; r.interimResults = false; r.maxAlternatives = 1;
    let text = ''; r.onresult = (e) => { text = [...e.results].map((x) => x[0]?.transcript || '').join(' '); };
    r.onerror = (e) => reject(Object.assign(new Error(e.error === 'not-allowed' ? 'Permission denied' : `Konuşma tanıma hatası: ${e.error}`), { name: e.error === 'not-allowed' ? 'NotAllowedError' : 'Error' }));
    r.onend = () => (signal.aborted ? reject(abortErr()) : resolve(text));
    signal.addEventListener('abort', () => { try { r.abort(); } catch {} }, { once: true });
    r.start();
  });
}
async function speakAnswer(text, { signal }) {
  const t = plain(text).slice(0, 1200); if (!t) return;
  const G = window.defterHub?.gen;
  let r = null;
  try { if (G?.speech && (G.apiCaps?.().tts || (await window.defterHub.server?.())?.ok)) r = await G.speech({ text: t }, () => {}, signal); } catch (e) { if (signal.aborted) throw abortErr(); }
  if (r?.audio || r?.blob) {
    const url = r.audio || URL.createObjectURL(r.blob); const au = new Audio(url);
    await new Promise((resolve, reject) => { au.onended = resolve; au.onerror = () => reject(new Error('Ses çalınamadı.')); signal.addEventListener('abort', () => { au.pause(); reject(abortErr()); }, { once: true }); au.play().catch(reject); });
    if (r.blob) URL.revokeObjectURL(url);
    return;
  }
  if (typeof speechSynthesis === 'undefined') return;
  await new Promise((resolve, reject) => {
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'tr-TR'; u.onend = resolve; u.onerror = resolve;
    signal.addEventListener('abort', () => { speechSynthesis.cancel(); reject(abortErr()); }, { once: true });
    speechSynthesis.speak(u);
  });
}

/* ---------- arayüz ---------- */
let session = null; let bar = null;
function ensureBar() {
  if (bar) return bar;
  bar = document.createElement('div'); bar.className = 'vcBar'; bar.hidden = true; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
  bar.innerHTML = '<span class="vcDot" aria-hidden="true"></span><b class="vcS"></b><span class="vcT"></span><button type="button" class="vcInfo">Modüler mod · tam çift yönlü değil</button><button type="button" class="vcCut" hidden>Kes</button><button type="button" class="vcOff">Kapat</button>';
  bar.querySelector('.vcInfo').onclick = () => window.defterModels?.open('live');
  bar.querySelector('.vcCut').onclick = () => session?.bargeIn();
  bar.querySelector('.vcOff').onclick = () => stop();
  $('#composer')?.before(bar);
  return bar;
}
function paint(s) {
  const b = ensureBar(); const btn = $('#micBtn');
  b.hidden = s.state === VSTATE.idle; b.dataset.s = s.state;
  b.querySelector('.vcS').textContent = VLABEL[s.state] || s.state;
  b.querySelector('.vcT').textContent = s.state === VSTATE.error || s.state === VSTATE.denied ? s.message : s.state === VSTATE.thinking ? `“${s.heard}”` : s.state === VSTATE.listening ? 'Konuş; susunca gönderilir.' : s.state === VSTATE.speaking ? 'Söz kesmek için mikrofona ya da “Kes”e bas.' : '';
  b.querySelector('.vcCut').hidden = !(s.state === VSTATE.speaking || s.state === VSTATE.thinking);
  if (btn) { btn.classList.toggle('on', s.state !== VSTATE.idle && s.state !== VSTATE.error && s.state !== VSTATE.denied); btn.setAttribute('aria-pressed', String(btn.classList.contains('on'))); }
}
function releaseMic() { stream?.getTracks().forEach((t) => t.stop()); stream = null; }
function stop() { session?.stop(); session = null; releaseMic(); A()?.abortTasks?.('Sesli sohbet kapatıldı'); paint({ state: VSTATE.idle }); }
async function start() {
  if (!A()?.current?.()) { toast('Sesli sohbet için önce bir not defteri aç.'); return; }
  if (['none', 'demo'].includes(A().engine.kind)) { toast('Sesli sohbet gerçek bir model ister: Model’den seç.'); window.defterModels?.open('chat'); return; }
  const mode = await sttMode();
  if (!mode) { paint({ state: VSTATE.error, message: 'Yazıya dökme yok: yerel sunucu (Whisper), API yazıya dökme modeli ya da tarayıcının konuşma tanıması gerekir. Yazıyla sohbet çalışıyor.' }); return; }
  if (mode === 'whisper' && !navigator.mediaDevices?.getUserMedia) { paint({ state: VSTATE.error, message: 'Bu tarayıcı mikrofona erişemiyor.' }); return; }
  session = createVoiceSession({
    listen: mode === 'whisper' ? listenWhisper : listenBrowser,
    reply: (t) => A().submitText(t),
    speak: speakAnswer,
    onState: (s) => { paint(s); if (s.state === VSTATE.error || s.state === VSTATE.denied) releaseMic(); },
  });
  session.start();
}
function toggleMic() {
  if (!session || [VSTATE.idle, VSTATE.error, VSTATE.denied].includes(session.state)) return start();
  if (session.state === VSTATE.speaking || session.state === VSTATE.thinking) return session.bargeIn();
  stop();
}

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

function wire() {
  const att = $('#attBtn'); if (!att || $('#micBtn')) return;
  const mk = (id, ic, label, run) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'cmpChip cmpIc'; b.innerHTML = ic; b.title = label; b.setAttribute('aria-label', label); b.onclick = run; return b; };
  att.after(mk('micBtn', IC.mic, 'Sesli sohbet (mikrofon)', toggleMic), mk('screenBtn', IC.screen, 'Ekranı paylaş (tek kare ekler)', () => grab('screen')), mk('camBtn', IC.cam, 'Kamera (tek kare ekler)', () => grab('cam')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && session && session.state !== VSTATE.idle) stop(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
window.defterVoice = { start, stop, toggle: toggleMic, grab };
