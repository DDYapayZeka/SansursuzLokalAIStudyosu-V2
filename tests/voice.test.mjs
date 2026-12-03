import test from 'node:test';
import assert from 'node:assert/strict';

import { createVoiceSession, createSilenceTracker, createSpeechQueue, speakable, takeSentences, isSttHallucination, pickTurkishVoice, VSTATE } from '../docs/voice.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test('sessizlik izleyici: konuşma başladıktan sonra yeterli sessizlikte biter, hiç konuşma yoksa bitmez', () => {
  const s = createSilenceTracker({ threshold: 0.05, silenceMs: 300 });
  assert.equal(s.feed(0.01, 0), false);
  assert.equal(s.feed(0.01, 1000), false, 'konuşma başlamadan bitmez');
  assert.equal(s.feed(0.2, 1100), false);
  assert.equal(s.heardSpeech, true);
  assert.equal(s.feed(0.01, 1200), false);
  assert.equal(s.feed(0.01, 1450), false);
  assert.equal(s.feed(0.01, 1501), true);
});

test('sesli oturum: dinle → yazıya dök → cevap → konuş, sonra yeniden dinler; durumlar sırayla bildirilir', async () => {
  const states = []; const said = []; const spoken = [];
  let turns = 0;
  const v = createVoiceSession({
    listen: async () => { turns++; if (turns > 2) return new Promise(() => {}); return turns === 1 ? 'merhaba' : 'kedi resmi çiz'; },
    reply: async (t) => { said.push(t); return `cevap: ${t}`; },
    speak: async (t) => { spoken.push(t); },
    onState: (s) => states.push(s.state),
  });
  v.start();
  await tick(20);
  assert.deepEqual(said, ['merhaba', 'kedi resmi çiz']);
  assert.deepEqual(spoken, ['cevap: merhaba', 'cevap: kedi resmi çiz']);
  for (const st of [VSTATE.listening, VSTATE.thinking, VSTATE.speaking]) assert.ok(states.includes(st), st);
  v.stop();
  assert.equal(v.state, VSTATE.idle);
});

test('söz kesme: konuşurken bargeIn oynatmayı keser ve hemen dinlemeye döner', async () => {
  let speakAborted = false; let listens = 0;
  const v = createVoiceSession({
    listen: async () => { listens++; return listens === 1 ? 'uzun bir şey anlat' : new Promise(() => {}); },
    reply: async () => 'çok uzun cevap',
    speak: (t, { signal }) => new Promise((resolve, reject) => { signal.addEventListener('abort', () => { speakAborted = true; reject(new DOMException('kesildi', 'AbortError')); }); }),
  });
  v.start();
  await tick(10);
  assert.equal(v.state, VSTATE.speaking);
  v.bargeIn();
  await tick(10);
  assert.equal(speakAborted, true);
  assert.equal(v.state, VSTATE.listening);
  assert.equal(listens, 2);
  v.stop();
});

test('izin reddi ve bağlantı hatası açık durumla bildirilir, oturum çökmez', async () => {
  const denied = createVoiceSession({ listen: async () => { throw Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }); }, reply: async () => '', speak: async () => {} });
  denied.start(); await tick(5);
  assert.equal(denied.state, VSTATE.denied);
  assert.match(denied.message, /izin/i);
  const broken = createVoiceSession({ listen: async () => 'soru', reply: async () => { throw new Error('Model bağlantısı yok'); }, speak: async () => {} });
  broken.start(); await tick(5);
  assert.equal(broken.state, VSTATE.error);
  assert.match(broken.message, /Model bağlantısı yok/);
  broken.stop();
  assert.equal(broken.state, VSTATE.idle);
});

test('boş döküm cevap üretmez, yeniden dinler', async () => {
  let listens = 0; let replies = 0;
  const v = createVoiceSession({ listen: async () => { listens++; return listens === 1 ? '   ' : new Promise(() => {}); }, reply: async () => { replies++; return ''; }, speak: async () => {} });
  v.start(); await tick(10);
  assert.equal(replies, 0);
  assert.equal(listens, 2);
  v.stop();
});

test('konuşulabilir metin: markdown, kaynak numarası, bağlantı, kod ve emoji okunmaz', () => {
  const md = '## Başlık\n\nMerhaba, **nasılsın**? [Bu sayfa](https://x.com/a) güzel [1][2]. Hazır mısın 😊?\n\n- birinci madde\n2. ikinci madde\n\n```js\nconsole.log(1)\n```\nhttps://ornek.com son';
  assert.equal(speakable(md), 'Başlık\nMerhaba, nasılsın? Bu sayfa güzel. Hazır mısın?\nbirinci madde\nikinci madde\nson');
  /* akışta kapanmamış kod bloğu okunmaz */
  assert.equal(speakable('Şöyle yaz:\n```py\nprint(', false), 'Şöyle yaz:\n');
});

