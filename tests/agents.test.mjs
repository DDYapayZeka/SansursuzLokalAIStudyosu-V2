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

test('görsel ajanı model ve sunucu olmadan poster üretir', async () => {
  const { agents } = setup();
  assert.equal(agents.match('gün batımında kağıt kayık görseli üret')?.pluginId, 'image.generate');
  const job = await agents.run({ pluginId: 'image.generate' }, { text: 'gün batımında kağıt kayık görseli üret' });
  assert.equal(job.status, 'awaiting_review');
  assert.equal(job.artifacts[0].mime, 'image/svg+xml');
  assert.match(job.artifacts[0].content, /<svg/);
  assert.ok(job.criteria.every((c) => c.ok));
  const approved = await agents.review(job.id, 'accept');
  assert.equal(approved.status, 'done');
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
