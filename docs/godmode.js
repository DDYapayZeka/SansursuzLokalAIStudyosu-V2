/* GodMode Chat Motoru — Model Seçiminden etkinleştirilir ve doğrudan Class Sohbet akışında
   birden fazla yapay zekâ sağlayıcısını paralel çalıştırıp yanıtları yan yana karşılaştırır. */
const $ = (s, r = document) => r.querySelector(s);
const el = (t, p = {}, ...k) => {
  const e = document.createElement(t);
  for (const [n, v] of Object.entries(p || {})) {
    if (v == null || v === false) continue;
    if (n === 'html') e.innerHTML = v;
    else if (n.includes('-') || n === 'hidden') {
      if (typeof v === 'boolean') e.toggleAttribute(n, v);
      else e.setAttribute(n, v);
    } else e[n] = v;
  }
  e.append(...k.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
};

const STORE_PANES = 'class-godmode-panes-v1';
const STORE_WORKFLOW = 'class-godmode-workflow-v1';
const STORE_HARNESS = 'class-godmode-harness-v1';

const WORKFLOWS = [
  { id: 'chat', label: 'Genel Sohbet' },
  { id: 'code_gen', label: 'Kod Üret' },
  { id: 'code_explain', label: 'Kodu Açıkla' },
  { id: 'bug_fix', label: 'Hata Ayıkla' },
  { id: 'unit_test', label: 'Birim Test Yaz' },
];

const DEFAULT_PROVIDERS = [
  { id: 'browser-gguf', label: 'Yerel Tarayıcı GGUF (wllama)', defaultModel: 'aktif-gguf', configured: true },
  { id: 'gemini', label: 'Google Gemini (Sunucu)', defaultModel: 'gemini-3.8-flash', configured: false },
  { id: 'groq', label: 'Groq (Sunucu)', defaultModel: 'llama-3.3-70b-versatile', configured: false },
  { id: 'openrouter', label: 'OpenRouter (Sunucu)', defaultModel: 'google/gemini-2.5-flash', configured: false },
  { id: 'openai', label: 'OpenAI (Sunucu)', defaultModel: 'gpt-4o-mini', configured: false },
  { id: 'ollama', label: 'Ollama (Yerel Sunucu)', defaultModel: 'qwen2.5:3b', configured: true },
  { id: 'colibri', label: 'Colibri MoE (Yerel Sunucu)', defaultModel: 'colibri-local', configured: true },
  { id: 'mock', label: 'Demo / Çevrimdışı Mock', defaultModel: 'mock-tr-v1', configured: true },
];

const DEFAULT_PANES = [
  { id: 'p1', name: 'Panel 1', active: true, provider: 'mock', model: 'mock-tr-v1' },
  { id: 'p2', name: 'Panel 2', active: true, provider: 'browser-gguf', model: 'aktif-gguf' },
  { id: 'p3', name: 'Panel 3', active: false, provider: 'gemini', model: 'gemini-3.8-flash' },
  { id: 'p4', name: 'Panel 4', active: false, provider: 'mock', model: 'mock-quota' },
];

function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

function estimateTokens(txt) {
  const s = String(txt || '').trim();
  return s ? Math.max(1, Math.ceil(s.length / 4)) : 0;
}

const state = {
  gatewayOnline: false,
  probed: false,
  providers: [...DEFAULT_PROVIDERS],
  deepgram: { configured: false, sttModel: 'nova-2', ttsModel: 'aura-asteria-en' },
  panes: lsGet(STORE_PANES, DEFAULT_PANES),
  workflow: lsGet(STORE_WORKFLOW, 'chat'),
  harnessPrompt: lsGet(STORE_HARNESS, 'Adım adım düşün; güvenli varsayımlar yap, kaynaklara dayan ve hata/kota durumlarını açıkça bildir.'),
};

const providerMeta = (id) => state.providers.find((p) => p.id === id) || { id, label: id, defaultModel: '' };
const activePanes = () => {
  const list = state.panes.filter((p) => p.active);
  return list.length ? list : [state.panes[0]];
};
const isActive = () => window.defterApp?.engine?.kind === 'godmode';
const label = () => `⚡ GodMode (${activePanes().length} model)`;

function savePanes() {
  lsSet(STORE_PANES, state.panes.map(({ id, name, active, provider, model }) => ({ id, name, active, provider, model })));
}

async function probeGateway() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1600);
    const res = await fetch('/api/godmode/providers', { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!res.ok) throw new Error('status');
    const data = await res.json();
    if (data?.ok && Array.isArray(data.providers)) {
      state.gatewayOnline = true;
      state.probed = true;
      state.providers = [DEFAULT_PROVIDERS[0], ...data.providers];
      state.deepgram = data.deepgram || state.deepgram;
      return true;
    }
  } catch {}
  state.gatewayOnline = false;
  state.probed = true;
  state.providers = [...DEFAULT_PROVIDERS];
  return false;
}

