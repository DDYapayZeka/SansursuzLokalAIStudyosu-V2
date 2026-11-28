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

  const append = async (type, payload = {}, { actor = 'system', jobId = '' } = {}) => {
    const head = (await store.get('meta', headKey))?.value || { hash: '' };
    const body = { id: uid('evt'), at: now(), type, actor, jobId, payload };
    const hash = await digest(JSON.stringify([head.hash || '', body]), crypto?.subtle);
    const event = { ...body, prev: head.hash || '', hash };
    await store.put('events', event);
    await store.put('meta', { key: headKey, value: { hash } });
    return event;
  };

  const verify = async () => {
    const events = (await store.all('events')).sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
    let prev = '';
    let issues = 0;
    for (const event of events) {
      const body = { id: event.id, at: event.at, type: event.type, actor: event.actor, jobId: event.jobId, payload: event.payload };
      const expected = await digest(JSON.stringify([prev, body]), crypto?.subtle);
      if (event.prev !== prev || event.hash !== expected) issues++;
      prev = event.hash;
    }
    return { ok: issues === 0, count: events.length, issues };
  };

  const list = (jobId) => (jobId ? store.query('events', { jobId }) : store.all('events'));

  return { append, verify, list };
}
