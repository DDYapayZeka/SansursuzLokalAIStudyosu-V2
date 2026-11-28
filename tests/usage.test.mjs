import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUsage, estimateTokens } from '../docs/usage.js';

const memDB = () => {
  const data = new Map();
  return {
    get: async (k) => data.get(k)?.value,
    set: async (k, v) => { data.set(k, { value: v }); },
  };
};

test('estimateTokens counts empty and normal text', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens('merhaba dünya'), 4);
  assert.ok(estimateTokens('a'.repeat(400)) > estimateTokens('a'.repeat(40)));
});

test('usage accumulates prompt and completion by kind', async () => {
  const usage = createUsage(memDB());
  await usage.add({ prompt: 12, completion: 8, kind: 'sohbet', label: 'Qwen' });
  await usage.add({ prompt: 30, completion: 20, kind: 'ajan' });
  const data = await usage.get();
  assert.equal(data.prompt, 42);
  assert.equal(data.completion, 28);
  assert.equal(data.total, 70);
  assert.equal(data.calls, 2);
  assert.equal(data.byKind.sohbet, 20);
  assert.equal(data.byKind.ajan, 50);
  assert.equal(data.events.length, 2);
});

test('usage reset clears stored counters', async () => {
  const db = memDB();
  const usage = createUsage(db);
  await usage.add({ prompt: 5, completion: 7 });
  await usage.reset();
  assert.equal((await db.get('usage')).total, 0);
  assert.equal((await usage.get()).calls, 0);
});