function runLocalMockFallback(workflow, prompt, contextFiles = []) {
  const ctx = contextFiles.length ? contextFiles.map((f) => f.name).join(', ') : 'ekli kaynak yok';
  if (workflow === 'code_gen') {
    return `**Mock Kod Üretimi** (${ctx})\n\`\`\`js\n// ${prompt.slice(0, 72)}\nexport function ornekYardimci(girdi) {\n  return { durum: 'hazir', girdi };\n}\n\`\`\`\nGerçek API yanıtı için \`python3 server/godmode_gateway.py\` sunucusunu başlatabilir veya Model Seçiminden yerel GGUF yükleyebilirsiniz.`;
  }
  if (workflow === 'code_explain') {
    return `**Kod / Konu Açıklaması (Mock)**\n\n- **İstek:** ${prompt.slice(0, 140)}\n- **Bağlam:** ${ctx}\n- **Özet:** Girdi doğrulanır, kaynak bağlamı eklenir ve paralel modellerden gelen sonuçlar sohbet içinde karşılaştırılır.`;
  }
  return `**GodMode Çevrimdışı Önizleme Yanıtı**\n\n**Soru:** ${prompt}\n\n**Bağlam:** ${ctx}\n\nBu yanıt tarayıcı içi Mock motorundan üretildi. Gerçek Gemini/Groq/OpenAI/Ollama yanıtları için \`server/godmode_gateway.py\` başlatılabilir.`;
}

