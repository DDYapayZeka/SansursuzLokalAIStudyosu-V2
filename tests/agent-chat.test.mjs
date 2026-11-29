import test from 'node:test';
import assert from 'node:assert/strict';

import { createAgent } from '../docs/agent.js';

globalThis.window = {
  defterHub: { server: async () => ({ ok: false }), gen: { apiCaps: () => ({}) } },
};

const chunks = (text, size = 5) => text.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) || [];

const setup = (answers) => {
  const streamed = [];
  let turn = 0;
  const notes = [];
  const agent = createAgent({
    CFG: { api: { base: '', model: '' }, temperature: 0.3, maxTokens: 700 },
    engine: { kind: 'wllama' },
    sources: () => [],
    searchMore: () => [],
    chatTask: async () => ({}),
    studyMaterial: async () => ({}),
    saveNote: async (title, text) => { notes.push({ title, text }); },
    addSource: async () => {},
    chatStream: async (_messages, { onToken }) => {
      const answer = answers[Math.min(turn++, answers.length - 1)];
      for (const c of chunks(answer)) onToken(c);
    },
  });
  const ask = async () => {
    let live = null;
    const r = await agent.run('merhaba', {
      messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'merhaba' }],
      cites: [],
      onLive: {
        start: () => { live = { id: 'm', text: '', role: 'assistant' }; return live; },
        update: (m) => streamed.push(m.text),
        close: () => {},
      },
    });
    return { result: r, streamed: [...streamed], notes };
  };
  return { agent, ask, streamed, notes };
};

test('kod bloğu ile başlayan cevap akışta kaybolmaz', async () => {
  const answer = '```js\nconsole.log(1)\n```';
  const { ask } = setup([answer]);
  const { result, streamed } = await ask();
  assert.equal(result.text, answer);
  assert.equal(streamed.at(-1), answer);
  assert.ok(streamed.length >= 4, 'cevap parça parça aktı');
});

test('araç olmayan JSON cevabı araç sanılmaz ve kullanıcıya akar', async () => {
  const answer = '{"name":"Ahmet","şehir":"İstanbul"}';
  const { ask } = setup([answer]);
  const { result, streamed } = await ask();
  assert.equal(result.text, answer);
  assert.equal(streamed.at(-1), answer);
});

test('ARAÇ satırı akışta gizlenir, araç sonucundan sonra cevap gelir', async () => {
  const call = 'ARAÇ {"name":"save_note","arguments":{"title":"Not","text":"Merhaba"}}';
  const { ask } = setup([call, 'Not kaydedildi.']);
  const { result, streamed, notes } = await ask();
  assert.equal(result.text, 'Not kaydedildi.');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].title, 'Not');
  assert.ok(!streamed.some((s) => s.includes('ARAÇ')), 'araç satırı balona sızmadı');
});

test('bilinmeyen araç adı düz metin cevap olarak kalır', async () => {
  const answer = '{"name":"hayali_araç","arguments":{}}';
  const { agent } = setup([]);
  assert.equal(agent.findCall(answer), null);
});
