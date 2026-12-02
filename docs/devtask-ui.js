/* Class Görevler ekranı: görev + kabul kriterleri → uygula → test → bağımsız inceleme → (düzeltme turu) → onay/ret.
   Mantık docs/devtask.js'te (Node testleri); burası yalnız arayüz ve çalışma alanı bağdaştırıcıları.
   Çalışma alanları:
   - Yerel depo: Class yerel sunucudan (linux.sh / mac.sh / windows.bat) açıldıysa /api/ws/* ile gerçek git deposu.
   - Not defteri kaynakları: sunucu yoksa (GitHub Pages, telefon) defterdeki kaynak dosyalar; test çalıştırılamaz,
     onaylanınca kaynak güncellenir. */
import { createTaskRunner, createMemoryWorkspace, STATUS, STATUS_LABEL, parseCriteria, parseReview, buildReviewMessages } from './devtask.js';
import { createIndexedDbStore, createMemoryStore, TASK_DB } from './agents/store.js';

const A = () => window.defterApp;
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'className') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e[k] = v; else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
};
const isLocalHost = () => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(location.hostname);
const CFGK = 'class-task-cfg', VERK = 'class-model-verified';
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const cfg = () => ({ root: '', testCommand: '', reviewer: '', compare: '', autoFix: true, ...lsGet(CFGK, {}) });
const setCfg = (patch) => lsSet(CFGK, { ...cfg(), ...patch });
const toast = (t) => A()?.toast?.(t);
const fmtTime = (t) => (t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const MAX_ROUNDS = 3;

/* ---------------- model bilgisi (yalnız doğrulanmış yetenekler) ---------------- */
function modelInfo() {
  const app = A(); const e = app?.engine || { kind: 'none' }; const C = app?.CFG || { api: {} };
  const host = (() => { try { return new URL(C.api.base).host; } catch { return ''; } })();
  const id = e.kind === 'openai' ? (C.api.model || 'API modeli') : (e.label || '').replace(/^(Yerel sunucu · |API · )/, '') || e.kind;
  const conn = { openai: `API · ${host}`, server: 'Yerel sunucu (llama-server)', wllama: 'Tarayıcıda (wllama, WebAssembly)', demo: 'Demo (model yok)', none: 'Model seçilmedi' }[e.kind] || e.kind;
  const local = e.kind === 'server' || e.kind === 'wllama' || (e.kind === 'openai' && /^(localhost|127\.|10\.|192\.168\.)/.test(host));
  const rv = cfg().reviewer.trim();
  const reviewer = e.kind === 'openai' && rv ? rv : `${id} (ayrı bağlam)`;
  return { kind: e.kind, id, conn, local, implementer: id, reviewer, reviewerModel: e.kind === 'openai' ? rv : '', usable: !['none', 'demo'].includes(e.kind), key: `${e.kind}:${id}` };
}
const verified = (key) => lsGet(VERK, {})[key] || null;
async function testConnection(btn, after) {
  const m = modelInfo(); if (!m.usable) { toast('Önce Ayarlar’dan bir model seç.'); return; }
  btn.disabled = true; const t0 = performance.now();
  try {
    const out = await A().complete([{ role: 'user', content: 'Yalnızca OK yaz.' }], { maxTokens: 8, temperature: 0 });
    if (!String(out).trim()) throw new Error('Model boş yanıt verdi.');
    const all = lsGet(VERK, {}); all[m.key] = { text: Date.now(), ms: Math.round(performance.now() - t0) }; lsSet(VERK, all);
    toast(`Bağlantı çalışıyor · ${all[m.key].ms} ms`);
  } catch (e) { toast('Bağlantı testi başarısız: ' + (e?.message || e)); }
  finally { btn.disabled = false; after(); }
}

/* ---------------- çalışma alanları ---------------- */
async function serverWorkspace(root) {
  const post = async (p, body, signal) => {
    const r = await fetch('/api/ws/' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
    const j = await r.json().catch(() => ({ ok: false, error: `Sunucu geçersiz yanıt verdi (HTTP ${r.status}).` }));
    if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  };
  const info = await post('open', { root });
  const hashes = {};
  return {
    kind: 'server', label: `Yerel depo · ${info.name}${info.branch ? ` (${info.branch})` : ''}`, info, canTest: true,
    list: async () => (await post('files', { root: info.root })).files,
    read: async (paths) => { if (!paths?.length) return {}; const j = await post('read', { root: info.root, paths }); Object.assign(hashes, j.hashes); return j.files; },
    stage: async (changes, token) => {
      const expect = {}; for (const p of Object.keys(changes)) if (Object.prototype.hasOwnProperty.call(hashes, p)) expect[p] = hashes[p];
      const j = await post('stage', { root: info.root, token: token || undefined, changes, expect });
      for (const p of Object.keys(changes)) delete hashes[p];
      return j.token;
    },
    commit: (token) => post('commit', { token }),
    revert: (token) => post('revert', { token }),
    test: (command, { signal } = {}) => post('test', { root: info.root, command }, signal),
    diff: () => post('diff', { root: info.root }),
  };
}
async function sourcesWorkspace(task) {
  const files = Object.fromEntries((A().nbSourceFiles?.() || []).map((f) => [f.title, f.text]));
  const ws = createMemoryWorkspace(files, { kind: 'sources', label: `Not defteri kaynakları${A().current() ? ' · ' + A().current().title : ''}` });
  /* sayfa yenilendiyse açık görevin önceki turlarını yeniden uygula */
  if (task?.token && task.finals && ![STATUS.approved, STATUS.rejected].includes(task.status)) await ws.stage(task.finals, task.token);
  return ws;
}

/* ---------------- durum ---------------- */
const S = { d: null, body: null, ws: null, runner: null, view: 'new', taskId: null, active: null, step: '', files: [], picked: new Set(), quick: null, quickOut: null };
let wsPromise = null;
async function ensureWorkspace(force = false, task = null) {
  if (S.active && S.ws) return S.ws; /* görev sürerken çalışma alanı değişmez */
  if (S.ws && !force && !task && S.ws.kind === 'server') return S.ws;
  if (wsPromise && !force && !task) return wsPromise;
  wsPromise = (async () => {
    const c = cfg();
    if (isLocalHost() && c.root) { try { S.ws = await serverWorkspace(c.root); } catch (e) { toast('Depo açılamadı: ' + e.message); S.ws = await sourcesWorkspace(task); } }
    else S.ws = await sourcesWorkspace(task);
    S.files = await S.ws.list().catch(() => []);
    return S.ws;
  })();
  try { return await wsPromise; } finally { wsPromise = null; }
}
let taskStore = null;
async function initStore() {
  if (taskStore) return taskStore;
  try { taskStore = await createIndexedDbStore(globalThis.indexedDB, TASK_DB); }
  catch { taskStore = createMemoryStore(TASK_DB.stores); toast('Görev kayıtları bu oturumda yalnız bellekte tutulacak (IndexedDB açılamadı).'); }
  return taskStore;
}
function runner() {
  if (S.runner) return S.runner;
  const AG = window.defterAgents;
  if (!taskStore) throw new Error('Görev deposu henüz hazır değil; birkaç saniye sonra yeniden dene.');
  S.runner = createTaskRunner({
    workspace: () => S.ws,
    /* görev kayıtları kendi veritabanında; denetim olayları ajanlarla aynı hash zincirinde */
    store: taskStore, audit: AG?.audit || null,
    models: () => { const m = modelInfo(); return { implementer: m.implementer, reviewer: m.reviewer }; },
    implement: (messages, { signal, model }) => A().complete(messages, { signal, ...(model ? { model } : {}), maxTokens: Math.max(A().CFG.maxTokens || 0, 3000), temperature: 0.2 }),
    review: (messages, { signal }) => A().complete(messages, { signal, maxTokens: 1500, temperature: 0, model: modelInfo().reviewerModel || undefined }),
    maxRounds: MAX_ROUNDS,
  });
  return S.runner;
}

/* ---------------- yardımcı görünümler ---------------- */
const btn = (label, onclick, cls = '', extra = {}) => el('button', { type: 'button', className: 'btn ' + cls, onclick, ...extra }, label);
const pill = (status) => el('span', { className: 'tkPill tk-' + status, text: STATUS_LABEL[status] || status });
function diffView(text) {
  const pre = el('pre', { className: 'tkDiff', tabindex: '0' });
  for (const line of String(text || '').split('\n')) {
    const cls = /^(\+\+\+|---)/.test(line) ? 'm' : line.startsWith('@@') ? 'h' : line.startsWith('+') ? 'a' : line.startsWith('-') ? 'd' : '';
    pre.append(el('span', { className: cls, text: line + '\n' }));
  }
  return pre;
}
function filesDiff(text) {
  const parts = String(text || '').split(/^(?=--- )/m).filter((x) => x.trim());
  if (!parts.length) return el('p', { className: 'stMsg', text: 'Değişiklik yok.' });
  return parts.map((p) => {
    const name = (p.match(/^\+\+\+ (?:b\/)?(.+)$/m)?.[1] || p.match(/^--- (?:a\/)?(.+)$/m)?.[1] || 'dosya').trim();
    const add = (p.match(/^\+(?!\+\+)/gm) || []).length, del = (p.match(/^-(?!--)/gm) || []).length;
    return el('details', { className: 'tkFile', open: true }, el('summary', {}, el('b', { text: name }), el('span', { className: 'tkStat' }, el('i', { className: 'a', text: '+' + add }), el('i', { className: 'd', text: '−' + del }))), diffView(p));
  });
}
const testBadge = (t) => {
  if (!t) return null;
  const label = { passed: 'Testler geçti', failed: t.timedOut ? 'Zaman aşımı' : 'Testler kaldı', not_run: 'Test çalıştırılmadı', error: 'Test hatası', cancelled: 'Test durduruldu' }[t.status] || t.status;
  return el('span', { className: 'tkPill tk-t-' + t.status, text: label });
};
function testBlock(t) {
  if (!t) return null;
  return el('div', { className: 'tkTest' },
    el('div', { className: 'tkRowH' }, testBadge(t), t.command ? el('code', { text: t.command }) : null, t.durationMs != null ? el('small', { text: `${(t.durationMs / 1000).toFixed(1)} sn` }) : null, t.exitCode != null ? el('small', { text: `çıkış ${t.exitCode}` }) : null),
    t.reason ? el('p', { className: 'stMsg', text: t.reason }) : null,
    t.output ? el('details', {}, el('summary', { text: 'Çıktı' }), el('pre', { className: 'tkOut', text: t.output })) : null);
}
function reviewBlock(r, who) {
  if (!r) return null;
  return el('div', { className: 'tkRev' },
    el('div', { className: 'tkRowH' }, el('span', { className: 'tkPill ' + (r.pass ? 'tk-approved' : 'tk-needs_fix'), text: r.pass ? 'İnceleme geçti' : 'İnceleme geçmedi' }), who ? el('small', { text: 'İnceleyici: ' + who }) : null),
    el('ul', { className: 'tkVer' }, r.verdicts.map((v) => el('li', { className: v.ok ? 'ok' : 'no' }, el('b', { text: `${v.ok ? '✓' : '✗'} ${v.id}` }), el('span', { text: v.text }), el('small', { text: v.evidence })))),
    r.summary ? el('p', { className: 'stMsg', text: r.summary }) : null,
    (r.problems || []).length ? el('ul', { className: 'tkProb' }, r.problems.map((p) => el('li', { text: p }))) : null);
}

/* ---------------- ekran ---------------- */
function build() {
  if (S.d) return;
  const d = el('dialog', { className: 'fs set tkDlg', id: 'taskDlg', 'data-title': '#Görevler', 'aria-label': 'Görevler' });
  const body = el('div', { className: 'dlg stBody tkBody' });
  const bar = el('div', { className: 'fsBar' }, el('b', { text: '#Görevler' }), el('button', { type: 'button', title: 'Kapat (Esc)', 'aria-label': 'Kapat (Esc)', html: '<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>', onclick: () => d.close() }));
  d.append(body, bar); document.body.append(d);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  S.d = d; S.body = body;
}

function header() {
  const m = modelInfo(); const v = verified(m.key); const ws = S.ws;
  const cap = (label, state, title) => el('span', { className: 'tkCap ' + state, title, text: (state === 'ok' ? '✓ ' : state === 'no' ? '— ' : '? ') + label });
  const rvIn = el('input', { className: 'stIn', placeholder: 'İnceleyici modeli (boş = aynı model, ayrı bağlam)', value: cfg().reviewer, 'aria-label': 'İnceleyici modeli', disabled: m.kind !== 'openai' });
  rvIn.onchange = () => { setCfg({ reviewer: rvIn.value.trim() }); render(); };
  const rootIn = el('input', { className: 'stIn', placeholder: '/home/ad/proje (git deposu)', value: cfg().root, 'aria-label': 'Depo yolu' });
  const connect = async () => { setCfg({ root: rootIn.value.trim() }); S.ws = null; await ensureWorkspace(true); if (S.ws?.info?.suggestedTest && !cfg().testCommand) setCfg({ testCommand: S.ws.info.suggestedTest }); render(); };
  return el('section', { className: 'stCard tkHead' },
    el('h3', { className: 'stH', text: 'Model ve çalışma alanı' }),
    el('div', { className: 'stRow stCol' },
      el('div', { className: 'tkKV' }, el('span', { text: 'Uygulayıcı' }), el('b', { text: m.usable ? m.implementer : 'Model seçilmedi' }), el('small', { text: m.conn + (m.usable ? (m.local ? ' · yerel' : ' · uzak') : '') })),
      el('div', { className: 'tkKV' }, el('span', { text: 'İnceleyici' }), el('b', { text: m.usable ? m.reviewer : '—' }), el('small', { text: m.kind === 'openai' ? 'Aynı sağlayıcıdan başka bir model adı yazabilirsin.' : 'Bu motorda tek model var; inceleme ayrı, temiz bağlamla yapılır.' })),
      m.kind === 'openai' ? rvIn : null,
      el('div', { className: 'tkCaps' },
        cap('Metin üretimi', v ? 'ok' : 'unk', v ? `Doğrulandı: ${fmtTime(v.text)} · ${v.ms} ms` : 'Bağlantı testi yapılmadı'),
        cap('Akış (streaming)', v ? 'ok' : 'unk', 'Class istekleri akışla gönderir; bağlantı testi geçince doğrulanır'),
        cap('Araç çağrısı', 'unk', 'Bu ekran araç çağrısı kullanmaz; desteği doğrulanmadı'),
        cap('Görüntü / ses girişi', 'unk', 'Doğrulanmadı; bu ekranda kullanılmaz'),
        cap('Canlı ses', 'no', 'Bu sürümde yok: gerçek zamanlı çift yönlü ses ayrı bir yetenek alanı olarak planlandı')),
      el('div', { className: 'stBtns' }, btn('Bağlantıyı test et', (e) => testConnection(e.currentTarget, render), '', { disabled: !m.usable }), btn('Model seç', () => { S.d.close(); window.defterSettings?.open ? window.defterSettings.open('engine') : A().openModel?.(); }))),
    el('div', { className: 'stRow stCol' },
      el('div', { className: 'tkKV' }, el('span', { text: 'Çalışma alanı' }), el('b', { text: ws ? ws.label : 'Hazırlanıyor…' }), el('small', { text: ws?.kind === 'server' ? `${S.files.length} dosya · testler bu bilgisayarda kullanıcının komutuyla çalışır` : isLocalHost() ? 'Yerel depo bağlamak için git deposunun tam yolunu yaz.' : 'Yerel sunucu yok (GitHub Pages / telefon): defterin kaynak dosyaları kullanılır, testler çalıştırılamaz.' })),
      isLocalHost() ? el('div', { className: 'tkInl' }, rootIn, btn('Depo bağla', connect, 'primary')) : null));
}

function quickStarts() {
  const ws = S.ws; const srv = ws?.kind === 'server';
  const fill = (title, desc, crit) => { S.view = 'new'; render(); const f = S.body.querySelector('.tkForm'); f.title.value = title; f.desc.value = desc; f.crit.value = crit; f.desc.focus(); };
  const items = [
    ['Kod tabanını keşfet', () => explore(), 'Seçili dosyaları ve dosya ağacını okuyup mimariyi özetler; dosyaya dokunmaz.'],
    ['Hata ayıkla', () => fill('Hata düzelt', 'Hata: (belirtiyi, beklenen ve gerçekleşen davranışı yaz)\nNerede: ', 'Hata artık oluşmuyor\nTestler geçer\nİlgisiz davranış değişmez'), 'Hata düzeltme görevi şablonu.'],
    ['Değişiklikleri incele', () => reviewWorkingTree(), srv ? 'Depodaki commit edilmemiş değişiklikleri inceleyici modele kriterlere göre inceletir.' : 'Yerel depo gerekir.', !srv],
    ['Özellik planla', () => fill('Yeni özellik', 'Özellik: \nKullanıcı ne yapabilmeli: \nSınırlar: ', 'Özellik açıklanan şekilde çalışır\nYeni davranış için test eklenir\nTestler geçer'), 'Kabul kriterli özellik görevi şablonu.'],
    ['Testleri çalıştır', () => runTestsOnly(), srv ? 'Test komutunu onayınla çalıştırır.' : 'Yerel depo gerekir.', !srv],
  ];
  return el('div', { className: 'tkQuick', role: 'list' }, items.map(([label, run, tip, off]) => el('button', { type: 'button', className: 'tkQ', title: tip, disabled: !!off, onclick: run }, label)));
}

function form() {
  const c = cfg(); const ws = S.ws;
  const f = el('form', { className: 'tkForm' });
  const search = el('input', { className: 'stIn', type: 'search', placeholder: `Dosya ara (${S.files.length})`, 'aria-label': 'Dosya ara' });
  const list = el('div', { className: 'tkFiles', role: 'group', 'aria-label': 'Görev dosyaları' });
  const chips = el('div', { className: 'tkChips' });
  const drawChips = () => chips.replaceChildren(...[...S.picked].map((p) => el('button', { type: 'button', className: 'tkChip', title: 'Kaldır', onclick: () => { S.picked.delete(p); drawChips(); drawList(); } }, p, ' ×')));
  const drawList = () => {
    const q = search.value.trim().toLowerCase();
    const rows = S.files.filter((p) => !q || p.toLowerCase().includes(q)).slice(0, 60);
    list.replaceChildren(...rows.map((p) => { const cb = el('input', { type: 'checkbox', checked: S.picked.has(p) }); cb.onchange = () => { if (cb.checked) { if (S.picked.size >= 12) { cb.checked = false; toast('En fazla 12 dosya.'); return; } S.picked.add(p); } else S.picked.delete(p); drawChips(); }; return el('label', { className: 'tkF' }, cb, el('span', { text: p })); }),
      ...(S.files.length ? [] : [el('p', { className: 'stMsg', text: ws?.kind === 'sources' ? 'Defterde kaynak dosya yok. Kod dosyalarını Kaynaklar’dan ekle ya da yeni dosya oluşturacak bir görev yaz.' : 'Dosya bulunamadı.' })]));
  };
  search.oninput = drawList; drawList(); drawChips();
  const test = el('input', { className: 'stIn', name: 'test', placeholder: ws?.kind === 'server' ? 'Test komutu (ör. npm test)' : 'Bu çalışma alanında test çalıştırılamaz', value: c.testCommand, disabled: ws?.kind !== 'server', 'aria-label': 'Test komutu' });
  const auto = el('input', { type: 'checkbox', name: 'auto', checked: c.autoFix !== false });
  const mi = modelInfo();
  const cmp = el('input', { className: 'stIn', name: 'compare', placeholder: mi.kind === 'openai' ? 'İkinci model adı (boş = karşılaştırma yok)' : 'Bu motorda tek model var; karşılaştırma için API motoru gerekir', value: mi.kind === 'openai' ? c.compare : '', disabled: mi.kind !== 'openai', 'aria-label': 'Karşılaştırma modeli' });
  f.append(
    el('label', { className: 'tkL' }, el('span', { text: 'Başlık' }), el('input', { className: 'stIn', name: 'title', maxlength: '120', placeholder: 'Kısa başlık (isteğe bağlı)' })),
    el('label', { className: 'tkL' }, el('span', { text: 'Görev' }), el('textarea', { className: 'stIn', name: 'desc', rows: '4', required: true, placeholder: 'Ne yapılacak? Bağlam, beklenen davranış, sınırlar…' })),
    el('label', { className: 'tkL' }, el('span', { text: 'Kabul kriterleri (her satıra bir tane)' }), el('textarea', { className: 'stIn', name: 'crit', rows: '4', required: true, placeholder: 'add() iki sayıyı toplar\nTestler geçer\nAPI imzası değişmez' })),
    el('div', { className: 'tkL' }, el('span', { text: 'Dosyalar (uygulayıcı bunları okur; en fazla 12)' }), chips, search, list),
    el('label', { className: 'tkL' }, el('span', { text: 'Test komutu' }), test, el('small', { className: 'stMsg', text: 'Komutu model değil sen belirlersin; çalışmadan önce onay istenir.' })),
    el('label', { className: 'tkL' }, el('span', { text: 'Karşılaştır: aynı görevi ikinci bir modele de yaptır' }), cmp, el('small', { className: 'stMsg', text: 'İki modelin diff’i yan yana gösterilir; hangisini seçersen o uygulanır, test edilir ve incelenir.' })),
    el('label', { className: 'tkSw' }, auto, el('span', { text: `İnceleme geçmezse gerekçelerle otomatik düzeltme turu (en fazla ${MAX_ROUNDS} tur)` })),
    el('div', { className: 'stBtns' }, el('button', { type: 'submit', className: 'btn primary' }, 'Görevi başlat')));
  f.onsubmit = async (e) => {
    e.preventDefault();
    const m = modelInfo(); if (!m.usable) { toast('Görevler gerçek bir model ister: önce Ayarlar’dan model seç.'); return; }
    if (!parseCriteria(f.crit.value).length) { toast('En az bir kabul kriteri yaz.'); f.crit.focus(); return; }
    const cmd = test.disabled ? '' : test.value.trim();
    if (cmd && !confirm(`Bu görevde her turdan sonra şu test komutu depo klasöründe çalıştırılacak:\n\n${cmd}\n\nOnaylıyor musun?`)) return;
    setCfg({ testCommand: cmd || cfg().testCommand, autoFix: auto.checked, ...(cmp.disabled ? {} : { compare: cmp.value.trim() }) });
    try {
      const t = await runner().create({ title: f.title.value, description: f.desc.value, criteria: f.crit.value, files: [...S.picked], testCommand: cmd });
      S.picked.clear(); openTask(t.id);
      const second = cmp.disabled ? '' : cmp.value.trim();
      runRounds(t.id, second && second !== mi.implementer ? { candidates: [mi.implementer, second] } : {});
    } catch (err) { toast(err.message || String(err)); }
  };
  return f;
}

async function runRounds(id, first = {}, chooseIndex = null) {
  const app = A(); const m = modelInfo();
  if (!m.usable) { toast('Görevler gerçek bir model ister: önce Ayarlar’dan model seç.'); return; }
  /* çevrimdışı alan: önceki turların içeriği (sayfa yenilendiyse) yeniden uygulanır */
  if (S.ws?.kind !== 'server') await ensureWorkspace(true, await runner().get(id).catch(() => null));
  const ctl = app.beginTask?.('görev'); if (!ctl) { toast('Başka bir işlem sürüyor; bitmesini bekle ya da Durdur.'); return; }
  S.active = { id, ctl }; S.step = 'Başlıyor…'; render();
  try {
    const onStep = (s) => { S.step = s; const st = S.body?.querySelector('.tkStep b'); if (st) st.textContent = s; };
    let t = chooseIndex != null ? await runner().choose(id, chooseIndex, { signal: ctl.signal, onStep }) : await runner().round(id, { signal: ctl.signal, onStep, ...first });
    while (t.status === STATUS.needsFix && cfg().autoFix && t.rounds.length < MAX_ROUNDS && !ctl.signal.aborted) {
      S.step = `Düzeltme turu ${t.rounds.length + 1}`; render();
      t = await runner().round(id, { signal: ctl.signal, onStep: (s) => { S.step = s; const st = S.body?.querySelector('.tkStep b'); if (st) st.textContent = s; } });
    }
    toast(`Görev: ${STATUS_LABEL[t.status]}`);
  } catch (e) { toast(e.message || String(e)); }
  finally { app.endTask?.(ctl); S.active = null; render(); }
}

async function decide(t, decision) {
  try {
    let force = false, note = '';
    if (decision === 'approve' && t.status === STATUS.needsFix) { if (!confirm('İnceleme geçmedi. Gerekçeleri okudun ve yine de onaylıyor musun?')) return; force = true; }
    if (decision === 'approve' && S.ws?.kind !== 'server' && !A().current()) { toast('Onaylanan değişiklikler defter kaynaklarına yazılır: önce bir not defteri aç.'); return; }
    if (decision === 'reject') { note = prompt('Ret nedeni (isteğe bağlı):', '') ?? null; if (note === null) return; }
    const out = await runner().decide(t.id, decision, note, { force });
    /* çevrimdışı alan: onaylanan son içerikler defter kaynaklarına yazılır */
    if (decision === 'approve' && S.ws?.kind === 'sources' && out.finals) for (const [p, c] of Object.entries(out.finals)) if (c != null) await A().upsertSource(p, c);
    toast(decision === 'approve' ? 'Değişiklikler onaylandı.' : 'Değişiklikler geri alındı.');
    S.files = await S.ws.list().catch(() => S.files); render();
  } catch (e) { toast(e.message || String(e)); }
}

function download(name, text) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/x-diff' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

async function taskView(id) {
  const t = await runner().get(id); const running = S.active?.id === id;
  const last = t.rounds[t.rounds.length - 1];
  const events = await (window.defterAgents?.audit?.list?.(id) || Promise.resolve([])).catch(() => []);
  const latest = Object.fromEntries((last?.review?.verdicts || []).map((v) => [v.id, v]));
  return el('section', { className: 'stCard tkTask' },
    el('div', { className: 'tkRowH' }, btn('← Görevler', () => { S.view = 'list'; render(); }, 'sm'), pill(running ? STATUS.running : t.status)),
    el('h3', { className: 'stH', text: t.title }),
    t.description && t.description !== t.title ? el('p', { className: 'tkDesc', text: t.description }) : null,
    el('p', { className: 'stMsg', text: `${t.workspace?.label || ''} · ${t.rounds.length} tur · +${t.stats.add} −${t.stats.del}` }),
    running ? el('div', { className: 'tkStep', role: 'status' }, el('span', { className: 'spin', 'aria-hidden': 'true' }), el('b', { text: S.step }), btn('Durdur', () => A().abortTasks?.('Kullanıcı durdurdu'), 'sm')) : null,
    t.error ? el('p', { className: 'tkErr', role: 'alert', text: 'Hata: ' + t.error }) : null,
    el('h4', { text: 'Kabul kriterleri' }),
    el('ul', { className: 'tkVer' }, t.criteria.map((c) => { const v = latest[c.id]; return el('li', { className: v ? (v.ok ? 'ok' : 'no') : '' }, el('b', { text: `${v ? (v.ok ? '✓' : '✗') : '•'} ${c.id}` }), el('span', { text: c.text }), v ? el('small', { text: v.evidence }) : null); })),
    !running ? el('div', { className: 'stBtns tkActs' },
      [STATUS.awaiting, STATUS.needsFix].includes(t.status) ? btn(t.status === STATUS.needsFix ? 'Yine de onayla' : 'Onayla', () => decide(t, 'approve'), t.status === STATUS.awaiting ? 'primary' : '') : null,
      [STATUS.needsFix, STATUS.failed, STATUS.cancelled, STATUS.draft].includes(t.status) ? btn(t.rounds.length ? 'Düzeltme turu başlat' : 'Başlat', () => runRounds(t.id), t.status === STATUS.needsFix ? 'primary' : '') : null,
      ![STATUS.approved, STATUS.rejected].includes(t.status) && t.token ? btn('Reddet ve geri al', () => decide(t, 'reject')) : null,
      ![STATUS.approved, STATUS.rejected].includes(t.status) && !t.token ? btn('Görevi kapat', () => decide(t, 'reject')) : null,
      t.diff ? btn('Yama indir (.patch)', () => download(`class-gorev-${t.id}.patch`, t.diff)) : null) : null,
    t.decision ? el('p', { className: 'stMsg', text: `Karar: ${t.decision.decision === 'approve' ? 'onaylandı' : 'reddedildi'}${t.decision.forced ? ' (inceleme geçmeden)' : ''} · ${fmtTime(t.decision.at)}${t.decision.note ? ' · ' + t.decision.note : ''}` }) : null,
    t.status === STATUS.choosing && last?.candidates ? el('h4', { text: 'Modeller ne üretti? Birini seç' }) : null,
    t.status === STATUS.choosing && last?.candidates ? el('div', { className: 'tkCands' }, last.candidates.map((c, i) => el('section', { className: 'tkCand' },
      el('div', { className: 'tkRowH' }, el('b', { text: c.model }), el('span', { className: 'tkStat' }, el('i', { className: 'a', text: '+' + c.stats.add }), el('i', { className: 'd', text: '−' + c.stats.del })), c.errors.length ? el('span', { className: 'tkPill tk-needs_fix', text: `${c.errors.length} blok uygulanamadı` }) : null),
      c.plan ? el('pre', { className: 'tkCandPlan', text: c.plan }) : null,
      c.diff ? filesDiff(c.diff) : el('p', { className: 'stMsg', text: 'Bu model uygulanabilir bir değişiklik üretmedi.' }),
      el('div', { className: 'stBtns' }, btn(`${c.model} çıktısını seç`, () => runRounds(t.id, {}, i), 'primary', { disabled: !c.changed.length || running }))))) : null,
    t.diff ? el('h4', { text: 'Toplam değişiklik (görev başından beri)' }) : null,
    t.diff ? filesDiff(t.diff) : null,
    t.rounds.length ? el('h4', { text: 'Turlar' }) : null,
    t.rounds.slice().reverse().map((r) => el('details', { className: 'tkRound', open: r === last },
      el('summary', {}, el('b', { text: `Tur ${r.n}` }), el('small', { text: ` · uygulayıcı ${r.implementer}${r.candidates ? ` (adaylar: ${r.candidates.map((c) => c.model).join(', ')}${r.chosen != null ? `; seçilen: ${r.candidates[r.chosen].model}` : ''})` : ''} · ${fmtTime(r.startedAt)}` }), r.review ? el('span', { className: 'tkPill ' + (r.review.pass ? 'tk-approved' : 'tk-needs_fix'), text: r.review.pass ? 'geçti' : 'geçmedi' }) : null),
      r.plan ? el('div', { className: 'tkPlan' }, el('b', { text: 'Plan' }), el('pre', { text: r.plan })) : null,
      (r.problems || []).length ? el('ul', { className: 'tkProb' }, r.problems.map((p) => el('li', { text: p }))) : null,
      r.diff ? el('details', {}, el('summary', { text: `Bu turun diff'i (${r.changed.length} dosya)` }), filesDiff(r.diff)) : null,
      testBlock(r.tests),
      reviewBlock(r.review, r.reviewer),
      r.output ? el('details', {}, el('summary', { text: `Uygulayıcının ham çıktısı (${r.implementer})` }), el('pre', { className: 'tkOut', text: r.output })) : null)),
    events.length ? el('details', { className: 'tkAudit' }, el('summary', { text: `Denetim kaydı (${events.length} olay, hash zinciri)` }),
      el('ol', {}, events.sort((a, b) => a.at - b.at).map((e) => el('li', {}, el('small', { text: fmtTime(e.at) }), el('b', { text: ' ' + e.type }), el('code', { text: ' ' + JSON.stringify(e.payload).slice(0, 160) }))))) : null);
}

async function listView() {
  const all = await runner().list();
  return el('section', { className: 'stCard' }, el('h3', { className: 'stH', text: `Kayıtlar (${all.length})` }),
    all.length ? el('ul', { className: 'tkList' }, all.map((t) => el('li', {}, el('button', { type: 'button', className: 'tkItem', onclick: () => openTask(t.id) },
      el('b', { text: t.title }), el('small', { text: `${t.workspace?.label || ''} · ${t.rounds.length} tur · +${t.stats.add} −${t.stats.del} · ${fmtTime(t.updatedAt)}` }), pill(S.active?.id === t.id ? STATUS.running : t.status))))) : el('p', { className: 'stMsg', text: 'Henüz görev yok.' }));
}

function quickOut() {
  if (!S.quickOut) return null;
  return el('section', { className: 'stCard' }, el('div', { className: 'tkRowH' }, el('h3', { className: 'stH', text: S.quickOut.title }), btn('Kapat', () => { S.quickOut = null; render(); }, 'sm')), S.quickOut.node);
}

async function render() {
  if (!S.body) return;
  const tabs = el('div', { className: 'stSeg tkTabs', role: 'tablist' },
    el('button', { type: 'button', className: 'stSegB' + (S.view === 'new' ? ' on' : ''), role: 'tab', onclick: () => { S.view = 'new'; render(); } }, 'Yeni görev'),
    el('button', { type: 'button', className: 'stSegB' + (S.view !== 'new' ? ' on' : ''), role: 'tab', onclick: () => { S.view = 'list'; render(); } }, 'Kayıtlar'));
  let main;
  try { main = S.view === 'task' && S.taskId ? await taskView(S.taskId) : S.view === 'list' ? await listView() : el('section', { className: 'stCard' }, el('h3', { className: 'stH', text: 'Yeni görev' }), quickStarts(), form()); }
  catch (e) { main = el('p', { className: 'tkErr', role: 'alert', text: e.message || String(e) }); }
  const scroll = S.body.scrollTop;
  S.body.replaceChildren(...[el('h2', { text: 'Görevler' }), el('p', { className: 'stMsg', text: 'Görev + kabul kriterleri → uygulayıcı model değişiklik önerir → testler → bağımsız inceleme → gerekirse düzeltme turu → sen onaylar ya da reddedersin.' }), header(), quickOut(), tabs, main].filter(Boolean));
  S.body.scrollTop = scroll;
}

function openTask(id) { S.view = 'task'; S.taskId = id; render(); }

/* ---------------- hızlı başlatmalar ---------------- */
async function explore() {
  const m = modelInfo(); if (!m.usable) { toast('Önce bir model seç.'); return; }
  const ws = S.ws; const ctl = A().beginTask?.('keşif'); if (!ctl) return;
  S.quickOut = { title: 'Kod tabanı keşfi', node: el('p', { className: 'tkStep' }, el('span', { className: 'spin' }), el('b', { text: 'Dosyalar okunuyor…' })) }; render();
  try {
    const files = await ws.read([...S.picked].slice(0, 12));
    const body = Object.entries(files).map(([p, c]) => `### ${p}\n${String(c ?? '(okunamadı)').slice(0, 6000)}`).join('\n\n');
    const out = await A().complete([{ role: 'system', content: 'Kıdemli bir yazılımcı olarak depoyu kısa ve somut anlat: amaç, ana modüller ve sorumlulukları, veri akışı, test/çalıştırma komutları, riskli yerler. Dosya adlarını kullan. Türkçe yaz.' }, { role: 'user', content: `Dosya ağacı (ilk 400):\n${S.files.slice(0, 400).join('\n')}\n\n${body || '(dosya seçilmedi; yalnız ağaçtan çıkarım yap)'}` }], { signal: ctl.signal, maxTokens: 1500, temperature: 0.2 });
    S.quickOut = { title: `Kod tabanı keşfi · ${m.implementer}`, node: el('div', { className: 'tkMd', html: A().md ? A().md(out) : '' }, A().md ? null : el('pre', { text: out })) };
  } catch (e) { S.quickOut = { title: 'Kod tabanı keşfi', node: el('p', { className: 'tkErr', text: e.message || String(e) }) }; }
  finally { A().endTask?.(ctl); render(); }
}
async function runTestsOnly() {
  const ws = S.ws; const cmd = (cfg().testCommand || ws.info?.suggestedTest || '').trim();
  const c = prompt('Depo klasöründe çalıştırılacak test komutu:', cmd); if (!c?.trim()) return;
  setCfg({ testCommand: c.trim() });
  const ctl = A().beginTask?.('test'); if (!ctl) return;
  S.quickOut = { title: 'Testler', node: el('p', { className: 'tkStep' }, el('span', { className: 'spin' }), el('b', { text: c }), btn('Durdur', () => A().abortTasks?.(), 'sm')) }; render();
  try { const r = await ws.test(c.trim(), { signal: ctl.signal }); S.quickOut = { title: 'Testler', node: testBlock(r) }; }
  catch (e) { S.quickOut = { title: 'Testler', node: el('p', { className: 'tkErr', text: e.message || String(e) }) }; }
  finally { A().endTask?.(ctl); render(); }
}
async function reviewWorkingTree() {
  const m = modelInfo(); if (!m.usable) { toast('Önce bir model seç.'); return; }
  const crit = prompt('Değişiklikler hangi kriterlere göre incelensin? (| ile ayır)', 'Değişiklik amacına uygun | Hata ya da gerileme yok | Gerekli testler var');
  if (!crit) return; const criteria = parseCriteria(crit.split('|'));
  const ctl = A().beginTask?.('inceleme'); if (!ctl) return;
  S.quickOut = { title: 'Değişiklik incelemesi', node: el('p', { className: 'tkStep' }, el('span', { className: 'spin' }), el('b', { text: 'git diff okunuyor…' })) }; render();
  try {
    const d = await S.ws.diff();
    if (!d.diff.trim()) { S.quickOut = { title: 'Değişiklik incelemesi', node: el('p', { className: 'stMsg', text: `Commit edilmemiş değişiklik yok${d.untracked.length ? ` (izlenmeyen: ${d.untracked.slice(0, 8).join(', ')})` : ''}.` }) }; return; }
    const text = await A().complete(buildReviewMessages({ task: { title: 'Commit edilmemiş değişiklikler', description: 'Depodaki mevcut değişiklikleri incele.' }, criteria, diff: d.diff, tests: { status: 'not_run', reason: 'Bu incelemede test çalıştırılmadı.' } }), { signal: ctl.signal, maxTokens: 1500, temperature: 0, model: m.reviewerModel || undefined });
    const r = parseReview(text, criteria, { tests: { status: 'not_run' } });
    S.quickOut = { title: 'Değişiklik incelemesi', node: el('div', {}, reviewBlock(r, m.reviewer), filesDiff(d.diff)) };
  } catch (e) { S.quickOut = { title: 'Değişiklik incelemesi', node: el('p', { className: 'tkErr', text: e.message || String(e) }) }; }
  finally { A().endTask?.(ctl); render(); }
}

/* ---------------- dışa açılan ---------------- */
async function open({ description = '', taskId = '' } = {}) {
  build();
  if (!S.d.open) S.d.showModal();
  S.body.replaceChildren(el('p', { className: 'tkStep' }, el('span', { className: 'spin' }), el('b', { text: 'Hazırlanıyor…' })));
  try {
    if (!window.defterAgents?.audit) await new Promise((r) => { document.addEventListener('defter-agents-ready', r, { once: true }); setTimeout(r, 4000); });
    await initStore();
    const task = taskId ? await runner().get(taskId).catch(() => null) : null;
    await ensureWorkspace(false, task);
  } catch (e) { toast(e.message || String(e)); }
  if (taskId) openTask(taskId); else { S.view = 'new'; await render(); }
  if (description) { const f = S.body.querySelector('.tkForm'); if (f) { f.desc.value = description; f.crit.focus(); } }
}
window.defterTasks = { open, list: () => runner().list(), get: (id) => runner().get(id) };