async function queryPane(pane, prompt, { contextFiles = [], history = [], signal } = {}) {
  const t0 = performance.now();
  const app = window.defterApp;

  if (pane.provider === 'browser-gguf') {
    const eng = app?.engine || {};
    if (!eng.wllama && !eng.localActive) {
      return {
        status: 'error',
        code: 'MODEL_NOT_LOADED',
        message: 'Tarayıcıda henüz yerel GGUF modeli indirilmedi. Model Seçiminden GGUF indirin ya da bu paneli Mock / API sağlayıcısına alın.',
        alternatives: ['mock'],
        latencyMs: Math.round(performance.now() - t0),
      };
    }
    const wfPrefix = WORKFLOWS.find((w) => w.id === state.workflow)?.label || 'Sohbet';
    const ctxText = contextFiles.map((f) => `[Kaynak: ${f.name}]\n${String(f.content || '').slice(0, 4000)}`).join('\n\n');
    const fullSystem = [state.harnessPrompt, `İş akışı: ${wfPrefix}`, ctxText].filter(Boolean).join('\n\n');
    const msgs = [{ role: 'system', content: fullSystem }, ...history.slice(-4), { role: 'user', content: prompt }];
    try {
      let text = '';
      if (typeof app?.completeWllama === 'function') {
        text = await app.completeWllama(msgs, { maxTokens: 700, temp: 0.4, signal });
      } else {
        throw new Error('Yerel GGUF akışı hazır değil.');
      }
      return {
        status: 'success',
        text: String(text || '').trim() || '(Boş yanıt)',
        latencyMs: Math.round(performance.now() - t0),
        model: eng.label || 'GGUF',
      };
    } catch (err) {
      if (err?.name === 'AbortError') return { status: 'error', code: 'ABORTED', message: 'İstek kullanıcı tarafından durduruldu.' };
      return { status: 'error', code: 'BROWSER_MODEL_ERR', message: String(err?.message || err), alternatives: ['mock'] };
    }
  }

  if (!state.gatewayOnline) await probeGateway();

  if (!state.gatewayOnline) {
    if (pane.provider === 'mock' && pane.model === 'mock-quota') {
      return {
        status: 'quota',
        code: 'QUOTA_EXCEEDED',
        message: 'Seçili sağlayıcıda haftalık/günlük kota sınırına ulaşıldı (simülasyon).',
        alternatives: ['mock', 'browser-gguf'],
        latencyMs: Math.round(performance.now() - t0),
      };
    }
    if (pane.provider === 'mock') {
      return {
        status: 'success',
        text: runLocalMockFallback(state.workflow, prompt, contextFiles),
        latencyMs: Math.max(8, Math.round(performance.now() - t0)),
        model: pane.model || 'mock-tr-v1',
      };
    }
    return {
      status: 'error',
      code: 'GATEWAY_OFFLINE',
      message: `\`${pane.provider}\` çağrıları için Python ağ geçidi (\`python3 server/godmode_gateway.py\`) gerekir veya bu paneli Demo Mock moduna geçirebilirsiniz.`,
      alternatives: ['mock', 'browser-gguf'],
      latencyMs: Math.round(performance.now() - t0),
    };
  }

  const msgs = [...history.slice(-6), { role: 'user', content: prompt }];
  try {
    const res = await fetch('/api/godmode/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        provider: pane.provider,
        model: pane.model,
        workflow: state.workflow,
        systemPrompt: state.harnessPrompt,
        contextFiles,
        messages: msgs,
      }),
    });
    const data = await res.json();
    const latencyMs = Math.round(performance.now() - t0);
    if (!res.ok || !data?.ok) {
      const status = data?.code === 'QUOTA_EXCEEDED' || res.status === 429 ? 'quota' : 'error';
      return {
        status,
        code: data?.code || `HTTP_${res.status}`,
        message: data?.message || `Hata (HTTP ${res.status})`,
        alternatives: data?.alternatives || ['mock', 'browser-gguf'],
        latencyMs,
      };
    }
    try {
      app?.addUsage?.({ prompt: estimateTokens(prompt), completion: estimateTokens(data.text), kind: 'godmode', label: `${pane.provider}:${data.model || pane.model}` });
    } catch {}
    return { status: 'success', text: data.text, latencyMs, model: data.model || pane.model };
  } catch (err) {
    if (err?.name === 'AbortError') return { status: 'error', code: 'ABORTED', message: 'İstek kullanıcı tarafından durduruldu.' };
    return { status: 'error', code: 'NETWORK_ERROR', message: 'Ağ geçidine erişilemedi.', alternatives: ['mock', 'browser-gguf'], latencyMs: Math.round(performance.now() - t0) };
  }
}

async function runChatTurn(question, { contextFiles = [], history = [], signal, onUpdate } = {}) {
  const panes = activePanes();
  const results = panes.map((p) => ({
    id: p.id,
    name: p.name,
    provider: p.provider,
    providerLabel: providerMeta(p.provider).label,
    model: p.model,
    status: 'loading',
    text: '',
    latencyMs: 0,
  }));
  onUpdate?.(results.map((r) => ({ ...r })));

  await Promise.allSettled(
    panes.map(async (p, idx) => {
      const r = await queryPane(p, question, { contextFiles, history, signal });
      results[idx] = {
        ...results[idx],
        providerLabel: providerMeta(p.provider).label,
        ...r,
        model: r.model || p.model,
      };
      onUpdate?.(results.map((x) => ({ ...x })));
    })
  );
  return results;
}

async function speakText(text) {
  const snippet = String(text || '').slice(0, 600).trim();
  if (!snippet) return;
  if (state.gatewayOnline) {
    try {
      const res = await fetch('/api/deepgram/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: snippet }),
      });
      const ctype = res.headers.get('Content-Type') || '';
      if (res.ok && ctype.includes('audio/')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        audio.play().catch(() => {});
        return;
      }
    } catch {}
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(snippet);
    u.lang = 'tr-TR';
    window.speechSynthesis.speak(u);
    return;
  }
  window.defterApp?.toast?.('Seslendirme bu tarayıcıda desteklenmiyor.');
}