test('cümle bölücü: biten cümleler hemen, "3. sınıf" bölünmez, kısa parça birleşir, uzun cümle virgülden bölünür', () => {
  assert.deepEqual(takeSentences('Ali 3. sınıfta okuyor. Çok çalışkan bir çocuk', 0, false), { parts: ['Ali 3. sınıfta okuyor.'], next: 22 });
  assert.deepEqual(takeSentences('Evet. Bugün hava çok güzel! Yarın', 0, false).parts, ['Evet. Bugün hava çok güzel!']);
  assert.deepEqual(takeSentences('Bitmemiş cümle', 0, false).parts, []);
  assert.deepEqual(takeSentences('Bitmemiş cümle', 0, true).parts, ['Bitmemiş cümle']);
  const long = 'bu çok uzun bir cümle, virgüllerle devam ediyor, '.repeat(8);
  const r = takeSentences(long, 0, false, { max: 120 });
  assert.ok(r.parts.length >= 2 && r.parts.every((p) => p.length <= 120 && p.endsWith(',')), JSON.stringify(r.parts));
});

test('Whisper uydurmaları ve boş döküm kullanıcının sözü sayılmaz; gerçek söz sayılır', () => {
  for (const t of ['', '  ', '...', 'Altyazı M.K.', 'İzlediğiniz için teşekkürler.', 'Abone olmayı unutmayın', '[Müzik]', 'Thanks for watching!']) assert.equal(isSttHallucination(t), true, t);
  for (const t of ['teşekkürler', 'bugün çok yoruldum', 'kedi resmi çiz']) assert.equal(isSttHallucination(t), false, t);
});

test('Türkçe ses seçimi: cihazdaki Türkçe ses öne alınır, Türkçe yoksa null', () => {
  const v = pickTurkishVoice([{ lang: 'en-US', name: 'A', localService: true }, { lang: 'tr-TR', name: 'Google Türkçe' }, { lang: 'tr_TR', name: 'Yelda', localService: true }]);
  assert.equal(v.name, 'Yelda');
  assert.equal(pickTurkishVoice([{ lang: 'en-GB', name: 'B' }]), null);
  assert.equal(pickTurkishVoice([]), null);
});

test('ses kuyruğu: sıradaki cümle önceden hazırlanır, oynatma sırayla yapılır', async () => {
  const log = [];
  let release; const firstPlay = new Promise((r) => { release = r; });
  const q = createSpeechQueue({
    prepare: async (t) => { log.push(`hazırla:${t}`); return t; },
    play: async (h) => { log.push(`çal:${h}`); if (h === 'bir') await firstPlay; log.push(`bitti:${h}`); },
  });
  q.push('bir'); q.push('iki');
  await tick(5);
  assert.deepEqual(log, ['hazırla:bir', 'hazırla:iki', 'çal:bir'], 'ikinci cümle birincisi çalarken hazırlandı');
  release(); await q.drain();
  assert.deepEqual(log.slice(3), ['bitti:bir', 'çal:iki', 'bitti:iki']);
});

/* akışlı cevap: model yazarken ilk cümle cevap bitmeden seslendirilir; hiçbir cümle iki kez söylenmez */
test('akışlı cevap: ilk cümle model bitmeden söylenir, kalan kısım sonra; tekrar yok', async () => {
  const spoken = []; const order = []; let listens = 0;
  const v = createVoiceSession({
    listen: async () => (++listens === 1 ? 'nasılsın' : new Promise(() => {})),
    reply: async (t, { onText }) => {
      const full = 'İyiyim, sorduğun için sağ ol! Bugün seninle konuşmak güzel. Sen nasılsın';
      for (let i = 1; i <= full.length; i += 5) { onText(full.slice(0, i), 'm1'); await tick(0); }
      order.push('model bitti');
      return full;
    },
    speak: async (t) => { spoken.push(t); order.push(`söyle:${t.slice(0, 6)}`); },
  });
  v.start(); await tick(40);
  assert.deepEqual(spoken, ['İyiyim, sorduğun için sağ ol!', 'Bugün seninle konuşmak güzel.', 'Sen nasılsın']);
  assert.ok(order.indexOf('söyle:İyiyim') < order.indexOf('model bitti'), order.join(' | '));
  v.stop();
});

