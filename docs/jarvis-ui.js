/* Jarvis (arayüz): docs/jarvis.js'in çözdüğü komutları yapar; ekranı ya da kamerayı canlı izler.
   - Ekran/kamera yalnız komutla ya da düğmeyle, tarayıcının izin penceresiyle açılır. Kare kaydedilmez; yalnız soru
     sorulduğunda o anki kare modele gider (ve cevapta küçük resim olarak görünür). Kapatınca akış hemen durur.
   - Kare değişmediyse yeniden kodlanmaz (değişim algılama 48×27 gri kare üzerinden), böylece soru anında gider.
   - Telefon tarayıcılarının çoğunda ekran paylaşımı yoktur; kamera çalışır. Bu açıkça söylenir. */
import { HELP, timeText, dateText, fmtNum, fmtDuration, frameDiff, toGray } from './jarvis.js';

const A = () => window.defterApp;
const $ = (s) => document.querySelector(s);
const toast = (t) => A()?.toast?.(t);

/* ---------- canlı ekran / kamera ---------- */
let stream = null, kind = '', video = null, box = null, tick = 0, lastGray = null, cache = null, facing = 'environment';
const small = document.createElement('canvas'); small.width = 48; small.height = 27;

function paintBox() {
  if (!stream) { box?.remove(); box = null; return; }
  if (!box) {
    box = document.createElement('div'); box.id = 'jvBox'; box.setAttribute('role', 'status');
    box.innerHTML = '<video muted playsinline autoplay></video><div class="jvInfo"><b><i class="jvDot"></i><span class="jvT"></span></b><small class="jvS"></small></div><div class="jvBtns"><button type="button" class="btn sm jvMic">Konuş</button><button type="button" class="btn sm jvFlip" hidden>Çevir</button><button type="button" class="btn sm ghost jvOff">Kapat</button></div>';
    box.querySelector('.jvOff').onclick = () => { unwatch(); toast(kind === 'cam' ? 'Kamera kapatıldı.' : 'Ekran paylaşımı kapatıldı.'); };
    box.querySelector('.jvMic').onclick = () => window.defterVoice?.toggle?.();
    box.querySelector('.jvFlip').onclick = async () => { facing = facing === 'environment' ? 'user' : 'environment'; const k = kind; unwatch(true); await watch(k); };
    document.body.append(box);
  }
  box.dataset.kind = kind;
  const v = box.querySelector('video'); if (v.srcObject !== stream) { v.srcObject = stream; v.play?.().catch(() => {}); }
  place();
  box.querySelector('.jvT').textContent = kind === 'cam' ? 'Kamerayı görüyorum' : 'Ekranını görüyorum';
  box.querySelector('.jvS').textContent = A()?.visionOk?.() ? 'Soru sor ya da söyle: o anki kareye bakarım.' : 'Bu model görüntü göremiyor: Modeller’den “Görür” modelini seç.';
  box.querySelector('.jvFlip').hidden = kind !== 'cam';
}
/* kutu sohbet kutusunun hemen üstünde durur (yazı alanını örtmez); klavye açılınca da yer değiştirir */
function place() {
  if (!box) return;
  const comp = document.getElementById('composer'); const r = comp?.getBoundingClientRect();
  const vh = window.visualViewport?.height || innerHeight;
  const top = r && r.height && r.top > 0 && r.top < vh ? r.top : vh - 12;
  box.style.bottom = `${Math.max(12, Math.round(vh - top + 8))}px`;
}
addEventListener('resize', place); window.visualViewport?.addEventListener('resize', place);
async function watch(k) {
  const md = navigator.mediaDevices;
  if (k === 'screen' && !md?.getDisplayMedia) return { text: 'Bu tarayıcı ekran paylaşımını desteklemiyor (telefon tarayıcılarının çoğu desteklemez). PC’de Chrome, Edge ya da Firefox’ta dene; telefonda “kamerayı aç” diyebilirsin.' };
  if (k === 'cam' && !md?.getUserMedia) return { text: 'Bu tarayıcı kameraya erişemiyor.' };
  if (!A()?.current?.()) return { text: 'Önce bir not defteri aç; cevaplar sohbete düşer.' };
  if (stream) unwatch(true);
  let s;
  try { s = k === 'screen' ? await md.getDisplayMedia({ video: { frameRate: 5 }, audio: false }) : await md.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false }); }
  catch (e) { return { text: e?.name === 'NotAllowedError' ? (k === 'screen' ? 'Ekran paylaşımına izin verilmedi.' : 'Kamera izni verilmedi.') : `Açılamadı: ${e?.message || e}` }; }
  stream = s; kind = k; lastGray = null; cache = null;
  video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = s;
  try { await video.play(); } catch { /* önizleme kutusu yine oynatır */ }
  s.getVideoTracks()[0]?.addEventListener('ended', () => { if (stream === s) { unwatch(true); toast('Paylaşım kapandı.'); } });
  clearInterval(tick); tick = setInterval(sample, 1200);
  paintBox();
  const sees = A()?.visionOk?.();
  return { text: `${k === 'cam' ? 'Kamerayı' : 'Ekranını'} görüyorum. ${sees ? 'Ne sorarsan o anki kareye bakarak cevaplarım; konuşmak için “Konuş”a dokun ya da “sesli sohbeti aç” de.' : 'Ama şu anki model görüntü göremiyor: Modeller’den **Gemma 3 4B IT · Görür** modelini seç (tarayıcıda, yerelde çalışır) ya da görüntü girişi doğrulanmış bir çevrimiçi model bağla.'} Bitirmek için “${k === 'cam' ? 'kamerayı kapat' : 'ekran paylaşımını kapat'}” de.` };
}
function unwatch(quiet) {
  clearInterval(tick); tick = 0;
  stream?.getTracks().forEach((t) => t.stop()); stream = null; video = null; lastGray = null; cache = null;
  paintBox();
  return quiet ? null : { text: kind === 'cam' ? 'Kamera kapandı.' : 'Ekran paylaşımı kapandı; artık ekranını görmüyorum.' };
}
/** Ekran değişti mi? (değişmediyse son kodlanan kare yeniden kullanılır) */
function sample() {
  if (!video || video.readyState < 2) return;
  try {
    const c = small.getContext('2d', { willReadFrequently: true }); c.drawImage(video, 0, 0, 48, 27);
    const g = toGray(c.getImageData(0, 0, 48, 27).data);
    if (frameDiff(lastGray, g) > 0.012) cache = null;
    lastGray = g;
  } catch { cache = null; }
}
/** O anki kare (JPEG, en çok 1280 px genişlik). */
async function frame() {
  if (!video) return null;
  if (cache) return cache;
  if (video.readyState < 2) await new Promise((r) => { video.onloadeddata = r; setTimeout(r, 1500); });
  const w0 = video.videoWidth || 1280, h0 = video.videoHeight || 720; const k = Math.min(1, 1280 / w0);
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  cache = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  return cache;
}

