/* Sesli sohbet denetleyicisi (modüler: dinle → yazıya dök → cevap → konuş).
   Gerçek zamanlı tam çift yönlü değil: konuşurken dinlemez; kullanıcı söz kesmek için mikrofona dokunur (bargeIn).
   Bağdaştırıcılar ayrı: listen (mikrofon + STT), reply (sohbet modeli/ajanlar), speak (TTS). DOM'a dokunmaz; Node'da test edilir. */
export const VSTATE = Object.freeze({ idle: 'idle', listening: 'listening', thinking: 'thinking', speaking: 'speaking', error: 'error', denied: 'denied' });
export const VLABEL = { idle: 'Kapalı', listening: 'Dinliyor', thinking: 'Düşünüyor', speaking: 'Konuşuyor', error: 'Hata', denied: 'Mikrofon izni yok' };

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

const isAbort = (e) => e?.name === 'AbortError';
const isDenied = (e) => e?.name === 'NotAllowedError' || e?.name === 'SecurityError' || /permission|izin/i.test(String(e?.message || ''));

export function createVoiceSession({ listen, reply, speak, onState = () => {} }) {
  let ctl = null; let alive = false;
  const s = { state: VSTATE.idle, message: '', heard: '', answer: '' };
  const set = (state, extra = {}) => { Object.assign(s, { state, ...extra }); onState({ ...s }); };
  const loop = async () => {
    while (alive) {
      ctl = new AbortController(); const { signal } = ctl;
      try {
        set(VSTATE.listening, { message: '' });
        const heard = String(await listen({ signal }) || '').trim();
        if (!alive) return;
        if (signal.aborted) continue;
        if (!heard) continue;
        set(VSTATE.thinking, { heard });
        const answer = String(await reply(heard, { signal }) || '').trim();
        if (!alive) return;
        if (signal.aborted) continue;
        if (answer) { set(VSTATE.speaking, { answer }); await speak(answer, { signal }); }
      } catch (e) {
        if (!alive) return;
        if (isAbort(e) || signal.aborted) continue; /* söz kesme: yeniden dinle */
        alive = false;
        if (isDenied(e)) set(VSTATE.denied, { message: 'Mikrofon izni verilmedi. Tarayıcının adres çubuğundan izin verip yeniden dene; yazıyla sohbet çalışmaya devam eder.' });
        else set(VSTATE.error, { message: String(e?.message || e) });
        return;
      }
    }
  };
  return {
    get state() { return s.state; },
    get message() { return s.message; },
    start() { if (alive) return; alive = true; loop(); },
    stop() { alive = false; ctl?.abort(); set(VSTATE.idle, { message: '' }); },
    /** konuşurken ya da düşünürken: o anki cevabı/oynatmayı kes ve hemen dinlemeye geç */
    bargeIn() { if (alive && (s.state === VSTATE.speaking || s.state === VSTATE.thinking)) ctl?.abort(); },
  };
}
