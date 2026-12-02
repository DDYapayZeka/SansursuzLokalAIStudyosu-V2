import test from 'node:test';
import assert from 'node:assert/strict';

import {
  unifiedDiff, diffStats, parseEditBlocks, applyEdits, parseCriteria, parseReview,
  buildImplementMessages, buildReviewMessages, createMemoryWorkspace, createTaskRunner, STATUS,
} from '../docs/devtask.js';
import { createAudit } from '../docs/agents/audit.js';
import { createMemoryStore, STORES } from '../docs/agents/store.js';

/* ---------- diff ---------- */
test('unifiedDiff değişen satırları git biçiminde gösterir', () => {
  const a = 'bir\niki\nüç\ndört\n';
  const b = 'bir\nİKİ\nüç\ndört\nbeş\n';
  const d = unifiedDiff('src/a.txt', a, b);
  assert.match(d, /^--- a\/src\/a\.txt\n\+\+\+ b\/src\/a\.txt\n/);
  assert.match(d, /\n-iki\n\+İKİ\n/);
  assert.match(d, /\n\+beş/);
  assert.match(d, /@@ -1,4 \+1,5 @@/);
  assert.deepEqual(diffStats(a, b), { add: 2, del: 1 });
  assert.equal(unifiedDiff('x', 'aynı\n', 'aynı\n'), '');
});

test('unifiedDiff yeni ve silinen dosyaları /dev/null ile gösterir', () => {
  assert.match(unifiedDiff('yeni.js', null, 'a\n'), /^--- \/dev\/null\n\+\+\+ b\/yeni\.js\n@@ -0,0 \+1,1 @@\n\+a/);
  assert.match(unifiedDiff('eski.js', 'a\n', null), /^--- a\/eski\.js\n\+\+\+ \/dev\/null\n@@ -1,1 \+0,0 @@\n-a/);
});

test('unifiedDiff uzak değişiklikleri ayrı parçalara böler', () => {
  const a = Array.from({ length: 30 }, (_, i) => `satır ${i}`).join('\n');
  const b = a.replace('satır 2', 'SATIR 2').replace('satır 27', 'SATIR 27');
  const d = unifiedDiff('f', a, b);
  assert.equal((d.match(/^@@/gm) || []).length, 2);
});

/* ---------- düzenleme blokları ---------- */
const reply = `Plan:
1. Toplama fonksiyonunu düzelt.

FILE: src/math.js
\`\`\`js
<<<<<<< SEARCH
export const add = (a, b) => a - b;
=======
export const add = (a, b) => a + b;
>>>>>>> REPLACE
\`\`\`

DOSYA: test/math.test.js
<<<<<<< SEARCH
=======
import { add } from '../src/math.js';
>>>>>>> REPLACE
`;

test('parseEditBlocks FILE/DOSYA satırı ve kod çitiyle blokları ayıklar', () => {
  const edits = parseEditBlocks(reply);
  assert.equal(edits.length, 2);
  assert.deepEqual(edits[0], { path: 'src/math.js', search: 'export const add = (a, b) => a - b;', replace: 'export const add = (a, b) => a + b;' });
  assert.equal(edits[1].path, 'test/math.test.js');
  assert.equal(edits[1].search, '');
});

test('applyEdits değiştirir, yeni dosya açar, bulunamayanı ve güvensiz yolu reddeder', () => {
  const files = { 'src/math.js': 'export const add = (a, b) => a - b;\n' };
  const { files: out, errors } = applyEdits(files, [
    ...parseEditBlocks(reply),
    { path: 'src/math.js', search: 'olmayan satır', replace: 'x' },
    { path: '../dışarı.js', search: '', replace: 'kötü' },
    { path: '/etc/passwd', search: '', replace: 'kötü' },
  ]);
  assert.equal(out['src/math.js'], 'export const add = (a, b) => a + b;\n');
  assert.match(out['test/math.test.js'], /import \{ add \}/);
  assert.equal(errors.length, 3);
  assert.match(errors[0].reason, /bulunamadı/);
  assert.match(errors[1].reason, /güvensiz/i);
  assert.ok(!('../dışarı.js' in out));
});