function activate(count) {
  const app = window.defterApp;
  if (!app) return;
  if (count >= 2 && count <= 4) setPaneCount(count);
  const lbl = label();
  if (app.CFG) {
    app.CFG.engine = 'godmode';
    app.saveCfg?.();
  }
  app.setEngine?.('godmode', lbl, app.CFG?.ctx);
  app.toast?.(`Sohbet artık ${lbl} ile çalışıyor.`);
  probeGateway();
}

function deactivate() {
  const app = window.defterApp;
  if (!app) return;
  if (app.CFG) {
    app.CFG.engine = 'none';
    app.saveCfg?.();
  }
  app.setEngine?.('none', 'Model yüklenmedi', app.CFG?.ctx);
  app.toast?.('GodMode kapatıldı; tek model seçebilirsiniz.');
}

function setPaneCount(count) {
  const n = Math.min(4, Math.max(2, Number(count) || 2));
  state.panes.forEach((p, idx) => { p.active = idx < n; });
  savePanes();
  if (isActive()) {
    window.defterApp?.setEngine?.('godmode', label(), window.defterApp?.CFG?.ctx);
  }
}

function updatePane(id, patch) {
  const p = state.panes.find((x) => x.id === id);
  if (!p) return;
  Object.assign(p, patch);
  savePanes();
}

function setWorkflow(id) {
  state.workflow = id;
  lsSet(STORE_WORKFLOW, id);
}

