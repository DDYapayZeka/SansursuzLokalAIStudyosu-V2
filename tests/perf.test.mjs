import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPerf } from '../docs/perf.js';
import { estimateTokens } from '../docs/usage.js';

const json = (data, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => data, headers: { get: () => 'application/json' } });

test('perf Rust yoksa tarayıcı yedeğini kullanır', async () => {
  const perf = createPerf({ fetchImpl: null });
  await perf.probe();
  assert.equal(perf.state().mode, 'js');
  assert.equal(await perf.count('merhaba dünya'), estimateTokens('merhaba dünya'));
  const long = Array.from({ length: 40 }, (_, i) => `Paragraf ${i}: güneş enerjisi temiz ve yenilenebilir.`).join('\n\n');
  const short = await perf.compact(long, 60);
  assert.ok(short.length < long.length);
  const hits = await perf.search('güneş', [{ id: '1', title: 'Enerji', text: 'Güneş enerjisi temizdir.' }], 3);
  assert.equal(hits[0].id, '1');
});

test('perf Rust servisini algılayıp uç noktalarını kullanır', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url === '/api/perf/health') return json({ ok: true, engine: 'class-rust-perf', version: '0.1.0', endpoints: ['/api/perf/tokenize'] });
    if (url === '/api/perf/tokenize') return json({ ok: true, tokens: 42, engine: 'rust' });
    if (url === '/api/perf/compact') return json({ ok: true, text: 'sıkıştırıldı', tokens: 3, engine: 'rust' });
    if (url === '/api/perf/search') return json({ ok: true, results: [{ id: 'r1', title: 'Rust', text: 'hızlı', score: 9 }], engine: 'rust' });
    throw new Error(`Beklenmeyen yol: ${url}`);
  };
  const perf = createPerf({ fetchImpl });
  await perf.probe(true);
  assert.equal(perf.state().mode, 'rust');
  assert.equal(await perf.count('herhangi bir metin'), 42);
  assert.equal(await perf.compact('uzun metin', 10), 'sıkıştırıldı');
  assert.equal((await perf.search('hız', [], 3))[0].id, 'r1');
  assert.deepEqual(calls, ['/api/perf/health', '/api/perf/tokenize', '/api/perf/compact', '/api/perf/search']);
});

test('perf Rust yanıtı bozuksa yedeğe düşer', async () => {
  const fetchImpl = async (url) => {
    if (url === '/api/perf/health') return json({ ok: true, engine: 'class-rust-perf' });
    if (url === '/api/perf/tokenize') return json({ ok: false, error: 'bozuk' }, false);
    throw new Error(`Beklenmeyen yol: ${url}`);
  };
  const perf = createPerf({ fetchImpl });
  await perf.probe(true);
  assert.equal(perf.state().available, true);
  assert.equal(await perf.count('merhaba dünya'), estimateTokens('merhaba dünya'));
  assert.equal(perf.state().mode, 'js');
});
