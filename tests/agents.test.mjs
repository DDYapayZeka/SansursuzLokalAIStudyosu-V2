import test from 'node:test';
import assert from 'node:assert/strict';

import { createAudit } from '../docs/agents/audit.js';
import { createAgents } from '../docs/agents/core.js';
import { createHarnesses } from '../docs/agents/harness.js';
import { createMemoryStore } from '../docs/agents/store.js';
import { registerCoreTools, createTools, csvToJson, jsonToCsv, htmlToText, extractiveSummary, makeQuiz } from '../docs/agents/tools.js';
import { template } from '../docs/agents/util.js';

const bridge = () => ({
  engine: { kind: 'none' },
  complete: async () => '',
  current: () => ({ id: 'nb-test' }),
  enabledSources: () => [{ title: 'Kaynak', text: 'Güneş enerjisi temiz ve yenilenebilir bir kaynaktır. fotovoltaik paneller güneş ışığını elektrike çevirir.' }],
  putOutput: async () => {},
  addOutput: async (o) => o,
  chatTask: async () => {},
  toast: () => {},
});

const setup = (b = bridge()) => {
  const store = createMemoryStore();
  const audit = createAudit(store);
  const harnesses = createHarnesses({ bridge: b, fetchImpl: null });
  const tools = registerCoreTools(createTools());
  const agents = createAgents({ store, audit, harnesses, tools, bridge: b });
  agents.registerBuiltins();
  return { store, audit, harnesses, tools, agents };
};

test('CSV, JSON ve HTML dönüşümleri çevrimdışı çalışır', () => {
  const rows = csvToJson('ad,yas\nAda,12\nAli,13');
  assert.deepEqual(rows, [{ ad: 'Ada', yas: '12' }, { ad: 'Ali', yas: '13' }]);
  assert.match(jsonToCsv(rows), /ad,yas/);
  assert.equal(htmlToText('<p>Merhaba <b>dünya</b></p>'), 'Merhaba dünya');
});

test('özet ve quiz metinden üretilebilir', () => {
  const text = 'Güneş enerjisi temizdir. Fotovoltaik paneller ışığı elektrik enerjisine dönüştürür. Bu sistemler evlerde kullanılabilir. Bakım maliyetleri düşüktür. Enerji üretimi gündüz yapılır.';
  assert.match(extractiveSummary(text, 2), /Güneş|fotovoltaik|Fotovoltaik/);
  const quiz = makeQuiz(text, 2);
  assert.equal(quiz.questions.length, 2);
  assert.ok(quiz.questions[0].options.length >= 2);
});

test('şablon tek ifadeyse nesneyi korumalıdır', () => {
  const value = { type: 'text', content: 'merhaba' };
  assert.deepEqual(template('{{nodes.x.output}}', { nodes: { x: { output: value } } }), value);
  assert.equal(template('sonuç: {{nodes.x.output.content}}', { nodes: { x: { output: value } } }), 'sonuç: merhaba');
});

test('denetim kaydı hash zinciri bozulmayı yakalar', async () => {
  const store = createMemoryStore();
  const audit = createAudit(store);
  await audit.append('job.created', { pluginId: 'test' }, { jobId: 'j1', actor: 'qa' });
  await audit.append('step.completed', { step: 'x' }, { jobId: 'j1', actor: 'qa' });
  assert.equal((await audit.verify()).ok, true);
  const events = await audit.list('j1');
  assert.equal(events.length, 2);
  events[1].payload.step = 'kurcalandi';
  await store.put('events', events[1]);
  assert.ok((await audit.verify()).issues > 0);
});

test('harness çevrimdışı tarayıcıyı, model yoksa LLM sunmaz', async () => {
  const h = createHarnesses({ bridge: bridge(), fetchImpl: null });
  const state = await h.detect(true);
  assert.equal(state.browser, true);
  assert.equal(state.llm, false);
  assert.equal(state.server, false);
  assert.equal((await h.pick('any', 'llm')), null);
  const described = await h.describe();
  assert.equal(described[0].id, 'browser');
  assert.equal(described[0].offline, true);
});

test('harness Rust perf servisini algılar ve API adaptörünü sunar', async () => {
  const fetchImpl = async (url) => {
    if (url === '/api/health') return { ok: false, status: 503, json: async () => ({}) };
    if (url === '/api/perf/health') return { ok: true, status: 200, json: async () => ({ ok: true, engine: 'class-rust-perf' }) };
    throw new Error(`Beklenmeyen yol: ${url}`);
  };
  const h = createHarnesses({ bridge: bridge(), fetchImpl });
  const state = await h.detect(true);
  assert.equal(state.server, false);
  assert.equal(state.rust, true);
  assert.equal((await h.pick('rust', 'api'))?.id, 'rust');
  assert.ok((await h.describe()).some((a) => a.id === 'rust'));
});

