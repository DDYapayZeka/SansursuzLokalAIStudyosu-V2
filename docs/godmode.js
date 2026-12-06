/* GodMode AI Çalışma Alanı (smol-ai/GodMode esintili paralel çoklu-sağlayıcı arayüzü)
   Harness (harness2), Yerel/Sunucu Donanım Katmanı (colibri), Kod İş Akışları (Codebuff/Freebuff)
   ve Deepgram STT/TTS entegrasyonunu Class arayüzüne uyarlar. */
const $ = (s, r = document) => r.querySelector(s);
const el = (t, p = {}, ...k) => {
  const e = document.createElement(t);
  for (const [n, v] of Object.entries(p)) {
    if (v == null) continue;
    if (n.includes('-') || n === 'hidden') {
      if (typeof v === 'boolean') e.toggleAttribute(n, v);
      else e.setAttribute(n, v);
    } else e[n] = v;
  }
  e.append(...k);
  return e;
};

const STORE_THREADS = 'class-godmode-threads-v1';
const STORE_PANES = 'class-godmode-panes-v1';
const STORE_HARNESS = 'class-godmode-harness-v1';

const WORKFLOWS = [
  { id: 'chat', label: 'Genel Sohbet' },
  { id: 'code_gen', label: 'Kod Üret' },
  { id: 'code_explain', label: 'Kodu Açıkla' },
  { id: 'bug_fix', label: 'Hata Ayıkla' },
  { id: 'unit_test', label: 'Birim Test Yaz' },
];

const HARNESS_PRESETS = [
  {
    id: 'default',
    label: 'Dengeli Mühendis',
    prompt: 'Adım adım düşün; güvenli varsayımlar yap, kota veya hata durumlarını net bildir.',
  },
  {
    id: 'strict-code',
    label: 'Temiz Kod & Test',
    prompt: 'Gereksiz tekrar yapma, fonksiyonları küçük tut ve mutlaka test edilebilir örnek sun.',
  },
  {
    id: 'tutor',
    label: 'Sınıf Sunumu / Öğretici',
    prompt: 'Sınıf projesi sunumunda anlatılabilir sadelikte, teknik nedenleriyle açıkla.',
  },
];

const DEFAULT_PROVIDERS = [
  { id: 'browser-gguf', label: 'Yerel Tarayıcı GGUF (wllama)', defaultModel: 'aktif-gguf', configured: true },
  { id: 'gemini', label: 'Google Gemini (Sunucu)', defaultModel: 'gemini-2.5-flash', configured: false },
  { id: 'groq', label: 'Groq (Sunucu)', defaultModel: 'llama-3.3-70b-versatile', configured: false },
  { id: 'openrouter', label: 'OpenRouter (Sunucu)', defaultModel: 'google/gemini-2.5-flash', configured: false },
  { id: 'openai', label: 'OpenAI (Sunucu)', defaultModel: 'gpt-4o-mini', configured: false },
  { id: 'ollama', label: 'Ollama (Yerel Sunucu)', defaultModel: 'qwen2.5:3b', configured: true },
  { id: 'colibri', label: 'Colibri MoE (Yerel Sunucu)', defaultModel: 'colibri-local', configured: true },
  { id: 'mock', label: 'Demo / Çevrimdışı Mock', defaultModel: 'mock-tr-v1', configured: true },
];

const DEFAULT_PANES = [
  { id: 'p1', name: 'Panel 1', active: true, provider: 'browser-gguf', model: 'aktif-gguf', status: 'idle', latencyMs: 0 },
  { id: 'p2', name: 'Panel 2', active: true, provider: 'mock', model: 'mock-tr-v1', status: 'idle', latencyMs: 0 },
  { id: 'p3', name: 'Panel 3', active: false, provider: 'gemini', model: 'gemini-2.5-flash', status: 'idle', latencyMs: 0 },
  { id: 'p4', name: 'Panel 4 (Kota Test)', active: false, provider: 'mock', model: 'mock-quota', status: 'idle', latencyMs: 0 },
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

const uid = () => 'gm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);

const state = {
  open: false,
  inline: false,
  wasNb: false,
  gatewayOnline: false,
  providers: [...DEFAULT_PROVIDERS],
  deepgram: { configured: false, sttModel: 'nova-2', ttsModel: 'aura-asteria-en' },
  panes: lsGet(STORE_PANES, DEFAULT_PANES),
  workflow: 'chat',
  harnessPrompt: lsGet(STORE_HARNESS, HARNESS_PRESETS[0].prompt),
  harnessOpen: false,
  contextFiles: [],
  threads: lsGet(STORE_THREADS, []),
  currentThreadId: null,
  mobFocus: 'p1',
  inflight: null,
  recording: false,
  recorder: null,
  criticNote: '',
};

const isOpen = () => state.open || state.inline;
const activeHost = () => (state.inline ? $('#gmInline') : (state.open ? $('#godmode') : null));

function currentThread() {
  let th = state.threads.find((t) => t.id === state.currentThreadId);
  if (!th) {
    th = { id: uid(), title: 'Yeni GodMode Oturumu', createdAt: Date.now(), turns: [] };
    state.threads.unshift(th);
    state.currentThreadId = th.id;
    lsSet(STORE_THREADS, state.threads.slice(0, 20));
  }
  return th;
}

function saveThreads() {
  state.threads = state.threads.slice(0, 20);
  lsSet(STORE_THREADS, state.threads);
}

function savePanes() {
  lsSet(STORE_PANES, state.panes.map(({ id, name, active, provider, model }) => ({ id, name, active, provider, model })));
}

async function probeGateway() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2000);
    const res = await fetch('/api/godmode/providers', { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!res.ok) throw new Error('status');
    const data = await res.json();
    if (data?.ok && Array.isArray(data.providers)) {
      state.gatewayOnline = true;
      state.providers = [DEFAULT_PROVIDERS[0], ...data.providers];
      state.deepgram = data.deepgram || state.deepgram;
      render();
      return true;
    }
  } catch {}
  state.gatewayOnline = false;
  state.providers = [...DEFAULT_PROVIDERS];
  render();
  return false;
}