test('applyEdits satır sonu boşluklarını tolere eder, çoklu eşleşmeyi reddeder', () => {
  const r1 = applyEdits({ 'a.js': 'x = 1;   \ny = 2;\n' }, [{ path: 'a.js', search: 'x = 1;\ny = 2;', replace: 'x = 3;\ny = 4;' }]);
  assert.equal(r1.errors.length, 0);
  assert.equal(r1.files['a.js'], 'x = 3;\ny = 4;\n');
  const r2 = applyEdits({ 'a.js': 'z();\nz();\n' }, [{ path: 'a.js', search: 'z();', replace: 'w();' }]);
  assert.match(r2.errors[0].reason, /birden fazla/);
});

/* ---------- kabul kriterleri ve inceleme ---------- */
test('parseCriteria madde/numara işaretlerini atar ve kimlik verir', () => {
  const c = parseCriteria('- add iki sayıyı toplar\n2) Testler geçer\n\n* add iki sayıyı toplar\n');
  assert.deepEqual(c, [{ id: 'K1', text: 'add iki sayıyı toplar' }, { id: 'K2', text: 'Testler geçer' }]);
});

const criteria = parseCriteria('add iki sayıyı toplar\nTestler geçer\nAPI imzası değişmez');

test('parseReview somut gerekçesi olmayan ve eksik kararları başarısız sayar', () => {
  const r = parseReview(JSON.stringify({
    verdicts: [
      { id: 'K1', ok: true, evidence: 'src/math.js: add artık a + b döndürüyor (diff satır 1).' },
      { id: 'K2', ok: true, evidence: 'iyi görünüyor' },
    ],
    summary: 'Tamam',
  }), criteria, { tests: { status: 'passed' } });
  assert.equal(r.pass, false);
  assert.equal(r.verdicts.length, 3);
  assert.equal(r.verdicts[0].ok, true);
  assert.equal(r.verdicts[1].ok, false);
  assert.match(r.verdicts[1].evidence, /Belirsiz gerekçe/);
  assert.equal(r.verdicts[2].ok, false);
  assert.match(r.verdicts[2].evidence, /değerlendirmedi/);
});

test('parseReview başarısız testte kriterler olumlu olsa da geçirmez', () => {
  const good = { verdicts: criteria.map((c) => ({ id: c.id, ok: true, evidence: `${c.id} için diff'te somut kanıt: src/math.js satır 1 değişti.` })) };
  const ok = parseReview('```json\n' + JSON.stringify(good) + '\n```', criteria, { tests: { status: 'passed' } });
  assert.equal(ok.pass, true);
  const bad = parseReview(JSON.stringify(good), criteria, { tests: { status: 'failed', exitCode: 1 } });
  assert.equal(bad.pass, false);
  assert.match(bad.problems.join(' '), /Testler başarısız/);
});

test('parseReview JSON olmayan cevapta açık hata verir', () => {
  const r = parseReview('Bence her şey yolunda.', criteria, { tests: { status: 'not_run' } });
  assert.equal(r.pass, false);
  assert.match(r.problems.join(' '), /JSON/);
});

test('mesaj kurucuları kriterleri, dosyaları ve önceki inceleme gerekçelerini taşır', () => {
  const m = buildImplementMessages({ task: { description: 'add düzelt' }, criteria, files: { 'src/math.js': 'kod' }, tree: ['src/math.js'], previous: { review: { verdicts: [{ id: 'K2', ok: false, evidence: 'test kırık' }] }, tests: { status: 'failed', output: 'AssertionError' } } });
  const all = m.map((x) => x.content).join('\n');
  assert.equal(m[0].role, 'system');
  assert.match(all, /K1: add iki sayıyı toplar/);
  assert.match(all, /src\/math\.js/);
  assert.match(all, /test kırık/);
  assert.match(all, /AssertionError/);
  const r = buildReviewMessages({ task: { description: 'add düzelt' }, criteria, diff: '--- a/x', tests: { status: 'passed', output: 'ok' } });
  assert.match(r.map((x) => x.content).join('\n'), /"verdicts"/);
});