test('perf araçları Rust olmadan da çalışır', async () => {
  const { tools, harnesses } = setup();
  const ctx = { harnesses };
  const tokens = await tools.run('perf.tokenize', { text: 'güneş enerjisi' }, ctx);
  assert.equal(tokens.content.engine, 'js');
  assert.ok(tokens.content.tokens > 0);
  const compacted = await tools.run('perf.compact', { text: 'Birinci paragraf. İkinci paragraf.', maxTokens: 10 }, ctx);
  assert.match(compacted.content, /Birinci/);
  const hits = await tools.run('perf.search', { query: 'güneş', items: [{ id: '1', title: 'Enerji', text: 'Güneş enerjisi temizdir.' }], limit: 3 }, ctx);
  assert.equal(hits.content.results[0].id, '1');
});

/* Sağlayıcı yokken çizim isteği artık sahte poster döndürmez (aşağıdaki testler); açık poster isteği çevrimdışı çalışır */
test('görsel ajanı model ve sunucu olmadan açıkça istenen posteri üretir', async () => {
  const { agents } = setup();
  assert.equal(agents.match('gün batımında kağıt kayık posteri hazırla')?.pluginId, 'image.generate');
  const job = await agents.run({ pluginId: 'image.generate' }, { text: 'gün batımında kağıt kayık posteri hazırla' });
  assert.equal(job.status, 'awaiting_review');
  assert.equal(job.artifacts[0].mime, 'image/svg+xml');
  assert.match(job.artifacts[0].content, /<svg/);
  assert.ok(job.criteria.every((c) => c.ok));
  const approved = await agents.review(job.id, 'accept');
  assert.equal(approved.status, 'done');
});

test('dosya eki tek başına ajan seçmez, yazılı istek gerekir', () => {
  const { agents } = setup();
  const file = { name: 'ogrenciler.csv', type: 'text/csv', size: 22, text: async () => 'ad,yas\nAda,12' };
  assert.equal(agents.match('bu nedir?', { files: [file] }), null);
  assert.equal(agents.match('dosya dönüştür', { files: [file] })?.pluginId, 'file.convert');
  assert.ok(agents.match('kaynaklardan özet çıkar').score >= 8);
});

test('dosya dönüştürme ajanı eklenen CSV dosyasını JSON yapar', async () => {
  const { agents, audit } = setup();
  const file = { name: 'ogrenciler.csv', type: 'text/csv', size: 22, text: async () => 'ad,yas\nAda,12\nAli,13' };
  const match = agents.match('dosya dönüştür', { files: [file] });
  assert.equal(match?.pluginId, 'file.convert');
  const job = await agents.run(match, { text: 'dosya dönüştür', files: [file] });
  assert.equal(job.status, 'awaiting_review');
  assert.equal(job.artifacts[0].mime, 'application/json');
  assert.equal(JSON.parse(job.artifacts[0].content)[1].ad, 'Ali');
  assert.equal((await audit.verify()).ok, true);
});

test('kod inceleme ajanı Python dosyasını tanır', async () => {
  const { agents } = setup();
  const file = { name: 'topla.py', type: 'text/x-python', size: 40, text: async () => 'def topla(a, b):\n    return a + b\n' };
  const match = agents.match('kodunu incele', { files: [file] });
  assert.equal(match?.pluginId, 'code.review');
  const job = await agents.run(match, { text: 'kodunu incele', files: [file] });
  assert.equal(job.status, 'awaiting_review');
  assert.equal(job.artifacts[0].content.language, 'Python');
  assert.ok(job.artifacts[0].content.declarations.some((d) => d.includes('def topla')));
});

test('ajan işi dış abort sinyaliyle durdurulabilir', async () => {
  const { agents, tools } = setup();
  const ctl = new AbortController();
  tools.register('test.wait', async (_input, ctx) => {
    if (ctx.signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 5000);
      ctx.signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('İptal edildi', 'AbortError')); }, { once: true });
    });
    return { type: 'text', mime: 'text/plain', filename: 'wait.txt', content: 'tamam', size: 0 };
  });
  agents.registerPlugin({ id: 'test.abort', name: 'İptal testi', triggers: { any: ['iptal testi'] }, workflow: { nodes: [{ id: 'wait', tool: 'test.wait' }], artifactNode: 'wait' } });
  const promise = agents.run({ pluginId: 'test.abort' }, { text: 'iptal testi', signal: ctl.signal });
  await new Promise((r) => setTimeout(r, 20));
  ctl.abort('Kullanıcı durdurdu');
  const job = await promise;
  assert.equal(job.status, 'cancelled');
});

