import { estimateTokens } from './usage.js';

const localCompact = (text, maxTokens) => {
  const budget = Math.max(32, Number(maxTokens) || 2048);
  const src = String(text || '');
  if (estimateTokens(src) <= budget) return src;
  const paras = src.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  let used = 0;
  for (const paragraph of paras) {
    const cost = estimateTokens(paragraph);
    if (used + cost <= budget) { out.push(paragraph); used += cost; continue; }
    const left = budget - used;
    if (left > 16) out.push(paragraph.slice(0, Math.max(1, Math.floor(paragraph.length * left / Math.max(1, cost)))));
    break;
  }
  if (out.length) return out.join('\n\n');
  return src.slice(0, Math.max(1, Math.floor(src.length * budget / Math.max(1, estimateTokens(src)))));
};

const words = (text) => String(text || '').toLocaleLowerCase('tr').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);

const localSearch = (query, items, limit) => {
  const terms = words(query);
  return (Array.isArray(items) ? items : []).map((item) => {
    const title = String(item?.title || '');
    const text = String(item?.text || '');
    const titleWords = words(title);
    const bodyWords = words(text);
    const score = terms.reduce((n, term) => n + titleWords.filter((w) => w.startsWith(term)).length * 3 + bodyWords.filter((w) => w.startsWith(term)).length, 0);
    return { id: String(item?.id || ''), title, text, score };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(20, Number(limit) || 6)));
};

export function createPerf(options = {}) {
  const fetchImpl = Object.prototype.hasOwnProperty.call(options, 'fetchImpl') ? options.fetchImpl : (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  const timeout = Number(options.timeout) || 900;
  const listeners = new Set();
  let state = { available: false, mode: 'js', engine: 'class-perf-js', version: '0.1.0', latency: 0, endpoints: [], checkedAt: 0, error: '' };

  const setState = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((fn) => { try { fn(state); } catch {} });
  };

  const request = async (path, payload) => {
    if (!fetchImpl) throw new Error('Bu ortamda fetch yok.');
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeout) : null;
    try {
      const res = await fetchImpl(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        ...(ctl ? { signal: ctl.signal } : {}),
      });
      if (!res.ok) throw new Error(`Rust perf yanıtı: HTTP ${res.status}`);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const probe = async (force = false) => {
    if (!force && state.checkedAt && Date.now() - state.checkedAt < 5 * 60 * 1000) return state;
    if (!fetchImpl) {
      setState({ available: false, mode: 'js', checkedAt: Date.now(), error: 'fetch yok' });
      return state;
    }
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeout) : null;
    const start = Date.now();
    try {
      const res = await fetchImpl('/api/perf/health', ctl ? { signal: ctl.signal } : {});
      const data = res.ok ? await res.json() : {};
      if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setState({
        available: true, mode: 'rust', engine: data.engine || 'class-rust-perf',
        version: data.version || '0.1.0', endpoints: Array.isArray(data.endpoints) ? data.endpoints : [],
        latency: Date.now() - start, checkedAt: Date.now(), error: '',
      });
    } catch (err) {
      setState({ available: false, mode: 'js', latency: 0, checkedAt: Date.now(), error: String(err?.message || err) });
    } finally {
      if (timer) clearTimeout(timer);
    }
    return state;
  };

  const degrade = (err) => setState({
    available: false, mode: 'js', latency: 0, checkedAt: Date.now(), error: String(err?.message || err),
  });

  const count = async (text) => {
    const src = String(text ?? '');
    if (!state.available) return estimateTokens(src);
    try {
      const data = await request('/api/perf/tokenize', { text: src });
      const tokens = Math.round(Number(data?.tokens) || 0);
      if (!tokens && src.trim()) throw new Error('Geçersiz token sayısı');
      return tokens;
    } catch (err) {
      degrade(err);
      return estimateTokens(src);
    }
  };

  const compact = async (text, maxTokens) => {
    const src = String(text ?? '');
    if (!state.available) return localCompact(src, maxTokens);
    try {
      const data = await request('/api/perf/compact', { text: src, maxTokens: Number(maxTokens) || 2048 });
      if (typeof data?.text !== 'string') throw new Error('Geçersiz sıkıştırma yanıtı');
      return data.text;
    } catch (err) {
      degrade(err);
      return localCompact(src, maxTokens);
    }
  };

  const search = async (query, items, limit) => {
    if (!state.available) return localSearch(query, items, limit);
    try {
      const data = await request('/api/perf/search', { query: String(query || ''), items: Array.isArray(items) ? items : [], limit: Number(limit) || 6 });
      if (!Array.isArray(data?.results)) throw new Error('Geçersiz arama yanıtı');
      return data.results;
    } catch (err) {
      degrade(err);
      return localSearch(query, items, limit);
    }
  };

  const subscribe = (fn) => {
    listeners.add(fn);
    try { fn(state); } catch {}
    return () => listeners.delete(fn);
  };

  return {
    probe, count, compact, search, subscribe,
    state: () => ({ ...state }),
    invalidate: () => setState({ checkedAt: 0 }),
  };
}