/* ---------- uçtan uca görev döngüsü (bellek çalışma alanı, sahte modeller) ---------- */
const implGood = `FILE: src/math.js
<<<<<<< SEARCH
export const add = (a, b) => a - b;
=======
export const add = (a, b) => a + b;
>>>>>>> REPLACE`;
const implWrong = `FILE: src/math.js
<<<<<<< SEARCH
export const add = (a, b) => a - b;
=======
export const add = (a, b) => a * b;
>>>>>>> REPLACE`;
const implFix = `FILE: src/math.js
<<<<<<< SEARCH
export const add = (a, b) => a * b;
=======
export const add = (a, b) => a + b;
>>>>>>> REPLACE`;

const fakeTests = (ws) => async () => {
  const src = (await ws.read(['src/math.js']))['src/math.js'];
  const ok = /a \+ b/.test(src);
  return { status: ok ? 'passed' : 'failed', exitCode: ok ? 0 : 1, output: ok ? '1 test geçti' : 'AssertionError: add(2,2) 4 olmalı', command: 'npm test' };
};
const passReview = JSON.stringify({ verdicts: criteria.map((c) => ({ id: c.id, ok: true, evidence: `${c.id}: src/math.js içinde add artık a + b; testler geçti.` })), summary: 'Kriterler karşılandı.' });

const setup = (impls, reviews) => {
  const ws = createMemoryWorkspace({ 'src/math.js': 'export const add = (a, b) => a - b;\n', 'README.md': '# demo\n' }, { test: null });
  ws.test = fakeTests(ws); ws.canTest = true;
  const store = createMemoryStore([...STORES, 'tasks']);
  const audit = createAudit(store);
  const calls = { implement: [], review: [] };
  const runner = createTaskRunner({
    workspace: ws, audit, store,
    implement: async (messages) => { calls.implement.push(messages); return impls.shift(); },
    review: async (messages) => { calls.review.push(messages); return reviews.shift(); },
    models: { implementer: 'model-A', reviewer: 'model-B' },
  });
  return { ws, store, audit, runner, calls };
};

test('görev: uygula → bağımsız incele → onay bekliyor → onayla', async () => {
  const { ws, runner, audit, calls, store } = setup([implGood], [passReview]);
  let task = await runner.create({ title: 'add düzelt', description: 'add çıkarma yapıyor, toplamalı', criteria: 'add iki sayıyı toplar\nTestler geçer\nAPI imzası değişmez', files: ['src/math.js'], testCommand: 'npm test' });
  assert.equal(task.status, STATUS.draft);
  task = await runner.round(task.id);
  assert.equal(task.status, STATUS.awaiting);
  const r = task.rounds[0];
  assert.equal(r.implementer, 'model-A');
  assert.equal(r.reviewer, 'model-B');
  assert.equal(r.tests.status, 'passed');
  assert.match(r.diff, /\+export const add = \(a, b\) => a \+ b;/);
  assert.match(task.finals['src/math.js'], /a \+ b/);
  assert.equal(r.review.pass, true);
  /* inceleyici uygulayıcının sohbetini görmez: yalnız görev, kriter, diff ve test */
  assert.ok(!calls.review[0].some((m) => /SEARCH/.test(m.content)));
  task = await runner.decide(task.id, 'approve');
  assert.equal(task.status, STATUS.approved);
  assert.match((await ws.read(['src/math.js']))['src/math.js'], /a \+ b/);
  assert.equal((await audit.verify()).ok, true);
  const types = (await audit.list(task.id)).map((e) => e.type);
  for (const t of ['task.created', 'round.implemented', 'round.tested', 'round.reviewed', 'task.approved']) assert.ok(types.includes(t), t);
  assert.ok((await store.get('tasks', task.id)));
});