function renderSafeMd(text) {
  const frag = document.createDocumentFragment();
  const raw = String(text || '');
  const parts = raw.split(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g);
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) frag.append(document.createTextNode(parts[i]));
    if (i + 2 < parts.length) {
      const pre = el('pre', { 'data-lang': parts[i + 1] || '' }, el('code', { textContent: parts[i + 2].replace(/\n$/, '') }));
      frag.append(pre);
    }
  }
  return frag;
}

function escMdBlocks(text) {
  return String(text || '');
}

function providerMeta(id) {
  return state.providers.find((p) => p.id === id) || state.providers[0];
}

function runLocalMockFallback(workflow, prompt, contextFiles) {
  const ctx = contextFiles.length ? contextFiles.map((f) => f.name).join(', ') : 'ekli dosya yok';
  if (workflow === 'code_gen') {
    return `### Çevrimdışı Önizleme (${ctx})\n\`\`\`js\n// ${prompt.slice(0, 80)}\nexport function ornekYardimci(girdi) {\n  return { durum: 'hazir', girdi };\n}\n\`\`\`\nGateway sunucusu (\`python3 server/godmode_gateway.py\`) başlatıldığında bulut/yerel API yanıtları aktifleşir.`;
  }
  return `### Statik Mod Mock Yanıtı\n**İstek:** ${prompt}\n**Bağlam:** ${ctx}\n\nGateway sunucusu bağlı değil; arayüzü test etmek için çevrimdışı örnek yanıt üretildi.`;
}

async function runPane(pane, prompt, th, signal) {
  const t0 = performance.now();
  const app = window.defterApp;

  if (pane.provider === 'browser-gguf') {
    if (!app?.complete) {
      return { ok: false, code: 'NO_BROWSER_ENGINE', message: 'Tarayıcı GGUF motoru henüz hazır değil.', alternatives: ['mock'] };
    }
    const eng = app.engine || {};
    if (!eng.kind || eng.kind === 'none') {
      return {
        ok: false,
        code: 'MODEL_NOT_LOADED',
        message: 'Tarayıcıda henüz yerel GGUF modeli yüklenmedi. Ayarlar > Model yükle veya Mock moda geç.',
        alternatives: ['mock'],
      };
    }
    const wfPrefix = WORKFLOWS.find((w) => w.id === state.workflow)?.label || 'Sohbet';
    const ctxText = state.contextFiles.map((f) => `[Dosya: ${f.name}]\n${f.content.slice(0, 4000)}`).join('\n\n');
    const fullSystem = [state.harnessPrompt, `İş akışı: ${wfPrefix}`, ctxText].filter(Boolean).join('\n\n');
    const history = th.turns
      .slice(-4)
      .flatMap((turn) => {
        const ans = turn.results?.[pane.id]?.text;
        return ans ? [{ role: 'user', content: turn.prompt }, { role: 'assistant', content: ans }] : [];
      });
    const msgs = [{ role: 'system', content: fullSystem }, ...history, { role: 'user', content: prompt }];
    try {
      const text = await app.complete(msgs, { maxTokens: 700, temp: 0.4, signal });
      return { ok: true, text: String(text || '').trim() || '(Boş yanıt)', latencyMs: Math.round(performance.now() - t0), model: eng.label || 'GGUF' };
    } catch (err) {
      if (err?.name === 'AbortError') return { ok: false, code: 'ABORTED', message: 'İstek kullanıcı tarafından durduruldu.' };
      return { ok: false, code: 'BROWSER_MODEL_ERR', message: String(err?.message || err), alternatives: ['mock'] };
    }
  }

  if (!state.gatewayOnline) {
    if (pane.provider === 'mock' && pane.model === 'mock-quota') {
      return {
        ok: false,
        code: 'QUOTA_EXCEEDED',
        message: 'Seçili sağlayıcıda haftalık/günlük kota sınırına ulaşıldı (simülasyon).',
        alternatives: ['mock', 'browser-gguf'],
        latencyMs: Math.round(performance.now() - t0),
      };
    }
    if (pane.provider === 'mock') {
      return {
        ok: true,
        text: runLocalMockFallback(state.workflow, prompt, state.contextFiles),
        latencyMs: Math.round(performance.now() - t0),
        model: pane.model || 'mock-static',
      };
    }
    return {
      ok: false,
      code: 'GATEWAY_OFFLINE',
      message: `API anahtarlarını tarayıcıda saklamamak için \`${pane.provider}\` çağrıları Python sunucusunu (\`python3 server/godmode_gateway.py\`) gerektirir.`,
      alternatives: ['mock', 'browser-gguf'],
    };
  }

  const history = th.turns
    .slice(-6)
    .flatMap((turn) => {
      const ans = turn.results?.[pane.id]?.text;
      return ans ? [{ role: 'user', content: turn.prompt }, { role: 'assistant', content: ans }] : [];
    });
  history.push({ role: 'user', content: prompt });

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
        contextFiles: state.contextFiles,
        messages: history,
      }),
    });
    const data = await res.json();
    const latencyMs = Math.round(performance.now() - t0);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        code: data?.code || `HTTP_${res.status}`,
        message: data?.message || `Hata (HTTP ${res.status})`,
        alternatives: data?.alternatives || ['mock', 'browser-gguf'],
        latencyMs,
      };
    }
    try {
      window.defterApp?.addUsage?.({ prompt: estimateTokens(prompt), completion: estimateTokens(data.text), kind: 'godmode' });
    } catch {}
    return { ok: true, text: data.text, latencyMs, model: data.model || pane.model };
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, code: 'ABORTED', message: 'İstek kullanıcı tarafından durduruldu.' };
    return { ok: false, code: 'NETWORK_ERROR', message: 'Ağ geçidine erişilemedi.', alternatives: ['mock', 'browser-gguf'] };
  }
}

