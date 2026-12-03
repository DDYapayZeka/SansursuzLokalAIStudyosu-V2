/* Class: Ayarlar paneli + Kurulum sihirbazı + yapay zekâ motoru (tarayıcı / yerel sunucu / OpenAI uyumlu API).
   Eski stüdyodaki ayarların Class'a uyarlanmış hâli. Her şey yalnızca bu tarayıcıda saklanır. */
import { classStorage } from './storage.js';
const $ = (s, r = document) => r.querySelector(s);
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(p)) { if (v == null || v === false) continue; if (n.includes('-') || n === 'list') e.setAttribute(n, v === true ? '' : v); else e[n] = v; } e.append(...k.filter((x) => x != null && x !== false)); return e; };
const A = () => window.defterApp;
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const VERSION = '25';
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICO = {
  look: svg('<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 1 0 0 20c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1 0-.9.7-1.6 1.6-1.6H16a6 6 0 0 0 6-6c0-4.9-4.5-8.7-10-8.7z"/>'),
  cpu: svg('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  data: svg('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
  dev: svg('<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M11 18h2"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>'),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>', 18),
  /* Veri ve yedek satırları */
  down: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  up: svg('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
  folder: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>'),
  folderIn: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 10.5v6M9.5 14l2.5 2.5 2.5-2.5"/>'),
  folderOut: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 16.5v-6M9.5 13l2.5-2.5 2.5 2.5"/>'),
  folderX: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="m10 11.5 4 4M14 11.5l-4 4"/>'),
  disk: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 14h18M7 17h.01M11 17h.01"/>'),
  lock: svg('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2"/>'),
  trash: svg('<path d="M4 7h16M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6 7l1 12.2A2 2 0 0 0 9 21h6a2 2 0 0 0 2-1.8L18 7M10 11v6M14 11v6"/>'),
  /* Hakkında satırları */
  kbd: svg('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>'),
  dock: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9.5 4v16M9.5 12H21"/>'),
  inst: svg('<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M12 7v7M9 11l3 3 3-3M11 18h2"/>'),
  redo: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>'),
  code: svg('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'),
  chev: svg('<path d="m9 6 6 6-6 6"/>', 16),
};
/* Kaynaklar › Notlar listesiyle aynı görünüm: simge karosu, kalın başlık, küçük açıklama */
function item(icon, title, sub, onclick, cls = '', href = '') {
  return el(href ? 'a' : 'button', { ...(href ? { href, target: '_blank', rel: 'noopener noreferrer' } : { type: 'button', onclick }), className: 'stItem' + (cls ? ' ' + cls : '') },
    el('span', { className: 'tIc', innerHTML: icon }), el('span', { className: 't' }, el('b', { textContent: title }), el('small', { textContent: sub })), el('span', { className: 'stChev', innerHTML: ICO.chev }));
}
const group = (label, ...kids) => el('div', { className: 'stGroup' }, el('small', { className: 'stGl', textContent: label }), el('div', { className: 'stList' }, ...kids.filter(Boolean)));
const mb = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(0, Math.round(b / 1e3)) + ' KB');
const isLocalHost = () => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname);
const dark = () => { const t = A().getTheme(); return t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme:dark)').matches); };

/* ---------- görünüm tercihleri: yazı boyutu, hareket, ayna ---------- */
function applyPrefs() {
  const r = document.documentElement;
  r.style.setProperty('--uiZoom', String(lsGet('class-zoom', 1)));
  r.classList.toggle('uiZoom', lsGet('class-zoom', 1) !== 1);
  r.classList.toggle('noMotion', lsGet('class-motion', 'auto') === 'off');
}
applyPrefs();