test('yedek dışa/içe aktarma işleri ve olayları taşır', async () => {
  const first = setup();
  await first.agents.run({ pluginId: 'study.summary' }, { text: 'kaynaklardan özet çıkar' });
  const data = await first.agents.exportData();
  assert.equal(data.app, 'Class Agents');
  assert.ok(data.jobs.length > 0);
  const second = setup();
  const count = await second.agents.importData(data);
  assert.ok(count >= data.jobs.length);
  assert.equal((await second.agents.listJobs()).length, data.jobs.length);
});

test('NotebookLM Toolkit istekleri doğru ajanlara yönlenir', () => {
  const { agents } = setup();
  const cases = [
    ['notebooklm durumu', 'nlm.status'],
    ['playlist listele https://youtube.com/playlist?list=U1', 'nlm.youtube'],
    ['web linklerini çıkar https://example.com', 'nlm.webLinks'],
    ['youtube transkript https://youtu.be/x', 'nlm.transcript'],
    ['rss içe aktar https://example.com/feed', 'nlm.rss'],
    ['youtube ara fizik', 'nlm.ytSearch'],
    ['kanal tara https://youtube.com/@x', 'nlm.channelScan'],
    ['defterlerde ara ısı', 'nlm.search'],
    ['mükerrer tara', 'nlm.duplicates'],
    ['yedek al', 'nlm.backup'],
  ];
  for (const [text, id] of cases) assert.equal(agents.match(text, { files: [] })?.pluginId, id, text);
});

test('denetim kaydı aynı anda yazılan olaylarda da zinciri korur', async () => {
  const store = createMemoryStore();
  const audit = createAudit(store, { now: () => 1700000000000 });
  await Promise.all(Array.from({ length: 12 }, (_, i) => audit.append('step.started', { i }, { jobId: 'j1' })));
  const res = await audit.verify();
  assert.equal(res.count, 12);
  assert.equal(res.ok, true);
  const events = await store.all('events');
  const victim = events.find((e) => e.payload.i === 5);
  await store.put('events', { ...victim, payload: { i: 99 } });
  assert.equal((await audit.verify()).ok, false);
});

/* ---------- Görsel ajanı: sağlayıcı yoksa sahte görsel üretmez ---------- */
test('görsel ajanı: sağlayıcı yokken "dağ resmi çiz" poster uydurmaz, ne gerektiğini söyleyen hata verir', async () => {
  const { agents } = setup();
  const match = agents.match('dağ resmi çiz');
  assert.equal(match?.pluginId, 'image.generate');
  const job = await agents.run(match, { text: 'dağ resmi çiz' });
  assert.equal(job.status, 'failed');
  assert.match(job.error, /yerel sunucu|API görsel modeli/i);
  assert.ok(!(job.artifacts || []).length, 'sahte görsel artefaktı olmamalı');
});

test('görsel ajanı: konusuz istek "Ne çizilsin?" der; açık poster isteği SVG poster üretir', async () => {
  const { agents } = setup();
  const empty = await agents.run(agents.match('resim çiz'), { text: 'resim çiz' });
  assert.equal(empty.status, 'failed');
  assert.match(empty.error, /ne çizilsin/i);
  const poster = await agents.run(agents.match('bilim şenliği posteri hazırla'), { text: 'bilim şenliği posteri hazırla' });
  assert.notEqual(poster.status, 'failed', poster.error);
  assert.match(String(poster.artifacts?.[0]?.mime || poster.artifacts?.[0]?.filename || ''), /svg/i);
});

test('sunucu algılama: /api/health kurulum denetimi ok:false dönse de çalışan Class sunucusu bulunur', async () => {
  const fetchImpl = async (url) => ({ ok: url === '/api/health', json: async () => ({ ok: false, build: 'text-image-v1', checks: [{ label: 'Portable Node.js', ok: false }] }) });
  const h = createHarnesses({ bridge: bridge(), fetchImpl });
  assert.equal((await h.detect(true)).server, true);
  const down = createHarnesses({ bridge: bridge(), fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
  assert.equal((await down.detect(true)).server, false);
  const foreign = createHarnesses({ bridge: bridge(), fetchImpl: async () => ({ ok: true, json: async () => ({ hello: 'başka bir site' }) }) });
  assert.equal((await foreign.detect(true)).server, false);
});