test('görev: inceleme başarısız → gerekçeler korunarak düzeltme turu → onay', async () => {
  const failReview = JSON.stringify({ verdicts: [{ id: 'K1', ok: false, evidence: 'add çarpma yapıyor: a * b (src/math.js).' }, { id: 'K2', ok: false, evidence: 'Test çıktısı AssertionError veriyor.' }, { id: 'K3', ok: true, evidence: 'İmza (a, b) aynı kaldı, src/math.js satır 1.' }] });
  const { runner, calls } = setup([implWrong, implFix], [failReview, passReview]);
  let task = await runner.create({ title: 'add', description: 'add düzelt', criteria: 'add iki sayıyı toplar\nTestler geçer\nAPI imzası değişmez', files: ['src/math.js'], testCommand: 'npm test' });
  task = await runner.round(task.id);
  assert.equal(task.status, STATUS.needsFix);
  assert.equal(task.rounds[0].tests.status, 'failed');
  assert.equal(task.rounds[0].review.pass, false);
  task = await runner.round(task.id);
  assert.equal(task.rounds.length, 2);
  assert.equal(task.status, STATUS.awaiting);
  /* ilk turun gerekçeleri silinmedi ve ikinci tur uygulayıcısına gitti */
  assert.match(task.rounds[0].review.verdicts[0].evidence, /çarpma/);
  assert.match(calls.implement[1].map((m) => m.content).join('\n'), /add çarpma yapıyor/);
  assert.match(calls.implement[1].map((m) => m.content).join('\n'), /AssertionError/);
  /* son diff görev başlangıcına göre: tek satır değişti */
  assert.deepEqual(task.stats, { add: 1, del: 1 });
});

test('görev: reddet tüm turların değişikliklerini geri alır', async () => {
  const { ws, runner } = setup([implGood], [passReview]);
  let task = await runner.create({ title: 'add', description: 'add düzelt', criteria: 'add toplar', files: ['src/math.js'] });
  task = await runner.round(task.id);
  task = await runner.decide(task.id, 'reject', 'gerek yok');
  assert.equal(task.status, STATUS.rejected);
  assert.equal((await ws.read(['src/math.js']))['src/math.js'], 'export const add = (a, b) => a - b;\n');
  assert.equal(task.decision.note, 'gerek yok');
});

test('görev: uygulanamayan düzenleme ve model hatası görevi bozmadan kaydedilir', async () => {
  const { runner } = setup(['Değişiklik yok, bence gerek yok.'], [passReview]);
  let task = await runner.create({ title: 'x', description: 'y', criteria: 'z olur', files: ['src/math.js'] });
  task = await runner.round(task.id);
  assert.equal(task.status, STATUS.needsFix);
  assert.match(task.rounds[0].problems.join(' '), /düzenleme bloğu/);
  const { runner: r2 } = setup([], []);
  const t2 = await r2.create({ title: 'x', description: 'y', criteria: 'z olur', files: [] });
  const failing = createTaskRunner({ workspace: createMemoryWorkspace({}), store: createMemoryStore(['tasks']), audit: null, implement: async () => { throw new Error('Model bağlantısı yok'); }, review: async () => '', models: {} });
  const t3 = await failing.create({ title: 'x', description: 'y', criteria: 'z olur' });
  const out = await failing.round(t3.id);
  assert.equal(out.status, STATUS.failed);
  assert.match(out.error, /Model bağlantısı yok/);
  assert.ok(t2.id);
});