/* ---------- ortak denetimler ---------- */
function seg(name, opts, cur, onPick) {
  const w = el('div', { className: 'stSeg', role: 'radiogroup', 'aria-label': name });
  opts.forEach(([v, l]) => { const b = el('button', { type: 'button', className: 'stSegB' + (v === cur ? ' on' : ''), role: 'radio', 'aria-checked': v === cur ? 'true' : 'false', textContent: l }); b.onclick = () => { [...w.children].forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); onPick(v); }; w.append(b); });
  return w;
}
function sw(label, on, onChange, sub) {
  const inp = el('input', { type: 'checkbox', checked: !!on }); inp.onchange = () => onChange(inp.checked);
  return el('label', { className: 'stRow stSw' }, el('span', { className: 'stL' }, el('b', { textContent: label }), sub ? el('small', { textContent: sub }) : null), el('span', { className: 'stTg' }, inp, el('i')));
}
function row(label, ctrl, sub) { return el('div', { className: 'stRow' }, el('span', { className: 'stL' }, el('b', { textContent: label }), sub ? el('small', { textContent: sub }) : null), ctrl); }
function range(min, max, step, val, fmt, onCh) {
  const out = el('output', { textContent: fmt(val) }); const r = el('input', { type: 'range', min, max, step, value: val, className: 'stRange' });
  r.oninput = () => { out.textContent = fmt(+r.value); onCh(+r.value); }; return el('span', { className: 'stRg' }, r, out);
}
function card(id, icon, title, ...kids) { return el('section', { className: 'stCard', id: 'st-' + id }, el('h3', { className: 'stH' }, el('span', { innerHTML: icon }), title), ...kids); }
function btn(label, onclick, cls = '') { return el('button', { type: 'button', className: 'btn ' + cls, textContent: label, onclick }); }
function fsDialog(id, title) {
  const d = el('dialog', { className: 'fs set', id, 'data-title': title });
  const bar = el('div', { className: 'fsBar' }, el('b', { textContent: title }), el('button', { type: 'button', title: 'Kapat (Esc)', 'aria-label': 'Kapat (Esc)', innerHTML: ICO.close, onclick: () => d.close() }));
  const body = el('div', { className: 'dlg stBody' }); d.append(body, bar); document.body.append(d);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  return { d, body };
}