async function sendSuperprompt(text) {
  const prompt = String(text || '').trim();
  if (!prompt) {
    window.defterApp?.toast?.('Lütfen bir istem yazın.');
    return;
  }
  const activePanes = state.panes.filter((p) => p.active);
  if (!activePanes.length) {
    window.defterApp?.toast?.('En az bir panel seçin.');
    return;
  }
  if (state.inflight) state.inflight.abort();
  const ctrl = new AbortController();
  state.inflight = ctrl;

  const th = currentThread();
  if (!th.turns.length) th.title = prompt.slice(0, 44);
  const turn = { id: uid(), prompt, workflow: state.workflow, at: Date.now(), results: {} };
  for (const p of activePanes) {
    p.status = 'loading';
    turn.results[p.id] = { status: 'loading' };
  }
  th.turns.push(turn);
  saveThreads();
  render();

  await Promise.allSettled(
    activePanes.map(async (p) => {
      const r = await runPane(p, prompt, th, ctrl.signal);
      if (r.ok) {
        p.status = 'success';
        p.latencyMs = r.latencyMs || 0;
        turn.results[p.id] = { status: 'success', text: r.text, latencyMs: r.latencyMs || 0, model: r.model || p.model };
      } else {
        const isQuota = r.code === 'QUOTA_EXCEEDED';
        p.status = isQuota ? 'quota' : 'error';
        turn.results[p.id] = { status: p.status, code: r.code, message: r.message, alternatives: r.alternatives || [] };
      }
      saveThreads();
      render();
    })
  );
  state.inflight = null;
  render();
}

async function runCritic(inputEl) {
  const prompt = inputEl.value.trim();
  if (!prompt) {
    window.defterApp?.toast?.('Önce güçlendirilecek bir istem yazın.');
    return;
  }
  const contextNames = state.contextFiles.map((f) => f.name);
  if (state.gatewayOnline) {
    try {
      const res = await fetch('/api/godmode/critic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, workflow: state.workflow, contextNames }),
      });
      const data = await res.json();
      if (data?.ok && data.improvedPrompt) {
        inputEl.value = data.improvedPrompt;
        state.criticNote = (data.notes || []).join(' ');
        render();
        return;
      }
    } catch {}
  }
  const wf = WORKFLOWS.find((w) => w.id === state.workflow)?.label || 'Genel Sohbet';
  inputEl.value = `Görev Türü: ${wf}\nİstek: ${prompt}\n\nKurallar: Adım adım açıkla, hata ve kota durumlarını belirt, örnek doğrulanabilir çıktı ver.`;
  state.criticNote = 'İstem PromptCritic (çevrimdışı) ile yapılandırıldı.';
  render();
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
        await audio.play();
        return;
      }
      if (res.status === 429) {
        window.defterApp?.toast?.('Deepgram TTS kota sınırına ulaşıldı; tarayıcı konuşmasına geçiliyor.');
      }
    } catch {}
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(snippet);
    u.lang = 'tr-TR';
    window.speechSynthesis.speak(u);
  } else {
    window.defterApp?.toast?.('Bu tarayıcıda seslendirme desteklenmiyor.');
  }
}

