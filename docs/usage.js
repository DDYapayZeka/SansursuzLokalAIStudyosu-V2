export const estimateTokens = (text) => {
  const s = String(text || '').trim();
  if (!s) return 0;
  const words = s.split(/\s+/).length;
  return Math.max(1, Math.ceil(s.length / 4 + words * 0.15));
};

const blank = () => ({ total: 0, prompt: 0, completion: 0, calls: 0, byKind: {}, lastAt: 0, events: [] });
const nf = new Intl.NumberFormat('tr-TR');
const fmt = (n) => nf.format(Math.round(Number(n) || 0));
const mb = (bytes) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(bytes >= 1024 * 1024 * 10 ? 0 : 1)} MB` : `${Math.max(0, Math.round(bytes / 1024))} KB`;

export function createUsage(DB) {
  let cache = null;
  const listeners = new Set();
  const get = async () => {
    if (cache) return cache;
    let raw;
    try { raw = await DB.get('usage'); } catch {}
    cache = { ...blank(), ...(raw || {}) };
    return cache;
  };
  const emit = (data) => listeners.forEach((fn) => { try { fn(data); } catch {} });
  const add = async (rec = {}) => {
    const cur = await get();
    const prompt = Math.max(0, Math.round(Number(rec.prompt) || 0));
    const completion = Math.max(0, Math.round(Number(rec.completion) || 0));
    const total = prompt + completion;
    const kind = String(rec.kind || 'sohbet').slice(0, 24);
    const at = Date.now();
    const data = {
      ...cur,
      total: cur.total + total,
      prompt: cur.prompt + prompt,
      completion: cur.completion + completion,
      calls: cur.calls + (total ? 1 : 0),
      byKind: { ...cur.byKind, [kind]: (cur.byKind[kind] || 0) + total },
      lastAt: at,
      events: total ? [{ at, kind, label: String(rec.label || '').slice(0, 72), prompt, completion, total }, ...(cur.events || [])].slice(0, 40) : cur.events || [],
    };
    cache = data;
    try { await DB.set('usage', data); } catch {}
    emit(data);
    return data;
  };
  const reset = async () => {
    const data = blank(); cache = data;
    try { await DB.set('usage', data); } catch {}
    emit(data);
    return data;
  };
  const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  return { get, add, reset, subscribe };
}

export function mountUsageHome(root, usage, { onOpenModel, toast } = {}) {
  const host = typeof root === 'string' ? document.querySelector(root) : root;
  if (!host) return;
  host.innerHTML = `<article class="usageCard" aria-label="Token kullanımı">
    <div class="usageTotal"><b id="usageTotal">0</b><small>toplam token</small></div>
    <p class="usageDesc">Sohbet, stüdyo ve ajanlarda harcanan tahmini token. Yalnızca bu cihazda saklanır.</p>
    <div class="usageBars" aria-hidden="true"><i id="usageIn" class="uIn"></i><i id="usageOut" class="uOut"></i></div>
    <div class="usageStats">
      <div class="usageStat"><b id="usagePrompt">0</b><small>girdi</small></div>
      <div class="usageStat"><b id="usageCompletion">0</b><small>çıktı</small></div>
      <div class="usageStat"><b id="usageCalls">0</b><small>isteğin</small></div>
    </div>
    <div class="usageFoot"><span class="usageKinds" id="usageKinds">Henüz kullanım yok</span><span class="usageActs"><button type="button" id="usageModel">Model</button><button type="button" id="usageReset">Sıfırla</button></span></div>
  </article>`;
  const out = {
    total: host.querySelector('#usageTotal'), prompt: host.querySelector('#usagePrompt'), completion: host.querySelector('#usageCompletion'),
    calls: host.querySelector('#usageCalls'), kinds: host.querySelector('#usageKinds'), barIn: host.querySelector('#usageIn'), barOut: host.querySelector('#usageOut'),
  };
  const paint = (d) => {
    const total = Math.max(0, Number(d?.total) || 0);
    const prompt = Math.max(0, Number(d?.prompt) || 0);
    const completion = Math.max(0, Number(d?.completion) || 0);
    out.total.textContent = fmt(total);
    out.prompt.textContent = fmt(prompt);
    out.completion.textContent = fmt(completion);
    out.calls.textContent = fmt(d?.calls || 0);
    const p = total ? (prompt / total) * 100 : 50;
    out.barIn.style.width = `${p}%`;
    out.barOut.style.width = `${total ? 100 - p : 50}%`;
    const kinds = Object.entries(d?.byKind || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
    out.kinds.textContent = kinds.length ? kinds.map(([k, v]) => `${k} ${fmt(v)}`).join(' · ') : 'Henüz kullanım yok';
  };
  host.querySelector('#usageReset').onclick = async () => { await usage.reset(); toast?.('Token kullanımı sıfırlandı.'); };
  host.querySelector('#usageModel').onclick = () => onOpenModel?.();
  usage.subscribe(paint);
  usage.get().then(paint).catch(() => paint(blank()));
}

export function mountRamPanel(root, { getEngine, perf, onOpenModel } = {}) {
  const host = typeof root === 'string' ? document.querySelector(root) : root;
  if (!host) return () => {};
  host.innerHTML = `<article class="ramCard ramBanner" aria-label="RAM ve sistem kapasitesi">
    <div class="ramDots" aria-hidden="true"></div>
    <div class="ramTop">
      <span class="ramLive"><i aria-hidden="true"></i>RAM &amp; KAPASİTE</span>
      <button type="button" id="ramModel">Model</button>
    </div>
    <div class="ramHero">
      <div class="ramVal" id="ramVal">—</div>
      <span class="ramSub" id="ramDevice">Cihaz: —</span>
    </div>
    <div class="ramMeters">
      <div class="ramMeter">
        <div class="ramLine"><span id="ramSource">Bellek</span><span id="ramPct">—</span></div>
        <div class="ramTrack" aria-hidden="true"><i id="ramBar"></i></div>
      </div>
      <div class="ramMeter">
        <div class="ramLine"><span>Depolama</span><span id="ramDisk">—</span></div>
        <div class="ramTrack ramTrackDisk" aria-hidden="true"><i id="ramDiskBar"></i></div>
      </div>
    </div>
    <div class="ramFoot">
      <span id="ramEngine">Model: yok</span>
      <span id="ramPerf">WASM</span>
      <span id="ramPerfLatency" hidden></span>
    </div>
  </article>`;
  const val = host.querySelector('#ramVal'), bar = host.querySelector('#ramBar'), source = host.querySelector('#ramSource');
  const pctEl = host.querySelector('#ramPct'), diskEl = host.querySelector('#ramDisk'), diskBar = host.querySelector('#ramDiskBar');
  const device = host.querySelector('#ramDevice'), engineLine = host.querySelector('#ramEngine');
  const perfLine = host.querySelector('#ramPerf'), perfLatency = host.querySelector('#ramPerfLatency');
  let rustReady = false;
  const paintPerf = (state = {}) => {
    rustReady = Boolean(state.available);
    const cores = navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} çekirdek` : '';
    const acc = rustReady ? 'Rust hazır' : (navigator.gpu ? 'WebGPU' : 'WASM');
    perfLine.textContent = [cores, acc].filter(Boolean).join(' · ');
    perfLatency.textContent = rustReady && state.latency ? `${state.latency} ms` : '';
  };
  paintPerf({});
  const unsubPerf = perf?.subscribe?.(paintPerf);
  host.querySelector('#ramModel').onclick = () => onOpenModel?.();
  let busy = false;
  const measure = async () => {
    if (busy || document.hidden) return;
    busy = true;
    let bytes = 0, label = 'Tarayıcı belleği';
    try {
      if (typeof performance.measureUserAgentSpecificMemory === 'function') {
        const m = await performance.measureUserAgentSpecificMemory();
        bytes = Number(m?.bytes) || 0;
        if (bytes) label = 'Sayfa belleği';
      }
    } catch {}
    if (!bytes && performance.memory?.usedJSHeapSize) { bytes = Number(performance.memory.usedJSHeapSize) || 0; label = 'JS yığını'; }
    const heapLimit = performance.memory?.jsHeapSizeLimit ? Number(performance.memory.jsHeapSizeLimit) : 0;
    const devGb = Number(navigator.deviceMemory) || 0;
    const refLimit = heapLimit || (devGb ? devGb * 1024 * 1024 * 1024 : 0);
    const ratio = bytes && refLimit ? Math.min(100, (bytes / refLimit) * 100) : 0;
    val.textContent = bytes ? mb(bytes) : (devGb ? `≈ ${devGb} GB` : 'Hazır');
    bar.style.width = `${Math.max(bytes ? 12 : 8, Math.round(ratio))}%`;
    pctEl.textContent = ratio ? `%${Math.max(1, Math.round(ratio))}` : (devGb ? `${devGb} GB` : '—');
    source.textContent = label;
    device.textContent = devGb ? `≈ ${devGb} GB Cihaz RAM` : `${navigator.hardwareConcurrency || '?'} Çekirdek`;
    try {
      const est = await navigator.storage?.estimate?.();
      if (est && (est.quota || est.usage)) {
        const u = Number(est.usage) || 0, q = Number(est.quota) || 0;
        const dr = q ? Math.min(100, (u / q) * 100) : 0;
        diskEl.textContent = q ? `${mb(u)} / ${(q / 1e9).toFixed(1)} GB` : mb(u);
        diskBar.style.width = `${Math.max(u ? 6 : 2, Math.round(dr))}%`;
      }
    } catch {}
    const e = getEngine?.() || {};
    engineLine.textContent = `Model: ${e.kind === 'wllama' ? (e.label || 'yüklü') : e.kind === 'none' ? 'yok' : (e.label || e.kind || 'yok')}`;
    busy = false;
  };
  const timer = setInterval(measure, 4000);
  document.addEventListener('visibilitychange', measure);
  measure();
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', measure); unsubPerf?.(); };
}