/* ---------- yapay zekâ motoru ---------- */
async function getJSON(url, opt) { const r = await fetch(url, opt); const t = await r.text(); let j = {}; try { j = JSON.parse(t || '{}'); } catch { throw new Error('Sunucu geçersiz yanıt verdi'); } if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`); return j; }
async function serverStatus() { if (!isLocalHost()) return null; try { return await getJSON('/api/llm/status'); } catch { return null; } }
async function restoreEngine() {
  const C = A().CFG;
  if (C.engine === 'openai' && C.api.base) A().setEngine('openai', `API · ${C.api.model || new URL(C.api.base, location.href).host}`, C.ctx);
  else if (C.engine === 'server') { const s = await serverStatus(); if (s?.ready) A().setEngine('server', 'Yerel sunucu · ' + String(s.settings?.model || '').split(/[\\/]/).pop(), C.ctx); }
  /* tarayıcı modeli: son indirilen GGUF önbellekteyse yeniden indirmeden açılır (?nomodel ile atlanır) */
  else if (C.engine === 'wllama' && A().engine.kind === 'none' && !new URLSearchParams(location.search).has('nomodel')) A().restoreLastModel?.({ quiet: true });
}
function engineCard(onDone) {
  const C = A().CFG; const st = el('p', { className: 'stNote', id: 'engNote' });
  const upd = () => { const e = A().engine; st.textContent = e.kind === 'none' ? 'Şu an model yüklü değil.' : `Etkin: ${e.label || e.kind}`; };
  upd();
  /* tarayıcı */
  const browser = el('div', { className: 'stOpt' }, el('b', { textContent: 'Tarayıcıda model (WebAssembly / WebGPU)' }), el('small', { textContent: 'İnternetsiz çalışır; model bir kez indirilir. Telefonda küçük model önerilir.' }),
    el('div', { className: 'stBtns' }, btn('Model seç ve yükle', () => { C.engine = 'wllama'; A().saveCfg(); A().openModel(); onDone?.(); }, 'primary'), btn('Demo kipi (model yok)', () => { A().setEngine('demo', 'Demo kipi (model yok)'); upd(); onDone?.(); })));
  /* yerel sunucu */
  const srvBox = el('div', { className: 'stSrv' });
  const server = el('div', { className: 'stOpt' }, el('b', { textContent: 'Yerel sunucu (Class başlatıcısı)' }),
    el('small', { textContent: isLocalHost() ? 'windows.bat / linux.sh / mac.sh ile açtığın sunucunun LLM motorunu kullanır; bilgisayarın GPU’su ile çok daha hızlıdır.' : 'Bu sayfa GitHub Pages’ten açıldı. Yerel sunucu için Class’ı başlatıcıyla (windows.bat / linux.sh / mac.sh) aç; adres localhost olur.' }),
    srvBox);
  if (isLocalHost()) srvBox.append(el('div', { className: 'stBtns' }, btn('Sunucuya bağlan', () => connectServer(srvBox, upd)), btn('Model Merkezi', () => window.defterHub?.open('models'))));
  /* API sağlayıcıları (Gemini, OpenAI, OpenRouter, Groq) ve Ollama / LM Studio artık sohbetten ayarlanır (app.js: providerCard, modelsCard) */
  const api = el('div', { className: 'stOpt' }, el('b', { textContent: 'API ve Ollama / LM Studio' }), el('small', { textContent: 'Sohbetten ayarlanır: bir defterde “sağlayıcı seç”, “gemini anahtarımı kaydet” ya da “modelleri listele” yaz.' }));
  return [st, browser, server, api];
}
async function connectServer(box, upd) {
  box.replaceChildren(el('small', { className: 'stMsg', textContent: 'Sunucu yoklanıyor…' }));
  try {
    const [s, m] = await Promise.all([getJSON('/api/llm/status'), getJSON('/api/llm/models')]);
    const models = (m.models || []).map((x) => (typeof x === 'string' ? x : x.filename || x.name)).filter(Boolean);
    if (!models.length) { box.replaceChildren(el('small', { className: 'stMsg', textContent: 'Sunucuda dil modeli yok. app/llm-models klasörüne .gguf model koy ya da eski stüdyonun model indiricisiyle indir.' })); return; }
    const sel = el('select', { className: 'stIn', 'aria-label': 'Sunucu modeli' }, ...models.map((x) => el('option', { value: x, textContent: x, selected: String(s.settings?.model || '').endsWith(x) })));
    const msg = el('small', { className: 'stMsg', textContent: s.ready ? 'Sunucuda model hazır.' : 'Model seçip başlat.' });
    const go = btn(s.ready ? 'Bu modeli kullan' : 'Başlat ve kullan', async () => {
      const C = A().CFG; go.disabled = true; msg.textContent = 'Model yükleniyor (büyük modellerde 1-2 dakika sürebilir)…';
      try {
        const cur = String(s.settings?.model || '');
        if (!(s.ready && cur.endsWith(sel.value))) {
          await getJSON('/api/llm/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: sel.value, contextSize: C.ctx }) });
          for (let i = 0; i < 150; i++) { const t = await getJSON('/api/llm/status'); if (t.ready) break; if (t.error) throw new Error(t.error); await new Promise((r) => setTimeout(r, 1200)); }
        }
        C.engine = 'server'; A().saveCfg(); A().setEngine('server', 'Yerel sunucu · ' + sel.value, C.ctx); upd(); msg.textContent = 'Hazır. Sohbet artık yerel sunucuyla çalışır.';
      } catch (e) { msg.textContent = 'Başlatılamadı: ' + e.message; } finally { go.disabled = false; }
    }, 'primary');
    box.replaceChildren(sel, el('div', { className: 'stBtns' }, go), msg);
  } catch (e) { box.replaceChildren(el('small', { className: 'stMsg', textContent: 'Sunucuya ulaşılamadı: ' + e.message }), btn('Tekrar dene', () => connectServer(box, upd))); }
}

/* ---------- Ayarlar paneli ---------- */
let SET = null;
function openSettings(section) {
  if (!SET) SET = fsDialog('setDlg', '#Ayarlar');
  const { d, body } = SET; const C = A().CFG;
  const est = el('small', { textContent: 'Hesaplanıyor…' }), bar = el('i'), pct = el('b', { className: 'stPct', textContent: '—' });
  navigator.storage?.estimate?.().then((e) => {
    if (!e) { est.textContent = 'Bilinmiyor'; return; }
    const u = e.usage || 0, q = e.quota || 0, r = q ? u / q : 0;
    est.textContent = `${mb(u)} kullanılıyor · ${q ? mb(q) + ' alan var' : 'kota bilinmiyor'}`;
    pct.textContent = r && r < 0.001 ? '<%0,1' : '%' + (r * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
    bar.style.width = Math.max(1.5, Math.min(100, r * 100)) + '%';
  }).catch(() => (est.textContent = 'Bilinmiyor'));
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  const dataMsg = el('small', { className: 'stMsg', role: 'status' });
  const storeInfo = el('span', { className: 'stChip', textContent: 'Kontrol ediliyor…' }), persistChip = el('span', { className: 'stChip' });
  let unlinkRow = null;
  const refreshStore = async () => {
    const s = await classStorage.status().catch(() => ({ mode: 'none' }));
    storeInfo.textContent = s.mode === 'folder' ? `Klasör: ${s.name}${s.permission && s.permission !== 'granted' ? ' · izin: ' + s.permission : ''}` : s.mode === 'opfs' ? 'Tarayıcı dosya alanı (OPFS)' : 'Tarayıcıda (IndexedDB)';
    let p = s.persistent; if (p == null) { try { p = await navigator.storage?.persisted?.(); } catch {} }
    persistChip.textContent = p ? 'Kalıcı' : 'Kalıcı değil'; persistChip.classList.toggle('on', !!p);
    if (unlinkRow) unlinkRow.hidden = s.mode !== 'folder';
  };
  refreshStore();
  const writeBackup = async () => classStorage.write(classStorage.BACKUP_NAME, JSON.stringify(await A().exportAll()));
  file.onchange = async () => { const f = file.files[0]; if (!f) return; try { const n = await A().importAll(JSON.parse(await f.text())); dataMsg.textContent = `${n} kayıt geri yüklendi.`; } catch (e) { dataMsg.textContent = 'Yüklenemedi: ' + e.message; } file.value = ''; };
  const scr = () => `${innerWidth}×${innerHeight} · DPR ${devicePixelRatio} · ${innerWidth > innerHeight ? 'yatay' : 'dikey'} · ${matchMedia('(pointer:coarse)').matches ? 'dokunmatik' : 'fare'}${navigator.getGamepads && [...navigator.getGamepads()].some(Boolean) ? ' · oyun kolu bağlı' : ''}`;
  const diag = el('pre', { className: 'cite stDiag', textContent: A().diagnose() });
  const installed = !!window.defterShell?.standalone?.();
  body.replaceChildren(
    el('div', { className: 'stTop' }, el('h2', { textContent: 'Ayarlar' }), el('p', { className: 'muted', textContent: 'Görünüm, yapay zekâ motoru, sohbet ve veriler. Her şey yalnızca bu cihazda saklanır.' }),
      el('nav', { className: 'stNav' }, ...[['look', 'Görünüm'], ['engine', 'Motor'], ['chat', 'Sohbet'], ['data', 'Veri'], ['about', 'Hakkında'], ['device', 'Cihaz']].map(([k, l]) => btn(l, () => body.querySelector('#st-' + k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 'sm')))),
    card('look', ICO.look, 'Görünüm',
      row('Tema', seg('Tema', [['dark', 'Koyu'], ['light', 'Açık'], ['system', 'Cihaz']], A().getTheme(), (v) => A().setTheme(v))),
      row('Yazı ve arayüz boyutu', seg('Boyut', [[0.9, 'Küçük'], [1, 'Normal'], [1.1, 'Büyük'], [1.2, 'Çok büyük']], lsGet('class-zoom', 1), (v) => { lsSet('class-zoom', v); applyPrefs(); })),
      ...(window.defterDock?.wide() ? [row('Pencere düzeni', seg('Pencere düzeni', [['off', 'Klasik'], ...Object.entries(window.defterDock.WS).map(([k, w]) => [k, w.t])], window.defterDock.enabled() ? window.defterDock.ws() : 'off', (v) => { if (v === 'off') window.defterDock.setOn(false); else { window.defterDock.setWs(v); window.defterDock.setOn(true); } }), 'Krita gibi: sekmeleri sürükle, böl, yüzdür. Düzen yatay ve dikey için ayrı saklanır.')] : []),
      ...(window.defterSlide && innerWidth <= 900 ? [row('Telefonda paneller', seg('Telefonda paneller', [['on', 'Kayan'], ['off', 'Sekmeler']], window.defterSlide.enabled() ? 'on' : 'off', (v) => window.defterSlide.set(v === 'on')), 'Kayan: Stüdyo (Görsel, Ses, Yazıya dök…), Kaynaklar ve notlar alttan açılır, aşağı kaydırınca kapanır; Araçlar (Sesli özet, Quiz…) sohbetin üstündeki satırda.')] : []),
      sw('Animasyonlar', lsGet('class-motion', 'auto') !== 'off', (on) => { lsSet('class-motion', on ? 'auto' : 'off'); applyPrefs(); }, 'Kapalıyken kaydırma belirmesi ve geçişler durur'),
      sw('Ayna (sağdan sola)', document.documentElement.dir === 'rtl', (on) => { document.documentElement.dir = on ? 'rtl' : 'ltr'; try { localStorage.setItem('class-dir', on ? 'rtl' : 'ltr'); } catch {} }),
      sw('CLASS & SAVED şeridi', !(lsGet('class-ntf-x', 0) > Date.now() - 864e5), (on) => { lsSet('class-ntf-x', on ? 0 : Date.now() + 3650 * 864e5); }, 'Ana sayfanın üstündeki bağlantı şeridi (yenileyince uygulanır)')),
    card('engine', ICO.cpu, 'Yapay zekâ motoru', ...engineCard()),
    card('chat', ICO.chat, 'Sohbet',
      row('Yaratıcılık (sıcaklık)', range(0, 1.5, 0.05, C.temperature, (v) => v.toFixed(2), (v) => { C.temperature = v; A().saveCfg(); }), 'Düşük: kaynağa sadık · Yüksek: daha serbest'),
      row('En uzun cevap', range(128, 4096, 64, C.maxTokens, (v) => v + ' token', (v) => { C.maxTokens = v; A().saveCfg(); })),
      row('Bağlam (sunucu / API)', seg('Bağlam', [[4096, '4K'], [8192, '8K'], [16384, '16K'], [32768, '32K']], C.ctx, (v) => { C.ctx = v; A().saveCfg(); if (['server', 'openai'].includes(A().engine.kind)) A().engine.nctx = v; }), 'Daha çok kaynak parçası sığar; model desteklemeli'),
      el('div', { className: 'stRow stCol' }, el('span', { className: 'stL' }, el('b', { textContent: 'Ek talimat (sistem)' }), el('small', { textContent: 'Her cevapta uygulanır. Ör. “Kısa cevap ver, madde madde yaz.”' })),
        (() => { const t = el('textarea', { className: 'stIn', rows: 3, value: C.sys, maxLength: 1200, placeholder: 'İsteğe bağlı' }); t.oninput = () => { C.sys = t.value; A().saveCfg(); }; return t; })()),
      sw('Enter ile gönder', C.enterSend, (on) => { C.enterSend = on; A().saveCfg(); }, 'Kapalıyken Ctrl+Enter gönderir, Enter yeni satır açar')),
    card('data', ICO.data, 'Veri ve yedek',
      el('div', { className: 'stMeter' },
        el('div', { className: 'stMeterH' }, el('span', { className: 'tIc', innerHTML: ICO.disk }), el('span', { className: 't' }, el('b', { textContent: 'Bu cihazda' }), est), pct),
        el('div', { className: 'stBar', role: 'presentation' }, bar),
        el('div', { className: 'stChips' }, storeInfo, persistChip)),
      group('Yedek',
        item(ICO.down, 'Yedeği indir', 'Tüm defterler, kaynaklar, notlar ve sohbetler · .json', async () => { const o = await A().exportAll(); const u = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: 'application/json' })); const a = el('a', { href: u, download: `class-yedek-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); dataMsg.textContent = 'Yedek indirildi.'; }),
        item(ICO.up, 'Yedeği yükle', 'İndirdiğin .json yedeğini geri yükle', () => file.click()),
        item(ICO.folderOut, 'Klasöre yedekle', 'Seçili depolama yerine yedek yaz', async () => { try { const r = await writeBackup(); dataMsg.textContent = `Yedek yazıldı: ${r.name} (${r.mode}).`; } catch (e) { dataMsg.textContent = 'Yazılamadı: ' + (e?.message || e); } }),
        item(ICO.folderIn, 'Klasörden yedeği yükle', 'Depolama yerindeki son yedeği geri yükle', async () => { try { const n = await A().importAll(JSON.parse(await classStorage.read(classStorage.BACKUP_NAME))); dataMsg.textContent = `${n} kayıt geri yüklendi.`; } catch (e) { dataMsg.textContent = 'Okunamadı: ' + (e?.message || e); } })),
      group('Depolama yeri',
        typeof globalThis.showDirectoryPicker === 'function' ? item(ICO.folder, 'Klasör seç', 'Veriler bilgisayarındaki bir klasöre de yazılsın', async () => { try { const s = await classStorage.pickFolder(); await writeBackup(); dataMsg.textContent = `${s.name} kalıcı alan oldu; yedek klasöre yazıldı.`; await refreshStore(); } catch (e) { dataMsg.textContent = 'Klasör seçilemedi: ' + (e?.message || e); } }) : null,
        typeof globalThis.showDirectoryPicker === 'function' ? (unlinkRow = item(ICO.folderX, 'Klasörü kaldır', 'Bağlantıyı kopar; veriler tarayıcıda kalır', async () => { await classStorage.clear(); dataMsg.textContent = 'Klasör bağlantısı kaldırıldı; veriler tarayıcıda kaldı.'; await refreshStore(); })) : null,
        navigator.storage?.getDirectory ? item(ICO.disk, 'Tarayıcı dosya alanını kullan', 'OPFS: tarayıcının bu siteye ayırdığı özel alan', async () => { try { await classStorage.useOpfs(); await writeBackup(); dataMsg.textContent = 'Tarayıcı depolaması seçildi; yedek yazıldı.'; await refreshStore(); } catch (e) { dataMsg.textContent = 'OPFS kullanılamadı: ' + (e?.message || e); } }) : null,
        item(ICO.lock, 'Kalıcı depolama iste', 'Tarayıcı yer açarken verilerini silmesin', async () => { const ok = await classStorage.requestPersistent(); dataMsg.textContent = ok ? 'Tarayıcı verileri kalıcı tutacak.' : 'Tarayıcı izin vermedi (uygulamayı kurmak yardımcı olur).'; await refreshStore(); })),
      group('Tehlikeli', item(ICO.trash, 'Tüm verileri sil', 'Defterler, kaynaklar, notlar ve sohbetler bu cihazdan silinir · geri alınamaz', async () => {
          if (!confirm('Tüm not defterleri, kaynaklar, notlar ve sohbetler bu cihazdan silinsin mi? Geri alınamaz.')) return;
          try {
            await A().db?.close();
            await new Promise((res, rej) => {
              const r = indexedDB.deleteDatabase('defter');
              r.onsuccess = () => res();
              r.onerror = () => rej(r.error || new Error('Silme başarısız'));
              r.onblocked = () => rej(new Error('Başka bir sekme veritabanını açık tutuyor'));
            });
          }
          catch (e) { dataMsg.textContent = 'Silinemedi: ' + (e?.message || e) + ' (başka sekme açıksa kapatın).'; return; }
          try { Object.keys(localStorage).filter((k) => /^(class|defter)/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch {}
          location.reload();
        }, 'danger')),
      file, dataMsg),
    /* Hakkında: Veri ve yedek ile aynı düzen — üstte sürüm kutusu, altta simge karolu satırlar */
    card('about', ICO.info, 'Hakkında',
      el('div', { className: 'stMeter' },
        el('div', { className: 'stMeterH' }, el('span', { className: 'tIc', innerHTML: ICO.info }), el('span', { className: 't' }, el('b', { textContent: 'Class v' + VERSION }), el('small', { textContent: 'Kaynaklarınla çalışan not defteri · veriler yalnızca bu cihazda' }))),
        el('div', { className: 'stChips' }, ...['Yerel', 'Gizli', 'Açık kaynak'].map((t) => el('span', { className: 'stChip', textContent: t })),
          el('span', { className: 'stChip' + (installed ? ' on' : ''), textContent: installed ? 'Uygulama olarak kurulu' : 'Tarayıcıda açık' }))),
      group('Yardım',
        item(ICO.kbd, 'Klavye ve oyun kolu', 'Kısayollar, D-pad ve oyun kolu tuşları', () => window.defterHelp?.()),
        window.defterDock?.wide() ? item(ICO.dock, 'Pencere düzeni aç / kapat', 'Paneller sürüklenebilen pencerelere dönüşür', () => { d.close(); window.defterDock.toggle(); }) : null),
      group('Uygulama',
        installed ? null : item(ICO.inst, 'Uygulama olarak kur', 'Ana ekrana ekle, kendi penceresinde açılsın', () => { d.close(); window.defterShell?.install(); }),
        item(ICO.redo, 'Kurulumu yeniden başlat', 'İlk açılış sihirbazını baştan aç', () => { d.close(); openSetup(); })),
      group('Bağlantılar',
        item(ICO.code, 'GitHub', 'Aleyulala/Class · kaynak kodu, sürümler', null, '', 'https://github.com/Aleyulala/Class'))),
    card('device', ICO.dev, 'Cihaz',
      row('Ekran', el('small', { textContent: scr() })),
      diag, el('div', { className: 'stBtns' }, btn('Tanılamayı kopyala', () => navigator.clipboard?.writeText(diag.textContent)))));
  if (!d.open) d.showModal();
  if (section) setTimeout(() => body.querySelector('#st-' + section)?.scrollIntoView({ block: 'start' }), 60);
}