test('görev: kriter olmadan başlatılamaz, iptal sinyali turu durdurur', async () => {
  const { runner } = setup([implGood], [passReview]);
  await assert.rejects(() => runner.create({ title: 'x', description: 'y', criteria: '' }), /kabul kriteri/i);
  const ctl = new AbortController(); ctl.abort();
  const task = await runner.create({ title: 'x', description: 'y', criteria: 'z olur', files: ['src/math.js'] });
  const out = await runner.round(task.id, { signal: ctl.signal });
  assert.equal(out.status, STATUS.cancelled);
});

/* ---------- iptal sonrası geri alma ve çoklu model karşılaştırma ---------- */
test('görev: test sırasında iptal edilse de yazılan değişiklik reddedilince geri alınır', async () => {
  const ws = createMemoryWorkspace({ 'src/math.js': 'export const add = (a, b) => a - b;\n' });
  const ctl = new AbortController();
  ws.canTest = true; ws.test = async () => { ctl.abort(); throw new DOMException('İptal edildi', 'AbortError'); };
  const store = createMemoryStore(['tasks']);
  const runner = createTaskRunner({ workspace: ws, store, audit: null, implement: async () => implGood, review: async () => passReview, models: { implementer: 'A' } });
  let task = await runner.create({ title: 'x', description: 'add düzelt', criteria: 'add toplar', files: ['src/math.js'], testCommand: 'npm test' });
  task = await runner.round(task.id, { signal: ctl.signal });
  assert.equal(task.status, STATUS.cancelled);
  assert.match((await ws.read(['src/math.js']))['src/math.js'], /a \+ b/);
  assert.ok(task.token, 'geri alma jetonu kaybolmamalı');
  task = await runner.decide(task.id, 'reject');
  assert.equal((await ws.read(['src/math.js']))['src/math.js'], 'export const add = (a, b) => a - b;\n');
});

test('görev: iki model karşılaştırılır, hangisinin ne ürettiği görünür, seçilen uygulanır', async () => {
  const { ws, runner, audit, calls } = setup([], [passReview]);
  const byModel = { 'model-A': implWrong, 'model-C': implGood };
  const cmp = createTaskRunner({ workspace: ws, store: createMemoryStore([...STORES, 'tasks']), audit, review: async () => passReview, models: { implementer: 'model-A', reviewer: 'model-B' },
    implement: async (messages, { model }) => { calls.implement.push(model); return byModel[model]; } });
  let task = await cmp.create({ title: 'add', description: 'add düzelt', criteria: 'add iki sayıyı toplar\nTestler geçer\nAPI imzası değişmez', files: ['src/math.js'], testCommand: 'npm test' });
  task = await cmp.round(task.id, { candidates: ['model-A', 'model-C'] });
  assert.equal(task.status, STATUS.choosing);
  const r = task.rounds[0];
  assert.deepEqual(r.candidates.map((c) => c.model), ['model-A', 'model-C']);
  assert.match(r.candidates[0].diff, /a \* b/);
  assert.match(r.candidates[1].diff, /a \+ b/);
  assert.deepEqual(r.candidates[1].stats, { add: 1, del: 1 });
  /* seçim yapılmadan dosya değişmez */
  assert.match((await ws.read(['src/math.js']))['src/math.js'], /a - b/);
  await assert.rejects(() => cmp.choose(task.id, 5), /aday/i);
  task = await cmp.choose(task.id, 1);
  assert.equal(task.status, STATUS.awaiting);
  assert.equal(task.rounds.length, 1);
  assert.equal(task.rounds[0].chosen, 1);
  assert.equal(task.rounds[0].implementer, 'model-C');
  assert.equal(task.rounds[0].tests.status, 'passed');
  assert.match((await ws.read(['src/math.js']))['src/math.js'], /a \+ b/);
  await assert.rejects(() => cmp.choose(task.id, 0), /seçimi? beklemiyor/i);
  const types = (await audit.list(task.id)).map((e) => e.type);
  assert.ok(types.includes('round.candidates') && types.includes('round.chosen'));
  assert.equal((await audit.verify()).ok, true);
});
