import { uid } from './util.js';

const digest = async (input, subtle) => {
  if (subtle) {
    const bytes = await subtle.digest('SHA-256', new TextEncoder().encode(input));
    return 'sha256:' + [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + code + i, 0x85ebca6b) >>> 0;
  }
  return `fnv:${h1.toString(16)}:${h2.toString(16)}`;
};

export function createAudit(store, options = {}) {
  const crypto = options.crypto || globalThis.crypto;
  const now = options.now || Date.now;
  const headKey = 'audit:head';

  /* Olaylar tek sıra hâlinde yazılır: aynı anda gelen iki olay aynı "head"i okuyup zinciri çatallamasın */
  let tail = Promise.resolve();
  const write = async (type, payload, actor, jobId) => {
    const head = (await store.get('meta', headKey))?.value || { hash: '' };
    const body = { id: uid('evt'), at: now(), type, actor, jobId, payload };
    const hash = await digest(JSON.stringify([head.hash || '', body]), crypto?.subtle);
    const event = { ...body, prev: head.hash || '', hash };
    await store.put('events', event);
    await store.put('meta', { key: headKey, value: { hash } });
    return event;
  };
  const append = (type, payload = {}, { actor = 'system', jobId = '' } = {}) => {
    const run = tail.then(() => write(type, payload, actor, jobId));
    tail = run.catch(() => {});
    return run;
  };

  /* Doğrulama zamana göre değil zincire göre yürür (aynı milisaniyedeki olaylar da doğru sırada):
     her olayın "prev"i bir öncekinin hash'i olmalı, hash içerikle eşleşmeli, çatal ya da kopuk olay olmamalı. */
  const verify = async () => {
    const events = await store.all('events');
    const byPrev = new Map();
    for (const e of events) { const k = e.prev || ''; if (!byPrev.has(k)) byPrev.set(k, []); byPrev.get(k).push(e); }
    let issues = 0, prev = '', seen = 0;
    for (const list of byPrev.values()) if (list.length > 1) issues += list.length - 1;
    for (let next = byPrev.get(''); next?.length; next = byPrev.get(prev)) {
      const event = next[0];
      const body = { id: event.id, at: event.at, type: event.type, actor: event.actor, jobId: event.jobId, payload: event.payload };
      const expected = await digest(JSON.stringify([prev, body]), crypto?.subtle);
      if (event.hash !== expected) issues++;
      seen++;
      if (event.hash === prev) break;
      prev = event.hash;
      if (seen > events.length) break;
    }
    issues += events.length - seen;
    return { ok: issues === 0, count: events.length, issues };
  };

  const list = (jobId) => (jobId ? store.query('events', { jobId }) : store.all('events'));

  return { append, verify, list };
}