/* ---------- Kurulum sihirbazı (ilk açılış) ---------- */
let SU = null;
function openSetup() {
  if (!SU) SU = fsDialog('setupDlg', '#Kurulum');
  const { d, body } = SU; let step = 0;
  const mem = navigator.deviceMemory || 0, wasm = A().wasmWorks?.() ?? typeof WebAssembly === 'object', gpu = !!navigator.gpu;
  const rec = !wasm ? 'Bu tarayıcıda WebAssembly kapalı: model yerine yerel sunucu ya da API kullan (Chrome’da “JavaScript optimizer” açık olmalı).'
    : mem && mem <= 4 ? 'Önerilen (Google Edge Gallery): Gemma 3 270M IT (≈240 MB) veya Qwen2.5 0.5B (≈400 MB). Düşük bellekte en hızlı çalışan modeller.'
    : gpu ? 'Önerilen (Google Edge Gallery): Gemma 3 1B IT (≈750 MB) veya Gemma 3n E2B (≈2.8 GB, WebGPU ile çok hızlı).' : 'Önerilen (Google Edge Gallery): Gemma 3 270M IT (≈240 MB) veya Gemma 3 1B IT (≈750 MB, işlemci dostu).';
  const chip = (ok, t) => el('span', { className: 'suChip ' + (ok ? 'ok' : 'no'), textContent: (ok ? '✓ ' : '✕ ') + t });
  const steps = [
    () => [el('h2', { textContent: 'Class’a hoş geldin' }), el('p', { className: 'muted', textContent: 'Kaynaklarını yükle, onlarla sohbet et, özet, quiz, bilgi kartı ve zihin haritası çıkar. Her şey bu cihazda kalır. Önce görünümü seç.' }),
      row('Tema', seg('Tema', [['dark', 'Koyu'], ['light', 'Açık'], ['system', 'Cihaz']], A().getTheme(), (v) => A().setTheme(v))),
      row('Yazı boyutu', seg('Boyut', [[0.9, 'Küçük'], [1, 'Normal'], [1.1, 'Büyük']], lsGet('class-zoom', 1), (v) => { lsSet('class-zoom', v); applyPrefs(); }))],
    () => [el('h2', { textContent: 'Cihazın' }), el('p', { className: 'muted', textContent: 'Yapay zekânın bu cihazda nasıl çalışacağını belirlemek için kısa bir kontrol.' }),
      el('div', { className: 'suChips' }, chip(wasm, 'WebAssembly'), chip(gpu, 'WebGPU'), chip(mem === 0 || mem > 4, mem ? `Bellek ≈ ${mem} GB` : 'Bellek bilinmiyor'), chip(true, `${navigator.hardwareConcurrency || '?'} çekirdek`), chip(true, `${innerWidth}×${innerHeight}`)),
      el('p', { className: 'stNote', textContent: rec })],
    () => [el('h2', { textContent: 'Yapay zekâ motoru' }), el('p', { className: 'muted', textContent: 'Birini seç; sonra Ayarlar’dan değiştirebilirsin.' }), ...engineCard(() => {})],
    () => [el('h2', { textContent: 'Hazırsın' }), el('p', { className: 'muted', textContent: 'İlk not defterini oluştur, bir PDF ya da metin ekle ve soru sor. Ayarlar her zaman sağ üstteki dişlide.' }),
      el('div', { className: 'stBtns' }, btn('Yeni not defteri oluştur', () => { finish(); A().createNb(); }, 'primary'), btn('Ana sayfaya dön', () => finish()))],
  ];
  const dots = el('div', { className: 'suDots' }, ...steps.map(() => el('i')));
  const back = btn('Geri', () => go(step - 1)), next = btn('İleri', () => go(step + 1), 'primary'), skip = btn('Atla', () => finish());
  const box = el('div', { className: 'suBox' });
  function finish() { lsSet('class-setup-done', VERSION); d.close(); }
  function go(s) {
    step = Math.max(0, Math.min(steps.length - 1, s)); box.replaceChildren(...steps[step]());
    [...dots.children].forEach((x, i) => x.classList.toggle('on', i === step)); back.hidden = step === 0; next.hidden = step === steps.length - 1; skip.textContent = step === steps.length - 1 ? 'Kapat' : 'Atla';
  }
  body.replaceChildren(el('div', { className: 'suHead' }, el('span', { className: 'suLogo', textContent: 'C' }), dots), box, el('div', { className: 'suNav' }, back, skip, next));
  d.addEventListener('close', () => lsSet('class-setup-done', VERSION), { once: true });
  go(0); if (!d.open) d.showModal();
}

/* ---------- başlangıç ---------- */
function boot() {
  restoreEngine();
  const g = $('#gearBtn'); if (g) { g.onclick = (e) => { e.preventDefault(); e.stopImmediatePropagation(); openSettings(); }; g.title = 'Ayarlar'; g.setAttribute('aria-label', 'Ayarlar'); }
  const tb = $('#tuneBtn'); if (tb) tb.onclick = () => openSettings('engine');
  window.defterSettings = { open: openSettings, setup: openSetup };
  if (!lsGet('class-setup-done', 0) && !new URLSearchParams(location.search).has('nosetup')) {
    const ck = $('#cookieDlg'); const start = () => setTimeout(() => { if (!document.querySelector('dialog[open]')) openSetup(); }, 400);
    if (ck?.open) ck.addEventListener('close', start, { once: true }); else start();
  }
}
if (window.defterApp) boot(); else document.addEventListener('defter-ready', boot, { once: true });