/** Sohbet mesaj akışı (.msgs) içinde çoklu-model karşılaştırma kartı çizer */
function renderChatMessage(m, { md, saveNote, toast } = {}) {
  const gm = m.gm || {};
  const panes = gm.panes || [];
  const okList = panes.filter((r) => r.status === 'success');
  const fastest = okList.length
    ? okList.slice().sort((a, b) => (a.latencyMs || 999999) - (b.latencyMs || 999999))[0]
    : null;
  let focusId = gm.mobFocus && panes.some((p) => p.id === gm.mobFocus) ? gm.mobFocus : (panes[0]?.id || 'p1');

  const grid = el('div', { className: 'gmMsgGrid', 'data-count': String(Math.min(4, Math.max(1, panes.length))) });
  const mobPills = el('div', { className: 'gmMobPills', role: 'tablist', 'aria-label': 'Yanıt panelleri' });
  const cards = [];

  const syncFocus = (id) => {
    focusId = id;
    gm.mobFocus = id;
    [...mobPills.children].forEach((b) => {
      const on = b.dataset.pid === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    cards.forEach((c) => c.classList.toggle('is-focus', c.dataset.pid === id));
  };

  for (const r of panes) {
    const isFast = fastest && okList.length >= 2 && fastest.id === r.id;
    const pill = el('button', {
      type: 'button',
      role: 'tab',
      className: 'gmMobPill' + (r.id === focusId ? ' on' : ''),
      'data-pid': r.id,
      'aria-selected': String(r.id === focusId),
      textContent: `${r.name}${r.latencyMs ? ` · ${r.latencyMs}ms` : ''}`,
      onclick: () => syncFocus(r.id),
    });
    mobPills.append(pill);

    const bodyEl = el('div', { className: 'gmPaneCardBody' });
    if (r.status === 'loading') {
      bodyEl.append(el('span', { className: 'gmSpin', role: 'status', textContent: 'Yanıt bekleniyor…' }));
    } else if (r.status === 'success') {
      const textWrap = el('div', { className: 'gmPaneMd' });
      if (typeof md === 'function') textWrap.innerHTML = md(r.text);
      else textWrap.textContent = r.text;
      bodyEl.append(textWrap);
    } else {
      const isQ = r.status === 'quota';
      const errBox = el('div', { className: 'gmPaneAlert ' + (isQ ? 'quota' : 'err'), role: 'alert' },
        el('b', { textContent: isQ ? 'Kota / Sınır' : `Hata (${r.code || 'ERR'})` }),
        el('p', { textContent: r.message || 'Yanıt alınamadı.' }),
        el('button', {
          type: 'button',
          className: 'gmMiniBtn',
          textContent: 'Bu paneli Mock yap',
          onclick: () => {
            updatePane(r.id, { provider: 'mock', model: 'mock-tr-v1' });
            toast?.(`${r.name} Demo Mock moduna alındı; sonraki soruda yanıt verecektir.`);
          },
        }));
      bodyEl.append(errBox);
    }

    const acts = r.status === 'success'
      ? el('div', { className: 'gmPaneActs' },
          el('button', {
            type: 'button',
            className: 'gmMiniBtn',
            textContent: 'Kopyala',
            onclick: async () => { try { await navigator.clipboard.writeText(r.text); toast?.('Yanıt kopyalandı.'); } catch {} },
          }),
          typeof saveNote === 'function'
            ? el('button', {
                type: 'button',
                className: 'gmMiniBtn',
                textContent: 'Not Al',
                onclick: () => saveNote(`⚡ ${r.providerLabel || r.provider} (${r.model || r.name})`, r.text, '⚡'),
              })
            : null,
          el('button', { type: 'button', className: 'gmMiniBtn', textContent: 'Seslendir', onclick: () => speakText(r.text) }))
      : null;

    const card = el('article', { className: 'gmPaneCard' + (r.id === focusId ? ' is-focus' : ''), 'data-pid': r.id },
      el('div', { className: 'gmPaneCardHead' },
        el('div', { className: 'gmPaneTitle' },
          el('b', { textContent: r.providerLabel || r.provider }),
          el('code', { textContent: r.model || r.name })),
        el('div', { className: 'gmPaneBadges' },
          isFast ? el('span', { className: 'gmFastBadge', textContent: '⚡ En Hızlı' }) : null,
          r.latencyMs ? el('span', { className: 'gmLatBadge', textContent: `${r.latencyMs} ms` }) : null)),
      bodyEl,
      acts);
    cards.push(card);
    grid.append(card);
  }

  const headerBar = el('div', { className: 'gmMsgTop' },
    el('span', {
      className: 'gmMsgStat',
      textContent: m.live
        ? `⚡ ${panes.length} model paralel çalışıyor…`
        : okList.length >= 2 && fastest
          ? `⚡ ${okList.length}/${panes.length} model yanıtladı · En hızlı: ${fastest.providerLabel || fastest.provider} (${fastest.latencyMs} ms)`
          : `⚡ ${okList.length}/${panes.length} model tamamlandı`,
    }),
    !m.live && okList.length >= 2 && typeof saveNote === 'function'
      ? el('button', {
          type: 'button',
          className: 'gmMiniBtn primary',
          textContent: 'Karşılaştırmayı Not Al',
          onclick: () => {
            const summary = `# ⚡ GodMode Karşılaştırması\n**Soru:** ${gm.prompt || ''}\n\n` +
              okList.map((x) => `## ${x.providerLabel || x.provider} (${x.model || x.name}, ${x.latencyMs} ms)\n\n${x.text}`).join('\n\n---\n\n');
            saveNote('⚡ GodMode Karşılaştırması', summary, '⚡');
          },
        })
      : null);

  return el('div', { className: 'gmMsgCard' }, headerBar, mobPills, grid);
}

/** #modelsDlg (Model Seçimi) içinde gösterilen Apple HIG GodMode yapılandırma kartı */
function renderModelSelectorCard({ onRefresh, closeDialog } = {}) {
  if (!state.probed) probeGateway().then((ok) => { if (ok) onRefresh?.(); });
  const active = isActive();
  const act = activePanes();

  const paneRows = act.map((p) => {
    const sel = el('select', {
      className: 'gmSel',
      'aria-label': `${p.name} sağlayıcısı`,
      onchange: (e) => {
        const prov = e.target.value;
        updatePane(p.id, { provider: prov, model: providerMeta(prov)?.defaultModel || '' });
        if (isActive()) window.defterApp?.setEngine?.('godmode', label(), window.defterApp?.CFG?.ctx);
        onRefresh?.();
      },
    }, ...state.providers.map((pr) => el('option', {
      value: pr.id,
      selected: pr.id === p.provider,
      textContent: pr.configured ? pr.label : `${pr.label} (anahtarsız)`,
    })));

    const modIn = p.provider === 'mock'
      ? el('select', {
          className: 'gmSel',
          'aria-label': `${p.name} modeli`,
          onchange: (e) => { updatePane(p.id, { model: e.target.value }); },
        },
        el('option', { value: 'mock-tr-v1', selected: p.model !== 'mock-quota', textContent: 'mock-tr-v1 (Normal)' }),
        el('option', { value: 'mock-quota', selected: p.model === 'mock-quota', textContent: 'mock-quota (Kota Testi 429)' }))
      : el('input', {
          className: 'gmIn',
          value: p.model,
          placeholder: 'Model adı',
          'aria-label': `${p.name} modeli`,
          onchange: (e) => { updatePane(p.id, { model: e.target.value.trim() }); },
        });

    return el('div', { className: 'msGmPaneRow' },
      el('span', { className: 'msGmPaneLbl', textContent: p.name }),
      sel,
      modIn);
  });

  return el('section', { className: 'msCard msGmCard' + (active ? ' on' : ''), 'aria-label': 'GodMode Çoklu AI Sohbeti' },
    el('div', { className: 'msTop' },
      el('span', { className: 'msIc', html: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>' }),
      el('div', { className: 'msName' },
        el('div', { className: 'msT' },
          el('b', { textContent: 'GodMode (Çoklu Model Sohbeti)' }),
          el('span', { className: 'msB sdA', textContent: 'Paralel' }),
          active ? el('span', { className: 'msB ok', textContent: 'Kullanılıyor' }) : null,
          el('span', { className: 'msB ' + (state.gatewayOnline ? 'ok' : ''), textContent: state.gatewayOnline ? 'Gateway Bağlı' : 'Tarayıcı / Mock' })),
        el('code', { textContent: `${act.length} model · Sohbet içinde paralel yanıt` }))),
    el('p', { className: 'msL' }, el('span', { textContent: 'Sohbet ekranını değiştirmeden seçtiğin modelleri aynı anda çalıştırır, yanıtları sohbet içinde yan yana karşılaştırır.' })),
    el('div', { className: 'msGmControls' },
      el('div', { className: 'msGmSeg', role: 'group', 'aria-label': 'Paralel model sayısı' },
        ...[2, 3, 4].map((cnt) => el('button', {
          type: 'button',
          className: 'msGmSegB' + (act.length === cnt ? ' on' : ''),
          'aria-pressed': String(act.length === cnt),
          textContent: `${cnt} Model`,
          onclick: () => { setPaneCount(cnt); onRefresh?.(); },
        }))),
      el('select', {
        className: 'gmSel msGmWfSel',
        'aria-label': 'GodMode iş akışı',
        onchange: (e) => { setWorkflow(e.target.value); },
      }, ...WORKFLOWS.map((w) => el('option', { value: w.id, selected: w.id === state.workflow, textContent: w.label })))),
    el('div', { className: 'msGmPanes' }, ...paneRows),
    el('div', { className: 'msRow' },
      el('button', {
        type: 'button',
        className: 'btn primary sm',
        textContent: active ? 'Ayarlarla Devam Et' : "Sohbette GodMode'u Başlat",
        onclick: () => { activate(); closeDialog?.(); },
      }),
      active
        ? el('button', {
            type: 'button',
            className: 'btn sm',
            textContent: 'GodMode’u Kapat',
            onclick: () => { deactivate(); onRefresh?.(); },
          })
        : null));
}

function init() {
  /* Üst çubukta veya sohbet şeridinde ekstra şimşek düğmesi olmamalı */
  $('#godmodeBtn')?.remove();
  probeGateway();
}

window.defterGodmode = {
  state,
  isActive,
  activePanes,
  label,
  activate,
  deactivate,
  setPaneCount,
  updatePane,
  setWorkflow,
  probeGateway,
  runChatTurn,
  renderChatMessage,
  renderModelSelectorCard,
  speakText,
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