async function toggleVoiceInput(inputEl) {
  if (state.recording && state.recorder) {
    state.recorder.stop();
    state.recording = false;
    render();
    return;
  }

  if (state.gatewayOnline && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        try {
          const res = await fetch('/api/deepgram/stt', {
            method: 'POST',
            headers: { 'Content-Type': blob.type || 'audio/webm' },
            body: blob,
          });
          const data = await res.json();
          if (data?.transcript) {
            inputEl.value = (inputEl.value ? inputEl.value + ' ' : '') + data.transcript;
            if (data.notice) state.criticNote = data.notice;
          } else {
            window.defterApp?.toast?.(data?.message || 'Ses dökümü alınamadı.');
          }
        } catch {
          window.defterApp?.toast?.('Deepgram STT isteği başarısız oldu.');
        }
        render();
      };
      rec.start();
      state.recorder = rec;
      state.recording = true;
      render();
      return;
    } catch {}
  }

  if (state.gatewayOnline) {
    try {
      const res = await fetch('/api/deepgram/stt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mockText: 'Ekli dosyayı adım adım açıkla ve olası hataları listele.' }),
      });
      const data = await res.json();
      if (data?.transcript) {
        inputEl.value = (inputEl.value ? inputEl.value + ' ' : '') + data.transcript;
        if (data.notice) state.criticNote = data.notice;
        render();
        return;
      }
    } catch {}
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    const sr = new SR();
    sr.lang = 'tr-TR';
    sr.onresult = (e) => {
      const t = e.results?.[0]?.[0]?.transcript || '';
      if (t) inputEl.value = (inputEl.value ? inputEl.value + ' ' : '') + t;
      state.recording = false;
      render();
    };
    sr.onerror = () => { state.recording = false; render(); };
    state.recording = true;
    sr.start();
    render();
    return;
  }

  window.defterApp?.toast?.('Mikrofon veya SpeechRecognition kullanılamıyor.');
}

async function importNotebookContext(quiet = false) {
  const app = window.defterApp;
  const cur = app?.current?.();
  if (!cur) {
    if (!quiet) app?.toast?.('Önce bir not defteri açın veya "+ Dosya Ekle" kullanın.');
    return 0;
  }
  try {
    let items = [];
    if (typeof app.enabledSources === 'function') {
      items = (app.enabledSources() || []).filter((s) => s.text).slice(0, 6);
    } else if (app?.db?.all) {
      const allSrc = await app.db.all('sources');
      items = allSrc.filter((s) => s.nbId === cur.id && s.enabled !== false && s.text).slice(0, 6);
    }
    if (!items.length) {
      if (!quiet) app.toast('Aktif not defterinde metin kaynağı bulunamadı.');
      return 0;
    }
    let added = 0;
    for (const s of items) {
      const name = String(s.title || s.name || 'kaynak.txt').trim();
      const content = String(s.text).slice(0, 8000);
      const prev = state.contextFiles.find((f) => f.name === name);
      if (!prev) {
        state.contextFiles.push({ name, content });
        added++;
      } else {
        prev.content = content;
      }
    }
    if (!quiet) app.toast(`${added || items.length} defter kaynağı bağlama aktarıldı.`);
    render();
    return items.length;
  } catch {
    if (!quiet) app?.toast?.('Kaynaklar okunamadı.');
    return 0;
  }
}

function setPaneCount(count) {
  state.panes.forEach((p, idx) => { p.active = idx < count; });
  if (!state.panes.some((p) => p.active && p.id === state.mobFocus)) {
    state.mobFocus = state.panes.find((p) => p.active)?.id || 'p1';
  }
  savePanes();
  render();
}

