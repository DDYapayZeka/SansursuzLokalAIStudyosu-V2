import { alternateRoles } from '../roles.js';
export function createHarnesses(options = {}) {
  const bridge = options.bridge || null;
  const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  const timeout = Number(options.timeout) || 1200;
  const now = options.now || Date.now;
  const adapters = new Map();
  let cache = null;

  const register = (adapter) => { adapters.set(adapter.id, adapter); return adapter; };

  register({
    id: 'browser',
    label: 'Tarayıcı · çevrimdışı',
    offline: true,
    available: () => true,
    complete: async () => { throw new Error('Tarayıcı motoru doğrudan model çalıştırmaz.'); },
    fetchApi: async () => { throw new Error('Tarayıcı motorunun HTTP API sistemi yok.'); },
  });

  register({
    id: 'llm',
    label: () => {
      const kind = bridge?.engine?.kind;
      return ({ wllama: 'wllama · cihazda', server: 'yerel sunucu LLM', openai: 'OpenAI uyumlu API', demo: 'Demo motor' })[kind] || 'Model motoru';
    },
    offline: () => ['wllama', 'demo'].includes(bridge?.engine?.kind),
    available: () => !!bridge?.complete && ['wllama', 'server', 'openai', 'demo'].includes(bridge?.engine?.kind),
    complete: async (messages, opts = {}) => bridge.complete(messages, opts),
    fetchApi: async () => { throw new Error('LLM motorunun HTTP API sistemi yok.'); },
  });

  register({
    id: 'rust',
    label: 'Rust hızlandırma (opsiyonel)',
    offline: false,
    available: async () => !!(await detect()).rust,
    complete: async () => { throw new Error('Rust hızlandırma motoru model çalıştırmaz.'); },
    fetchApi: async (path, init) => {
      if (!fetchImpl) throw new Error('Bu ortamda fetch yok.');
      const res = await fetchImpl(path, init);
      if (!res.ok) {
        let detail = '';
        try { detail = (await res.json()).error || ''; } catch {}
        throw new Error(detail || `Rust perf yanıtı: HTTP ${res.status}`);
      }
      const type = res.headers?.get?.('content-type') || '';
      return /json/i.test(type) ? res.json() : res.text();
    },
  });

  register({
    id: 'server',
    label: 'Yerel Class sunucusu',
    offline: false,
    available: async () => !!(await detect()).server,
    complete: async (messages, opts = {}) => {
      const res = await fetchImpl('/api/llm/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: alternateRoles(messages), stream: false, temperature: opts.temperature, max_tokens: opts.maxTokens }),
      });
      if (!res.ok) throw new Error(`Yerel sunucu yanıtı: HTTP ${res.status}`);
      const data = await res.json();
      return data.choices?.[0]?.message?.content || data.text || '';
    },
    fetchApi: async (path, init) => {
      if (!fetchImpl) throw new Error('Bu ortamda fetch yok.');
      const res = await fetchImpl(path, init);
      if (!res.ok) {
        let detail = '';
        try { detail = (await res.json()).error || ''; } catch {}
        throw new Error(detail || `Yerel sunucu yanıtı: HTTP ${res.status}`);
      }
      const type = res.headers?.get?.('content-type') || '';
      return /json/i.test(type) ? res.json() : res.text();
    },
  });

  const probe = async () => {
    if (!fetchImpl) return false;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetchImpl('/api/health', { signal: ctl.signal });
      if (!res.ok) return false;
      const data = await res.json().catch(() => ({}));
      /* /api/health bir kurulum denetimidir: taşınabilir araçlardan biri eksikse çalışırken de ok:false döner.
         Burada yalnız "yanıt veren bir Class sunucusu var mı" sorulur. */
      return data?.ok === true || typeof data?.build === 'string' || Array.isArray(data?.checks);
    } catch { return false; }
    finally { clearTimeout(timer); }
  };

  const probePerf = async () => {
    if (!fetchImpl) return false;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetchImpl('/api/perf/health', { signal: ctl.signal });
      if (!res.ok) return false;
      const data = await res.json().catch(() => ({}));
      return !!data?.ok;
    } catch { return false; }
    finally { clearTimeout(timer); }
  };

  const detect = async (force = false) => {
    const ttl = cache?.result?.server ? 60 * 1000 : 8 * 1000;
    if (cache && !force && now() - cache.at < ttl) return cache.result;
    const llm = await Promise.resolve(adapters.get('llm').available());
    const [server, rust] = await Promise.all([probe(), probePerf()]);
    cache = { at: now(), result: { browser: true, llm, server, rust } };
    return cache.result;
  };

  const get = (id) => adapters.get(id) || null;

  const pick = async (preference = 'any', capability = 'tools') => {
    const state = await detect();
    const order = preference === 'any'
      ? (capability === 'llm' ? ['llm', 'server', 'browser'] : ['browser', 'server', 'llm'])
      : [preference];
    for (const id of order) {
      const adapter = adapters.get(id);
      if (!adapter || !state[id]) continue;
      if (capability === 'llm' && id !== 'llm' && id !== 'server') continue;
      if (capability === 'api' && id !== 'server' && id !== 'rust') continue;
      if (capability === 'tools' && id === 'llm') continue;
      return adapter;
    }
    return null;
  };

  const describe = async () => {
    const state = await detect();
    return [...adapters.values()].filter((a) => state[a.id]).map((a) => ({
      id: a.id,
      label: typeof a.label === 'function' ? a.label() : a.label,
      offline: typeof a.offline === 'function' ? !!a.offline() : !!a.offline,
    }));
  };

  return { register, detect, get, pick, describe, invalidate: () => { cache = null; }, adapters };
}