test('kısa akışlı cevap iki kez söylenmez; araç adımından sonra gelen yeni balon da söylenir', async () => {
  const a = []; let n = 0;
  const short = createVoiceSession({
    listen: async () => (++n === 1 ? 'selam' : new Promise(() => {})),
    reply: async (t, { onText }) => { onText('Merhaba!', 'x'); return 'Merhaba!'; },
    speak: async (t) => { a.push(t); },
  });
  short.start(); await tick(20); short.stop();
  assert.deepEqual(a, ['Merhaba!']);
  const b = []; let m = 0;
  const multi = createVoiceSession({
    listen: async () => (++m === 1 ? 'kedi resmi çiz' : new Promise(() => {})),
    reply: async (t, { onText }) => { onText('Hemen bakıyorum', 'step'); onText('Görsel hazır, beğenmezsen tekrar çizerim.', 'final'); return 'Görsel hazır, beğenmezsen tekrar çizerim.'; },
    speak: async (t) => { b.push(t); },
  });
  multi.start(); await tick(20); multi.stop();
  assert.deepEqual(b, ['Hemen bakıyorum', 'Görsel hazır, beğenmezsen tekrar çizerim.']);
});

test('sessizlik: uydurma/boş dökümde cevap üretilmez; üst üste sessizlikte "Beklemede"ye geçer', async () => {
  let replies = 0; let listens = 0;
  const v = createVoiceSession({ listen: async () => { listens++; return listens % 2 ? '' : 'Altyazı M.K.'; }, reply: async () => { replies++; return 'x'; }, speak: async () => {}, maxEmpty: 4 });
  v.start(); await tick(20);
  assert.equal(replies, 0); assert.equal(listens, 4);
  assert.equal(v.state, VSTATE.paused); assert.match(v.message, /dokun/);
  v.start(); await tick(5); assert.equal(listens > 4, true, 'yeniden başlatılabilir'); v.stop();
});

test('kararlılık: yumuşak hata söylenir ve dinlemeye dönülür; geçici dinleme hatası yeniden denenir', async () => {
  let n = 0; let replies = 0;
  const soft = createVoiceSession({
    listen: async () => (++n <= 2 ? 'bir şey' : new Promise(() => {})),
    reply: async () => { replies++; if (replies === 1) throw Object.assign(new Error('Önceki iş hâlâ sürüyor'), { soft: true }); return 'tamam'; },
    speak: async () => {},
  });
  soft.start(); await tick(20);
  assert.equal(replies, 2); assert.equal(soft.state, VSTATE.listening); soft.stop();

  let tries = 0;
  const flaky = createVoiceSession({
    listen: async () => { tries++; if (tries <= 2) throw Object.assign(new Error('ağ'), { transient: true }); return new Promise(() => {}); },
    reply: async () => '', speak: async () => {}, retries: 2,
  });
  flaky.start(); await tick(2000);
  assert.equal(tries, 3); assert.equal(flaky.state, VSTATE.listening); flaky.stop();

  const dead = createVoiceSession({ listen: async () => { throw Object.assign(new Error('internet yok'), { transient: true }); }, reply: async () => '', speak: async () => {}, retries: 0 });
  dead.start(); await tick(10);
  assert.equal(dead.state, VSTATE.error); assert.match(dead.message, /internet yok/);
});

test('söz kesme düşünürken de çalışır: cevap sinyali iptal edilir (model durdurulabilsin)', async () => {
  let replySignal = null; let n = 0;
  const v = createVoiceSession({
    listen: async () => (++n === 1 ? 'uzun anlat' : new Promise(() => {})),
    reply: (t, { signal }) => { replySignal = signal; return new Promise(() => {}); },
    speak: async () => {},
  });
  v.start(); await tick(10);
  assert.equal(v.state, VSTATE.thinking);
  v.bargeIn(); await tick(10);
  assert.equal(replySignal.aborted, true);
  assert.equal(v.state, VSTATE.listening);
  v.stop();
});

test('mikrofon hataları Türkçe ve ne yapılacağını söyler; oturum hata durumunda durur', async () => {
  const { voiceErrorText } = await import('../docs/voice.js');
  assert.match(voiceErrorText(Object.assign(new Error('Requested device not found'), { name: 'NotFoundError' })), /Mikrofon bulunamadı/);
  assert.match(voiceErrorText(Object.assign(new Error('Could not start audio source'), { name: 'NotReadableError' })), /başka bir uygulamada/);
  assert.equal(voiceErrorText(new Error('Sunucu kapalı')), 'Sunucu kapalı');
  const states = [];
  const s = createVoiceSession({
    listen: async () => { throw Object.assign(new Error('Requested device not found'), { name: 'NotFoundError' }); },
    reply: async () => '', speak: async () => {}, onState: (x) => states.push(x),
  });
  s.start();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.state, VSTATE.error);
  assert.match(s.message, /Mikrofon bulunamadı/);
});