function attachFiles(fileList) {
  const files = [...(fileList || [])].slice(0, 8);
  files.forEach((file) => {
    if (file.size > 256 * 1024) {
      window.defterApp?.toast?.(`${file.name} çok büyük (en fazla 256 KB).`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').slice(0, 12000);
      state.contextFiles = state.contextFiles.filter((f) => f.name !== file.name);
      state.contextFiles.push({ name: file.name, content });
      render();
    };
    reader.readAsText(file);
  });
}

function render() {
  const host = activeHost();
  if (!host || !isOpen()) return;
  const app = window.defterApp;
  const inNb = Boolean(app?.current?.());
  const nbSourcesCount = inNb && typeof app.enabledSources === 'function' ? (app.enabledSources() || []).length : 0;

  const th = currentThread();
  const activePanes = state.panes.filter((p) => p.active);
  const cores = navigator.hardwareConcurrency || '?';
  const mem = navigator.deviceMemory ? `${navigator.deviceMemory} GB RAM` : 'Tarayıcı Belleği';
  const gpuLabel = navigator.gpu ? 'WebGPU' : 'WASM';
  const draftEl = $('#gmPrompt');
  const draftVal = draftEl ? draftEl.value : '';

  const threadSelect = el(
    'select',
    {
      className: 'gmSel',
      'aria-label': 'Konuşma geçmişi',
      onchange: (e) => {
        state.currentThreadId = e.target.value;
        render();
      },
    },
    ...state.threads.map((t) => el('option', { value: t.id, selected: t.id === th.id, textContent: `${t.title} (${t.turns.length})` }))
  );

  const fileInput = el('input', {
    type: 'file',
    hidden: true,
    multiple: true,
    accept: '.txt,.md,.js,.mjs,.ts,.tsx,.py,.css,.html,.json,.csv,.rb,.go,.java',
    onchange: (e) => attachFiles(e.target.files),
  });

  const promptBox = el('textarea', {
    id: 'gmPrompt',
    rows: 2,
    placeholder: 'Tüm aktif modellere aynı anda istem gönder (Ctrl+Enter)…',
    'aria-label': 'GodMode Superprompt girişi',
    value: draftVal,
    onkeydown: (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        sendSuperprompt(promptBox.value);
      }
    },
  });

  const grid = el('div', {
    className: 'gmGrid',
    'data-count': String(activePanes.length || 1),
    'data-mob-focus': state.mobFocus,
  });

  for (const p of activePanes) {
    const selProv = el(
      'select',
      {
        className: 'gmSel',
        'aria-label': `${p.name} sağlayıcısı`,
        onchange: (e) => {
          p.provider = e.target.value;
          p.model = providerMeta(p.provider)?.defaultModel || '';
          savePanes();
          render();
        },
      },
      ...state.providers.map((pr) =>
        el('option', {
          value: pr.id,
          selected: pr.id === p.provider,
          textContent: pr.configured ? pr.label : `${pr.label} (anahtarsız)`,
        })
      )
    );

    const modelInput = p.provider === 'mock'
      ? el(
          'select',
          {
            className: 'gmSel',
            'aria-label': `${p.name} modeli`,
            onchange: (e) => { p.model = e.target.value; savePanes(); },
          },
          el('option', { value: 'mock-tr-v1', selected: p.model !== 'mock-quota', textContent: 'mock-tr-v1 (Normal)' }),
          el('option', { value: 'mock-quota', selected: p.model === 'mock-quota', textContent: 'mock-quota (Kota Testi 429)' })
        )
      : el('input', {
          className: 'gmIn',
          value: p.model,
          placeholder: 'Model adı',
          'aria-label': `${p.name} modeli`,
          onchange: (e) => { p.model = e.target.value.trim(); savePanes(); },
        });

    const maxBtn = el('button', {
      type: 'button',
      className: 'gmBtn sm',
      title: 'Büyüt / Küçült',
      textContent: p.max ? '⤡' : '⤢',
      onclick: () => { p.max = !p.max; render(); },
    });

    const body = el('div', { className: 'gmPaneBody' });
    if (!th.turns.length) {
      body.append(el('p', { className: 'muted', textContent: `${providerMeta(p.provider).label} seçili. Yukarıdan ortak bir istem gönderin.` }));
    } else {
      for (const turn of th.turns) {
        body.append(
          el('div', { className: 'gmMsg user' },
            el('div', { className: 'gmMsgMeta' }, el('b', { textContent: 'Siz' }), el('span', { textContent: WORKFLOWS.find((w) => w.id === turn.workflow)?.label || '' })),
            el('div', { className: 'gmMsgBody', textContent: turn.prompt }))
        );
        const r = turn.results?.[p.id];
        if (!r || r.status === 'loading') {
          body.append(el('div', { className: 'gmMsg' }, el('span', { className: 'gmSpin', role: 'status', textContent: 'Yanıt bekleniyor…' })));
        } else if (r.status === 'success') {
          const paneLabel = providerMeta(p.provider).label;
          const actBtns = [
            el('button', { type: 'button', className: 'gmBtn sm', textContent: 'Seslendir', onclick: () => speakText(r.text) }),
            el('button', {
              type: 'button',
              className: 'gmBtn sm',
              textContent: 'Kopyala',
              onclick: async () => { try { await navigator.clipboard.writeText(r.text); app?.toast?.('Yanıt kopyalandı.'); } catch {} },
            }),
          ];
          if (inNb && typeof app?.saveNote === 'function') {
            actBtns.push(el('button', {
              type: 'button',
              className: 'gmBtn sm',
              textContent: 'Nota Kaydet',
              onclick: () => app.saveNote(`⚡ ${paneLabel} (${r.model || p.name})`, r.text, '⚡'),
            }));
          }
          if (inNb && typeof app?.say === 'function') {
            actBtns.push(el('button', {
              type: 'button',
              className: 'gmBtn sm',
              textContent: 'Sohbete Aktar',
              onclick: () => {
                app.say(`**⚡ ${paneLabel} · ${r.model || p.name}**\n\n${r.text}`, 'GodMode');
                app?.toast?.('Yanıt sohbete aktarıldı.');
              },
            }));
          }
          body.append(
            el('div', { className: 'gmMsg' },
              el('div', { className: 'gmMsgMeta' },
                el('b', { textContent: `${paneLabel} · ${r.model || ''}` }),
                el('span', { textContent: `${r.latencyMs || 0} ms` })),
              el('div', { className: 'gmMsgBody' }, renderSafeMd(r.text)),
              el('div', { className: 'gmAltRow' }, ...actBtns))
          );
        } else {
          const isQ = r.status === 'quota';
          const box = el('div', { className: 'gmMsg ' + (isQ ? 'quota' : 'err'), role: 'alert' },
            el('div', { className: 'gmMsgMeta' }, el('b', { textContent: isQ ? 'Kota / Haftalık Sınıra Ulaşıldı' : `Hata (${r.code || 'ERR'})` })),
            el('div', { className: 'gmMsgBody', textContent: r.message || 'Yanıt alınamadı.' }));
          const altRow = el('div', { className: 'gmAltRow' });
          altRow.append(
            el('button', {
              type: 'button',
              className: 'gmBtn sm',
              textContent: 'Mock Moda Geç',
              onclick: () => { p.provider = 'mock'; p.model = 'mock-tr-v1'; savePanes(); render(); },
            }),
            el('button', {
              type: 'button',
              className: 'gmBtn sm',
              textContent: 'Tarayıcı GGUF',
              onclick: () => { p.provider = 'browser-gguf'; p.model = 'aktif-gguf'; savePanes(); render(); },
            })
          );
          box.append(altRow);
          body.append(box);
        }
      }
    }

    const paneEl = el(
      'article',
      { className: 'gmPane' + (state.mobFocus === p.id ? ' is-focus' : ''), 'data-max': p.max ? '1' : '0' },
      el('div', { className: 'gmPaneHead' }, selProv, modelInput, maxBtn),
      body,
      el('div', { className: 'gmPaneFoot' },
        el('span', { textContent: p.status === 'loading' ? 'Çalışıyor…' : p.status === 'quota' ? 'Kota sınırı' : p.status === 'error' ? 'Hata' : 'Hazır' }),
        el('span', { textContent: p.latencyMs ? `${p.latencyMs} ms` : p.name }))
    );
    grid.append(paneEl);
  }

  const latestTurn = th.turns[th.turns.length - 1];
  const okResults = latestTurn
    ? activePanes
        .map((p) => ({ p, r: latestTurn.results?.[p.id] }))
        .filter((x) => x.r && x.r.status === 'success')
    : [];
  const fastest = okResults.length >= 2
    ? okResults.slice().sort((a, b) => (a.r.latencyMs || 999999) - (b.r.latencyMs || 999999))[0]
    : null;
  const compareBar = fastest
    ? el('div', { className: 'gmCompareBar', role: 'region', 'aria-label': 'Çoklu model karşılaştırması' },
        el('div', { className: 'gmCompareInfo' },
          el('strong', { textContent: `⚡ ${okResults.length}/${activePanes.length} model yanıtladı` }),
          el('span', { textContent: `En hızlı: ${providerMeta(fastest.p.provider).label} (${fastest.r.latencyMs || 0} ms)` })),
        el('div', { className: 'gmCompareActs' },
          ...(inNb && typeof app?.say === 'function'
            ? [el('button', {
                type: 'button',
                className: 'gmBtn sm primary',
                textContent: 'En Hızlıyı Sohbete Aktar',
                onclick: () => {
                  const lbl = providerMeta(fastest.p.provider).label;
                  app.say(`**⚡ GodMode (${lbl} · ${fastest.r.model || fastest.p.name})**\n\n${fastest.r.text}`, 'GodMode');
                  closeInline();
                  app?.toast?.('En hızlı yanıt sohbete aktarıldı.');
                },
              })]
            : []),
          ...(inNb && typeof app?.saveNote === 'function'
            ? [el('button', {
                type: 'button',
                className: 'gmBtn sm',
                textContent: 'Karşılaştırmayı Not Al',
                onclick: () => {
                  const md = `# ⚡ GodMode Karşılaştırması\n**İstem:** ${latestTurn.prompt}\n\n` +
                    okResults.map(({ p, r }) => `## ${providerMeta(p.provider).label} (${r.model || p.name}, ${r.latencyMs || 0} ms)\n\n${r.text}`).join('\n\n---\n\n');
                  app.saveNote('⚡ GodMode Karşılaştırması', md, '⚡');
                },
              })]
            : [])))
    : null;

  const shell = el(
    'div',
    { className: 'gmShell' + (state.inline ? ' is-inline' : '') },
    el('div', { className: 'gmHead' },
      el('div', { className: 'gmTitleRow' },
        state.inline
          ? el('button', { type: 'button', className: 'gmBtn sm', textContent: '← Sohbete Dön', onclick: closeInline })
          : el('button', { type: 'button', className: 'gmBtn sm', textContent: '← Ana Sayfa', onclick: close }),
        el('h1', { textContent: state.inline ? 'GodMode · Çoklu AI' : 'GodMode AI Çalışma Alanı' })),
      el('div', { className: 'gmHeadActs' },
        threadSelect,
        el('button', {
          type: 'button',
          className: 'gmBtn sm',
          textContent: '+ Yeni Konuşma',
          onclick: () => {
            const nt = { id: uid(), title: 'Yeni GodMode Oturumu', createdAt: Date.now(), turns: [] };
            state.threads.unshift(nt);
            state.currentThreadId = nt.id;
            saveThreads();
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: 'gmBtn sm',
          textContent: 'Geçmişi Temizle',
          onclick: () => {
            state.threads = [];
            state.currentThreadId = null;
            saveThreads();
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: 'gmBtn sm',
          'aria-pressed': String(state.harnessOpen),
          textContent: 'Harness / Sistem İstemi',
          onclick: () => { state.harnessOpen = !state.harnessOpen; render(); },
        }))),
    el('div', { className: 'gmTierBar' },
      el('div', { className: 'gmTierBadges' },
        el('span', { className: 'gmBadge' + (state.gatewayOnline ? '' : ' warn') }, el('i'), el('span', { textContent: state.gatewayOnline ? 'Gateway Bağlı (API & Deepgram Hazır)' : 'Statik Tarayıcı Modu (Mock & Yerel GGUF)' })),
        el('span', { className: 'gmBadge' }, el('span', { textContent: `Donanım Katmanı: ${gpuLabel} · ${cores} Çekirdek · ${mem}` })),
        el('span', { className: 'gmBadge' }, el('span', { textContent: `Deepgram: ${state.deepgram.configured ? 'Canlı Anahtar' : 'Mock / Web Speech Yedeği'}` }))),
      el('span', { className: 'gmRetention', textContent: 'Veri saklama: Konuşmalar yalnız bu tarayıcıda tutulur; arka uç anahtar ve geçmiş saklamaz.' })),
    ...(state.harnessOpen
      ? [el('div', { className: 'gmHarness' },
          el('div', { className: 'gmGroup' },
            el('b', { textContent: 'Harness Stratejileri:' }),
            ...HARNESS_PRESETS.map((hp) => el('button', {
              type: 'button',
              className: 'gmBtn sm',
              textContent: hp.label,
              onclick: () => { state.harnessPrompt = hp.prompt; lsSet(STORE_HARNESS, hp.prompt); render(); },
            }))),
          el('textarea', {
            value: state.harnessPrompt,
            'aria-label': 'Sistem talimatı',
            onchange: (e) => { state.harnessPrompt = e.target.value; lsSet(STORE_HARNESS, state.harnessPrompt); },
          }))]
      : []),
    el('div', { className: 'gmBar' },
      el('div', { className: 'gmGroup', role: 'group', 'aria-label': 'Aktif paneller' },
        el('div', { className: 'gmLayoutPills', role: 'group', 'aria-label': 'Panel düzeni' },
          ...[2, 3, 4].map((cnt) => el('button', {
            type: 'button',
            className: 'gmChip gmLayoutPill',
            'aria-pressed': String(activePanes.length === cnt),
            textContent: `${cnt} Panel`,
            onclick: () => setPaneCount(cnt),
          }))),
        ...state.panes.map((p) => el('button', {
          type: 'button',
          className: 'gmChip',
          'aria-pressed': String(p.active),
          textContent: p.name,
          onclick: () => {
            if (p.active && state.panes.filter((x) => x.active).length <= 1) return;
            p.active = !p.active;
            if (p.active) state.mobFocus = p.id;
            savePanes();
            render();
          },
        }))),
      el('div', { className: 'gmGroup', role: 'group', 'aria-label': 'İş akışı' },
        ...WORKFLOWS.map((w) => el('button', {
          type: 'button',
          className: 'gmChip',
          'aria-pressed': String(state.workflow === w.id),
          textContent: w.label,
          onclick: () => { state.workflow = w.id; render(); },
        })))),
    el('div', { className: 'gmBar' },
      el('div', { className: 'gmGroup' },
        fileInput,
        el('button', { type: 'button', className: 'gmBtn sm', textContent: '+ Dosya Ekle', onclick: () => fileInput.click() }),
        el('button', {
          type: 'button',
          className: 'gmBtn sm',
          textContent: nbSourcesCount ? `+ Defter Kaynakları (${nbSourcesCount})` : '+ Defter Kaynaklarını Aktar',
          onclick: () => importNotebookContext(false),
        })),
      el('div', { className: 'gmCtxList' },
        ...state.contextFiles.map((f) => el('span', { className: 'gmCtxTag' },
          el('span', { textContent: `${f.name} (~${estimateTokens(f.content)} tok)` }),
          el('button', {
            type: 'button',
            'aria-label': `${f.name} kaldır`,
            textContent: '×',
            onclick: () => { state.contextFiles = state.contextFiles.filter((x) => x.name !== f.name); render(); },
          }))))),
    el('div', { className: 'gmComposer' },
      promptBox,
      ...(state.criticNote ? [el('div', { className: 'gmNoteBox' }, el('span', { textContent: state.criticNote }), el('button', { type: 'button', className: 'gmBtn sm', textContent: 'Kapat', onclick: () => { state.criticNote = ''; render(); } }))] : []),
      el('div', { className: 'gmCmpFoot' },
        el('div', { className: 'gmCmpLeft' },
          el('button', { type: 'button', className: 'gmBtn sm', textContent: 'İstemi Güçlendir', onclick: () => runCritic(promptBox) }),
          el('button', {
            type: 'button',
            className: 'gmBtn sm',
            'aria-pressed': String(state.recording),
            textContent: state.recording ? 'Kaydı Durdur' : 'Sesli Yaz (Deepgram)',
            onclick: () => toggleVoiceInput(promptBox),
          })),
        el('div', { className: 'gmCmpRight' },
          ...(state.inflight ? [el('button', { type: 'button', className: 'gmBtn sm', textContent: 'Durdur', onclick: () => { state.inflight?.abort(); state.inflight = null; render(); } })] : []),
          el('button', {
            type: 'button',
            className: 'gmBtn primary',
            disabled: Boolean(state.inflight),
            textContent: state.inflight ? 'Gönderiliyor…' : `Tümüne Gönder (${activePanes.length})`,
            onclick: () => sendSuperprompt(promptBox.value),
          })))),
    el('div', { className: 'gmMobTabs', role: 'tablist', 'aria-label': 'Mobil panel seçici' },
      ...activePanes.map((p) => el('button', {
        type: 'button',
        role: 'tab',
        className: 'gmChip',
        'aria-selected': String(state.mobFocus === p.id),
        'aria-pressed': String(state.mobFocus === p.id),
        textContent: `${p.name} (${providerMeta(p.provider).id})`,
        onclick: () => { state.mobFocus = p.id; render(); },
      }))),
    ...(compareBar ? [compareBar] : []),
    grid
  );

  host.replaceChildren(shell);
}

function syncInlineUi(on) {
  const pc = $('#panelChat');
  const gmInline = $('#gmInline');
  const railBtn = $('#chRail [data-act="godmode"]');
  if (pc) {
    if (on) pc.dataset.godmode = 'on';
    else delete pc.dataset.godmode;
  }
  if (gmInline) gmInline.hidden = !on;
  if (railBtn) {
    railBtn.classList.toggle('on', on);
    railBtn.setAttribute('aria-pressed', String(on));
  }
}

function openInline() {
  if (state.open) {
    state.open = false;
    const host = $('#godmode');
    if (host) host.hidden = true;
    const cols = $('#cols');
    if (cols) cols.hidden = false;
  }
  const host = $('#gmInline');
  if (!host) return openStandalone();
  state.inline = true;
  window.defterApp?.setTab?.('chat');
  syncInlineUi(true);
  if (!state.contextFiles.length && window.defterApp?.current?.()) {
    importNotebookContext(true);
  }
  probeGateway();
  render();
}

function closeInline() {
  if (!state.inline) {
    syncInlineUi(false);
    return;
  }
  state.inline = false;
  syncInlineUi(false);
}

function toggleInline() {
  if (state.inline) closeInline();
  else openInline();
}

function openStandalone() {
  const host = $('#godmode'), home = $('#home'), cols = $('#cols');
  if (!host) return;
  closeInline();
  if (!state.open) {
    state.wasNb = Boolean(cols && !cols.hidden);
    state.open = true;
  }
  if (home) home.hidden = true;
  if (cols) cols.hidden = true;
  host.hidden = false;
  probeGateway();
  render();
}

function open() {
  if (window.defterApp?.current?.() && $('#gmInline')) {
    openInline();
    return;
  }
  openStandalone();
}

function close() {
  if (state.inline) closeInline();
  const host = $('#godmode'), home = $('#home'), cols = $('#cols');
  if (!state.open) return;
  state.open = false;
  if (host) host.hidden = true;
  if (state.wasNb && window.defterApp?.current?.() && cols) cols.hidden = false;
  else if (home) home.hidden = false;
}

function toggle() {
  if (window.defterApp?.current?.() && $('#gmInline')) {
    toggleInline();
    return;
  }
  if (state.open) close();
  else openStandalone();
}

function mountTrigger() {
  /* Kullanıcı isteği: üst çubukta Ay (tema) simgesinin yanında şimşek düğmesi olmamalı;
     GodMode doğrudan sohbet araç çubuğundaki (#chRail [data-act="godmode"]) 3 düğmeden biridir. */
  $('#godmodeBtn')?.remove();
  syncInlineUi(false);
  $('#homeLink')?.addEventListener('click', () => { close(); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      toggle();
    }
  });
}

window.defterGodmode = { open, close, toggle, openInline, closeInline, toggleInline, state };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountTrigger);
else mountTrigger();
