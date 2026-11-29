import test from 'node:test';
import assert from 'node:assert/strict';
import { createStopGuard, raceAbort } from '../docs/stop.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('ilk sözcük yoksa Durdur worker anında sonlandırır', async () => {
  const ctl = new AbortController();
  let hard = 0;
  const guard = createStopGuard({ signal: ctl.signal, hasOutput: () => false, hardStop: () => { hard += 1; } });
  const race = Promise.race([new Promise(() => {}), guard.stopped]);
  ctl.abort('Kullanıcı durdurdu');
  await assert.rejects(race, (e) => e?.name === 'AbortError');
  assert.equal(hard, 1);
  guard.cleanup();
});

test('sözcük geldiyse iş bitince worker korunur', async () => {
  const ctl = new AbortController();
  let hard = 0;
  const guard = createStopGuard({ signal: ctl.signal, hasOutput: () => true, hardStop: () => { hard += 1; }, grace: 40 });
  const work = sleep(10).then(() => guard.markDone());
  const race = Promise.race([work, guard.stopped]);
  ctl.abort();
  await race.catch(() => {});
  await sleep(80);
  assert.equal(hard, 0);
  guard.cleanup();
});

test('sözcük geldiyse ve iş takılırsa worker kurtarma ile sonlandırılır', async () => {
  const ctl = new AbortController();
  let hard = 0;
  const guard = createStopGuard({ signal: ctl.signal, hasOutput: () => true, hardStop: () => { hard += 1; }, grace: 40 });
  const race = Promise.race([new Promise(() => {}), guard.stopped]);
  ctl.abort();
  await race.catch(() => {});
  await sleep(80);
  assert.equal(hard, 1);
  guard.cleanup();
});

test('yeni görev başladıysa eski iptal worker öldürmez', async () => {
  const ctl = new AbortController();
  const newer = { startedAt: Date.now() + 1000, signal: new AbortController().signal };
  let hard = 0;
  const guard = createStopGuard({ signal: ctl.signal, hasOutput: () => true, activeTasks: [newer], hardStop: () => { hard += 1; }, grace: 40 });
  const race = Promise.race([new Promise(() => {}), guard.stopped]);
  ctl.abort();
  await race.catch(() => {});
  await sleep(80);
  assert.equal(hard, 0);
  guard.cleanup();
});

test('Durdur askıda kalan akışı anında bitirir', async () => {
  const ctl = new AbortController();
  const pending = raceAbort(new Promise(() => {}), ctl.signal);
  ctl.abort('Kullanıcı durdurdu');
  await assert.rejects(pending, (e) => e?.name === 'AbortError');
});

test('iptal edilince işaretlenmemiş hata sessizce yutulur', async () => {
  const ctl = new AbortController();
  const pending = raceAbort(Promise.reject(new Error('geç hata')), ctl.signal);
  await assert.rejects(pending, (e) => e.message === 'geç hata');
  ctl.abort();
  await sleep(10);
});
