import test from 'node:test';
import assert from 'node:assert/strict';

import { createVoiceSession, createSilenceTracker, VSTATE } from '../docs/voice.js';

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