/* ---------- konuşma ve bip ---------- */
function speak(text) {
  try {
    if (typeof speechSynthesis === 'undefined') return;
    const u = new SpeechSynthesisUtterance(String(text).replace(/[*_`#]/g, '')); u.lang = 'tr-TR';
    const v = speechSynthesis.getVoices().find((x) => /^tr/i.test(x.lang)); if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { /* ses yoksa yazı yeter */ }
}
function beep() {
  try { const C = window.AudioContext || window.webkitAudioContext; const a = new C(); const o = a.createOscillator(); const g = a.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.35); setTimeout(() => a.close(), 600); } catch { /* yok say */ }
}

/* ---------- zamanlayıcılar (sayfa açık kaldıkça) ---------- */
const timers = new Map(); let tid = 0;
function startTimer(seconds, label) {
  const id = ++tid; const what = label ? ` (${label})` : '';
  try { if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch { /* yok say */ }
  timers.set(id, setTimeout(() => {
    timers.delete(id);
    const msg = `Süre doldu: ${fmtDuration(seconds)}${what}.`;
    beep(); speak(label ? `Süre doldu. ${label}` : 'Süre doldu.');
    A()?.say?.(msg) ?? toast(msg);
    try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Class · Jarvis', { body: msg }); } catch { /* yok say */ }
  }, seconds * 1000));
  return `Tamam: ${fmtDuration(seconds)} sonra haber vereceğim${what}. Sayfa açık kalmalı; kapatırsan zamanlayıcı da durur.`;
}

/* ---------- komutları yap ---------- */
async function run(c, { voice = false } = {}) {
  const app = A();
  switch (c.act) {
    case 'stop': {
      app?.abortTasks?.('Jarvis: dur'); try { speechSynthesis?.cancel(); } catch { /* yok say */ }
      for (const t of timers.values()) clearTimeout(t); const n = timers.size; timers.clear();
      return { text: `Durdum.${n ? ` ${n} zamanlayıcı da iptal edildi.` : ''}`, quiet: !voice };
    }
    case 'help': return { text: HELP };
    case 'theme': app?.setTheme?.(c.theme); return { text: c.theme === 'dark' ? 'Koyu temaya geçtim.' : 'Açık temaya geçtim.', quiet: !voice };
    case 'screenOn': return watch('screen');
    case 'camOn': return watch('cam');
    case 'screenOff': case 'camOff': return stream ? unwatch(false) : { text: 'Zaten bir şey izlemiyordum.', quiet: !voice };
    case 'voiceOn': if (!voice) window.defterVoice?.start?.(); return { text: voice ? 'Sesli sohbet zaten açık.' : 'Sesli sohbet açılıyor.', quiet: !voice };
    case 'voiceOff': window.defterVoice?.stop?.(); return { text: 'Sesli sohbet kapandı.', quiet: true };
    case 'readLast': { const t = app?.lastAnswer?.(); if (!t) return { text: 'Okunacak bir cevap yok.' }; if (voice) return { text: String(t).slice(0, 1200) }; speak(String(t).slice(0, 1200)); return { text: 'Son cevabı okuyorum.', quiet: true }; }
    case 'copyLast': { const t = app?.lastAnswer?.(); if (!t) return { text: 'Kopyalanacak bir cevap yok.' }; try { await navigator.clipboard.writeText(String(t)); return { text: 'Son cevap panoya kopyalandı.', quiet: !voice }; } catch { return { text: 'Pano izni yok; cevabı uzun basıp kopyalayabilirsin.' }; } }
    case 'time': return { text: timeText() };
    case 'date': return { text: dateText() };
    case 'calc': return { text: `${fmtNum(c.value)}` };
    case 'timer': return { text: startTimer(c.seconds, c.label) };
    case 'home': app?.goHome?.(); return { text: 'Ana sayfa.', quiet: true };
    case 'newNb': await app?.createNb?.(); return { text: 'Yeni defter açıldı.', quiet: true };
    case 'newChat': await app?.newChat?.(); return { text: 'Yeni sohbet açıldı.', quiet: true };
    case 'settings': window.defterSettings?.open?.(); return { text: 'Ayarlar açıldı.', quiet: true };
    case 'models': window.defterModels?.open?.('chat'); return { text: 'Modeller açıldı.', quiet: true };
    case 'sources': app?.setTab?.('sources'); return { text: 'Kaynaklar.', quiet: true };
    case 'chat': app?.setTab?.('chat'); return { text: 'Sohbet.', quiet: true };
    case 'top': case 'bottom': { const m = $('#msgs'); const sc = m?.closest('.scroll, .chatScroll') || m; (sc || document.scrollingElement)?.scrollTo?.({ top: c.act === 'top' ? 0 : 1e9, behavior: 'smooth' }); return { text: '', quiet: true }; }
    case 'fullscreen': try { await document.documentElement.requestFullscreen(); } catch { return { text: 'Tarayıcı tam ekrana izin vermedi.' }; } return { text: '', quiet: true };
    case 'exitFullscreen': try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* yok say */ } return { text: '', quiet: true };
    case 'note': case 'todoAdd': case 'todoList': case 'todoDone': case 'todoDel': case 'todoClear': case 'todoPlan': return (await app?.todoOp?.(c)) || { text: 'Not defteri hazır değil.' };
    case 'openUrl': window.open(c.url, '_blank', 'noopener'); return { text: `Açıldı: ${c.url}`, quiet: true };
    default: return null;
  }
}

/* ---------- görünüm ---------- */
const css = document.createElement('style');
css.textContent = `#jvBox{position:fixed;right:12px;bottom:150px;z-index:60;display:flex;gap:10px;align-items:center;max-width:min(420px,calc(100vw - 24px));padding:8px;border-radius:12px;background:var(--btn,#2a2a2a);color:inherit;box-shadow:0 6px 24px rgba(0,0,0,.28)}
#jvBox video{width:112px;height:63px;object-fit:cover;border-radius:8px;background:#000;flex:none}
#jvBox .jvInfo{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;font-size:13px}
#jvBox .jvInfo b{display:flex;align-items:center;gap:6px;font-weight:600}
#jvBox .jvS{opacity:.75;line-height:1.3}
#jvBox .jvDot{width:8px;height:8px;border-radius:50%;background:#d93025;flex:none;animation:vcPulse 1.4s ease-in-out infinite}
#jvBox .jvBtns{display:flex;flex-direction:column;gap:6px}
.todoList{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:2px}
.todoList label{display:flex;align-items:flex-start;gap:8px;padding:6px 8px;border-radius:10px;cursor:pointer}
.todoList label:hover{background:var(--btn,rgba(127,127,127,.12))}
.todoList input{margin-top:3px;width:18px;height:18px;flex:none;accent-color:currentColor}
.todoList .todoN{opacity:.55;min-width:1.6em}
.todoList li.done span:last-child{text-decoration:line-through;opacity:.6}
@media (max-width:520px){#jvBox{left:12px;right:12px}#jvBox video{width:88px;height:50px}#jvBox .jvBtns{flex-direction:row;flex-wrap:wrap}}`;
document.head.append(css);

window.defterJarvis = { run, watch, unwatch: () => unwatch(true), watching: () => !!stream, kind: () => kind, frame, timers: () => timers.size };
