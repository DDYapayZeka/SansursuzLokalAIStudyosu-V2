// Class — tarayıcıda çalışan, kaynaklarla sohbet eden yerel yapay zekâ arayüzü.
// Motor: tarayıcıda wllama (WASM/WebGPU), kendi bilgisayarındaki yerel sunucu ya da seçtiğin OpenAI uyumlu API.
// Veriler bu cihazda saklanır; yalnızca seçtiğin motora/sunucuya gönderilir.

import { readDoc, toWav16k, DOC_RX, MEDIA_RX } from './extract.js';
import { TYPES, parseJson, normalize, demo } from './rich.js';
import { renderOutput } from './viewers.js';
import { card as mediaCard } from './player.js';
import { sheetize, phone } from './sheet.js';
import { createAgent } from './agent.js';
import { alternateRoles, isLocalBase } from './roles.js';
import { cloudErrorMessage, geminiFallback, isGeminiBase, engineSide, SIDE_NAME, GEMINI_IMAGE_MODEL, PROVIDER_PRESETS } from './providers.js';
import { parseSettingCommand, findSecret, redactSecrets, YES_RX, NO_RX, AGENT_RX, AI_RX, parseSideSwitch, PROVIDER_NAMES, agentLabel, accusative, agentKind, jobName, slideIntent } from './chatcmd.js';
import { createUsage, mountUsageHome, mountRamPanel, estimateTokens } from './usage.js';
import { createPerf } from './perf.js';
import { LANGUAGES, detectLanguage, chunkCode, codeHtml } from './code.js';
import { createStopGuard, raceAbort } from './stop.js';
import { editRequest } from './agents/intent.js';
import { parseJarvis, pickMmproj, screenNote, todoAdd, todoFind, todoMarkdown, todoSummary, planSteps } from './jarvis.js';
import { trRestore, toolMatch, hubMatch, studioOpen, natMatch, STT_BARE, URL_ADD, URL_VERB, CONV_RX, torrentIntent, waybackIntent, sourceIntent } from './agents/route.js';
import { syncNote } from './srcadd.js';
import { identifyFile, describeFile } from './agents/filekind.js';
import { srcClass, srcUrl, srcLink, srcMeta, srcMatch } from './srcmeta.js';
import { notify } from './notify.js';
import { mountSrcEdit } from './srcedit.js';
import { extractDoi, citeHtml } from './citation.js';
import { researchNode, SI as SCI_IC } from './research-ui.js';
import { sciIntent, MODES as SCI_MODES } from './scholar.js';

const $ = (s, r = document) => r.querySelector(s);
/* Telefon klavyesi: Android Chrome (108+) ve iOS Safari klavye açılınca yalnız görünür alanı (visualViewport)
   küçültür; sabit (position:fixed) alt pencereler klavyenin arkasında kalır, tarayıcı yazı kutusunu göstermek için
   sayfayı kaydırır ve ekran zıplar. Burada görünür alanın yüksekliği (--vvh) ve klavyenin kapladığı alt pay
   (--vvBottom) CSS'e verilir; klavye açıkken <html class="kbOpen"> olur ve alt pencereler klavyenin üstüne oturur. */
(() => {
  const vv = window.visualViewport, root = document.documentElement;
  const NOKB = /^(checkbox|radio|range|button|submit|reset|file|color|image|hidden)$/i;
  const editable = (e) => !!e && (e.isContentEditable || e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !NOKB.test(e.type || '')));
  let prev = '';
  const set = () => {
    const H = Math.max(root.clientHeight || 0, innerHeight); /* sabit öğelerin dayandığı yerleşim alanı (adres çubuğu gizliyken büyür) */
    const zoom = vv ? vv.scale || 1 : 1;
    const h = vv ? (zoom > 1.05 ? H : vv.height) : innerHeight; /* iki parmakla yakınlaştırınca sayfa küçülmesin */
    const below = vv && zoom <= 1.05 ? Math.max(0, Math.round(H - vv.height - vv.offsetTop)) : 0;
    const kb = !!vv && zoom <= 1.05 && H - vv.height > 120 && editable(document.activeElement);
    const key = `${Math.round(h)}|${below}|${kb}`;
    if (key === prev) return; prev = key;
    root.style.setProperty('--vvh', Math.round(h) + 'px');
    root.style.setProperty('--vvBottom', below + 'px');
    root.classList.toggle('kbOpen', kb);
  };
  /* Pencere içindeki yazı kutusu klavye yerleştikten sonra görünür alanda değilse yalnız pencerenin kaydırma alanı
     kaydırılır (scrollIntoView taşması gizli pencerenin kendisini de kaydırıp tutamacı/alt çubuğu kaydırabiliyordu) */
  const scroller = (e) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n; } return null; };
  const reveal = (e) => {
    if (!editable(e) || !e.isConnected || document.activeElement !== e) return;
    if (!e.closest('dialog[open], .cSheet, .hubSheet')) return;
    const sc = scroller(e); if (!sc) return;
    const r = e.getBoundingClientRect(), s = sc.getBoundingClientRect();
    const vt = vv ? vv.offsetTop : 0, top = Math.max(s.top, vt), bot = Math.min(s.bottom, vt + (vv ? vv.height : innerHeight));
    if (bot - top < 40 || (r.top >= top + 8 && r.bottom <= bot - 8)) return;
    sc.scrollTop += r.height > (bot - top) * 0.6 ? r.top - top - 8 : r.top + r.height / 2 - (top + bot) / 2;
  };
  let tmr = 0;
  const settle = (e) => { clearTimeout(tmr); tmr = setTimeout(() => { set(); reveal(e || document.activeElement); }, 320); };
  set();
  if (vv) { vv.addEventListener('resize', () => { set(); settle(); }); vv.addEventListener('scroll', set); }
  else window.addEventListener('resize', set);
  document.addEventListener('focusin', (ev) => { set(); if (editable(ev.target)) settle(ev.target); });
  document.addEventListener('focusout', () => setTimeout(set, 60));
})();
/* Stüdyo simgeleri: Görsel / Ses şeridiyle aynı çizgi stili */
const sic = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SIC = {
  podcast: sic('<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><rect x="2.5" y="14" width="5" height="7" rx="2"/><rect x="16.5" y="14" width="5" height="7" rx="2"/>'),
  map: sic('<circle cx="12" cy="12" r="2.6"/><circle cx="4.5" cy="5" r="2"/><circle cx="19.5" cy="5" r="2"/><circle cx="4.5" cy="19" r="2"/><circle cx="19.5" cy="19" r="2"/><path d="m6.2 6.4 3.9 3.8m7.7-3.8-3.9 3.8m-7.7 7.2 3.9-3.8m7.7 3.8-3.9-3.8"/>'),
  infographic: sic('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.5 16.5v-3M12 16.5v-9M16.5 16.5v-5.5"/>'),
  cards: sic('<rect x="3" y="7" width="13" height="14" rx="3"/><path d="M7 3.5h10.5A3.5 3.5 0 0 1 21 7v10.5"/>'),
  quiz: sic('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12.5 2.8 2.8L16.5 9"/>'),
  ozet: sic('<path d="M14 3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
  fikir: sic('<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>'),
  sss: sic('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .9-1 1.6v.4M12 17h.01"/>'),
  rehber: sic('<path d="M4 19V6a3 3 0 0 1 3-3h13v14H7a3 3 0 0 0-3 3 2 2 0 0 0 2 2h14"/><path d="M9 7.5h7M9 11h4.5"/>'),
  note: sic('<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m14.5 7.5 3 3"/>'),
};
const NOTE_IC = { '📄': 'ozet', '💡': 'fikir', '❓': 'sss', '📚': 'rehber' };
/* Kaynak kartı simgeleri (tür sınıfı: srcmeta.js srcClass; renkleri style.css [data-k]) */
const KIC = {
  pdf: sic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 16.5h4.5"/>'),
  web: sic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  media: sic('<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>'),
  slides: sic('<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M12 16v4M8 20h8"/>'),
  sheet: sic('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M3 14.5h18M9 4v16"/>'),
  doc: sic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 12h7M8.5 15h7M8.5 18h4"/>'),
  book: sic('<path d="M4 19V6a3 3 0 0 1 3-3h13v14H7a3 3 0 0 0-3 3 2 2 0 0 0 2 2h14"/><path d="M9 7.5h7"/>'),
  paper: sic('<path d="m2.5 9 9.5-5 9.5 5-9.5 5z"/><path d="M6.5 11.2V16c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.8M21.5 9v5"/>'),
  text: sic('<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>'),
  code: sic('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'),
  file: sic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
};
const noteIc = (n) => SIC[NOTE_IC[n.icon]] || SIC.note;
const el = (t, props = {}, ...kids) => { const e = Object.assign(document.createElement(t), props); kids.flat().forEach((k) => e.append(k)); return e; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const params = new URLSearchParams(location.search);
const MOBILE = matchMedia('(pointer: coarse)').matches || innerWidth <= 900 || (navigator.deviceMemory && navigator.deviceMemory <= 4);

/* ---------------- Simgeler, açılır menü, tema ---------------- */
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const IC = {
  speak: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>'), refresh: svg('<path d="M20 11a8 8 0 0 0-14.9-3M4 5v4h4M4 13a8 8 0 0 0 14.9 3M20 19v-4h-4"/>'), star: svg('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'), expand: svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  menu: svg('<polyline points="2 17 7 12 2 7"/><path d="M8 5h14M12 12h10M8 19h14"/>'), install: svg('<path d="M12 3v12M7 10l5 5 5-5M5 19h14"/>'), win: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/>'), min: svg('<path d="M6 12h12"/>'), max: svg('<rect x="5" y="5" width="14" height="14" rx="2"/>'),
  back: svg('<path d="M19 12H5M12 19l-7-7 7-7"/>'), search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'), chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/>'),
  share: svg('<path d="M12 16V4M7 9l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>'), more: svg('<circle cx="12" cy="5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  caret: svg('<path d="M6 9l6 6 6-6"/>', 'width="16" height="16"'), sort: svg('<path d="M4 7h16M7 12h10M10 17h4"/>'), close: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  layers: svg('<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>'), globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', 'width="18" height="18"'), paste: svg('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 10h7M8.5 13.5h7M8.5 17h4"/>', 'width="18" height="18"'), tune: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>', 'width="18" height="18"'), up: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  stop: svg('<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>'), pin: svg('<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/>', 'width="18" height="18"'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>', 'width="18" height="18"'), check: svg('<path d="M5 12l5 5 9-10"/>', 'width="18" height="18"'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>', 'width="18" height="18"'), trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 'width="18" height="18"'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 'width="18" height="18"'),
  moon: svg('<path d="M21 13a8 8 0 1 1-10-10 7 7 0 0 0 10 10z"/>', 'width="18" height="18"'), auto: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', 'width="18" height="18"'),
  cpu: svg('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>', 'width="18" height="18"'),
  smile: svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14s1.2 2 3.5 2 3.5-2 3.5-2M9 9.5h.01M15 9.5h.01"/>', 'width="16" height="16"'),
  reply: svg('<path d="M10 8 5 12.5l5 4.5"/><path d="M5 12.5h9a5 5 0 0 1 5 5V19"/>', 'width="16" height="16"'),
  clip: svg('<path d="m20 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.4 3.4 0 0 1 4.8 4.8l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7"/>', 'width="20" height="20"'),
  jump: svg('<path d="M7 17 17 7M9 7h8v8"/>', 'width="14" height="14"'),
  quote: svg('<path d="M7 7h4v4c0 3-1.5 5-4 6"/><path d="M14 7h4v4c0 3-1.5 5-4 6"/>'),
  book: svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 7h7M9 11h5"/>'),
  pdf: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', 'width="22" height="22" style="color:#ef4444"'), txt: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
};
document.querySelectorAll('[data-ic]').forEach((n) => (n.innerHTML = IC[n.dataset.ic] || ''));
function applyTheme(t) { const r = document.documentElement; if (t === 'light' || t === 'dark') r.setAttribute('data-theme', t); else r.removeAttribute('data-theme'); }
const getTheme = () => { try { return localStorage.getItem('defter-theme') || 'dark'; } catch { return 'dark'; } };
const setTheme = (t) => { try { localStorage.setItem('defter-theme', t); } catch {} applyTheme(t); };
applyTheme(getTheme());
try { if (localStorage.getItem('class-dir') === 'rtl') document.documentElement.dir = 'rtl'; } catch {}

let openMenu = null;
function closeMenu() { document.querySelector('.menuScrim')?.remove(); if (openMenu) { openMenu.el.remove(); openMenu.anchor.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', openMenu.out, true); document.removeEventListener('keydown', openMenu.key, true); openMenu = null; } }
function showMenu(anchor, items, { align = 'right', title, body } = {}) {
  const same = openMenu && openMenu.anchor === anchor; closeMenu(); if (same) return;
  const m = el('div', { className: 'menu', role: 'menu' });
  sheetize(m, { title: title || anchor.getAttribute('aria-label') || anchor.title || '', close: () => { if (openMenu?.el === m) closeMenu(); } });
  items.forEach((it) => {
    if (it === '-') { m.append(el('hr')); return; }
    const b = el('button', { type: 'button', role: 'menuitem', className: it.danger ? 'danger' : '' }, el('span', { className: 'mi', innerHTML: it.icon ? IC[it.icon] : '' }), el('span', { className: 'ml' }, it.label, it.sub ? el('small', { textContent: it.sub }) : ''), it.check ? el('span', { className: 'mc', innerHTML: IC.check }) : '');
    b.onclick = () => { closeMenu(); it.run(); }; m.append(b);
  });
  if (body) m.append(body);
  const scrim = el('div', { className: 'menuScrim', onclick: closeMenu });
  document.body.append(scrim, m);
  anchor.setAttribute('aria-expanded', 'true');
  const out = (e) => { if (!m.contains(e.target) && !anchor.contains(e.target)) closeMenu(); };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); anchor.focus(); } };
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true);
  openMenu = { el: m, anchor, out, key }; (m.querySelector('button') || m).focus?.();
}

/* ---------------- Depolama (IndexedDB) ---------------- */
const DB = (() => {
  let p;
  const open = () => (p ||= new Promise((res, rej) => {
    try {
      const r = indexedDB.open('defter', 3);
      r.onupgradeneeded = () => { const d = r.result; for (const n of ['sources', 'notes', 'notebooks', 'outputs']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv', { keyPath: 'key' }); };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); p = null; }; res(d); };
      r.onerror = () => rej(r.error || new Error('Veritabanı açılamadı'));
      r.onblocked = () => rej(new Error('Veritabanı başka bir sekmede açık; o sekmeyi kapatıp tekrar dene.'));
    } catch (e) { rej(e); }
  }));
  const tx = async (s, mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      let t; try { t = d.transaction(s, mode); } catch (e) { return rej(e); }
      let out; try { out = fn(t.objectStore(s)); } catch (e) { try { t.abort(); } catch {} return rej(e); }
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error || new Error('Veritabanı işlemi başarısız'));
      t.onabort = () => rej(t.error || new Error('Veritabanı işlemi iptal edildi (depolama dolu olabilir)'));
    });
  };
  return {
    all: (s) => tx(s, 'readonly', (st) => st.getAll()),
    put: (s, v) => tx(s, 'readwrite', (st) => st.put(v)),
    del: (s, k) => tx(s, 'readwrite', (st) => st.delete(k)),
    keys: (s) => tx(s, 'readonly', (st) => st.getAllKeys()),
    clear: (s) => tx(s, 'readwrite', (st) => st.clear()),
    get: async (k) => { const r = await tx('kv', 'readonly', (st) => st.get(k)); return r ? r.value : undefined; },
    set: (k, value) => tx('kv', 'readwrite', (st) => st.put({ key: k, value })),
    close: async () => { const d = await p; p = null; try { d?.close(); } catch {} },
  };
})();

const usage = createUsage(DB);
const perf = createPerf();

/* ---------------- Metin işleme / arama ---------------- */
const STOP = new Set('ve veya ile için bir bu şu o da de mi mı mu mü ne nasıl neden hangi gibi daha çok en ki ise ama fakat ya the of and to in is a an'.split(' '));
const norm = (s) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '');
const tokens = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1 && !STOP.has(t)).map((t) => t.slice(0, 5)); // Türkçe ekler için ön ek eşleşmesi

function chunkText(text, max = 900, language = null) {
  if (language) return chunkCode(text, max, language);
  const paras = text.replace(/\r/g, '').split(/\n{2,}/).map((p) => p.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  const out = []; let cur = '';
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (const p of paras) {
    if (p.length > max) { push(); const sents = p.split(/(?<=[.!?…])\s+/); for (const s of sents) { if ((cur + ' ' + s).length > max) push(); cur += (cur ? ' ' : '') + s; } push(); continue; }
    if ((cur + '\n\n' + p).length > max) push();
    cur += (cur ? '\n\n' : '') + p;
  }
  push();
  return out;
}

function search(query, sources, k = 6) {
  const chunks = [];
  for (const s of sources) {
    const lang = s.lang || detectLanguage(s.title, s.text)?.id;
    chunkText(s.text, 900, lang).forEach((t, i) => chunks.push({ src: s, i, text: t, tf: null }));
  }
  const qt = [...new Set(tokens(query))];
  if (!chunks.length) return [];
  const N = chunks.length; let avg = 0;
  chunks.forEach((c) => { const tk = tokens(c.text); c.len = tk.length; avg += c.len; const tf = new Map(); tk.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1)); c.tf = tf; });
  avg /= N || 1;
  const df = new Map(); qt.forEach((t) => df.set(t, chunks.reduce((n, c) => n + (c.tf.has(t) ? 1 : 0), 0)));
  const k1 = 1.4, b = 0.75;
  chunks.forEach((c) => { c.score = qt.reduce((sc, t) => { const f = c.tf.get(t) || 0; if (!f) return sc; const idf = Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5)); return sc + idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.len) / avg))); }, 0); });
  let ranked = chunks.filter((c) => c.score > 0).sort((a, b2) => b2.score - a.score).slice(0, k);
  if (!ranked.length) ranked = chunks.slice(0, Math.min(k, 3)); // eşleşme yoksa kaynakların başı
  return ranked;
}

function esc(s) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function md(text) {
  const lines = String(text ?? '').split('\n'); let html = '', list = null, fence = '', codeLines = [];
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[(\d{1,2})\]/g, '<span class="cite-chip" role="button" tabindex="0" data-n="$1" title="Kaynağı göster">$1</span>');
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  const renderCode = (hint, code) => {
    const key = String(hint || '').toLowerCase();
    const lang = LANGUAGES.find((l) => l.id === key || l.label.toLowerCase() === key || l.ext.includes(key)) || detectLanguage('', code);
    html += codeHtml(code, lang, lang?.label || hint || 'Kod');
  };
  for (const raw of lines) {
    const fl = raw.match(/^\s*```([\w+-]*)\s*$/);
    if (fl) {
      if (fence) { renderCode(fence, codeLines.join('\n')); fence = ''; codeLines = []; }
      else { close(); fence = fl[1] || ''; codeLines = []; }
      continue;
    }
    if (fence) { codeLines.push(raw.replace(/\r$/, '')); continue; }
    const l = raw.trimEnd(); let m;
    if ((m = l.match(/^\s*#{1,4}\s+(.*)/))) { close(); html += `<h4>${inline(m[1])}</h4>`; }
    else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*(\d+)[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[2])}</li>`; }
    else if (!l.trim()) close();
    else { close(); html += `<p>${inline(l)}</p>`; }
  }
  close();
  if (fence) renderCode(fence, codeLines.join('\n'));
  return html;
}

/* ---------------- Dosya okuma ---------------- */
async function readPdf(file) {
  const pdfjs = await import('./vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out += tc.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+\n/g, '\n') + '\n\n';
  }
  return out;
}
/* Yerel sunucu Whisper: ses/video → yazı (gerekirse konuşma motorunu başlatır) */
async function srvJSON(url, opt) { const r = await fetch(url, opt); const t = await r.text(); let j = {}; try { j = JSON.parse(t || '{}'); } catch { throw new Error('Yerel sunucu yok ya da geçersiz yanıt (Class’ı başlatıcıyla açın).'); } if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`); return j; }
async function transcribe(blob, { language = 'auto', name = 'ses.wav', onPhase } = {}) {
  const H = window.defterHub;
  if ((await H?.gen?.route?.('stt')) === 'api') { onPhase?.(isLocalBase(CFG.api.base) ? 'Ajan (yerel API) yazıya döküyor…' : 'Yapay zekâ yazıya döküyor…'); return H.gen.transcribe(blob, { language, name }); }
  onPhase?.('Ses çözülüyor…'); const wav = await toWav16k(blob);
  let st = {}; try { st = await srvJSON('/api/speech/status'); } catch (e) { throw new Error('Ses ve video için yerel sunucu gerekir (Whisper). Class’ı windows.bat / linux.sh / mac.sh ile açın.'); }
  let model = st.settings?.model || '';
  if (!st.ready) {
    const ms = (await srvJSON('/api/speech/models')).models || []; const m = ms.find((x) => x.installed !== false) || ms[0];
    if (!m) throw new Error('Sunucuda konuşma (Whisper) modeli yok. Stüdyolar > Modeller’den indirin.');
    model = m.filename || m.id || m.name; onPhase?.('Konuşma motoru başlatılıyor…');
    await srvJSON('/api/speech/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, language }) });
  }
  onPhase?.('Yazıya dökülüyor…');
  const q = new URLSearchParams({ language, filename: name.replace(/\.[^.]+$/, '') + '.wav', ...(model ? { model } : {}) });
  const j = await srvJSON('/api/speech/transcribe?' + q, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav });
  return String(j.transcription?.text || '').trim();
}
async function readFile(file) {
  if (/\.torrent$/i.test(file.name) || file.type === 'application/x-bittorrent') return (await (await import('./srcadd-ui.js')).torrentFileText(file)).text;
  if (DOC_RX.test(file.name)) return readDoc(file);
  if (MEDIA_RX.test(file.name) || /^(audio|video)\//.test(file.type)) return transcribe(file, { name: file.name, onPhase: (t) => toast(`${file.name}: ${t}`) });
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return readPdf(file);
  const t = await file.text();
  if (/\.html?$/i.test(file.name)) { const d = new DOMParser().parseFromString(t, 'text/html'); d.querySelectorAll('script,style,nav,footer').forEach((n) => n.remove()); return d.body.textContent.replace(/\n{3,}/g, '\n\n'); }
  return t;
}

/* ---------------- Model motoru (Google AI Edge Gallery GGUF + Kodlama) ---------------- */
const PRESETS = [
  { id: 'g270', name: 'Gemma 3 270M IT (Google Edge · En Küçük)', note: '≈240 MB · Google Edge Gallery en hafif, anında açılır', repo: 'unsloth/gemma-3-270m-it-GGUF', file: 'gemma-3-270m-it-Q4_K_M.gguf' },
  { id: 'g1b', name: 'Gemma 3 1B IT (Google Edge · Önerilen)', note: '≈750 MB · Google Edge Gallery varsayılan 1B sohbet', repo: 'unsloth/gemma-3-1b-it-GGUF', file: 'gemma-3-1b-it-Q4_K_M.gguf' },
  { id: 'g3n', name: 'Gemma 3n E2B IT (Google Edge · E2B)', note: '≈2.8 GB · Google Edge Gallery güçlü akıl yürütme', repo: 'unsloth/gemma-3n-E2B-it-GGUF', file: 'gemma-3n-E2B-it-Q4_K_M.gguf' },
  { id: 'g4b', name: 'Gemma 3 4B IT (Google Edge · 4B)', note: '≈2.5 GB · Google Edge Gallery araç ve sohbet modeli', repo: 'unsloth/gemma-3-4b-it-GGUF', file: 'gemma-3-4b-it-Q4_K_M.gguf' },
  /* Görür: aynı model + görüntü kodlayıcı (mmproj). Dosya adı indirirken depodan seçilir (pickMmproj); ekran/kamera/foto yerelde görülür */
  { id: 'g4v', name: 'Gemma 3 4B IT · Görür (ekran, kamera, foto)', note: '≈2.5 GB + ≈0.8 GB görüntü kodlayıcı · Jarvis ekran modunda ekranı yerelde görür (PC önerilir)', repo: 'unsloth/gemma-3-4b-it-GGUF', file: 'gemma-3-4b-it-Q4_K_M.gguf', vision: true },
  { id: 'q05', name: 'Qwen2.5 0.5B · Kodlama (Edge Mini)', note: '≈400 MB · Kodlama ve ultra hafif yerel özet', repo: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', file: 'qwen2.5-0.5b-instruct-q4_k_m.gguf' },
  { id: 'q15', name: 'Qwen2.5 1.5B · Kodlama (Edge Dengeli)', note: '≈1 GB · Kodlama ve Türkçe için dengeli', repo: 'Qwen/Qwen2.5-1.5B-Instruct-GGUF', file: 'qwen2.5-1.5b-instruct-q4_k_m.gguf' },
];
const engine = { kind: 'none', wllama: null, label: '', nctx: MOBILE ? 2048 : 4096, hardStopped: false };
/* Ayarlar (Ayarlar panelinden değişir; yalnızca bu tarayıcıda saklanır) */
const CFG_DEF = { temperature: 0.3, maxTokens: MOBILE ? 420 : 700, sys: '', enterSend: true, engine: 'wllama', ctx: MOBILE ? 2048 : 8192, agent: true, api: { base: '', key: '', model: '', provider: '' }, media: { image: '', tts: '', voice: '', voice2: '', stt: '' } };
const CFG = (() => { try { const c = JSON.parse(localStorage.getItem('class-cfg') || '{}'); return { ...CFG_DEF, ...c, api: { ...CFG_DEF.api, ...(c.api || {}) }, media: { ...CFG_DEF.media, ...(c.media || {}) } }; } catch { return { ...CFG_DEF, api: { ...CFG_DEF.api }, media: { ...CFG_DEF.media } }; } })();
function saveCfg() { try { localStorage.setItem('class-cfg', JSON.stringify(CFG)); } catch {} }
/* OpenAI uyumlu akış (yerel sunucu /api/llm/chat, LM Studio, Ollama, OpenRouter…): SSE "data:" satırları */
async function streamSSE(url, headers, body, { signal, onToken, base }) {
  const send = (model) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(model === body.model ? body : { ...body, model }), signal });
  /* Gemini 2.5 yeni anahtarlara kapalı (404): bir kez yedek modelle dene, kullanıcıya söyle */
  const { res, model: used, fellBack } = await geminiFallback(base, body.model, send);
  if (fellBack) toast(`${body.model} bu anahtarla kullanılamıyor (HTTP 404); ${used} ile devam edildi. Kalıcı yapmak için sohbete “modeli ${used} yap” yaz.`);
  if (!res.ok) { let t = ''; try { t = await res.text(); } catch {} throw Object.assign(new Error(cloudErrorMessage(t, res.status)), { status: res.status }); }
  if (typeof res.body?.getReader !== 'function' || !/event-stream/i.test(res.headers.get('content-type') || '')) {
    const j = await res.json().catch(() => ({}));
    const t = j?.choices?.[0]?.message?.content ?? j?.choices?.[0]?.delta?.content ?? j?.choices?.[0]?.text ?? j?.content ?? j?.response ?? '';
    if (t) onToken(typeof t === 'string' ? t : '');
    return;
  }
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  const take = (ev) => {
    const data = ev.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n').trim();
    if (!data) return false; if (data === '[DONE]') return true;
    try { const j = JSON.parse(data); const c = j.choices?.[0]; const t = c?.delta?.content ?? c?.message?.content ?? c?.text ?? j.content ?? j.response ?? ''; if (t) onToken(typeof t === 'string' ? t : ''); } catch {}
    return false;
  };
  for (;;) {
    const { done, value } = await rd.read(); buf += dec.decode(value || new Uint8Array(), { stream: !done });
    const evs = buf.split(/\r?\n\r?\n/); buf = evs.pop() || '';
    for (const ev of evs) if (take(ev)) { try { rd.cancel(); } catch {} return; }
    if (done) break;
  }
  if (buf.trim()) take(buf);
}

/** Cihaz / tarayıcı uygunluğu: model yüklemeden önce anlaşılır bir uyarı için */
const NO_WASM = 'Bu tarayıcıda WebAssembly çalışmıyor, bu yüzden model yüklenemez. Sık nedenler: tarayıcıda "JavaScript JIT / V8 optimizasyonu" kapalı (Chrome: Ayarlar → Site ayarları → JavaScript JIT; Android\'in Gelişmiş Koruma modu), iOS\'ta Lockdown (Kilitleme) modu, sertleştirilmiş tarayıcılar (Vanadium, Cromite, Tor gibi) ya da uygulama içi tarayıcılar. Güncel Chrome/Edge/Firefox\'u normal modda dene. Arayüzü modelsiz görmek için "Demo (model yok)" çalışır.';
function wasmWorks() {
  try { if (typeof WebAssembly === 'undefined') return false; new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); return true; }
  catch { return false; }
}
function capabilityNote() {
  if (!wasmWorks()) return { blocked: true, text: NO_WASM };
  const notes = [];
  if (!navigator.gpu) notes.push('Bu tarayıcıda WebGPU yok; model yalnızca işlemciyle çalışır ve yavaş olur.');
  if (navigator.deviceMemory && navigator.deviceMemory <= 4) notes.push('Cihaz belleği düşük görünüyor (≈' + navigator.deviceMemory + ' GB). "Gemma 3 270M IT" veya "Qwen2.5 0.5B" gibi en küçük Edge modelini seç.');
  return { blocked: false, text: notes.join(' ') };
}
async function getWllama() {
  if (!wasmWorks()) throw new Error(NO_WASM);
  if (engine.wllama) return engine.wllama;
  const mod = await import('./vendor/wllama/index.js');
  engine.wllama = new mod.Wllama({ default: new URL('./vendor/wllama/wllama.wasm', location.href).href }, mod.LoggerWithoutDebug ? { logger: mod.LoggerWithoutDebug } : {});
  return engine.wllama;
}

function hardStopWllama(w = engine.wllama) {
  if (!w) return false;
  if (engine.wllama === w) {
    engine.wllama = null;
    engine.kind = 'none';
    engine.hardStopped = true;
    setModelUi('', 'Model durduruldu — yeniden yükle');
  }
  try { Promise.resolve(w.exit?.()).catch(() => {}); } catch {}
  return true;
}

async function chatStream(messages, { maxTokens = CFG.maxTokens, temperature = CFG.temperature, signal, onToken, onUsage, demo, responseFormat, model } = {}) {
  let out = '';
  const emit = (t) => { if (signal?.aborted) return; out += t || ''; onToken?.(t); };
  const done = async () => {
    if (!onUsage) return;
    const input = Array.isArray(messages) ? messages.map((m) => m.content || '').join('\n') : '';
    try {
      const [prompt, completion] = await Promise.all([perf.count(input), perf.count(out)]);
      onUsage({ prompt, completion, engine: perf.state().mode });
    } catch {
      try { onUsage({ prompt: estimateTokens(input), completion: estimateTokens(out) }); } catch {}
    }
  };
  try {
    if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');
    /* yerel şablonlar (Gemma…) rolleri sıkı ister: system ilk kullanıcı mesajına katılır, roller sırayla gider */
    if (engine.kind === 'server') return await streamSSE('/api/llm/chat', {}, { messages: alternateRoles(messages), stream: true, temperature, max_tokens: maxTokens, ...(responseFormat ? { response_format: responseFormat } : {}) }, { signal, onToken: emit });
    if (engine.kind === 'openai') {
      const base = CFG.api.base.replace(/\/+$/, '');
      return await streamSSE(base + '/chat/completions', CFG.api.key ? { Authorization: 'Bearer ' + CFG.api.key } : {}, { model: model || CFG.api.model || undefined, messages: alternateRoles(messages, { foldSystem: isLocalBase(base) }), stream: true, temperature, max_tokens: maxTokens, ...(responseFormat ? { response_format: responseFormat } : {}) }, { signal, onToken: emit, base });
    }
    if (engine.kind === 'demo') {
      const text = demo || 'Demo kipi: model yüklü değil.';
      for (let i = 0; i < text.length; i += 6) { if (signal?.aborted) break; emit(text.slice(i, i + 6)); await new Promise((r) => setTimeout(r, 12)); }
      return;
    }
    if (engine.kind === 'godmode' && !engine.wllama) {
      const lastUser = [...(messages || [])].reverse().find((x) => x.role === 'user')?.content || '';
      const rs = await window.defterGodmode?.runChatTurn?.(typeof lastUser === 'string' ? lastUser : '', { signal });
      const ok = rs?.find?.((x) => x.status === 'success');
      emit(ok?.text || 'GodMode yanıt üretemedi.');
      return;
    }
    const w = engine.wllama;
    if (!w) throw new Error(engine.hardStopped ? 'Model durduruldu. Model seç → yeniden yükle.' : 'Model yüklü değil. Model seç → Yükle (ya da Demo kipini dene).');
    const guard = createStopGuard({ signal, hasOutput: () => !!out, activeTasks, hardStop: () => hardStopWllama(w) });
    const work = (async () => {
      try {
        const stream = await w.createChatCompletion({ messages: wllamaMedia(alternateRoles(messages)), stream: true, max_tokens: maxTokens, temperature, abortSignal: signal, ...(responseFormat ? { response_format: responseFormat } : {}) });
        for await (const chunk of stream) { const d = chunk?.choices?.[0]?.delta?.content; if (d) emit(d); if (signal?.aborted) break; }
      } finally { guard.markDone(); }
    })();
    try { if (guard.stopped) await Promise.race([work, guard.stopped]); else await work; }
    finally { guard.cleanup(); }
  } finally { await done(); }
}

/* wllama görsel girişi: OpenAI biçimindeki image_url (data: URL) → { type: 'image', data: bayt } */
const dataUrlBytes = (u) => { const b = atob(String(u).split(',')[1] || ''); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const wllamaMedia = (msgs) => msgs.map((m) => (Array.isArray(m.content) ? { ...m, content: m.content.map((c) => (c?.type === 'image_url' ? { type: 'image', data: dataUrlBytes(c.image_url?.url) } : c)) } : m));
/* ---------------- Durum ---------------- */
let notebooks = [], nb = null, sources = [], notes = [], outputs = [], chat = [], busy = false, abortCtl = null;
/* bilimsel araştırma kipi: 'off' | 'fast' | 'deep' (yalnız bu cihazda hatırlanır) */
let sciMode = (() => { try { const v = localStorage.getItem('class-sci'); return v === 'fast' || v === 'deep' ? v : 'off'; } catch { return 'off'; } })();
const activeTasks = new Set();
let bumpActivity = () => {};
function busyUi(on) {
  const s = $('#send'), p = $('#stop'), g = $('#genStop');
  if (s) s.hidden = on;
  if (p) { p.hidden = !on; if (on) p.textContent = 'Durdur'; }
  if (g && !on) g.textContent = 'Durdur';
}
function beginTask(label = '') {
  if (busy) return null;
  thTag(); taskTh = thr; /* iş sürerken düşen mesajlar işin başladığı konuya gider */
  const ctl = new AbortController();
  ctl.label = label; ctl.startedAt = Date.now();
  activeTasks.add(ctl); abortCtl = ctl; busy = true; busyUi(true);
  return ctl;
}
function endTask(ctl) {
  thTag();
  activeTasks.delete(ctl);
  if (abortCtl === ctl) abortCtl = activeTasks.size ? [...activeTasks].at(-1) : null;
  busy = activeTasks.size > 0;
  busyUi(busy);
}
function abortTasks(reason = 'Kullanıcı durdurdu') {
  const pending = [...activeTasks].filter((ctl) => !ctl.signal.aborted);
  if (!pending.length) return false;
  for (const ctl of pending) ctl.abort(reason);
  const p = $('#stop'), g = $('#genStop');
  if (p && !p.hidden) p.textContent = 'Durduruluyor…';
  if (g && !g.hidden) g.textContent = 'Durduruluyor…';
  return true;
}
const enabledSources = () => sources.filter((s) => s.enabled !== false);
const budgetChars = (reserve = 0) => Math.max(1500, Math.round((engine.nctx - 900) * 2.4) - reserve);

/* ---------------- Görünüm ---------------- */
/* Kaynak kartı: tür rengindeki simge, ad, alt satırda (varsa) yazar-yıl, alan adı/tür ve boyut; karta dokununca kaynak okunur.
   ⋯ menüsü: Aç, Bilgileri düzenle, Atıf, Yalnız bunu seç, Kopyala, Kaldır; kaldırınca birkaç saniye "Geri al" çıkar.
   Her değişiklik önce veritabanına (IndexedDB) yazılır; yazılamazsa ekran eski haline döner ve hata bildirilir. */
let srcUndo = null, srcQuery = '', srcQueryNb = null;
const srcJobs = new Map(); /* okunan / kaydedilen dosyalar: id → { nbId, name, state: busy|ok|err, msg } */
function dbErr(e) {
  const n = e?.name || '', m = String(e?.message || e || '');
  if (n === 'QuotaExceededError' || /quota|depolama dolu/i.test(m)) return 'Tarayıcı depolama alanı dolu. Kullanmadığın kaynakları ya da not defterlerini silip tekrar dene.';
  if (n === 'InvalidStateError' || /başka bir sekmede|closing|closed/i.test(m)) return 'Veritabanına şu an yazılamıyor (sayfa başka sekmede güncelleniyor ya da tarayıcı depolamayı kısıtlıyor). Sayfayı yenileyip tekrar dene.';
  return m || 'Veritabanına yazılamadı.';
}
async function saveSrc(s) { try { await DB.put('sources', s); } catch (e) { throw new Error(dbErr(e)); } }
/* Seçim değişikliği: hepsi yazılamazsa geri alınır */
async function setEnabled(list, on) {
  const changed = list.filter((s) => (s.enabled !== false) !== on);
  for (const s of changed) s.enabled = on;
  try { for (const s of changed) await saveSrc(s); }
  catch (e) { for (const s of changed) { s.enabled = !on; DB.put('sources', s).catch(() => {}); } notify(`Seçim kaydedilemedi: ${e.message}`, { kind: 'err' }); }
  renderSources();
}
function srcCard(s) {
  const on = s.enabled !== false, k = srcClass(s), meta = srcMeta(s), url = srcUrl(s), link = srcLink(s);
  const cb = el('input', { type: 'checkbox', className: 'chk', checked: on, ariaLabel: `${s.title}: sohbette kullan` });
  cb.onchange = () => setEnabled([s], cb.checked);
  const more = el('button', { type: 'button', className: 'sMore', title: 'Diğer', ariaLabel: `${s.title}: seçenekler`, innerHTML: IC.more });
  more.onclick = (e) => { e.stopPropagation(); showMenu(more, [
    { icon: 'expand', label: 'Aç', run: () => openSource(s) },
    { icon: 'edit', label: s.cite ? 'Bilgileri düzenle' : 'Künye ekle / düzenle', sub: s.cite ? '' : 'Yazar, yıl, dergi, DOI', run: () => srcEd.edit(s) },
    { icon: 'quote', label: 'Atıf', sub: s.cite || url ? 'APA, MLA, Chicago, Harvard, IEEE, BibTeX, RIS' : 'Önce künye girilmeli', run: () => srcEd.openBib(s) },
    ...(link ? [{ icon: 'jump', label: url ? 'Sayfayı yeni sekmede aç' : 'DOI sayfasını aç', run: () => window.open(link, '_blank', 'noopener') }] : []),
    { icon: 'check', label: 'Yalnız bunu seç', run: () => onlySource(s) },
    { icon: 'copy', label: 'Metni kopyala', run: () => navigator.clipboard?.writeText(s.text).then(() => notify(`“${s.title}” metni kopyalandı.`, { kind: 'ok' }), () => notify('Kopyalanamadı: tarayıcı panoya izin vermedi.', { kind: 'err' })) },
    '-', { icon: 'trash', label: 'Kaldır', danger: true, run: () => removeSource(s) },
  ], { title: s.title }); };
  const open = el('button', { type: 'button', className: 'sOpen', title: `${s.title}\n${meta}${s.addedAt ? `\nEklendi: ${fmtDate(s.addedAt)}` : ''}`, ariaLabel: `${s.title} kaynağını aç (${meta})` },
    el('b', { textContent: s.title }), el('small', { textContent: meta }));
  const li = el('li', { className: 'srcItem' + (on ? '' : ' off') }, el('span', { className: 'sIc', innerHTML: KIC[k] || KIC.file }), open, more, el('label', { className: 'sChk' }, cb));
  li.dataset.k = k; li.dataset.id = s.id;
  li.onclick = (e) => { if (!e.target.closest('.sMore,.sChk')) openSource(s); };
  return li;
}
function srcUndoRow(u) {
  const b = el('button', { type: 'button', textContent: 'Geri al' }); b.onclick = () => undoRemove();
  return el('li', { className: 'srcUndo', role: 'status' }, el('span', { textContent: `“${u.s.title}” kaldırıldı` }), b);
}
const srcPendRow = (j) => el('li', { className: 'srcPend', ariaBusy: 'true' }, el('span', { className: 'spin', ariaHidden: 'true' }), el('span', { className: 'spT' }, el('b', { textContent: j.name }), el('small', { textContent: j.msg })));
function renderJobs() {
  const ul = $('#srcJobs'); if (!ul) return;
  const js = [...srcJobs.values()].filter((j) => j.nbId === nb?.id);
  ul.hidden = !js.length;
  ul.replaceChildren(...js.map((j) => el('li', { className: 'adJob ' + j.state }, el('span', { className: j.state === 'busy' ? 'spin' : 'adSt', ariaHidden: 'true', textContent: j.state === 'ok' ? '✓' : j.state === 'err' ? '!' : '' }),
    el('span', { className: 'spT' }, el('b', { textContent: j.name }), el('small', { textContent: j.msg })))));
}
const setSrcQuery = (v) => { srcQuery = v; const i = $('#srcQ'); if (i && i.value !== v) i.value = v; renderSources(); };
function renderSources() {
  const ul = $('#srcList');
  if (srcQueryNb !== (nb?.id ?? null)) { srcQueryNb = nb?.id ?? null; srcQuery = ''; const i = $('#srcQ'); if (i) i.value = ''; }
  const had = ul.contains(document.activeElement) ? document.activeElement : null, focusId = had?.closest('li')?.dataset.id, focusCls = had?.className;
  const q = srcQuery.trim(), shown = q ? sources.filter((s) => srcMatch(s, q)) : sources;
  const rows = shown.map(srcCard);
  const u = srcUndo && srcUndo.nbId === nb?.id && !q ? srcUndo : null;
  if (u) rows.splice(Math.min(u.at, rows.length), 0, srcUndoRow(u));
  const busy = [...srcJobs.values()].filter((j) => j.state === 'busy' && j.nbId === nb?.id);
  rows.unshift(...busy.map(srcPendRow));
  if (q && !shown.length) {
    const clr = el('button', { type: 'button', textContent: 'Aramayı temizle' }); clr.onclick = () => { setSrcQuery(''); $('#srcQ')?.focus(); };
    rows.push(el('li', { className: 'srcNone', role: 'status' }, el('span', { textContent: `“${q}” ile eşleşen kaynak yok.` }), clr));
  }
  ul.replaceChildren(...rows);
  ul.setAttribute('aria-busy', String(busy.length > 0));
  /* yeniden çizimde odak kaybolmasın (klavyeyle seçip geçerken) */
  if (focusId) ul.querySelector(`li[data-id="${CSS.escape(focusId)}"] ${focusCls?.includes('chk') ? 'input.chk' : focusCls?.includes('sMore') ? '.sMore' : '.sOpen'}`)?.focus({ preventScroll: true });
  const on = enabledSources().length;
  $('#srcCount').textContent = q ? `${shown.length}/${sources.length} kaynak` : `${sources.length} kaynak · ${on} seçili`;
  $('#srcHint').hidden = sources.length > 0 || busy.length > 0;
  $('#srcTools').hidden = !sources.length;
  const sa = $('#panelSources .selall'); sa.hidden = !shown.length;
  sa.querySelector('span').textContent = q ? 'Görünenlerin tümünü seç' : 'Tümünü seç';
  const onShown = shown.filter((s) => s.enabled !== false).length;
  $('#selAll').checked = shown.length > 0 && onShown === shown.length;
  $('#selAll').indeterminate = onShown > 0 && onShown < shown.length;
  $('#srcBadgeN').textContent = on; $('#srcBadge').classList.toggle('empty', !on);
  $('#q').placeholder = on ? 'Soru sorun ya da bir iş yazın (ör. görsel üret, özet çıkar)' : 'Bir şey sorun ya da görsel üretin';
  sciPlaceholder();
  renderSideTags();
  renderJobs();
}
function openSource(s) {
  const d = $('#citeDlg'), body = $('#citeBody'), meta = $('#citeMeta'), url = srcUrl(s), link = srcLink(s), ref = $('#citeRef'), ed = $('#citeEdit');
  $('#citeTitle').textContent = s.title;
  meta.replaceChildren(srcMeta(s) + (s.addedAt ? ` · ${fmtDate(s.addedAt)}` : ''));
  if (link) meta.append(' · ', el('a', { href: link, target: '_blank', rel: 'noopener noreferrer', textContent: url ? 'Sayfayı aç' : 'DOI sayfası' }));
  meta.hidden = false;
  /* künye: APA 7 (kaçışlı HTML) */
  ref.hidden = !s.cite; ref.innerHTML = s.cite ? citeHtml({ ...s.cite, title: s.cite.title || s.title }, 'apa') : '';
  ed.hidden = false; ed.textContent = s.cite ? 'Bilgileri düzenle' : 'Künye ekle'; ed.onclick = () => { d.close(); srcEd.edit(s); };
  body.classList.toggle('prose', !s.lang);
  if (s.lang) body.innerHTML = codeHtml(s.text, s.lang, s.title); else body.textContent = s.text;
  if (!d.open) d.showModal();
  body.scrollTop = 0;
}
async function onlySource(s) {
  const prev = sources.map((x) => [x, x.enabled !== false]);
  try { for (const x of sources) { const want = x === s; if ((x.enabled !== false) !== want) { x.enabled = want; await saveSrc(x); } } }
  catch (e) { for (const [x, v] of prev) { if ((x.enabled !== false) !== v) { x.enabled = v; DB.put('sources', x).catch(() => {}); } } notify(`Seçim kaydedilemedi: ${e.message}`, { kind: 'err' }); }
  renderSources();
}
async function removeSource(s) {
  const at = sources.indexOf(s); if (at < 0) return;
  try { await DB.del('sources', s.id); } catch (e) { notify(`“${s.title}” kaldırılamadı: ${dbErr(e)}`, { kind: 'err' }); return; }
  sources = sources.filter((x) => x !== s);
  clearTimeout(srcUndo?.timer);
  srcUndo = { s, at, nbId: s.nbId, timer: setTimeout(() => { srcUndo = null; if ($('#srcList .srcUndo')) renderSources(); }, 8000) };
  renderSources(); touchNb();
  $('#srcList .srcUndo button')?.focus({ preventScroll: true });
}
async function undoRemove() {
  const u = srcUndo; if (!u) return; clearTimeout(u.timer); srcUndo = null;
  if (nb?.id === u.nbId && !sources.some((x) => x.id === u.s.id)) {
    try { await saveSrc(u.s); } catch (e) { notify(`Geri alınamadı: ${e.message}`, { kind: 'err' }); renderSources(); return; }
    sources.splice(Math.min(u.at, sources.length), 0, u.s); touchNb();
  }
  renderSources();
  $(`#srcList li[data-id="${CSS.escape(u.s.id)}"] .sOpen`)?.focus({ preventScroll: true });
}
/* Künye penceresinin kaydı: önce veritabanı, sonra liste */
async function updateSource(next) {
  const i = sources.findIndex((x) => x.id === next.id);
  if (i < 0) throw new Error('Kaynak bu not defterinde bulunamadı (kaldırılmış olabilir)');
  await saveSrc(next); sources[i] = next; renderSources(); touchNb();
  return next;
}
function renderNotes() { renderOutputs(); }
async function delNote(n) { await DB.del('notes', n.id); notes = notes.filter((x) => x.id !== n.id); renderOutputs(); }
function openNote(n) {
  const dlg = $('#vwDlg'); const actions = $('#vwActions'); vwCleanup?.(); vwCleanup = null;
  $('#vwTitle').textContent = n.title;
  actions.replaceChildren(
    el('button', { className: 'btn sm', type: 'button', textContent: 'Sohbette göster', onclick: () => { dlg.close(); noteToChat(n); } }),
    el('button', { className: 'btn sm', type: 'button', textContent: 'Kopyala', onclick: (e) => { navigator.clipboard?.writeText(n.text); e.currentTarget.textContent = 'Kopyalandı'; } }),
    el('button', { className: 'btn sm', type: 'button', textContent: 'Sil', onclick: async () => { dlg.close(); await delNote(n); } }));
  const body = el('div', { className: 'vwNote mBd' }); body.innerHTML = md(n.text); $('#vwBody').replaceChildren(body);
  if (!dlg.open) dlg.showModal();
}
function noteToChat(n) { chat.push({ id: uid(), role: 'assistant', text: `**${n.icon || '📝'} ${n.title}**\n\n${n.text}`, at: Date.now() }); renderChat(); persistChat(); setTab('chat'); }
function outToChat(o) { chat.push({ id: uid(), role: 'assistant', kind: 'slides', outId: o.id, text: `${TYPES[o.type].emoji} ${o.title} (${TYPES[o.type].label})`, at: Date.now() }); renderChat(); persistChat(); setTab('chat'); }
function renderChat() {
  const box = $('#msgs'); box.replaceChildren();
  if (thr && !byId(thr)) { thr = null; replyTo = null; paintReplyBar(); } /* kök mesaj gitti (sohbet değişti / silindi) */
  thTag();
  box.classList.toggle('inTopic', !!thr); $('#panelChat')?.classList.toggle('inTopic', !!thr); /* konuda üst arama + şerit gizli (XML: bttTopSearchBar) */
  if (pane !== 'chat') renderPane();
  if (thr) { renderThread(box); box.scrollTop = box.scrollHeight; updateChatRail(); return; }
  if (!chat.length) {
    /* boş sohbette komutlar sohbetin içinde, Konular şeridiyle aynı kaydırmalı sırada; dokununca sohbete gider */
    const w = el('div', { className: 'welcome', innerHTML: '<h3>Kaynaklarınla sohbet et</h3><p>' + (matchMedia('(max-width:900px)').matches ? 'Kaynaklar’dan PDF/metin ekle, bir model seç, sonra soru sor ya da yapılacak işi düz yazıyla iste.' : 'Soldan PDF/metin ekle, bir model seç, sonra soru sor ya da yapılacak işi düz yazıyla iste.') + '</p><p class="small">Araçların hepsi sohbetten çalışır; yazdığın cümle ilgili araca ya da ajana gider (ör. “video oluştur” → Video ajanı). Aşağıdaki komutlara dokununca komut sohbete gönderilir, cevabı da buraya gelir; sonra yine görmek için “komutlar” yazman yeter. Aynı anda tek işlem; Durdur her şeyi keser.</p>' });
    w.append(cmdSlide()); box.append(w);
  }
  chat.forEach((m, i) => { if (thRoot(m)) return; const n = msgNode(m, i); n.hidden = !chatVisible(m); box.append(n); });
  box.scrollTop = box.scrollHeight; updateChatRail();
}
/* ---------- Konu görünümü (Blogger şablonu: #cmHolder.btt-in-topic-view, #bttTopicPageNav, .btt-topic-replies-divider) ----------
   Sohbette bir mesaja dokununca o mesaj ve yanıtları listelenir; yazma kutusu o konuya yanıt yazar (cevap da konuya gelir).
   Konudaki mesajlar m.th = kök mesajın kimliği taşır; ana akışta görünmez, kökün altında "N Yanıt · Son yanıt @…" çubuğu durur.
   Konunun içinde bir yanıta Yanıtla denince yanıt yine aynı konuya düşer, üstünde "@kime" alıntısı görünür (Blogger tek kat). */
let thr = null;      /* açık konunun kök mesajı */
let taskTh = null;   /* süren iş hangi konuda başladı */
const thSeen = new WeakSet();
const byId = (id) => (id ? chat.find((x) => x.id === id) : null);
const thRoot = (m) => (m.th && byId(m.th) ? m.th : null); /* kökü silinmiş yanıt ana akışa döner */
const thReplies = (id) => chat.filter((x) => x.th === id);
const thOk = (m) => !m.live && !m.card && m.kind !== 'cmds' && m.kind !== 'topics' && !thRoot(m);
const whoOf = (m) => (m.role === 'user' ? 'Sen' : 'Class');
const quoteOf = (m) => ({ id: m.id, who: whoOf(m), text: snip(m.text || m.atts?.map((a) => a.name).join(', ')) });
/* yeni düşen mesajı o anki konuya bağla: iş sürüyorsa işin başladığı konu, yoksa açık konu */
function thTag() {
  const th = busy ? taskTh : thr;
  for (const m of chat) { if (thSeen.has(m)) continue; thSeen.add(m); if (th && !m.th && m.id !== th && byId(th)) m.th = th; }
}
function openThread(id, { focus = false } = {}) {
  const m = byId(id); if (!m) return false;
  thTag(); thr = m.id; replyTo = quoteOf(m); paintReplyBar(); if (pane !== 'chat') setPane('chat');
  renderChat(); setTab('chat'); $('#msgs').scrollTop = 0; $('#msgs .tpNav')?.scrollIntoView({ block: 'start' });
  if (focus) $('#q').focus({ preventScroll: true });
  return true;
}
function closeThread() {
  if (!thr) return; const id = thr;
  thTag(); thr = null; replyTo = null; paintReplyBar(); renderChat();
  const n = $('#msgs').querySelector(`[data-mid="${CSS.escape(id)}"]`); if (n) n.scrollIntoView({ block: 'center' });
}
function renderThread(box) {
  const root = byId(thr); const roots = chat.filter(thOk); const k = roots.indexOf(root);
  const prev = k > 0 ? roots[k - 1] : null, next = k >= 0 && k < roots.length - 1 ? roots[k + 1] : null;
  const dash = (cls, t, to) => el('button', { type: 'button', className: 'tpDash ' + cls, title: t, ariaLabel: t, disabled: !to, onclick: () => to && openThread(to.id) }, el('span', { className: 'tpCap' }));
  const nav = el('div', { className: 'tpNav', role: 'navigation', ariaLabel: 'Konu' },
    el('button', { type: 'button', className: 'tpBack', title: 'Sohbete dön', ariaLabel: 'Sohbete dön', innerHTML: IC.back, onclick: closeThread }),
    el('div', { className: 'tpSlider' }, el('span', { className: 'tpStatus', textContent: k >= 0 ? `Konu ${k + 1} / ${roots.length}` : 'Konu' }),
      el('div', { className: 'tpDashes' }, dash('prev', 'Önceki konu', prev), dash('next', 'Sonraki konu', next))));
  const reps = thReplies(thr);
  const div = el('div', { className: 'tpDiv' + (reps.length ? '' : ' empty') }, el('span', { className: 'tpBadge', textContent: `${reps.length} Yanıt` }),
    el('span', { className: 'tpDivTx', textContent: reps.length ? 'Bu konudaki tüm yanıtlar sırayla listelendi:' : 'Bu mesaja henüz yanıt yazılmamış. İlk yanıtı aşağıdaki kutudan gönderebilirsin:' }));
  const rn = msgNode(root, chat.indexOf(root)); rn.classList.add('tpRoot');
  box.append(nav, rn, div, ...reps.map((m) => { const n = msgNode(m, chat.indexOf(m)); n.classList.add('tpRep'); n.hidden = !chatVisible(m); return n; }));
}
/* Ana akışta yanıtı olan mesajın altındaki çubuk (XML: .btt-card-open-bar + .btt-open-topic-pill) */
function threadBar(m) {
  const reps = thReplies(m.id); if (!reps.length) return '';
  const last = reps.filter((x) => !x.live).at(-1) || reps.at(-1);
  return el('button', { type: 'button', className: 'tpOpen', title: 'Konuyu aç: mesaj ve yanıtları', ariaLabel: `Konuyu aç, ${reps.length} yanıt`, onclick: (e) => { e.stopPropagation(); openThread(m.id); } },
    el('span', { className: 'tpPill', innerHTML: IC.chat }, el('b', { textContent: String(reps.length) })),
    el('span', { className: 'tpCntTx', textContent: `${reps.length} Yanıt` }),
    el('span', { className: 'tpLast' }, document.createTextNode('Son yanıt '), el('b', { textContent: '@' + whoOf(last) }), document.createTextNode(`: “${snip(last.text || last.atts?.map((a) => a.name).join(', ') || '…', 52)}”`)));
}
/* yazma kutusunun üstü: konuda "@Class konusuna yanıt yazıyorsun"; bir yanıta yanıtta alıntı + ✕ */
function paintReplyBar() {
  const bar = $('#replyBar');
  if (!replyTo) { bar.hidden = true; bar.replaceChildren(); return; }
  if (thr && replyTo.id === thr) bar.replaceChildren(el('div', { className: 'tpHead' }, el('span', { className: 'tpHeadIc', innerHTML: IC.reply }), el('span', { className: 'tpHeadTx' }, el('b', { textContent: '@' + replyTo.who }), document.createTextNode(' konusuna yanıt yazıyorsun'))));
  else bar.replaceChildren(quoteRef(replyTo), el('button', { type: 'button', className: 'attRm', title: thr ? 'Konuya yanıta dön' : 'Yanıtı iptal et', ariaLabel: thr ? 'Konuya yanıta dön' : 'Yanıtı iptal et', textContent: '✕', onclick: () => { replyTo = null; cancelReply(); } }));
  bar.hidden = false;
}
/* modele giden geçmiş: ana akış; konudaysa kökten önceki mesaj + kök + konunun son yanıtları */
function ctxPool() {
  const main = chat.filter((m) => !thRoot(m) && !m.err && !m.card);
  if (!thr) return main.slice(-6);
  const k = main.findIndex((m) => m.id === thr);
  return [...main.slice(Math.max(0, k - 1), k + 1), ...thReplies(thr).filter((m) => !m.err && !m.live).slice(-5)];
}
/* Komutlar ve Konular sohbetin içinde: "komutlar" yazınca, Konular'a dokununca ya da "konular" yazınca (üstte Komutlar sekmesi yok)
   sohbete kaydırmalı bir şerit düşer (Konular şeridiyle aynı görünüm, .chRail). Komuta dokununca komut yazılmış gibi
   gönderilir (aynı onay kartı / ajan yolu, cevap sohbete); konuya dokununca o sohbet açılır. Sabit bir yerde durmaz. */
const cic = {
  video: sic('<rect x="3" y="6" width="13" height="12" rx="3"/><path d="m16 10.5 5-3v9l-5-3z"/>'),
  music: sic('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  image: sic('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.6"/><path d="m21 16-5-5-8.5 9"/>'),
  speak: sic('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>'),
  web: sic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
};
const CMDS = [['zihin haritası çıkar', SIC.map], ['sesli özet hazırla', SIC.podcast], ['bilgi kartları yap', SIC.cards], ['quiz hazırla', SIC.quiz], ['görsel özet oluştur', SIC.infographic],
  ['ana fikirleri çıkar', SIC.fikir], ['SSS hazırla', SIC.sss], ['çalışma rehberi hazırla', SIC.rehber], ['kaynaklardan özet çıkar', SIC.ozet], ['deniz kenarında gün batımı videosu oluştur', cic.video],
  ['sakin piyano müziği yap', cic.music], ['bir kedi resmi çiz', cic.image], ['son cevabı seslendir', cic.speak], ["web'de yapay zeka haberleri ara", cic.web]];
function sendCmd(t) {
  if (busy) { toast('Yanıt sürüyor; Durdur ile iptal edebilirsin.'); return; }
  if (q.value.trim()) { toast('Kutuda yazdığın bir şey var; önce onu gönder ya da sil.'); q.focus(); return; } /* taslak ezilmez */
  q.value = t; q.dispatchEvent(new Event('input'));
  $('#composer').requestSubmit();
}
const slideBtn = (label, ic, onclick, extra = {}) => el('button', { type: 'button', className: 'cmdB', innerHTML: ic || '', onclick, ...extra }, el('span', { textContent: label }));
function cmdSlide() {
  return el('div', { className: 'chRail mSlide', role: 'toolbar', ariaLabel: 'Komutlar: dokununca sohbete gönderilir' },
    ...CMDS.map(([t, ic]) => slideBtn(t, ic, () => sendCmd(t), { title: `“${t}” sohbete gönderilir`, ariaLabel: t })));
}
const topicLabel = (t) => { t = String(t || 'Sohbet'); return t.length > 34 ? t.slice(0, 32).trimEnd() + '…' : t; };
function topicSlide(m) {
  const list = m.topics || [];
  return el('div', { className: 'chRail mSlide', role: 'toolbar', ariaLabel: 'Konular: dokununca o sohbet açılır' },
    slideBtn('Yeni sohbet', IC.plus, () => newChat(), { title: 'Açık sohbet Konular’a taşınır, yeni sohbet başlar' }),
    ...list.map((it) => slideBtn(topicLabel(it.title), IC.chat, () => openTopic(it), { title: `${it.title} · ${fmtDate(it.at)} · ${it.n} mesaj`, ariaLabel: `${it.title}, ${it.n} mesaj` })),
    ...(list.length ? [slideBtn('Düzenle', IC.edit, () => openHist(), { title: 'Konuları silmek için listeyi aç' })] : []));
}
function slideNode(m) {
  const head = el('div'); head.innerHTML = md(m.text || '');
  return el('div', { className: 'slideMsg' }, head, m.kind === 'topics' ? topicSlide(m) : cmdSlide());
}
/** Sohbete şerit düşür: kind "cmds" | "topics"; cmd: kullanıcının yazdığı (ya da dokunduğu) */
async function postSlide(kind, cmd) {
  if (!nb) { toast('Önce bir not defteri aç.'); return ''; }
  let text, extra = {};
  if (kind === 'topics') {
    const h = await loadHist(nb.id);
    extra = { topics: h.map((x) => ({ id: x.id, title: x.title, at: x.at, n: x.n })) };
    text = h.length ? `**Konular** · ${h.length} eski sohbet. Dokununca o sohbet açılır; açık sohbet Konular’a taşınır.` : '**Konular** · henüz eski sohbet yok. **Yeni sohbet** ile başlayınca açık sohbet buraya taşınır.';
  } else text = '**Komutlar** · dokununca komut sohbete gönderilir, cevabı da buraya gelir. Kendi cümlenle yazman da yeter.';
  chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: cmd || (kind === 'topics' ? 'konular' : 'komutlar') });
  chat.push({ id: uid(), role: 'assistant', via: kind === 'topics' ? 'Konular' : 'Komutlar', at: Date.now(), kind, text, ...extra });
  renderChat(); persistChat(); setTab('chat');
  return kind === 'topics' ? 'Konuları sohbete yazdım.' : 'Komutları sohbete yazdım.';
}
/* Sohbet: üstte arama + Yeni / Konular şeridi; solda Blogger şablonundaki 3 simgeli ray (.cmPkr) */
const chatF = { q: '' };
const nq = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
function chatVisible(m) { if (chatF.q && !nq(m.text).includes(nq(chatF.q))) return false; return true; }
function updateChatRail() {
  document.querySelectorAll('#chPkr button').forEach((b) => { const on = b.dataset.pane === pane; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  const n = chat.filter((m) => !m.card).length;
  const c = $('#chCount'); if (c) c.textContent = String(n);
  const mini = $('#chDockMiniN'); if (mini) { mini.textContent = String(n); mini.hidden = !n; }
}
function applyChatFilter() { for (const n of $('#msgs').children) { const m = n.classList.contains('msg') && !n.classList.contains('tpRoot') && byId(n.dataset.mid); if (m) n.hidden = !chatVisible(m); } updateChatRail(); }
$('#chRail').addEventListener('click', (e) => { const a = e.target.closest('button[data-act]'); if (!a) return; if (thr) closeThread(); setPane('chat'); if (a.dataset.act === 'new') newChat(); else postSlide('topics'); });
$('#chPkr').addEventListener('click', (e) => { const b = e.target.closest('button[data-pane]'); if (b) setPane(b.dataset.pane); });
$('#chPkr').addEventListener('keydown', (e) => { /* sekme listesi: yukarı / aşağı ok */
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return; e.preventDefault();
  const bs = [...$('#chPkr').querySelectorAll('button')]; const k = bs.indexOf(document.activeElement);
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : (k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length;
  bs[n].focus(); setPane(bs[n].dataset.pane);
});
/* Yüzer, küçülüp genişleyen ve sohbet içinde her yere taşınabilen dikey kapsül (#chDock) */
(() => {
  const dock = $('#chDock'), tog = $('#chDockToggle'), host = $('#panelChat .chMain');
  if (!dock || !tog || !host) return;
  const KEY = 'class-chdock-v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  const save = (patch) => { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...patch })); } catch {} };
  const st = load();
  let isOpen = typeof st.open === 'boolean' ? st.open : !MOBILE;
  let pos = typeof st.rx === 'number' && typeof st.ry === 'number' ? { rx: st.rx, ry: st.ry } : null;
  let suppressClickUntil = 0;

  const applyPos = () => {
    if (!pos) { dock.style.left = ''; dock.style.top = ''; dock.style.right = ''; dock.style.bottom = ''; return; }
    const hw = host.clientWidth, hh = host.clientHeight;
    const dw = dock.offsetWidth || 44, dh = dock.offsetHeight || 44;
    if (!hw || !hh) return;
    const pad = 8;
    const maxX = Math.max(pad, hw - dw - pad);
    const maxY = Math.max(pad, hh - dh - pad);
    const x = Math.round(Math.min(maxX, Math.max(pad, pos.rx * maxX)));
    const y = Math.round(Math.min(maxY, Math.max(pad, pos.ry * maxY)));
    dock.style.left = `${x}px`;
    dock.style.top = `${y}px`;
    dock.style.right = 'auto';
    dock.style.bottom = 'auto';
  };

  const setOpen = (on, persist = true) => {
    isOpen = !!on;
    dock.dataset.open = isOpen ? '1' : '0';
    tog.setAttribute('aria-expanded', String(isOpen));
    if (persist) save({ open: isOpen });
    requestAnimationFrame(applyPos);
  };

  setOpen(isOpen, false);
  requestAnimationFrame(applyPos);

  tog.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); return; }
    setOpen(!isOpen);
  });
  tog.addEventListener('dblclick', (e) => {
    e.preventDefault();
    pos = null;
    save({ rx: null, ry: null });
    applyPos();
    toast('Sohbet araç kapsülü varsayılan konuma alındı.');
  });

  /* Sürükle-bırak (hem dokunmatik hem fare): 6px eşiği aşılınca her yere taşınır */
  let drag = null;
  dock.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    const fromToggle = !!e.target.closest('#chDockToggle');
    if (!fromToggle && isOpen) return; /* açıkken yalnızca alt tutamaçtan veya küçültülmüşken gövdeden sürükle */
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, l0: dock.offsetLeft, t0: dock.offsetTop, moved: false };
    try { dock.setPointerCapture(e.pointerId); } catch {}
  });
  dock.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) { drag.moved = true; dock.classList.add('is-dragging'); }
    const pad = 8;
    const maxX = Math.max(pad, host.clientWidth - (dock.offsetWidth || 44) - pad);
    const maxY = Math.max(pad, host.clientHeight - (dock.offsetHeight || 44) - pad);
    const nx = Math.min(maxX, Math.max(pad, drag.l0 + dx));
    const ny = Math.min(maxY, Math.max(pad, drag.t0 + dy));
    dock.style.left = `${Math.round(nx)}px`;
    dock.style.top = `${Math.round(ny)}px`;
    dock.style.right = 'auto';
    dock.style.bottom = 'auto';
    pos = { rx: maxX > pad ? nx / maxX : 1, ry: maxY > pad ? ny / maxY : 1 };
  });
  const endDrag = (e) => {
    if (!drag || (e.pointerId != null && e.pointerId !== drag.id)) return;
    const wasMoved = drag.moved;
    drag = null;
    dock.classList.remove('is-dragging');
    try { if (e.pointerId != null) dock.releasePointerCapture(e.pointerId); } catch {}
    if (wasMoved) {
      suppressClickUntil = Date.now() + 260;
      if (pos) save({ rx: pos.rx, ry: pos.ry });
    }
  };
  dock.addEventListener('pointerup', endDrag);
  dock.addEventListener('pointercancel', endDrag);

  /* Mobilde dışına dokununca kapsül kendiliğinden küçülür */
  document.addEventListener('pointerdown', (e) => {
    if (isOpen && matchMedia('(max-width:900px)').matches && !dock.contains(e.target)) setOpen(false, false);
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => applyPos()).observe(host);
  window.addEventListener('resize', applyPos, { passive: true });
})();
/* ---------- Son Aktiviteler / Tartışma Konuları (XML: #bttPanelActivity, #bttPanelTopics, .btt-panel-card) ----------
   Son Aktiviteler: tüm mesajlar (konu yanıtları dâhil) en yeniden eskiye; karta dokununca mesaja (gerekirse konusuna) gider.
   Tartışma Konuları: ana akıştaki her mesaj bir konu; "N Yanıt · Son yanıt @…"; dokununca konu görünümü açılır. */
let pane = 'chat';
const paneQ = { act: '', top: '' };
function setPane(p) {
  if (!['chat', 'act', 'top'].includes(p)) p = 'chat';
  pane = p; const pc = $('#panelChat'); if (pc) pc.dataset.pane = p;
  $('#msgs').hidden = p !== 'chat'; $('#chPane').hidden = p === 'chat';
  if (p !== 'chat') renderPane();
  updateChatRail();
}
const pvText = (t) => String(t || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>|~]+/g, '').replace(/\s+/g, ' ').trim();
const msgPreview = (m) => pvText(m.text) || (m.atts?.length ? m.atts.map((a) => a.name).join(', ') : m.img || m.blob ? 'Medya' : '…');
function paneCard(m, kind) {
  const who = whoOf(m); const r = thRoot(m);
  const card = el('div', { className: 'pcCard ' + (m.role === 'user' ? 'me' : ''), tabIndex: 0, role: 'button', ariaLabel: `@${who}: ${snip(msgPreview(m), 80)}` });
  card.dataset.mid = m.id;
  card.dataset.search = nq(`${who} ${nb?.title || ''} ${m.text || ''} ${m.atts?.map((a) => a.name).join(' ') || ''}`);
  card.append(el('div', { className: 'pcHd' },
    el('span', { className: 'mAv ' + (m.role === 'user' ? 'u' : 'a'), textContent: who[0], 'aria-hidden': 'true' }),
    el('div', { className: 'pcMeta' }, el('b', { textContent: '@' + who }), el('time', { textContent: msgWhen(m.at) }))));
  card.append(el('div', { className: 'pcBadges' }, el('span', { className: 'pcPage', textContent: nb?.title || 'Sohbet', title: nb?.title || '' }),
    el('span', { className: 'pcType', textContent: r ? 'Reply' : 'Ana Yorum' }), m.rx ? el('span', { className: 'pcRx', textContent: m.rx }) : '', m.pin ? el('span', { className: 'pcPin', title: 'Sabitlendi', innerHTML: IC.star }) : ''));
  if (kind === 'act' && r) { /* yanıtın kime olduğu (XML: .btt-activity-quote-ref) */
    const to = m.reply && m.reply.id !== r && byId(m.reply.id) ? byId(m.reply.id) : byId(r);
    card.append(el('div', { className: 'pcQuote' }, el('span', { innerHTML: IC.reply }), el('b', { textContent: '@' + whoOf(to) + ':' }), el('span', { className: 'pcQTx', textContent: `“${snip(msgPreview(to), 90)}”` })));
  }
  card.append(el('div', { className: 'pcTx', textContent: snip(msgPreview(m), 320) }));
  if (kind === 'act') {
    const lnk = el('button', { type: 'button', className: 'rxBtn ghost', title: 'Mesaj bağlantısını kopyala', ariaLabel: 'Mesaj bağlantısını kopyala', innerHTML: LK });
    lnk.onclick = (e) => { e.stopPropagation(); navigator.clipboard?.writeText(location.href.split('#')[0] + '#msg-' + m.id).then(() => { lnk.innerHTML = IC.check; setTimeout(() => (lnk.innerHTML = LK), 1200); }).catch(() => {}); };
    const rp = el('button', { type: 'button', className: 'rxBtn ghost', title: 'Bu mesajı yanıtla', ariaLabel: 'Bu mesajı yanıtla', innerHTML: IC.reply, onclick: (e) => { e.stopPropagation(); setPane('chat'); startReply(m); } });
    card.append(el('div', { className: 'pcFt' }, lnk, rp));
  } else {
    const reps = thReplies(m.id); const last = reps.filter((x) => !x.live).at(-1);
    card.append(el('div', { className: 'pcFt top' }, el('span', { className: 'tpPill', innerHTML: IC.chat }, el('b', { textContent: String(reps.length) })),
      el('span', { className: 'tpCntTx', textContent: `${reps.length} Yanıt` }),
      last ? el('span', { className: 'tpLast' }, document.createTextNode('• Son yanıt: '), el('b', { textContent: '@' + whoOf(last) })) : ''));
  }
  const go = () => { setPane('chat'); if (kind === 'top') openThread(m.id); else flashMsg(m.id); };
  card.onclick = go; card.onkeydown = (e) => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(); } };
  return card;
}
function renderPane() {
  const box = $('#chPane'); if (!box || pane === 'chat') return;
  const act = pane === 'act';
  const lastAt = (m) => Math.max(m.at || 0, ...thReplies(m.id).map((x) => x.at || 0));
  const items = act ? chat.filter((m) => !m.live && !m.card && m.kind !== 'cmds' && m.kind !== 'topics').slice().reverse()
    : chat.filter(thOk).sort((a, b) => lastAt(b) - lastAt(a));
  const title = el('div', { className: 'pnTb' }, el('span', { className: 'pnTitle' }, el('span', { innerHTML: act ? $('#chPkr [data-pane="act"] svg').outerHTML : $('#chPkr [data-pane="top"] svg').outerHTML }),
    document.createTextNode(act ? ` Son Aktiviteler (${items.length})` : ` Tartışma Konuları (${items.length} Konu)`)));
  if (!items.length) {
    box.replaceChildren(title, el('div', { className: 'pnEmpty' }, el('span', { innerHTML: IC.chat }),
      el('b', { textContent: act ? 'Henüz aktivite yok.' : 'Henüz başlatılmış bir konu yok.' }),
      el('small', { textContent: act ? 'İlk mesajı yazarak sohbeti sen başlat!' : 'Bir mesaj yaz; her mesaj bir konudur, yanıtlar altında toplanır.' })));
    return;
  }
  const input = el('input', { type: 'search', className: 'pnQ', placeholder: act ? 'Yazar, sayfa veya mesaj ara…' : 'Konularda veya başlıklarda ara…', ariaLabel: act ? 'Aktivitelerde ara' : 'Konularda ara', autocomplete: 'off', value: paneQ[pane] });
  const list = el('div', { className: 'pnList' }, ...items.map((m) => paneCard(m, pane)));
  const none = el('p', { className: 'pnNone muted', textContent: 'Aramayla eşleşen yok.', hidden: true });
  const filter = () => { const q = nq(input.value.trim()); paneQ[pane] = input.value; let n = 0; for (const c of list.children) { const ok = !q || c.dataset.search.includes(q); c.hidden = !ok; n += ok; } none.hidden = n > 0; };
  input.addEventListener('input', filter);
  box.replaceChildren(title, el('label', { className: 'chSearch pnSearch' }, el('span', { innerHTML: IC.search }), input), list, none);
  if (paneQ[pane]) filter();
}
$('#chSearch').addEventListener('input', (e) => { chatF.q = e.target.value.trim(); applyChatFilter(); });
const RX = ['👍', '❤️', '🔥', '😂', '🎉', '🚀', '👀', '💯'];
const fmtSize = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
const snip = (t, n = 90) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
/* Dosya önizleyici (preview.js): eke, dosya satırına ya da medya mesajına tıklayınca açılır */
async function preview(src) { try { (await import('./preview.js')).open(src); } catch (e) { toast(`Önizleyici açılamadı: ${e.message || e}`); } }
/* Gönderilen ekler önizleme için bu cihazda saklanır ('att:<id>'); 200 MB üstü yalnız bu oturumda (bellekte) kalır */
const ATT_MAX = 200 << 20;
const attMem = new Map();
function keepAtt(file) {
  const bid = uid(); attMem.set(bid, file);
  if (file.size <= ATT_MAX) DB.set('att:' + bid, file).catch(() => {});
  return bid;
}
const blobName = (b) => b.name || `class-dosya.${({ 'audio/mpeg': 'mp3', 'image/jpeg': 'jpg', 'video/quicktime': 'mov', 'image/svg+xml': 'svg', 'audio/x-wav': 'wav' })[b.type] || (b.type.split('/')[1] || 'bin').split(/[;+]/)[0]}`;
async function attBlob(a) { if (!a?.bid) return null; return attMem.get(a.bid) || (await DB.get('att:' + a.bid).catch(() => null)) || null; }
async function openAtt(a) {
  const b = await attBlob(a);
  if (b) preview({ blob: b, name: a.name });
  else toast(a.bid ? 'Bu ekin dosyası artık bu cihazda yok (200 MB üstüydü ya da veriler silindi).' : 'Bu ek eski bir mesajda; dosyası saklanmadığı için önizlenemez.');
}
/* Sohbetlerde artık geçmeyen ek dosyalarını siler (açılıştan biraz sonra, bir kez) */
async function gcAtts() {
  try {
    const keys = (await DB.keys('kv')).map(String); const att = keys.filter((k) => k.startsWith('att:')); if (!att.length) return;
    const used = new Set(attMem.keys());
    for (const k of keys) if (k.startsWith('chat:') || k.startsWith('chats:')) {
      const v = await DB.get(k); const lists = k.startsWith('chats:') ? (v || []).map((h) => h?.msgs || h?.chat || h?.messages || []) : [v || []];
      for (const l of lists) for (const m of Array.isArray(l) ? l : []) for (const a of m?.atts || []) if (a?.bid) used.add(a.bid);
    }
    for (const k of att) if (!used.has(k.slice(4))) await DB.del('kv', k);
  } catch {}
}
const isImgName = (a) => /^image\//.test(a.type || '') || /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(a.name || '');
/* XML: .btt-cr-att-row / .btt-cr-att-card — bilgi solda, küçük önizleme sağda; tıklayınca önizleyici */
function attCard(a, onRemove, onOpen) {
  const thumb = el('div', { className: 'attThumb' });
  const ext = () => { thumb.textContent = (a.name.split('.').pop() || '').slice(0, 4).toUpperCase(); };
  if (a.url) thumb.append(el('img', { src: a.url, alt: '' }));
  else if (a.bid && isImgName(a)) { ext(); attBlob(a).then((b) => { if (b) thumb.replaceChildren(el('img', { src: makeBlobUrl(b), alt: '' })); }); }
  else ext();
  const info = el('div', { className: 'attInfo' }, el('span', { className: 'attTitle', textContent: a.name }), el('span', { className: 'attSub', textContent: a.sub || fmtSize(a.size) }));
  const card = onOpen ? el('button', { type: 'button', className: 'attCard', title: `${a.name}: önizle (codec, boyut, içerik)`, onclick: onOpen }, info, thumb) : el('div', { className: 'attCard' }, info, thumb);
  const row = el('div', { className: 'attRow' }, card);
  if (onRemove) row.append(el('button', { type: 'button', className: 'attRm', title: 'Eki kaldır', ariaLabel: 'Eki kaldır', textContent: '✕', onclick: onRemove }));
  return row;
}
/* XML: .btt-reply-quote-ref — basınca yanıtlanan mesaja gider ve parlatır */
function quoteRef(r) {
  const b = el('button', { type: 'button', className: 'rqRef', title: 'Yanıtlanan mesaja gitmek için tıklayın' },
    el('span', { className: 'rqTx' }, el('b', { textContent: '@' + r.who }), document.createTextNode(' ' + r.text)), el('span', { className: 'rqJump', innerHTML: IC.jump }));
  b.onclick = (e) => { e.stopPropagation(); flashMsg(r.id); };
  return b;
}
function flashMsg(id) {
  if (pane !== 'chat') setPane('chat');
  const m = byId(id);
  if (m && !$('#msgs').querySelector(`[data-mid="${CSS.escape(id)}"]`)) { const r = thRoot(m); if (r) openThread(r); else if (thr) closeThread(); }
  const t = $('#msgs').querySelector(`[data-mid="${CSS.escape(id)}"]`); if (!t) { toast('Yanıtlanan mesaj artık sohbette yok.'); return; }
  t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); setTimeout(() => t.classList.remove('flash'), 3200);
}
const LK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 10.9c2.3 2.3 2.3 5.9 0 8.1s-5.9 2.3-8.1 0c-2.2-2.2-2.2-5.8 0-8.1"/><path d="M10.6 13.4c-2.3-2.3-2.3-6.1 0-8.5s6.1-2.3 8.5 0c2.3 2.3 2.3 6.1 0 8.5"/></svg>';
function msgWhen(t) { if (!t) return ''; const d = new Date(t); return `${d.toDateString() === new Date().toDateString() ? 'Bugün' : fmtDate(t)} • ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`; }
/* XML: .cmBd > .cmAv + .cmCh (.aNm + rozet + .cmTi) — avatar, ad, rozet, tarih */
function liveBadge() {
  return el('span', { className: 'mLive', role: 'status', ariaLabel: 'Yanıt bekleniyor', title: 'Yanıt bekleniyor' },
    el('span', { className: 'spin', ariaHidden: 'true' }),
    el('span', { className: 'mLiveSec', textContent: '0 sn' }));
}
function msgHead(m, me, i) {
  const more = el('button', { type: 'button', className: 'mMore', title: 'Mesaj işlemleri', ariaLabel: 'Mesaj işlemleri', ariaHaspopup: 'menu', innerHTML: IC.more });
  more.onclick = (e) => { e.stopPropagation(); msgMenu(more, m, i); };
  const badge = el('span', { className: 'mBadge', textContent: m.via || (m.kind === 'slides' ? 'Slayt' : me ? (m.cmd ? 'Komut' : 'Soru') : 'Yanıt') });
  const pin = m.pin ? el('span', { className: 'mPin', title: 'Sabitlendi', innerHTML: IC.star }) : '';
  /* Class mesajında saniye sayacı adın yanında, "Yanıt" etiketi sağda (yer değiştirdiler); Sen mesajı aynı kalır */
  const nm = me ? el('div', { className: 'mNm' }, el('b', { textContent: 'Sen' }), badge, pin)
    : el('div', { className: 'mNm' }, el('b', { textContent: 'Class' }), ...(m.live ? [liveBadge()] : []), pin);
  return el('div', { className: 'mHd' }, el('span', { className: 'mAv ' + (me ? 'u' : 'a'), textContent: me ? 'S' : 'C', 'aria-hidden': 'true' }),
    el('div', { className: 'mWho' }, nm, el('time', { className: 'mTi', textContent: msgWhen(m.at) })),
    ...(me ? [] : [badge]), more);
}
/* Mesaj işlemleri: sabitle, sesli oku, düzenle, yeniden üret, sil */
let speakingId = null;
function speak(m) {
  if (!('speechSynthesis' in window)) { toast('Bu tarayıcı sesli okumayı desteklemiyor.'); return; }
  if (speakingId === m.id) { speechSynthesis.cancel(); speakingId = null; return; }
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(m.text).replace(/[*_`#>]/g, '')); u.lang = 'tr-TR'; u.onend = u.onerror = () => { if (speakingId === m.id) speakingId = null; };
  speakingId = m.id; speechSynthesis.speak(u);
}
function msgMenu(anchor, m, i) {
  const me = m.role === 'user', last = i === chat.length - 1 || (i === chat.length - 2 && chat[chat.length - 1].role !== 'user');
  const items = [{ icon: 'star', label: m.pin ? 'Sabitlemeyi kaldır' : 'Sabitle', run: () => { m.pin = !m.pin; if (!m.pin) delete m.pin; renderChat(); persistChat(); } }];
  if (m.text && !m.live) items.push({ icon: 'speak', label: speakingId === m.id ? 'Okumayı durdur' : 'Sesli oku', run: () => speak(m) });
  if (me && m.text) items.push({ icon: 'edit', label: 'Düzenle', sub: 'Metni yazma alanına al', run: () => { $('#q').value = m.text; $('#q').dispatchEvent(new Event('input')); $('#q').focus(); setTab('chat'); } });
  if (!me && !m.err && !m.live && m.kind !== 'slides' && chat[i - 1]?.role === 'user' && !busy) items.push({ icon: 'refresh', label: 'Yeniden üret', run: () => { const p = chat[i - 1]; chat.splice(i - 1, 2); renderChat(); if (p.cmd) redo(p.text); else ask(p.text); } });
  if (m.blob instanceof Blob) items.push({ icon: 'search', label: 'Önizle ve ayrıntılar', sub: 'Codec, çözünürlük, meta veri', run: () => preview({ blob: m.blob, name: m.fname || blobName(m.blob) }) });
  if (m.atts?.length === 1 && m.atts[0].bid) items.push({ icon: 'search', label: 'Eki önizle', sub: m.atts[0].name, run: () => openAtt(m.atts[0]) });
  if (m.kind === 'slides') items.push({ icon: 'expand', label: 'Tam ekranda aç', run: () => { const o = outputs.find((x) => x.id === m.outId); if (o) openOutput(o); else toast('Bu çıktı silinmiş.'); } });
  items.push('-', { icon: 'trash', label: 'Mesajı sil', sub: thReplies(m.id).length ? `${thReplies(m.id).length} yanıtıyla birlikte` : '', danger: true, run: () => { if (busy && m.live) return; const n = thReplies(m.id).length; chat = chat.filter((x) => x !== m && x.th !== m.id); renderChat(); persistChat(); if (n) toast(`Mesaj ve ${n} yanıtı silindi.`); } });
  showMenu(anchor, items);
}
/* ---- Sohbet içi slaytlar: Stüdyo çıktıları yatay kaydırılan kartlar olarak sohbette ---- */
function slidesFor(o) {
  const d = o.data;
  if (o.type === 'cards') return d.cards.map((c, k) => ({ k: `Kart ${k + 1}/${d.cards.length}`, t: c.front, s: c.back, flip: true }));
  if (o.type === 'quiz') return d.questions.map((q, k) => ({ k: `Soru ${k + 1}/${d.questions.length}`, t: q.q, opts: q.options, ans: q.answer, ex: q.explanation }));
  if (o.type === 'infographic') return [...d.points.map((p) => ({ k: p.emoji, t: p.title, s: p.text })), ...(d.takeaway ? [{ k: '💡', t: 'Çıkarım', s: d.takeaway }] : [])];
  if (o.type === 'podcast') return d.turns.map((t) => ({ k: t.speaker, t: t.text }));
  return d.branches.map((b) => ({ k: 'Dal', t: b.title, list: b.children }));
}
function slidesNode(m) {
  const o = outputs.find((x) => x.id === m.outId); const wrap = el('div', { className: 'sld' });
  if (!o) { wrap.append(el('div', { className: 'sldGone', textContent: 'Bu çıktı silinmiş.' })); return wrap; }
  const T = TYPES[o.type]; const sl = slidesFor(o);
  wrap.append(el('div', { className: 'sldHd' }, el('span', { className: 'tIc', innerHTML: SIC[o.type] || '' }), el('b', { textContent: o.title }), el('small', { textContent: `${T.label} · ${sl.length} slayt` })));
  const track = el('div', { className: 'sldTrack', tabIndex: 0, role: 'group', ariaLabel: 'Slaytlar: sağa sola kaydırın' });
  sl.forEach((s) => {
    const c = el('div', { className: 'sldCard' }, el('span', { className: 'sldK', textContent: s.k }), el('b', { className: 'sldT', textContent: s.t }));
    if (s.flip) { const back = el('p', { className: 'sldS', textContent: s.s, hidden: true }); c.append(back, el('button', { type: 'button', className: 'sldBtn', textContent: 'Cevabı göster', onclick: (e) => { back.hidden = !back.hidden; e.currentTarget.textContent = back.hidden ? 'Cevabı göster' : 'Gizle'; } })); }
    else if (s.s) c.append(el('p', { className: 'sldS', textContent: s.s }));
    if (s.list) c.append(el('ul', { className: 'sldL' }, ...s.list.map((x) => el('li', { textContent: x }))));
    if (s.opts) { const ex = el('p', { className: 'sldS', hidden: true, textContent: s.ex || '' }); c.append(el('div', { className: 'sldO' }, ...s.opts.map((t, j) => el('button', { type: 'button', textContent: t, onclick: (e) => { const row = e.currentTarget.parentElement; row.querySelectorAll('button').forEach((b, x) => { b.disabled = true; b.classList.toggle('ok', x === s.ans); }); if (j !== s.ans) e.currentTarget.classList.add('bad'); ex.hidden = !s.ex; } }))), ex); }
    track.append(c);
  });
  const dots = el('div', { className: 'sldDots' }, ...sl.map((_, k) => el('button', { type: 'button', className: k ? '' : 'on', ariaLabel: `Slayt ${k + 1}`, onclick: () => track.children[k].scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }) })));
  track.addEventListener('scroll', () => { const k = Math.round(track.scrollLeft / (track.children[0].offsetWidth + 10)); [...dots.children].forEach((d, x) => d.classList.toggle('on', x === k)); }, { passive: true });
  wrap.append(track, dots); return wrap;
}
function msgNode(m, i) {
  if (!m.id) m.id = uid();
  const me = m.role === 'user';
  const d = el('div', { className: `msg c ${me ? 'me' : ''} ${m.err ? 'err' : ''}` }); d.dataset.mid = m.id;
  d.append(msgHead(m, me, i));
  const bd = el('div', { className: 'mBd' }); d.append(bd);
  if (m.card) { d.classList.add('ccMsg'); bd.append(cardNode(m)); return d; }
  if (m.steps?.length && !m.live) d.insertBefore(el('div', { className: 'agSteps', 'aria-label': 'Asistanın yaptıkları' }, ...m.steps.map((t) => el('span', { className: 'agStep', textContent: t }))), bd);
  const mm = withBlob(m);
  if (mm.audio || mm.video || mm.img) bd.append(mediaCard(mm));
  if (m.kind === 'slides') bd.append(slidesNode(m));
  else if (m.kind === 'web') bd.append(webNode(m));
  else if (m.kind === 'research') bd.append(researchNode(m, sciDeps));
  else if (m.kind === 'files') bd.append(filesNode(m));
  else if (m.kind === 'todo') bd.append(todoNode(m));
  else if (m.kind === 'godmode') bd.append(window.defterGodmode ? window.defterGodmode.renderChatMessage(m, { md, saveNote, toast, uid }) : el('div', { textContent: m.text }));
  else if (m.kind === 'm3u') bd.append(window.defterM3U ? window.defterM3U.renderCard(m, { saveNote, addSource, toast, persistChat }) : el('div', { textContent: m.text }));
  else if (m.kind === 'cmds' || m.kind === 'topics') bd.append(slideNode(m));
  else if (mm.img || mm.audio || mm.video) {}
  else if (me) { if (m.reply && !(m.th && m.reply.id === m.th)) bd.append(quoteRef(m.reply)); if (m.text) bd.append(el('span', { className: 'mTx', textContent: m.text })); if (m.atts?.length) bd.append(el('div', { className: 'atts' }, ...m.atts.map((a) => attCard(a, null, () => openAtt(a))))); }
  else bd.innerHTML = md(m.text);
  if (m.offer && !m.live) bd.append(offerNode(m));
  if (m.live) d.append(el('div', { className: 'mWait', role: 'status', hidden: !m.note }));
  if (!thr && thOk(m)) {
    /* XML: ana akışta mesaj kartına dokununca konu sayfası açılır (bağlantı, düğme, medya, kod hariç) */
    const bar = threadBar(m); if (bar) d.append(bar);
    d.classList.add('tpCard');
    d.addEventListener('click', (e) => {
      if (e.target.closest('a,button,input,textarea,select,label,details,summary,video,audio,img,canvas,iframe,pre,table,.mSlide,.atts,.sldTrack,.rxPop,.gmMsgCard,.m3uCard,[contenteditable]')) return;
      if (String(window.getSelection?.() || '').trim()) return; /* yazı seçiliyorsa açma */
      openThread(m.id);
    });
  }
  if (m.live || m.err || !m.text && !m.atts?.length) return d;
  /* XML: .btt-cm-rx-wrap — seçili tepki rozeti + tepki ekle, sağda Yanıtla */
  const rxWrap = el('span', { className: 'rxWrap' });
  if (m.rx) rxWrap.append(el('button', { type: 'button', className: 'rxPill', title: 'Tepkiyi kaldır', ariaLabel: 'Tepkiyi kaldır', onclick: () => setRx(m, m.rx) }, el('span', { className: 'rxEmo', textContent: m.rx }), el('span', { className: 'rxCount', textContent: '1' })));
  const trig = el('button', { type: 'button', className: 'rxBtn', title: 'Tepki Ekle', ariaLabel: 'Tepki ekle', innerHTML: IC.smile, ariaExpanded: 'false' });
  const pop = el('div', { className: 'rxPop', role: 'menu' }, ...RX.map((e) => el('button', { type: 'button', className: 'rxOpt' + (m.rx === e ? ' on' : ''), textContent: e, ariaLabel: 'Tepki: ' + e, onclick: () => setRx(m, e) })));
  trig.onclick = (e) => {
    e.stopPropagation();
    closeRx();
    showMenu(trig, [], { title: 'Tepki ekle', body: el('div', { className: 'rxGrid' }, ...RX.map((x) => el('button', { type: 'button', className: 'rxOpt' + (m.rx === x ? ' on' : ''), textContent: x, ariaLabel: 'Tepki: ' + x, onclick: () => { closeMenu(); setRx(m, x); } }))) });
  };
  rxWrap.append(trig, pop);
  const reply = el('button', { type: 'button', className: 'rxBtn ghost', title: 'Yanıtla', ariaLabel: 'Yanıtla', innerHTML: IC.reply, onclick: () => startReply(m) });
  const lnk = el('button', { type: 'button', className: 'rxBtn ghost', title: 'Mesaj bağlantısını kopyala', ariaLabel: 'Mesaj bağlantısını kopyala', innerHTML: LK });
  lnk.onclick = () => { navigator.clipboard?.writeText(location.href.split('#')[0] + '#msg-' + m.id).then(() => { lnk.innerHTML = IC.check; setTimeout(() => (lnk.innerHTML = LK), 1200); }).catch(() => {}); };
  const acts = el('div', { className: 'acts' }, rxWrap, lnk, reply);
  if (m.role !== 'user') {
    const save = el('button', { className: 'rxBtn ghost', title: 'Nota kaydet', ariaLabel: 'Nota kaydet', innerHTML: IC.pin });
    save.onclick = () => saveNote(m.title || (chat[i - 1]?.text || 'Not').slice(0, 60), m.text);
    const copy = el('button', { className: 'rxBtn ghost', title: 'Kopyala', ariaLabel: 'Kopyala', innerHTML: IC.copy });
    copy.onclick = () => { navigator.clipboard?.writeText(m.text).then(() => { copy.innerHTML = IC.check; setTimeout(() => (copy.innerHTML = IC.copy), 1200); }).catch(() => {}); };
    acts.append(save, copy);
  }
  d.append(acts);
  return d;
}
function closeRx() { document.querySelectorAll('.rxPop.open').forEach((p) => { p.classList.remove('open'); p.previousElementSibling?.setAttribute('aria-expanded', 'false'); }); }
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.rxWrap')) closeRx(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('.rxPop.open')) { e.stopPropagation(); closeRx(); } }, true);
function setRx(m, e) { m.rx = m.rx === e ? '' : e; if (!m.rx) delete m.rx; const y = $('#msgs').scrollTop; renderChat(); $('#msgs').scrollTop = y; persistChat(); }

/* Yanıtla (XML: bttNativeReply): ana akışta mesajın konusunu açar ve yazma kutusuna geçer;
   konunun içinde köke Yanıtla → konuya yanıt, bir yanıta Yanıtla → alıntılı yanıt (yine aynı konuda) */
let replyTo = null;
function startReply(m) {
  const root = thRoot(m) || m.id;
  if (thr !== root) openThread(root);
  replyTo = quoteOf(m); paintReplyBar(); setTab('chat'); $('#q').focus();
}
/* gönderince / ✕ ile: konudaysa yeniden konuya yanıta döner, değilse alıntı kalkar */
function cancelReply() { const r = thr && byId(thr); replyTo = r ? quoteOf(r) : null; paintReplyBar(); }

/* Sohbete dosya ekleme: önizle, gönderince kaynak olarak ekle */
let pending = [];
function renderPending() { const box = $('#attList'); box.replaceChildren(...pending.map((f, i) => attCard(f, () => { if (f.url) URL.revokeObjectURL(f.url); pending.splice(i, 1); renderPending(); }, () => preview({ blob: f.file, name: f.name })))); box.hidden = !pending.length; }
/* Sohbet ekleri Kaynaklar paneliyle aynı dosyaları okur (belge, kod, PDF, ses/video → Whisper).
   Görseller ancak görüntü girişi doğrulanmış bir API modelinde modele gider; yoksa bu açıkça yazılır. */
const visionKey = () => (engine.kind === 'openai' ? `openai:${CFG.api.model || 'API modeli'}` : '');
const localSees = () => { try { return engine.kind === 'wllama' && !!engine.wllama?.supportInputModality?.('image'); } catch { return false; } };
const visionOk = () => { if (localSees()) return true; try { const k = visionKey(); return !!(k && JSON.parse(localStorage.getItem('class-model-verified') || '{}')[k]?.image); } catch { return false; } };
const isImageFile = (f) => /^image\//.test(f.type || '') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name || '');
function readableAttachment(f) {
  if (isImageFile(f)) return false;
  return /\.(pdf|txt|md|markdown|csv|html?|json|xml|ya?ml|toml|ini|log|srt|vtt|m3u8?)$/i.test(f.name) || /^text\//.test(f.type) || DOC_RX.test(f.name) || MEDIA_RX.test(f.name) || /^(audio|video)\//.test(f.type) || !!detectLanguage(f.name, '');
}
function addPending(files) {
  for (const f of files) {
    const ok = readableAttachment(f), img = isImageFile(f);
    const media = MEDIA_RX.test(f.name) || /^(audio|video)\//.test(f.type);
    const sub = img ? (visionOk() ? 'görsel · modele gönderilecek (görüntü girişi doğrulandı)' : 'görsel · model görmez (görüntü girişi doğrulanmadı; Model → “Görüntü girişini test et”)')
      : ok ? (media ? 'yazıya dökülüp kaynak olarak eklenecek (Whisper)' : 'kaynak olarak eklenecek · model okur') : 'okunamaz, yalnızca ad gider';
    pending.push({ file: f, name: f.name, size: f.size, sub: fmtSize(f.size) + ' · ' + sub, ok, img, url: img ? URL.createObjectURL(f) : '' });
  }
  renderPending(); setTab('chat'); $('#q').focus();
}
async function saveNote(title, text, icon) { const n = { id: uid(), nbId: nb.id, title, text, addedAt: Date.now(), ...(icon ? { icon } : {}) }; notes.push(n); await DB.put('notes', n); renderNotes(); touchNb(); toast('Nota kaydedildi'); }
function toast(t) { $('#ctxInfo').textContent = t; }
/* Motor değişince: gizli etiket, Model çipinin ipucu (Ajan / Yapay zekâ) ve bekleyen onay kartı güncellenir */
const engineWatch = new Set();
function setModelUi(state, label) {
  $('#modelDot').className = `dot ${state}`; $('#modelLabel').textContent = label;
  const side = state === 'ok' ? engineSide(engine.kind, CFG.api.base) : '';
  const chip = $('#tuneBtn'); /* çipte yazı yok (yalnız simge); kimin çalıştığı ipucunda ve ekran okuyucuda */
  if (chip) {
    const isGm = engine.kind === 'godmode';
    chip.classList.toggle('gmActive', isGm);
    const sp = chip.querySelector('span');
    if (sp) sp.textContent = isGm ? 'GodMode' : 'Model';
    const t = isGm ? `${label} — Model seçimi` : side ? `${SIDE_NAME[side]} · ${String(label || '').replace(/^(API|Yerel sunucu) · /, '')}${side === 'local' ? ' (cihazında / yerel ağda)' : ' (çevrimiçi)'} — model seçimi` : state === 'busy' || (label && label !== 'Model yüklenmedi') ? `${label} — model seçimi` : 'Model ve ayarlar';
    chip.title = t; chip.setAttribute('aria-label', t); chip.dataset.side = isGm ? 'ai' : side;
  }
  engineWatch.forEach((f) => { try { f(); } catch {} });
}

/* ---------------- Üretim akışı ---------------- */
function needModel() {
  if (['wllama', 'demo', 'server', 'openai', 'godmode'].includes(engine.kind)) return false;
  toast('Model seçilmedi; model penceresi açıldı. Modelsiz denemek için Demo ya da GodMode seçebilirsin.');
  (window.defterModels ? window.defterModels.open() : $('#modelDlg').showModal()); return true;
}
/* ---------------- Konular (sohbet geçmişi): defter başına önceki sohbetler ----------------
   Açık sohbet 'chat:<defter>' anahtarında kalır; "Yeni sohbet" onu 'chats:<defter>' arşivine taşır,
   arşivden seçilen sohbet yeniden açık sohbet olur. */
const histKey = (id) => 'chats:' + id;
const loadHist = async (id) => (await DB.get(histKey(id))) || [];
const chatTitle = (msgs) => { const u = msgs.find((m) => m.role === 'user' && m.text) || msgs.find((m) => m.text); return ((u && u.text) || 'Sohbet').replace(/\s+/g, ' ').trim().slice(0, 80); };
async function archiveCurrent() {
  const msgs = chat.filter((m) => !m.live);
  if (!nb || !msgs.length) return;
  const h = await loadHist(nb.id);
  h.unshift({ id: uid(), title: chatTitle(msgs), at: msgs[msgs.length - 1].at || Date.now(), n: msgs.length, msgs: msgs.slice(-60) });
  await DB.set(histKey(nb.id), h.slice(0, 50));
}
async function updateHistN() { const b = $('#histN'); if (!b || !nb) return; const n = (await loadHist(nb.id)).length; b.textContent = n; b.hidden = !n; }
async function newChat() {
  if (busy || !nb) return; if (!chat.some((m) => !m.live)) { setTab('chat'); $('#q').focus(); return; }
  await archiveCurrent(); releaseBlobUrls(); chat = []; cancelReply(); await DB.set('chat:' + nb.id, []); renderChat(); updateHistN(); setTab('chat'); toast('Yeni sohbet başladı. Öncekine Konular’dan dönebilirsin.');
}
let HD = null;
function histDlg() {
  if (HD) return HD;
  const list = el('ul', { className: 'list histList' });
  const nw = el('button', { type: 'button', className: 'btn primary histNew', innerHTML: IC.plus || '+' }, el('span', { textContent: 'Yeni sohbet' }));
  nw.onclick = () => { HD.d.close(); newChat(); };
  const d = el('dialog', { className: 'fs hist', id: 'histDlg' }); d.dataset.title = '#Konular';
  d.append(el('div', { className: 'dlg' }, el('h2', { textContent: 'Konular' }), el('p', { className: 'muted histSub' }), nw, list));
  document.body.append(d); fsInit(d); fsGrip(d);
  HD = { d, list, sub: d.querySelector('.histSub') }; return HD;
}
/* Konuyu aç: önce kimliğiyle, yoksa başlık + tarihle (konu açılıp yeniden arşivlenince kimliği değişir) */
async function openTopic(it) {
  if (!nb) return false;
  if (busy) { toast('Yanıt sürüyor; Durdur ile iptal edebilirsin.'); return false; }
  const a = await loadHist(nb.id);
  let k = a.findIndex((x) => x.id === it.id); if (k < 0) k = a.findIndex((x) => x.title === it.title && x.at === it.at);
  if (k < 0) { toast('Bu konu artık Konular’da yok (açılmış ya da silinmiş olabilir).'); return false; }
  const pick = a.splice(k, 1)[0];
  await DB.set(histKey(nb.id), a); await archiveCurrent();
  chat = pick.msgs || []; cancelReply(); await persistChat(); renderChat(); updateHistN(); setTab('chat');
  return true;
}
async function openHist() {
  if (!nb) return; const H = histDlg(); const h = await loadHist(nb.id);
  H.sub.textContent = `${nb.title || 'Bu defter'} · ${h.length ? h.length + ' eski sohbet' : 'henüz eski sohbet yok'}`;
  const cur = chat.filter((m) => !m.live);
  const rows = [];
  if (cur.length) rows.push(el('li', { className: 'histItem on' }, el('span', { className: 'hiIc', innerHTML: IC.chat || '' }), el('span', { className: 't' }, el('b', { textContent: chatTitle(cur) }), el('small', { textContent: `Açık sohbet · ${cur.length} mesaj` }))));
  h.forEach((it, k) => {
    const del = el('button', { type: 'button', className: 'x', title: 'Sil', ariaLabel: `${it.title} sohbetini sil`, innerHTML: IC.trash || '×' });
    del.onclick = async (e) => { e.stopPropagation(); const a = await loadHist(nb.id); a.splice(k, 1); await DB.set(histKey(nb.id), a); updateHistN(); openHist(); };
    const li = el('li', { className: 'histItem', tabIndex: 0, role: 'button' }, el('span', { className: 'hiIc', innerHTML: IC.chat || '' }), el('span', { className: 't' }, el('b', { textContent: it.title }), el('small', { textContent: `${fmtDate(it.at)} · ${it.n} mesaj` })), del);
    const go = async () => { if (await openTopic(it)) H.d.close(); };
    li.onclick = go; li.onkeydown = (e) => { if (e.target === li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(); } };
    rows.push(li);
  });
  if (!rows.length) rows.push(el('li', { className: 'histEmpty muted', textContent: 'Burada önceki sohbetlerin listelenir. “Yeni sohbet” ile başladığında açık sohbet buraya taşınır.' }));
  H.list.replaceChildren(...rows);
  if (!H.d.open) H.d.showModal();
}
async function persistChat() { try { if (nb) { await DB.set('chat:' + nb.id, chat.filter((m) => !m.live && !m.card).slice(-60)); await touchNb(); } } catch (e) { console.warn('Sohbet kaydedilemedi:', e); toast('Sohbet cihaza kaydedilemedi; depolama dolu ya da kısıtlı olabilir.'); } }

/* ---------------- Stüdyo işleri sohbette ----------------
   Araçlar, Stüdyo panelleri ve yazılan emirler aynı yoldan geçer: (varsa) emir balonu → canlı ilerleme → sonuç.
   Sonuç görsel / ses / video (adres ya da dosya), web sonuçları, dosya listesi ya da metin olabilir. */
const blobUrls = new WeakMap();
const liveBlobUrls = new Set();
function makeBlobUrl(blob) {
  let u = blobUrls.get(blob);
  if (!u) { u = URL.createObjectURL(blob); blobUrls.set(blob, u); }
  liveBlobUrls.add(u);
  return u;
}
function releaseBlobUrls() { for (const u of liveBlobUrls) URL.revokeObjectURL(u); liveBlobUrls.clear(); }
function withBlob(m) {
  if (!m.blob || m.img || m.audio || m.video) return m;
  const u = makeBlobUrl(m.blob);
  const t = m.blob.type || ''; const k = /^image\//.test(t) ? 'img' : /^audio\//.test(t) ? 'audio' : /^video\//.test(t) ? 'video' : '';
  return k ? { ...m, [k]: u } : m;
}
async function chatTask({ cmd, via, label, run, signal: external } = {}) {
  if (!nb) throw new Error('Sonucun sohbete düşmesi için önce bir not defteri aç.');
  const ctl = external || beginTask(via || 'stüdyo');
  if (!ctl) throw new Error('Başka bir işlem sürüyor; önce Durdur’a bas.');
  const signal = external ? (external.signal || external) : ctl.signal;
  const owns = !external;
  if (cmd) chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: cmd });
  const m = { id: uid(), role: 'assistant', via, text: `${label}…`, live: true, at: Date.now() };
  chat.push(m); renderChat();
  const set = (t) => { if (signal.aborted) return; bumpActivity(); m.text = t; const n = $(`#msgs .msg[data-mid="${m.id}"] .mBd`); if (n) n.innerHTML = md(t); };
  /* araç / ajan işinde saniye sayacı işin başından beri geçen süreyi sayar (model cevabında son sözcükten beri geçen süre) */
  const t0 = Date.now();
  const tick = setInterval(() => { const n = $(`#msgs .msg[data-mid="${m.id}"] .mLiveSec`); if (n) n.textContent = `${Math.round((Date.now() - t0) / 1000)} sn`; }, 1000);
  chatSrcDepth++;
  try {
    const r = await raceAbort(run(set, signal), signal);
    delete m.live; Object.assign(m, r || {}); if (!m.text) m.text = label;
    return m;
  } catch (e) {
    delete m.live; m.err = true;
    const cancelled = signal.aborted;
    m.text = cancelled ? `${label} durduruldu.` : String(e.message || e);
    if (!cancelled) throw e;
    return m;
  } finally {
    clearInterval(tick);
    chatSrcDepth = Math.max(0, chatSrcDepth - 1);
    if (owns) endTask(ctl);
    if (chat.includes(m)) { renderChat(); persistChat(); }
  }
}
/* yanıtın altında "Kaynaklara ekle" (ör. magnet / .torrent bilgisi): tıklanınca kaynak olur, düğme "Kaynaklarda ✓" kalır */
function offerNode(m) {
  const o = m.offer;
  const b = el('button', { type: 'button', className: 'btn sm', textContent: o.added ? 'Kaynaklarda ✓' : o.label || 'Kaynaklara ekle', disabled: !!o.added });
  b.onclick = async () => {
    b.disabled = true;
    try { const s = await addSource(o.title, o.text, o.kind || 'Metin', '', { origin: o.origin, cite: o.cite || undefined, silent: true }); if (!s) { b.disabled = false; return; } o.added = true; b.textContent = 'Kaynaklarda ✓'; notify(`“${o.title}” kaynaklara eklendi.`, { kind: 'ok' }); persistChat(); }
    catch (e) { b.disabled = false; toast(e?.message || String(e)); }
  };
  return el('div', { className: 'offerRow' }, b);
}
function webNode(m) {
  const head = el('div'); head.innerHTML = md(m.text || '');
  const rows = (m.web || []).map((r) => {
    const add = el('button', { type: 'button', className: 'btn sm', textContent: r.added ? 'Eklendi ✓' : 'Kaynak ekle', disabled: !!r.added });
    add.onclick = async () => { await addSource(r.title || r.url, `Kaynak: ${r.url}\n\n${r.content || r.snippet || ''}`, 'Web', '', { silent: true }); r.added = true; add.textContent = 'Eklendi ✓'; add.disabled = true; persistChat(); };
    return el('li', { className: 'webRes' }, el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', textContent: r.title || r.url }), el('small', { textContent: r.url }),
      r.snippet ? el('span', { textContent: r.snippet.slice(0, 220) }) : null, el('div', { className: 'webAct' }, el('em', { textContent: r.content ? `${r.content.length} karakter okundu` : 'yalnızca özet' }), add));
  });
  return el('div', { className: 'webMsg' }, head, el('ul', { className: 'webList' }, ...rows));
}
function filesNode(m) {
  const head = el('div'); head.innerHTML = md(m.text || '');
  return el('div', { className: 'filesMsg' }, head, el('ul', { className: 'fileList' }, ...(m.files || []).map((f) => {
    let u = f.url; if (f.blob) u = makeBlobUrl(f.blob);
    const t = f.blob?.type || f.type || '';
    const thumb = /^image\//.test(t) ? el('img', { className: 'fileTh', src: u, alt: '', loading: 'lazy' }) : el('span', { className: 'fileTh fileExt', textContent: (f.name.split('.').pop() || '').slice(0, 4).toUpperCase() });
    const open = el('button', { type: 'button', className: 'fileOpen', title: `${f.name}: önizle`, onclick: () => preview(f.blob ? { blob: f.blob, name: f.name } : { url: f.url, name: f.name }) }, thumb, el('span', { className: 'fileNm' }, el('b', { textContent: f.name }), el('small', { textContent: fmtSize(f.blob?.size || f.size || 0) })));
    return el('li', { className: 'fileRow' }, u ? open : el('span', { className: 'fileOpen' }, ...open.childNodes), u ? el('a', { className: 'btn sm', href: u, download: f.name, textContent: 'İndir' }) : null);
  })));
}
/* Dönüştür ve benzeri stüdyolar: çıkan dosyalar sohbete (tek görsel/ses/video ise oynatıcı kartıyla) */
async function chatFiles(title, items, via = 'Dönüştür') {
  if (!nb || !items?.length) return;
  const one = items.length === 1 && /^(image|audio|video)\//.test(items[0].blob?.type || '');
  chat.push(one ? { id: uid(), role: 'assistant', via, at: Date.now(), blob: items[0].blob, fname: items[0].name, text: `${title} · ${items[0].name}` }
    : { id: uid(), role: 'assistant', via, at: Date.now(), kind: 'files', text: `**${title}** · ${items.length} dosya`, files: items.map((x) => ({ name: x.name, blob: x.blob, url: x.blob ? undefined : x.url, size: x.size })) });
  renderChat(); await persistChat();
}

async function run({ userText, shownText, messages, cites, title, maxTokens, demo, reply: rq, atts, cmd }) {
  if (busy) return;
  const ctl = beginTask('sohbet'); if (!ctl) return;
  const signal = ctl.signal;
  const reply = { id: uid(), role: 'assistant', text: '', live: true, cites, title, at: Date.now() };
  let ticker = null, lastTokenAt = Date.now(), timedOut = false, hinted = false;
  bumpActivity = () => { lastTokenAt = Date.now(); };
  try {
    chat.push({ id: uid(), at: Date.now(), role: 'user', text: shownText ?? userText, ...(cmd ? { cmd: true } : {}), ...(rq ? { reply: rq } : {}), ...(atts?.length ? { atts } : {}) });
    chat.push(reply); renderChat();
    const node = () => { const n = $(`#msgs .msg[data-mid="${reply.id}"]`); return n?.querySelector('.mBd') || n || el('div'); };
    const sub = (s) => $(`#msgs .msg[data-mid="${reply.id}"] ${s}`);
    const paint = () => { node().innerHTML = md(reply.text); const b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; };
    const paintNote = () => { const n = sub('.mWait'); if (n) { n.innerHTML = reply.note ? md(reply.note) : ''; n.hidden = !reply.note; } };
    const setSec = (s) => { const n = sub('.mLiveSec'); if (n) n.textContent = `${s} sn`; };
    ticker = setInterval(() => {
      const idle = Math.max(0, Math.round((Date.now() - lastTokenAt) / 1000));
      setSec(idle);
      if (signal.aborted) { if (!timedOut && reply.note !== 'Durduruluyor…') { reply.note = 'Durduruluyor…'; paintNote(); } return; }
      if (idle >= 25 && !hinted) { hinted = true; reply.note = 'İlk sözcük gecikiyor. İşlemciyle çalışıyorsa normal olabilir; **Durdur** ile iptal edip daha küçük model ya da CPU seçeneğini deneyebilirsin.'; paintNote(); }
      if (idle >= 180 && !timedOut) { timedOut = true; ctl.abort('Zaman aşımı'); reply.note = 'Model 180 saniye yanıt vermedi; iş iptal edildi.'; paintNote(); }
    }, 1000);
    const stream = chatStream(messages, { maxTokens, signal, demo, onToken: (t) => { bumpActivity(); setSec(0); if (reply.note && !timedOut && !signal.aborted) { delete reply.note; paintNote(); } reply.text += t; paint(); liveEmit(reply, 'update'); }, onUsage: demo ? undefined : (u) => usage.add({ ...u, kind: cmd ? 'komut' : 'sohbet', label: title || engine.label || CFG.engine }) });
    await raceAbort(stream, signal);
    if (!reply.text.trim()) reply.text = timedOut ? 'Model yanıt vermedi. Daha küçük bir model ya da yerel sunucu dene.' : signal.aborted ? '(Durduruldu.)' : '(Boş cevap geldi. Soruyu değiştirmeyi dene.)';
  } catch (e) {
    const cancelled = signal.aborted;
    reply.err = !cancelled && !timedOut;
    const msg = String(e?.message || e);
    reply.text = timedOut ? (reply.text || 'Model yanıt vermedi.') + '\n\nDaha küçük model, CPU modu ya da yerel sunucu dene.' : cancelled ? (reply.text || 'Yanıt durduruldu.') : `Hata: ${msg}`;
  } finally {
    if (ticker) clearInterval(ticker);
    bumpActivity = () => {};
    delete reply.note;
    reply.live = false;
    endTask(ctl);
    if (!reply.text.trim()) reply.text = reply.err ? 'Yanıt alınamadı.' : '(Boş cevap geldi. Soruyu değiştirmeyi dene.)';
    renderChat(); persistChat();
  }
  return reply;
}

const IMAGE_TOOL_HINT = '\n\nKullanıcı bir görsel/resim/çizim/illüstrasyon oluşturmanı isterse cevabının sonuna tek satırda [GORSEL_URET: <kısa İngilizce görsel istemi>] yaz; Class otomatik olarak görsel modelini çalıştırıp sohbette görseli üretir.';
function extractImageToolRequest(text) {
  const s = String(text || '');
  const tag = s.match(/\[GORSEL_URET\s*:\s*([^\]]+)\]/i);
  if (tag) return { prompt: tag[1].trim(), cleaned: s.replace(tag[0], '').trim() };
  const line = s.match(/^\s*ARAÇ\s+(\{[\s\S]*?\})\s*$/m);
  if (line) {
    try {
      const obj = JSON.parse(line[1]);
      if (obj?.name === 'generate_image' && obj?.arguments?.prompt) {
        return { prompt: String(obj.arguments.prompt).trim(), cleaned: s.replace(line[0], '').trim() };
      }
    } catch {}
  }
  return null;
}

/* Sesli sohbette cevap yüksek sesle okunur: kısa, sıcak, konuşma dili; biçimlendirme yok */
const VOICE_HINT = '\n\nSESLİ SOHBET: Cevabın yüksek sesle okunacak. Doğal, sıcak ve samimi bir konuşma diliyle kısa cevap ver (genelde 2–4 cümle). Başlık, madde işareti, tablo, kod, bağlantı ve emoji kullanma. Kullanıcı derdini anlatıyorsa önce dinlediğini ve anladığını göster, yargılama; sonra nazikçe yardımcı ol ya da kısa bir soru sor.';
/* canlı cevap metni: sesli sohbet cümle cümle seslendirebilsin diye */
const liveEmit = (m, phase) => { try { window.dispatchEvent(new CustomEvent('defter:live', { detail: { id: m.id, text: m.text || '', phase } })); } catch {} };
function buildChatMessages(question, { voice, fileCtx } = {}) {
  const on = enabledSources();
  /* geçmişte eklenen dosyaların adı da hatırlansın ("o dosyada…") */
  const hist = ctxPool().map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: ((m.role === 'user' && m.atts?.length ? `[Ekler: ${m.atts.map((a) => a.name).join(', ')}] ` : '') + (m.text || '')).slice(0, 1200) }));
  const files = fileCtx ? `\n\nKULLANICININ BU MESAJLA EKLEDİĞİ DOSYALAR (türü dosyanın kendi baytlarından tanındı, uzantıdan değil):\n${fileCtx}\nKullanıcı "bu dosya", "bunu", "ekteki" derse bu dosyaları kastediyor. İçeriği verilmeyen dosyanın içeriğini uydurma; yalnız türünü ve bilinenleri söyle.` : '';
  const extra = files + (CFG.sys.trim() ? `\n\nKullanıcının ek talimatı: ${CFG.sys.trim().slice(0, 1200)}` : '') + (voice ? VOICE_HINT : '');
  if (!on.length) return { messages: [{ role: 'system', content: 'Yardımsever bir asistansın. Türkçe, kısa ve net cevap ver.' + IMAGE_TOOL_HINT + extra }, ...hist, { role: 'user', content: question }], cites: [] };
  const histChars = hist.reduce((n, h) => n + h.content.length, 0);
  let hits = search(question, on, 8); let used = 0; const picked = [];
  for (const h of hits) { if (used + h.text.length > budgetChars(histChars + question.length + 500)) break; picked.push(h); used += h.text.length; }
  const cites = picked.map((h, i) => ({ n: i + 1, title: h.src.title, text: h.text }));
  const ctx = cites.map((c) => `[${c.n}] (${c.title})\n${c.text}`).join('\n\n');
  const sys = 'Sen kullanıcının kaynaklarıyla çalışan bir araştırma yardımcısısın. Yalnızca aşağıdaki kaynak parçalarına dayanarak Türkçe cevap ver. Kullandığın her bilginin sonuna parça numarasını köşeli parantezle yaz, örneğin [1] veya [2][3]. Kaynaklarda cevap yoksa bunu açıkça söyle, uydurma.' + IMAGE_TOOL_HINT + '\n\nKAYNAK PARÇALARI:\n' + ctx;
  return { messages: [{ role: 'system', content: sys + extra }, ...hist, { role: 'user', content: question }], cites };
}
async function fitSystem(messages) {
  const sys = messages.find((m) => m.role === 'system');
  if (!sys) return messages;
  const budget = Math.max(512, Math.round(engine.nctx * 0.45));
  const content = await perf.compact(sys.content, budget);
  return content === sys.content ? messages : messages.map((m) => (m === sys ? { ...m, content } : m));
}
function demoAnswer(cites) {
  if (!cites.length) return 'Demo kipi: model yüklü değil. Gerçek cevap için üstten bir model yükle.';
  return 'Demo kipi — gerçek model yüklü değil. Sorunla en çok eşleşen kaynak parçaları:\n\n' + cites.slice(0, 3).map((c) => `- ${c.text.replace(/\s+/g, ' ').slice(0, 220)}… [${c.n}]`).join('\n');
}

const singleAgent = createAgent({
  CFG, engine, chatStream, chatTask, studyMaterial, addSource, saveNote, toast: (t) => toast(t),
  sources: () => enabledSources(),
  searchMore: (q, n) => search(q, enabledSources(), n),
});

async function askAgent(question, { reply: rq, atts, voice, fileCtx } = {}) {
  const full = rq ? `(${rq.who} mesajına yanıt: "${(chat.find((m) => m.id === rq.id)?.text || rq.text).slice(0, 600)}")\n\n${question}` : question;
  const { messages, cites } = buildChatMessages(full, { voice, fileCtx });
  const fitted = await fitSystem(messages);
  const ctl = beginTask('asistan'); if (!ctl) return null;
  $('#ctxInfo').textContent = cites.length ? `${cites.length} kaynak parçası · tek asistan` : 'Tek asistan (çevrimdışı/yerel destekli)';
  chat.push({ id: uid(), at: Date.now(), role: 'user', text: question, ...(rq ? { reply: rq } : {}), ...(atts?.length ? { atts } : {}) });
  const node = (m) => $(`#msgs .msg[data-mid="${m.id}"] .mBd`);
  const onLive = {
    start: () => { const m = { id: uid(), role: 'assistant', text: '', live: true, at: Date.now() }; chat.push(m); renderChat(); const n = node(m); if (n) n.innerHTML = '<span class="agThink">Düşünüyor…</span>'; liveEmit(m, 'start'); return m; },
    update: (m) => { const n = node(m); if (n) { n.innerHTML = md(m.text); $('#msgs').scrollTop = $('#msgs').scrollHeight; } liveEmit(m, 'update'); },
    close: (m) => { delete m.live; liveEmit(m, 'close'); if (!m.text.trim()) { const i = chat.indexOf(m); if (i >= 0) chat.splice(i, 1); } renderChat(); },
  };
  let last = null;
  try { last = await singleAgent.run(question, { messages: fitted, cites, signal: ctl.signal, onLive }); }
  catch (e) {
    last = chat.filter((m) => m.live).pop() || { id: uid(), role: 'assistant', at: Date.now() };
    if (!chat.includes(last)) chat.push(last);
    if (!ctl.signal.aborted) { last.err = true; last.text = `Hata: ${e.message || e}`; }
  }
  for (const m of chat) if (m.live && m !== last) delete m.live;
  if (last) { delete last.live; if (!last.err && !last.text.trim()) last.text = ctl.signal.aborted ? '(Durduruldu.)' : 'Tamam.'; }
  endTask(ctl); renderChat(); persistChat();
  return last;
}

async function runGodmodeChatTurn(question, { reply: rq, atts, fileCtx } = {}) {
  if (busy) return;
  const ctl = beginTask('sohbet'); if (!ctl) return;
  const srcList = enabledSources().slice(0, 6);
  const contextFiles = srcList.map((s) => ({ name: s.title || 'kaynak.txt', content: String(s.text || '').slice(0, 8000) }));
  if (fileCtx) contextFiles.push({ name: 'sohbet-eki.txt', content: String(fileCtx).slice(0, 8000) });
  const history = ctxPool().slice(-6).map((x) => ({ role: x.role === 'user' ? 'user' : 'assistant', content: String(x.text || '').slice(0, 2000) })).filter((x) => x.content);
  const fullQuestion = rq ? `(${rq.who} mesajına yanıt: "${(chat.find((x) => x.id === rq.id)?.text || rq.text).slice(0, 500)}")\n\n${question}` : question;
  const gmMsg = {
    id: uid(), role: 'assistant', kind: 'godmode', via: 'GodMode', at: Date.now(), live: true, text: '',
    gm: { prompt: question, workflow: window.defterGodmode?.state?.workflow || 'chat', panes: [] },
  };
  try {
    chat.push({ id: uid(), at: Date.now(), role: 'user', text: question, ...(rq ? { reply: rq } : {}), ...(atts?.length ? { atts } : {}) });
    chat.push(gmMsg);
    renderChat();
    $('#ctxInfo').textContent = contextFiles.length ? `${contextFiles.length} kaynak ile ${window.defterGodmode.activePanes().length} model paralel çalışıyor…` : `${window.defterGodmode.activePanes().length} model paralel çalışıyor…`;
    const results = await window.defterGodmode.runChatTurn(fullQuestion, {
      contextFiles, history, signal: ctl.signal,
      onUpdate: (panes) => {
        gmMsg.gm.panes = panes;
        const box = $('#msgs');
        const bd = $(`#msgs .msg[data-mid="${gmMsg.id}"] .mBd`);
        if (bd) bd.replaceChildren(window.defterGodmode.renderChatMessage(gmMsg, { md, saveNote, toast, uid }));
        if (box) box.scrollTop = box.scrollHeight;
      },
    });
    gmMsg.gm.panes = results;
    const okList = results.filter((r) => r.status === 'success');
    const okLines = okList.map((r) => `**⚡ ${r.providerLabel || r.provider} (${r.model || r.name}, ${r.latencyMs || 0} ms):**\n${r.text}`);
    gmMsg.text = okLines.length ? okLines.join('\n\n---\n\n') : 'GodMode modelleri yanıt üretemedi.';
    $('#ctxInfo').textContent = contextFiles.length ? `${contextFiles.length} kaynak kullanıldı · ${okList.length}/${results.length} model yanıtladı` : `${okList.length}/${results.length} model yanıtladı`;
  } catch (e) {
    gmMsg.err = true;
    gmMsg.text = `Hata: ${String(e?.message || e)}`;
  } finally {
    gmMsg.live = false;
    endTask(ctl);
    renderChat(); persistChat();
  }
  return gmMsg;
}

async function ask(question, { reply: rq, atts, voice, fileCtx } = {}) {
  if (engine.kind === 'godmode' && window.defterGodmode?.runChatTurn) {
    return runGodmodeChatTurn(question, { reply: rq, atts, fileCtx });
  }
  if (CFG.agent !== false && engine.kind !== 'demo' && engine.kind !== 'none') {
    return askAgent(question, { reply: rq, atts, voice, fileCtx });
  }
  const full = rq ? `(${rq.who} mesajına yanıt: "${(chat.find((m) => m.id === rq.id)?.text || rq.text).slice(0, 600)}")\n\n${question}` : question;
  const { messages, cites } = buildChatMessages(full, { voice, fileCtx });
  const fitted = await fitSystem(messages);
  $('#ctxInfo').textContent = cites.length ? `${cites.length} kaynak parçası kullanıldı · bağlam ${engine.nctx}` : '';
  const res = await run({ userText: question, messages: fitted, cites, maxTokens: CFG.maxTokens, demo: demoAnswer(cites), reply: rq, atts });
  const imgReq = res && !res.err ? extractImageToolRequest(res.text) : null;
  if (imgReq?.prompt) {
    res.text = imgReq.cleaned || `Görsel motoru çalıştırılıyor: ${imgReq.prompt}`;
    renderChat(); persistChat();
    studioCmd('image', imgReq.prompt, '');
  }
  return res;
}

const STUDIO = [
  { id: 'ozet', ic: '📄', label: 'Özet', sub: 'Kısa genel bakış', p: 'Kaynakların kısa ve anlaşılır bir özetini yaz. Önce 2-3 cümlelik genel bakış, sonra en önemli noktalar madde madde.' },
  { id: 'fikir', ic: '💡', label: 'Ana fikirler', sub: 'Madde madde', p: 'Kaynaklardaki ana fikirleri ve önemli bulguları numaralı bir liste olarak çıkar. Her madde tek cümle olsun.' },
  { id: 'sss', ic: '❓', label: 'SSS', sub: 'Sık sorulan sorular', p: 'Bu kaynaklardan 6 adet sık sorulan soru ve kısa cevaplarını üret. Biçim: "S:" ve "C:".' },
  { id: 'rehber', ic: '📚', label: 'Çalışma rehberi', sub: 'Kavramlar + sorular', p: 'Bir çalışma rehberi hazırla: (1) Anahtar kavramlar ve kısa tanımları, (2) Tekrar için 5 kısa cevaplı soru, (3) Düşündürücü 2 soru.' },
];
function studioMsgs(t) {
  const on = enabledSources(); const cap = budgetChars(400); const per = Math.floor(cap / on.length);
  const body = on.map((s) => `### ${s.title}\n${s.text.slice(0, per)}`).join('\n\n');
  const sys = `Sen kullanıcının kaynaklarıyla çalışan bir araştırma yardımcısısın. Yalnızca verilen kaynaklara dayan, Türkçe yaz, uydurma.\n\nKAYNAKLAR:\n${body}`;
  return { messages: [{ role: 'system', content: sys }, { role: 'user', content: t.p }], cut: on.some((s) => s.text.length > per), title: `${t.label} — ${on.map((s) => s.title).join(', ').slice(0, 50)}`,
    demoText: `Demo kipi — "${t.label}" çıktısı gerçek model ile üretilir.\n\n` + on.map((s) => `- ${s.title}: ${s.text.replace(/\s+/g, ' ').slice(0, 140)}…`).join('\n') };
}
async function studio(t, said) {
  if (busy || needModel()) return;
  if (!enabledSources().length) { toast('Önce en az bir kaynak ekle ve seç.'); setTab('sources'); return; }
  const { messages, cut, title, demoText } = studioMsgs(t);
  setTab('chat');
  $('#ctxInfo').textContent = cut ? 'Kaynaklar uzun olduğu için her biri baştan kısaltıldı.' : '';
  const r = await run({ userText: t.label, shownText: said || t.label, cmd: true, messages, cites: [], title, maxTokens: 900, demo: demoText });
  if (r && !r.err && r.text.trim() && engine.kind !== 'demo') await saveNote(title, r.text, t.ic);
}

/* ---------------- Atıf ---------------- */
document.addEventListener('click', (e) => { const c = e.target.closest('.cite-chip'); if (c) showCite(c); });
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('cite-chip')) { e.preventDefault(); showCite(e.target); } });
function showCite(c) {
  const idx = [...$('#msgs').children].indexOf(c.closest('.msg')); const m = chat[idx]; const ci = m?.cites?.find((x) => x.n === +c.dataset.n);
  if (!ci) return;
  const src = sources.find((s) => s.title === ci.title && s.text === ci.text);
  const body = $('#citeBody');
  $('#citeTitle').textContent = `[${ci.n}] ${ci.title}`;
  $('#citeMeta').hidden = true; $('#citeRef').hidden = true; $('#citeEdit').hidden = true;
  $('#citeBody').classList.remove('prose');
  if (src?.lang) body.innerHTML = codeHtml(ci.text, src.lang, src.title);
  else body.textContent = ci.text;
  $('#citeDlg').showModal();
}

/* ---------------- Kaynak ekleme ---------------- */
/* Kaynak ekleme: önce veritabanına yazılır, sonra listeye girer; yazılamazsa listede kaydedilmemiş ("hayalet") kaynak kalmaz.
   Okunabilir metin yoksa null döner ve bildirilir. Veritabanı hatası anlaşılır iletiyle fırlatılır; çağıran gösterir.
   extra: { cite, origin, abstract } (künye penceresi, araştırma kipi). */
async function addSource(title, text, kind, lang, extra = {}) {
  title = String(title ?? '').replace(/\s+/g, ' ').trim().slice(0, 500) || 'Adsız kaynak';
  text = String(text ?? '').replace(/\u0000/g, '').trim();
  if (!text) { const m = `“${title}” içinde okunabilir metin bulunamadı.`; toast(m); notify(m, { kind: 'err' }); return null; }
  if (!nb) return null;
  const language = typeof lang === 'string' && lang ? LANGUAGES.find((l) => l.id === lang || l.ext.includes(lang)) || detectLanguage(title, text) : lang || detectLanguage(title, text);
  const s = { id: uid(), nbId: nb.id, title, text, kind: kind || language?.label || 'Dosya', lang: language?.id || '', enabled: true, addedAt: Date.now() };
  if (kind && ['Makale', 'Kitap', 'Tez', 'Rapor', 'Web', 'Metin'].includes(kind)) s.lang = '';
  if (extra?.cite) s.cite = extra.cite; if (extra?.origin) s.origin = extra.origin; if (extra?.abstract) s.abstract = String(extra.abstract);
  await saveSrc(s);
  if (nb?.id === s.nbId) { sources.push(s); renderSources(); }
  touchNb();
  if (!extra?.silent && !chatSrcDepth) queueSrcSync(s);
  return s;
}
/* Kaynaklar ↔ sohbet eş zamanlı: pencereden / panelden eklenen kaynaklar sohbete tek satırla yazılır
   (sohbet işinin içinde eklenenleri o iş zaten yazar). Art arda eklenenler tek mesajda toplanır. */
let chatSrcDepth = 0, srcSyncQ = [], srcSyncT = 0, srcSyncHold = 0;
function queueSrcSync(s) { srcSyncQ.push({ nbId: s.nbId, title: s.title, kind: s.kind }); clearTimeout(srcSyncT); if (!srcSyncHold) srcSyncT = setTimeout(flushSrcSync, 500); }
/* art arda eklemeler (çoklu dosya, keşfette seçilenler) bitince tek sohbet mesajı */
async function srcBatch(fn) { srcSyncHold++; try { return await fn(); } finally { srcSyncHold--; if (!srcSyncHold && srcSyncQ.length) flushSrcSync(); } }
function flushSrcSync() {
  const items = srcSyncQ.filter((x) => x.nbId === nb?.id); srcSyncQ = [];
  if (!nb || !items.length) return;
  chat.push({ id: uid(), role: 'assistant', via: 'Kaynaklar', at: Date.now(), text: syncNote(items) }); renderChat(); persistChat();
}
const srcEd = mountSrcEdit({ notify, current: () => nb, sources: () => sources, addSource: (...a) => addSource(...a), updateSource });
$('#addFile').onclick = () => $('#srcDlg').showModal();
/* Dosyalar sırayla okunur; her biri listede "okunuyor" satırı olarak görünür, bitince başarı / hata bildirilir.
   PDF'in ilk sayfalarında DOI varsa künyeyi getirme önerilir (kullanıcı onaylarsa Crossref'ten). */
async function ingestFiles(files) {
  const out = [];
  if (!files.length) return out;
  if (!nb) { notify('Kaynak eklemek için önce bir not defteri aç.', { kind: 'err' }); return out; }
  return srcBatch(() => ingestBatch(files, out));
}
async function ingestBatch(files, out) {
  for (const [id] of srcJobs) if (srcJobs.get(id).state !== 'busy') srcJobs.delete(id);
  const jobs = files.map((f) => { const j = { id: uid(), nbId: nb.id, name: f.name, state: 'busy', msg: 'Sırada…' }; srcJobs.set(j.id, j); return j; });
  renderSources();
  for (const [i, f] of files.entries()) {
    const j = jobs[i]; j.msg = 'Okunuyor…'; renderSources();
    try {
      toast(`${f.name} okunuyor…`);
      const text = await readFile(f);
      const language = detectLanguage(f.name, text);
      const kind = /\.torrent$/i.test(f.name) ? 'Torrent' : /\.pdf$/i.test(f.name) ? 'PDF' : DOC_RX.test(f.name) ? f.name.split('.').pop().toUpperCase() : (MEDIA_RX.test(f.name) || /^(audio|video)\//.test(f.type)) ? 'Ses/Video' : language?.label || 'Dosya';
      j.msg = 'Kaydediliyor…'; renderSources();
      const s = await addSource(f.name, text, kind, language?.id);
      if (!s) throw new Error('içinde okunabilir metin bulunamadı');
      j.state = 'ok'; j.msg = `Eklendi · ${srcMeta(s)}`;
      toast(language ? `${f.name} eklendi · ${language.label}` : `${f.name} eklendi`);
      out.push({ name: f.name, text });
      const doi = kind === 'PDF' ? extractDoi(text.slice(0, 6000)) : '';
      if (doi) notify(`${f.name} eklendi. İçinde DOI bulundu: ${doi}`, { kind: 'ok', action: { label: 'Künyeyi getir', run: () => srcEd.edit(s, { doi, fetch: true }) } });
      else if (files.length === 1) notify(`${f.name} eklendi.`, { kind: 'ok' });
    } catch (err) {
      const m = String(err?.message || err); j.state = 'err'; j.msg = `Eklenemedi: ${m}`;
      toast(`${f.name} okunamadı: ${m}`); notify(`${f.name} eklenemedi: ${m}`, { kind: 'err' });
      out.push({ name: f.name, err: m });
    }
    renderSources();
  }
  if (files.length > 1) { const ok = jobs.filter((j) => j.state === 'ok').length; notify(`${ok}/${files.length} dosya eklendi.`, { kind: ok === files.length ? 'ok' : 'err' }); }
  return out;
}
/* Ekli dosyalar modele doğrudan anlatılır: türü (dosyanın baytlarından), boyutu ve okunabiliyorsa içeriğin başı.
   Böylece "bu dosya ne?", "bunu özetle" kaynak aramasına takılmadan cevaplanır. */
async function fileContext(files, read) {
  const budget = Math.max(1500, Math.round((engine.nctx || 4096) * 1.1)); let used = 0; const parts = [];
  for (const f of files) {
    let info; try { info = await identifyFile(f.file || f); } catch { info = null; }
    const r = read.find((x) => x.name === f.name);
    let line = info ? describeFile(info) : `${f.name} — tür tanınamadı`;
    if (r?.err) line += `\n  (okunamadı: ${r.err})`;
    const body = String(r?.text || '').trim();
    if (body) {
      const cut = body.slice(0, Math.max(0, Math.min(3500, budget - used))); used += cut.length;
      if (cut) line += `\n  İçeriğin başı${cut.length < body.length ? ` (${body.length} karakterin ilk ${cut.length} karakteri; tamamı kaynaklarda)` : ''}:\n  «${cut}»`;
    } else if (!r && !info?.text && info?.category !== 'image') line += '\n  (içeriği metin olarak okunamıyor; yalnız türü biliniyor)';
    parts.push('- ' + line);
  }
  return parts.join('\n');
}
$('#fileInput').onchange = async (e) => { const files = [...e.target.files]; e.target.value = ''; await ingestFiles(files); };
let noteMode = false;
const openText = (note) => { noteMode = note; $('#textHead').textContent = note ? 'Not oluştur' : 'Metin yapıştır'; $('#textSave').textContent = note ? 'Kaydet' : 'Ekle'; $('#textTitle').value = ''; $('#textBody').value = ''; $('#textErr').hidden = true; $('#textBody').removeAttribute('aria-invalid'); $('#textDlg').showModal(); };
$('#addText').onclick = () => openText(false);
$('#addNote').onclick = () => openText(true);
$('#addNote2').onclick = () => openText(true);
/* Metin / not kaydı: boşsa pencere açık kalır ve uyarır; kayıt başarısızsa metin kaybolmaz, hata yazılır */
$('#textSave').onclick = async () => {
  const btn = $('#textSave'), body = $('#textBody'), er = $('#textErr'), t = $('#textTitle').value.trim(), raw = body.value, b = raw.trim();
  er.hidden = true; body.removeAttribute('aria-invalid');
  if (!b) { er.textContent = noteMode ? 'Not boş olamaz.' : 'Eklenecek metni yapıştır ya da yaz.'; er.hidden = false; body.setAttribute('aria-invalid', 'true'); body.focus(); return; }
  if (btn.disabled) return;
  const label = btn.textContent; btn.disabled = true; btn.textContent = noteMode ? 'Kaydediliyor…' : 'Ekleniyor…';
  try {
    if (noteMode) await saveNote(t || b.slice(0, 40), b);
    else { const s = await addSource(t || 'Yapıştırılan metin', raw, 'Metin'); if (!s) throw new Error('okunabilir metin bulunamadı'); notify(`“${s.title}” kaynak olarak eklendi.`, { kind: 'ok' }); }
    $('#textDlg').close();
  } catch (e) { er.textContent = `Kaydedilemedi: ${e?.message || e}. Metin duruyor; tekrar deneyebilirsin.`; er.hidden = false; }
  finally { btn.disabled = false; btn.textContent = label; }
};
/* Başlıkta Enter pencereyi kapatmasın (form method="dialog"), metne geçsin */
$('#textTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#textBody').focus(); } });
$('#selAll').onchange = (e) => setEnabled(srcQuery.trim() ? sources.filter((s) => srcMatch(s, srcQuery)) : sources, e.target.checked);
$('#srcBib').onclick = () => srcEd.openBib();
$('#srcQ').addEventListener('input', (e) => setSrcQuery(e.target.value));
$('#srcQ').addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.stopPropagation(); setSrcQuery(''); } });

/* ---------------- Model penceresi ---------------- */
const presetBox = $('#presets');
PRESETS.forEach((p, i) => presetBox.append(el('label', { className: 'preset' }, el('input', { type: 'radio', name: 'preset', value: p.id, checked: i === (MOBILE ? 0 : 1) }), el('div', {}, el('b', { textContent: p.name }), el('small', { textContent: p.note })))));
$('#tuneBtn').onclick = () => (window.defterModels ? window.defterModels.open() : $('#modelDlg').showModal());
$('#dlgCancel').onclick = (e) => { e.preventDefault(); $('#modelDlg').close(); };
$('#godmodeLegacyBtn')?.addEventListener('click', () => { window.defterGodmode?.activate?.(); $('#modelDlg').close(); });
$('#demoBtn').onclick = () => { engine.kind = 'demo'; engine.label = 'Demo'; engine.hardStopped = false; setModelUi('ok', 'Demo kipi (model yok)'); $('#modelDlg').close(); };
/* ---------- Son model: her açılışta indirdiğin GGUF ile devam ----------
   Model tarayıcının önbelleğinde (wllama, OPFS) duruyorsa yeniden indirilmeden açılır. Önbellekte yoksa kendiliğinden
   indirmeye kalkmaz (telefonda veri harcamasın): Model çipinde ve Modeller ekranında söyler. Kendi diskinden seçtiğin
   .gguf dosyası tarayıcı izni gereği yeniden seçilmelidir. */
const hfUrl = (repo, file) => `https://huggingface.co/${repo}/resolve/main/${file}`;
/** Görür modelin görüntü kodlayıcısı: depo dosya listesinden mmproj seçilir (adı sabit yazılmaz). */
async function resolveMmproj(repo) {
  const r = await fetch(`https://huggingface.co/api/models/${repo}`); if (!r.ok) throw new Error(`Görüntü kodlayıcı aranamadı (HTTP ${r.status}).`);
  const f = pickMmproj((await r.json())?.siblings || []); if (!f) throw new Error('Bu depoda görüntü kodlayıcı (mmproj) yok; model ekranı göremez.');
  return f;
}
const modelSource = (src) => (src.mmprojUrl ? { url: src.url, mmprojUrl: src.mmprojUrl } : src.url);
let lastModelRec = null; DB.get('lastModel').then((v) => { lastModelRec = v || null; }).catch(() => {});
function lastSource(lm = lastModelRec) {
  if (!lm || lm.local) return null;
  const p = lm.preset && PRESETS.find((x) => x.id === lm.preset);
  if (!lm.url && !(lm.repo && lm.file) && p && lm.label && lm.label !== p.name) return null; /* eski kayıt: diskten açılmış dosya */
  const url = lm.url || (lm.repo && lm.file ? hfUrl(lm.repo, lm.file) : p ? hfUrl(p.repo, p.file) : '');
  const repo = lm.repo || p?.repo; const mmprojUrl = lm.mmproj && repo ? hfUrl(repo, lm.mmproj) : '';
  return url ? { url, mmprojUrl, label: lm.label || p?.name || url.split('/').pop(), nctx: lm.nctx || engine.nctx, useGpu: lm.useGpu !== false } : null;
}
let restoring = null;
function restoreLastModel({ quiet = false } = {}) {
  if (engine.kind === 'wllama' && engine.wllama) return Promise.resolve(true);
  if (restoring) return restoring;
  restoring = (async () => {
    const lm = await DB.get('lastModel').catch(() => null); if (lm) lastModelRec = lm;
    const src = lastSource(lm || lastModelRec); if (!src || !wasmWorks()) return false;
    const before = engine.kind; const w = await getWllama();
    let cached = false; try { cached = (await w.modelManager.getModels()).some((x) => x.url === src.url); } catch {}
    if (!cached) {
      if (engine.kind === 'none') setModelUi('', `Son model (${src.label}) önbellekte yok`);
      if (!quiet) toast(`Son model (${src.label}) bu tarayıcının önbelleğinde yok; Modeller’den yeniden indir.`);
      return false;
    }
    if (engine.kind === 'none') setModelUi('busy', `Son model açılıyor: ${src.label}`);
    await w.loadModelFromUrl(modelSource(src), { n_ctx: src.nctx, ...(src.useGpu ? {} : { n_gpu_layers: 0 }) });
    /* açılırken başka bir motor seçildiyse (API, sunucu, demo) o seçim kalır; bu model bellekten atılır */
    if (engine.kind !== before) { try { await w.exit(); } catch {} if (engine.wllama === w) engine.wllama = null; return false; }
    engine.kind = 'wllama'; engine.nctx = src.nctx; engine.label = src.label; engine.hardStopped = false; CFG.engine = 'wllama'; saveCfg(); setModelUi('ok', src.label);
    return true;
  })().catch((e) => { if (engine.kind === 'none') setModelUi('', 'Son model açılamadı'); if (!quiet) toast('Son model açılamadı: ' + (e?.message || e)); console.warn('Son model açılamadı:', e); return false; })
    .finally(() => { restoring = null; });
  return restoring;
}
$('#loadBtn').onclick = async () => {
  const btn = $('#loadBtn'); const nctx = +$('#nctx').value; const useGpu = $('#useGpu').checked;
  const file = $('#ggufFile').files[0]; const url = $('#hfUrl').value.trim(); const repo = $('#hfRepo').value.trim(); const hfile = $('#hfFile').value.trim();
  const preset = PRESETS.find((p) => p.id === document.querySelector('input[name=preset]:checked')?.value);
  { const cap = capabilityNote(); if (cap.blocked) { $('#dlText').textContent = cap.text; return; } }
  btn.disabled = true; $('#dlBar').hidden = false; $('#dlFill').style.width = '0%'; $('#dlText').textContent = 'Hazırlanıyor…'; setModelUi('busy', 'Model yükleniyor…');
  let downloadedAt = 0;
  const watch = setInterval(() => {
    if (!downloadedAt) return;
    const sec = Math.round((Date.now() - downloadedAt) / 1000);
    $('#dlText').textContent = sec < 120 ? `İndirildi; model belleğe alınıyor… ${sec} sn` : `Model belleğe alınması uzun sürüyor (${sec} sn). "Kapat" ile çıkıp Demo kipini seçebilir ya da daha küçük model deneyebilirsin.`;
  }, 5000);
  try {
    try { await navigator.storage?.persist?.(); } catch {}
    if (restoring) { $('#dlText').textContent = 'Son model açılıyor; bitince seçtiğin yüklenecek…'; await restoring; }
    if (engine.kind === 'wllama' && engine.wllama) { try { await engine.wllama.exit(); } catch {} engine.wllama = null; engine.kind = 'none'; }
    const w = await getWllama();
    const opts = { n_ctx: nctx, ...(useGpu ? {} : { n_gpu_layers: 0 }), progressCallback: ({ loaded, total }) => {
      const pct = total ? Math.round((loaded / total) * 100) : 0;
      if (total && loaded >= total && !downloadedAt) downloadedAt = Date.now();
      $('#dlFill').style.width = pct + '%';
      $('#dlText').textContent = downloadedAt ? 'İndirildi; model belleğe alınıyor…' : `İndiriliyor… %${pct} (${(loaded / 1e9).toFixed(2)} / ${(total / 1e9).toFixed(2)} GB)`;
    } };
    let label, mmproj = '';
    if (file) { await w.loadModel([file], opts); label = file.name; }
    else if (url) { await w.loadModelFromUrl(url, opts); label = url.split('/').pop(); }
    /* Hugging Face dosyası doğrudan adresinden: önbellekteki kayıtla aynı adres, böylece sonraki açılışta indirmeden açılır */
    else if (repo && hfile) { await w.loadModelFromUrl(hfUrl(repo, hfile), opts); label = `${repo}/${hfile}`; }
    else if (preset.vision) {
      $('#dlText').textContent = 'Görüntü kodlayıcı aranıyor…';
      mmproj = await resolveMmproj(preset.repo);
      await w.loadModelFromUrl({ url: hfUrl(preset.repo, preset.file), mmprojUrl: hfUrl(preset.repo, mmproj) }, opts); label = preset.name;
    }
    else { await w.loadModelFromUrl(hfUrl(preset.repo, preset.file), opts); label = preset.name; }
    engine.kind = 'wllama'; engine.nctx = nctx; engine.label = label; engine.hardStopped = false; CFG.engine = 'wllama'; saveCfg(); setModelUi('ok', label); $('#dlText').textContent = 'Hazır.'; $('#modelDlg').close();
    /* diskten seçilen dosya geri açılamaz: kayıtta kaynak tutulmaz (yoksa önbellekteki hazır model yanlışlıkla açılırdı) */
    lastModelRec = file ? { label, nctx, useGpu, local: true } : { label, nctx, useGpu, preset: preset?.id, repo, file: hfile, url, ...(mmproj ? { mmproj } : {}) };
    DB.set('lastModel', lastModelRec);
  } catch (e) { setModelUi(engine.kind === 'wllama' ? 'ok' : '', engine.kind === 'wllama' ? engine.label : 'Model yüklenmedi'); $('#dlText').textContent = /WebAssembly/i.test(String(e && e.message || e)) ? NO_WASM : `Yüklenemedi: ${e.message || e}`; }
  finally { clearInterval(watch); btn.disabled = false; }
};

/* ---------------- Sohbet formu / sekmeler / dışa aktarım ---------------- */
const q = $('#q');
q.addEventListener('input', () => { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 140) + 'px'; });
q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && (CFG.enterSend || e.ctrlKey || e.metaKey)) { e.preventDefault(); if (busy) { toast('Yanıt sürüyor; Durdur ile iptal edebilirsin.'); return; } $('#composer').requestSubmit(); } });
$('#composer').onsubmit = async (e) => {
  e.preventDefault();
  if (pane !== 'chat') setPane('chat'); /* Son Aktiviteler / Konular açıkken yazınca sohbete dönülür */
  if (busy) { toast('Yanıt sürüyor; Durdur ile iptal edebilirsin.'); return; }
  const t = q.value.trim();
  if ((!t && !pending.length) || busy) return;
  /* bekleyen ajan onayına yazıyla cevap: "tamam" / "hayır" */
  const waiting = askCard && chat.includes(askCard.m) ? askCard : null;
  if (t && waiting && YES_RX.test(t)) { clearQ(); waiting.go('ok'); return; }
  if (t && waiting && NO_RX.test(t)) { clearQ(); waiting.go('no'); return; }
  /* "ajan" → yerel model, "yapay zekâ" → çevrimiçi API (onay kartındaki kutucuklarla aynı) */
  if (t && waiting && AGENT_RX.test(t)) { clearQ(); waiting.go('local'); return; }
  if (t && waiting && AI_RX.test(t)) { clearQ(); waiting.go('ai'); return; }
  /* "ajanla değil yapay zekâ ile devam et": bekleyen kart varsa o iş, yoksa sonraki işler o tarafa geçer */
  const sw = t ? parseSideSwitch(t) : '';
  if (sw && waiting) { clearQ(); waiting.go(sw); return; }
  if (sw) { clearQ(); await switchSide(sw, t); return; }
  { const sl = t && !pending.length ? slideIntent(t) : null; if (sl) { clearQ(); await postSlide(sl, t); return; } }
  if (t && !pending.length && (await jarvisCmd(t)) !== null) return;
  if (window.defterM3U?.handleChatSubmit?.({ text: t, pending, clearQ, consumePending: () => { const xs = pending.slice(); pending = []; renderPending(); return xs; }, chat, renderChat, persistChat, enabledSources, saveNote, addSource, toast, uid })) return;
  if (t && settingsCmd(t)) return;
  if (t && naturalCmd(t)) return;
  if (t && !pending.length && window.defterJarvis?.watching()) { clearQ(); await screenAsk(t); return; }
  await sendPlain(t);
};
/* ---------- Hızlı not ve yapılacaklar (defter başına) ----------
   Liste kv deposunda "todo:<defter>" olarak durur; Notlar'da da "Yapılacaklar" notu olarak görünür (her değişiklikte güncellenir).
   Sohbetteki kart canlıdır: kutucuğa dokununca işaretlenir; eski kartlar o anki listeyi gösterir. */
let todos = [], todosFor = '';
async function loadTodos() { if (!nb) return []; if (todosFor !== nb.id) { todos = (await DB.get('todo:' + nb.id).catch(() => null)) || []; todosFor = nb.id; } return todos; }
async function saveTodos(list) {
  if (!nb) return; todos = list; todosFor = nb.id; await DB.set('todo:' + nb.id, list);
  const body = list.length ? todoMarkdown(list) : '_Liste boş._';
  let n = notes.find((x) => x.nbId === nb.id && x.todo);
  if (n) { n.text = body; n.addedAt = Date.now(); await DB.put('notes', n); } else if (list.length) { n = { id: uid(), nbId: nb.id, title: 'Yapılacaklar', text: body, addedAt: Date.now(), todo: true }; notes.push(n); await DB.put('notes', n); }
  renderNotes(); renderChat();
}
function todoNode(m) {
  const live = nb && todosFor === nb.id; const list = live ? todos : m.todo || [];
  const head = el('div'); head.innerHTML = md(m.text || '');
  if (!list.length) return el('div', { className: 'todoMsg' }, head, el('p', { className: 'muted', textContent: 'Liste boş. “… yapılacaklara ekle” yaz ya da söyle.' }));
  return el('div', { className: 'todoMsg' }, head, el('ul', { className: 'todoList' }, ...list.map((x, i) => el('li', { className: x.done ? 'done' : '' },
    el('label', {}, el('input', { type: 'checkbox', checked: x.done, disabled: !live, onchange: async (e) => { const l = todos.map((y) => (y.id === x.id ? { ...y, done: e.target.checked } : y)); await saveTodos(l); } }),
      el('span', { className: 'todoN', textContent: `${i + 1}.` }), el('span', { textContent: x.text }))))),
    ...(live ? [] : [el('small', { className: 'muted', textContent: 'Bu kart eski; güncel liste için “yapılacaklar” yaz.' })]));
}
const todoCardMsg = (text) => ({ text, extra: { kind: 'todo', todo: todos.map((x) => ({ ...x })) } });
async function todoOp(c) {
  if (!nb) return { text: 'Not ve yapılacaklar için önce bir not defteri aç.' };
  if (c.act === 'note') { await saveNote(c.text.length > 48 ? c.text.slice(0, 46).trimEnd() + '…' : c.text, c.text); return { text: `Not alındı: “${c.text.length > 120 ? c.text.slice(0, 118) + '…' : c.text}”. Notlar’da duruyor.` }; }
  const list = await loadTodos();
  if (c.act === 'todoAdd') {
    const r = todoAdd(list, c.text); await saveTodos(r.list);
    return todoCardMsg(r.added.length ? `Yapılacaklara eklendi: ${r.added.map((x) => `**${x.text}**`).join(', ')} · ${todoSummary(r.list)}.` : 'Bu madde zaten listede.');
  }
  if (c.act === 'todoList') return todoCardMsg(`**Yapılacaklar** · ${todoSummary(list)}`);
  if (c.act === 'todoDone' || c.act === 'todoDel') {
    const it = todoFind(list, c.ref); if (!it) return todoCardMsg(`“${c.ref}” listede bulunamadı.`);
    await saveTodos(c.act === 'todoDone' ? list.map((x) => (x.id === it.id ? { ...x, done: true } : x)) : list.filter((x) => x.id !== it.id));
    return todoCardMsg(`${c.act === 'todoDone' ? 'Tamamlandı' : 'Silindi'}: **${it.text}** · ${todoSummary(todos)}.`);
  }
  if (c.act === 'todoClear') {
    if (!c.done && list.length && !confirm(`${list.length} maddelik yapılacaklar listesi silinsin mi?`)) return { text: 'Liste silinmedi.' };
    const n = list.length; await saveTodos(c.done ? list.filter((x) => !x.done) : []);
    return todoCardMsg(c.done ? `${n - todos.length} tamamlanan madde silindi · ${todoSummary(todos)}.` : 'Liste temizlendi.');
  }
  if (c.act === 'todoPlan') {
    if (needModel()) return { text: 'Plan çıkarmak için bir model gerekiyor (yerel GGUF ya da çevrimiçi). Maddeleri kendin de “… yapılacaklara ekle” diye ekleyebilirsin.' };
    const out = await complete([{ role: 'system', content: 'Kullanıcının hedefini 3-7 kısa, somut, yapılabilir adıma böl. Her satıra bir adım yaz, numaralandır. Açıklama, giriş ya da kapanış cümlesi yazma. Türkçe.' }, { role: 'user', content: c.goal }], { maxTokens: 300, temperature: 0.3 });
    const steps = planSteps(out); if (!steps.length) return { text: 'Model kullanılabilir bir plan yazmadı; hedefi biraz daha açık yazıp yeniden dene.' };
    const r = todoAdd(list, steps.join('\n')); await saveTodos(r.list);
    return todoCardMsg(`**${c.goal}** için ${r.added.length} adım yapılacaklara eklendi (model yazdı; gözden geçir):`);
  }
  return null;
}
/* ---------- Jarvis: anlık komutlar ve ekran/kamera soruları ----------
   Komutlar modele gitmez (docs/jarvis.js çözer, docs/jarvis-ui.js yapar); cevap hemen yazılır ve sesli sohbette söylenir.
   Ekran ya da kamera izlenirken sorulan her soru o anki kareyle birlikte görebilen modele gider; model göremiyorsa bu açıkça söylenir. */
async function jarvisCmd(t, { voice = false } = {}) {
  const c = parseJarvis(t); const J = window.defterJarvis; if (!c || !J) return null;
  clearQ();
  let out;
  try { out = await J.run(c, { voice }); } catch (e) { out = { text: String(e?.message || e) }; }
  const text = typeof out === 'string' ? out : out?.text || '';
  if (out?.quiet || !text) { if (text && !voice) toast(text); return text; }
  if (nb) { chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: t }); chat.push({ id: uid(), role: 'assistant', via: 'Jarvis', at: Date.now(), text, ...(out?.extra || {}) }); renderChat(); persistChat(); }
  else if (!voice) toast(text.replace(/[*_`]/g, '').split('\n')[0]);
  return text;
}
const SEE_HELP = 'Şu anki model görüntü göremiyor, bu yüzden ekrana bakarak cevap veremem. Yerelde görmek için Modeller’den **Gemma 3 4B IT · Görür** modelini indir (tarayıcıda çalışır; PC önerilir) ya da görüntü girişi doğrulanmış çevrimiçi bir model seç. Komutlar (dur, tema, zamanlayıcı…) modelsiz çalışmaya devam eder.';
async function screenAsk(t) {
  const J = window.defterJarvis;
  if (needModel()) return;
  if (!visionOk()) { chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: t }); chat.push({ id: uid(), role: 'assistant', via: 'Jarvis', at: Date.now(), text: SEE_HELP }); renderChat(); persistChat(); return; }
  const src = J.kind() === 'cam' ? 'kamera' : 'ekran';
  await chatTask({ cmd: t, via: 'Jarvis', label: `${src === 'kamera' ? 'Kameraya' : 'Ekrana'} bakıyorum`, run: async (set, signal) => {
    const blob = await J.frame(); if (!blob) throw new Error(`${src === 'kamera' ? 'Kamera' : 'Ekran'} karesi alınamadı; paylaşım kapanmış olabilir.`);
    const url = await new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = j; fr.readAsDataURL(blob); });
    let acc = '';
    await chatStream([{ role: 'system', content: screenNote({ sees: true, source: src }) }, { role: 'user', content: [{ type: 'text', text: t }, { type: 'image_url', image_url: { url } }] }],
      { signal, maxTokens: CFG.maxTokens, onToken: (x) => { acc += x; set(acc); }, onUsage: (u) => usage.add({ ...u, kind: 'jarvis', label: engine.label || CFG.engine }) });
    return { text: acc.trim() || 'Model boş yanıt verdi.', blob, fname: `${src}-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.jpg` };
  } }).catch(() => {});
}
/* Ajan ya da ayar değilse: sohbet modeline sor (ekler kaynak olarak eklenir) */
async function sendPlain(t) {
  if (t && needModel()) return;
  const atts = pending.map(({ name, size, sub, file }) => ({ name, size, sub: sub.split(' · ')[0], type: file.type || '', bid: keepAtt(file) })); const files = pending; pending = []; renderPending();
  const rq = replyTo; cancelReply(); q.value = ''; q.style.height = 'auto';
  const read = [];
  for (const f of files) { if (f.url) URL.revokeObjectURL(f.url); if (f.ok) read.push(...await ingestFiles([f.file])); }
  const fileCtx = files.length ? await fileContext(files, read) : '';
  if (!t) { chat.push({ id: uid(), at: Date.now(), role: 'user', text: '', atts, ...(rq ? { reply: rq } : {}) }); renderChat(); persistChat(); toast(`${files.filter((f) => f.ok).length} dosya kaynak olarak eklendi.`); return; }
  await ask(t, { reply: rq, atts, fileCtx });
}
$('#attBtn').onclick = () => $('#chatFile').click();

/* ---------------- Bilimsel araştırma kipi (OpenAlex + Europe PMC) ----------------
   Sohbet kutusundaki Bilim düğmesi: Kapalı / Hızlı (2 arama) / Derin + (3 sorgu × 2 veri tabanı + açık erişim tam metin).
   Seçim yalnız bu cihazda hatırlanır. Açıkken yazılan her soru araştırmaya gider (yine onay kartıyla). */
const sciDeps = { md, showMenu, toast: (t) => toast(t), notify, addSource: (t, x, k, l, e) => addSource(t, x, k, l, { ...e, silent: true }), persist: () => persistChat(), openPdf: (o) => import('./pdfview.js').then((x) => x.openPdf(o)) };
function sciPlaceholder() {
  const b = $('#sciBtn'); if (!b) return;
  b.classList.toggle('on', sciMode !== 'off'); b.setAttribute('aria-pressed', String(sciMode !== 'off'));
  b.querySelector('span').textContent = sciMode === 'deep' ? 'Derin +' : 'Bilim';
  b.classList.toggle('deep', sciMode === 'deep');
  b.title = sciMode === 'off' ? 'Bilimsel araştırma kipi (kapalı)' : `Bilimsel araştırma: ${sciMode === 'deep' ? 'Derin +' : 'Hızlı'}`;
  b.setAttribute('aria-label', b.title);
  if (sciMode === 'off') return;
  const last = [...chat].reverse().find((m) => m.role !== 'user' && !m.card);
  $('#q').placeholder = last?.kind === 'research' ? 'Devam sorusu sor…' : sciMode === 'deep' ? 'Derin araştırma: bilimsel bir soru sor…' : 'Bilimsel bir soru sor…';
}
function setSciMode(v) { sciMode = v; try { localStorage.setItem('class-sci', v); } catch {} sciPlaceholder(); if (v === 'off') renderSources(); }
{ const b = $('#sciBtn'); if (b) { b.querySelector('i').outerHTML = SCI_IC.flask; b.onclick = () => showMenu(b, [
  { label: 'Kapalı', sub: 'Normal sohbet', run: () => setSciMode('off') },
  { label: 'Hızlı araştırma', sub: '2 arama · OpenAlex · makale özetleri', run: () => setSciMode('fast') },
  { label: 'Derin +', sub: '3 sorgu · OpenAlex + Europe PMC · açık erişim tam metin', run: () => setSciMode('deep') },
], { title: 'Bilimsel araştırma' }); sciPlaceholder(); } }
const slimPaper = (p) => ({ ...p, abstract: String(p.abstract || '').slice(0, 1500) });
async function sciAsk(t, mode = 'fast') {
  const { research } = await import('./scholar.js');
  const hasModel = ['wllama', 'server', 'openai'].includes(engine.kind);
  const prev = [...chat].reverse().find((m) => m.kind === 'research' && !m.err && !m.live);
  const history = prev ? [{ role: 'user', content: String(prev.sci?.question || '').slice(0, 300) }, { role: 'assistant', content: plain(prev.text).slice(0, 700) }] : [];
  const budget = Math.round(Math.max(2500, Math.min(24000, (engine.nctx || 4096) * 2.2)));
  return chatTask({ cmd: t, via: 'Bilimsel araştırma', label: `${SCI_MODES[mode].label} araştırma`, run: async (set, signal) => {
    const m = chat[chat.length - 1];
    m.kind = 'research'; m.text = ''; m.sci = { mode, question: t, steps: [], papers: [], phase: 'plan' };
    const paint = () => { const n = $(`#msgs .msg[data-mid="${m.id}"] .mBd`); if (n) { n.replaceChildren(researchNode(m, sciDeps)); const b = $('#msgs'); if (b && b.scrollHeight - b.scrollTop - b.clientHeight < 160) b.scrollTop = b.scrollHeight; } };
    let raf = 0; const later = () => { bumpActivity(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (m.live) paint(); }); };
    paint();
    const stream = hasModel ? async (msgs, o) => { let txt = ''; await chatStream(msgs, { signal: o.signal, maxTokens: Math.max(700, CFG.maxTokens || 0), onToken: (x) => { txt += x; m.text = txt; later(); }, onUsage: (u) => usage.add({ ...u, kind: 'araştırma', label: engine.label || CFG.engine }) }); return txt; } : null;
    const r = await research(t, {
      mode, signal, budget, history, context: prev?.sci?.question || '',
      fetchFn: (u, o) => fetch(u, o),
      complete: hasModel ? (msgs, o) => complete(msgs, { ...o, signal }) : null, stream,
      onStep: (st, steps) => { m.sci.steps = steps.map((x) => ({ ...x })); later(); },
      onPhase: (ph) => { m.sci.phase = ph; if (ph === 'write') m.text = ''; later(); },
      onPapers: (ps) => { m.sci.papers = ps; later(); },
    });
    return { kind: 'research', text: r.answer, sci: { mode, question: t, steps: r.steps, papers: r.papers.map(slimPaper), bad: r.bad, refsDropped: r.refsDropped, wrote: r.wrote, used: r.used, fullTextUsed: r.fullTextUsed, model: r.wrote ? (engine.label || CFG.engine || 'model') : '' } };
  } }).finally(() => sciPlaceholder());
}
$('#chatFile').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; addPending(f); };
{ const pc = $('#panelChat'); let dn = 0;
  pc.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dn++; pc.classList.add('dropOn'); } });
  pc.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  pc.addEventListener('dragleave', () => { if (--dn <= 0) { dn = 0; pc.classList.remove('dropOn'); } });
  pc.addEventListener('drop', (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); dn = 0; pc.classList.remove('dropOn'); addPending([...e.dataTransfer.files]); });
  q.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); addPending(f); } }); }

/* ---------------- Doğal dil ajanları ve stüdyo emirleri ---------------- */
const plain = (t) => String(t || '').replace(/\[(\d+)\]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`#>|]/g, '').replace(/\s+/g, ' ').trim();
const lastAnswer = () => [...chat].reverse().find((m) => m.role !== 'user' && !m.err && !m.live && !m.via && m.kind !== 'slides' && !m.img && !m.audio && !m.video && m.text);
/* sohbetten Stüdyo'ya emir: iş ilgili stüdyoda yapılır, komut ve sonuç sohbette görünür */
function studioCmd(kind, arg, raw) {
  const G = window.defterHub?.gen; if (!G) { toast('Stüdyolar yüklenemedi.'); return; }
  const [via, label] = { image: ['Görsel', 'Görsel üretiliyor'], tts: ['Ses', 'Seslendiriliyor'], music: ['Müzik', 'Müzik üretiliyor'], video: ['Video', 'Video üretiliyor'], web: ['Web', 'Aranıyor'], stt: ['Yazıya dök', 'Yazıya dökülüyor'] }[kind];
  const go = (run, cmd = raw) => chatTask({ cmd, via, label, run }).catch(() => {});
  if (kind === 'image') return go(async (set) => {
    let p = arg;
    if (!p) {
      const on = enabledSources(); if (!on.length) throw new Error('Ne çizilsin? “... görsel üret” diye yaz ya da önce kaynak seç.');
      await G.need('Görsel stüdyosu'); set('Kaynaklardan görsel istemi yazılıyor…');
      try { if (engine.kind === 'none' || engine.kind === 'demo') throw 0; p = await G.imagePrompt(on.map((s) => s.text.slice(0, 1500)).join('\n\n')); } catch { p = `clean editorial illustration about ${on.map((s) => s.title).join(', ').slice(0, 120)}`; }
    }
    return G.image({ prompt: p }, set);
  });
  if (kind === 'tts') return go(async (set) => { let t = arg; if (!t) { const m = lastAnswer(); if (!m) throw new Error('Seslendirilecek metin yok: “seslendir: metin” ya da “son cevabı seslendir” yaz.'); t = plain(m.text); } return G.speech({ text: t.slice(0, 4000) }, set); });
  if (kind === 'music') return go((set) => G.music({ prompt: arg }, set));
  if (kind === 'video') return go((set) => G.video({ prompt: arg }, set));
  if (kind === 'web') return go(async (set) => G.webMsg(arg, await G.web(arg, set)));
  if (kind === 'stt') {
    const inp = el('input', { type: 'file', accept: 'audio/*,video/*' });
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; go(async (set) => { const t = await transcribe(f, { name: f.name, onPhase: set }); return { text: t ? `**Yazıya döküm · ${f.name}**\n\n${t}` : `${f.name}: konuşma bulunamadı.` }; }, `yazıya dök: ${f.name}`); };
    inp.click();
  }
}
/* yeniden üret: yazılan cümleyi yeniden ajana yönlendir ya da Araçlar adını çalıştır */
function redo(t) {
  if (naturalCmd(t)) return;
  const st = STUDIO.find((x) => x.label === t); if (st) return studio(st);
  const ty = Object.keys(TYPES).find((k) => TYPES[k].label === t); if (ty) return makeRich(ty);
  ask(t);
}
/* ajanların kapsamadığı stüdyo işleri için açık emirler: "… çiz", "… videosu üret", "web'de … ara" */
/* Doğal stüdyo emirleri, araç adları, model/sistem ve stüdyo komutlarının tabloları: agents/route.js (Node'da derlemle sınanır). */
function toolCmd(t) {
  const id = toolMatch(t); if (!id) return false;
  const nm = TYPES[id]?.label || STUDIO.find((x) => x.id === id)?.label || 'Araç';
  return want(nm, () => { clearQ(); if (TYPES[id]) makeRich(id, t); else studio(STUDIO.find((x) => x.id === id), t); });
}
const HUB_AGENT = { 'Görsel soru': 'Görme ajanı', Dönüştür: 'Dönüştürme ajanı', Torrent: 'Torrent ajanı', Wayback: 'Wayback ajanı', Kaynak: 'Kaynak ajanı', Modeller: 'Model ajanı', Sistem: 'Sistem ajanı' };
/* take(): bekleyen ekler ancak iş onaylanınca alınır (onay kartı beklerken dosyalar kaybolmasın) */
function hubChat(t, via, fn, take) {
  return want(HUB_AGENT[via] || via, () => {
    clearQ(); const ctx = take?.();
    chatTask({ cmd: t, via, label: via, run: (set, signal) => fn(set, signal, ctx) }).catch(() => {});
  });
}
function toolChat(t) {
  const C = window.defterHub?.chat;
  /* kaynak: DOI, "magnet… kaynaklara ekle", künye satırı, .torrent + "kaynak ekle", "kaynakları torrent olarak paylaş" */
  const si = sourceIntent(t, pending.map((p) => p.file || p));
  if (si) {
    if (!nb) { toast('Kaynak eklemek için önce bir not defteri aç.'); return true; }
    /* "doi" / "künye": onay istemeden yardım; "künyeyi elle gir" ya da okunamayan "künye: …" satırı: form (kaydedince sohbete yazılır) */
    if (si.kind === 'citeHelp' || si.kind === 'citeForm') {
      clearQ();
      const form = si.kind === 'citeForm';
      chatTask({ cmd: t, via: 'Kaynak', label: 'Kaynak', run: async () => {
        if (!form) return { text: (await import('./srcadd-ui.js')).CITE_HELP };
        srcEd.create(si.title ? { title: si.title } : {});
        return { text: si.title ? `**Künye formu açıldı.** “${si.title.replace(/[*_`]/g, '')}” satırını künye olarak okuyamadım; yazar, yıl ve diğer alanları formda doldur. Kaydedince kaynak eklenir ve burada yazılır.` : '**Künye formu açıldı.** DOI yazıp “Bilgileri getir”e bas ya da alanları elle doldur. Kaydedince kaynak eklenir ve burada yazılır.' };
      } }).catch(() => {});
      return true;
    }
    const take = si.kind === 'torrentFile' ? () => { const files = pending.map((p) => p.file || p); pending = []; renderPending(); return files; } : null;
    return hubChat(t, 'Kaynak', async (set, signal, files) => (await import('./srcadd-ui.js')).chatSource(si, t, set, signal, files || []), take);
  }
  /* torrent: ekli dosyalardan .torrent + magnet, .torrent dosyasını ya da magnet bağlantısını oku (indirme yok) */
  const tor = torrentIntent(t, pending.map((p) => p.file || p));
  if (tor === 'studio') { if (!window.defterHub) return false; clearQ(); window.defterHub.open('convert:torrent'); return true; }
  if (tor) {
    const take = tor === 'magnet' ? null : () => { const files = pending.map((p) => p.file || p); pending = []; renderPending(); return files; };
    return hubChat(t, 'Torrent', async (set, signal, files) => (await import('./torrent-ui.js')).chatTorrent(tor, t, files || [], set, signal), take);
  }
  /* wayback: "example.com'u wayback'ten indir" → arşiv ZIP'i sohbete; "… arşivini kaynak ekle" → arşiv kopyası künyesiyle kaynak olur */
  const wb = pending.length ? null : waybackIntent(t);
  /* "wayback" / "wayback nasıl kullanılır": onay istemeden kısa yardım (ayrı form yok, her şey yazıyla) */
  if (wb?.mode === 'help') {
    if (!nb) { toast('Wayback için önce bir not defteri aç.'); return true; }
    clearQ(); chatTask({ cmd: t, via: 'Wayback', label: 'Wayback', run: async () => ({ text: (await import('./wayback-ui.js')).WAYBACK_HELP }) }).catch(() => {});
    return true;
  }
  if (wb) return hubChat(t, 'Wayback', async (set, signal) => (await import('./wayback-ui.js')).chatWayback(wb, t, set, signal, { messages: chat.slice(0, -2) }));
  /* ekli fotoğraf + düzenleme isteği görsel soruya gitmez; fotoğraf düzenleme ajanı yapar */
  if (pending.some((p) => p.img) && visionOk() && !CONV_RX.test(t) && !editRequest(t, { hasImage: true })) {
    const takeImgs = () => { const imgs = pending.filter((p) => p.img).map((p) => p.file); pending = pending.filter((p) => !p.img); renderPending(); return imgs; };
    return hubChat(t, 'Görsel soru', async (set, signal, imgs) => {
      set(`${imgs.length} görsel modele gönderiliyor…`);
      const parts = [{ type: 'text', text: t }];
      for (const f of imgs) parts.push({ type: 'image_url', image_url: { url: await new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = j; fr.readAsDataURL(f); }) } });
      const out = await complete([{ role: 'user', content: parts }], { signal, maxTokens: CFG.maxTokens });
      return { text: out || 'Model boş yanıt verdi.' };
    }, takeImgs);
  }
  const cv = pending.length && t.match(CONV_RX);
  if (cv) {
    const takeFiles = () => { const files = pending.map((p) => p.file || p); pending = []; renderPending(); return files; };
    return hubChat(t, 'Dönüştür', async (set, signal, files) => {
      set(`${files.length} dosya ${cv[1].toUpperCase()} biçimine dönüştürülüyor…`);
      const { convertFile } = await import('./convert.js');
      const out = await convertFile(files, cv[1].replace(/^metne$/i, 'metin'));
      if (out.length === 1 && /^(image|audio|video)\//.test(out[0].blob?.type || '')) return { blob: out[0].blob, text: `Dönüştürüldü · ${out[0].name}` };
      return { kind: 'files', text: `**Dönüştürüldü** · ${out.length} dosya`, files: out.map((x) => ({ name: x.name, blob: x.blob, size: x.blob?.size })) };
    }, takeFiles);
  }
  if (!C) return false;
  const h = hubMatch(t);
  if (!h) return false;
  if (h.kind === 'hfKey') { clearQ(); keyCard('hf', '', t); return true; }
  const via = ['models', 'hf', 'download', 'use'].includes(h.kind) ? 'Modeller' : 'Sistem';
  const fn = { models: C.models, hf: (set, sg) => C.hf(h.arg, set, sg), download: (set, sg) => C.download(h.arg, set, sg), use: (set, sg) => C.use(h.arg, set, sg), updateCheck: C.updateCheck, updateApply: C.updateApply, cleanup: C.cleanup, sysInfo: C.sysInfo }[h.kind];
  return hubChat(t, via, fn);
}
function studioText(t) {
  if (toolChat(t)) return true;
  const so = studioOpen(t);
  if (so && window.defterHub) { q.value = ''; q.style.height = 'auto'; window.defterHub.open(so); return true; }
  if (!pending.length && STT_BARE.test(t)) return want('Yazıya dökme ajanı', () => { clearQ(); studioCmd('stt', '', t); });
  const u = t.match(URL_ADD);
  if (u && URL_VERB.test(t) && !/youtu\.?be/i.test(u[1])) {
    if (!nb) { toast('Kaynak eklemek için önce bir not defteri aç.'); return true; }
    const G = window.defterHub?.gen; if (!G?.page) { toast('Web stüdyosu yüklenemedi.'); return true; }
    const url = u[1].replace(/[.,;:!?)\]]+$/, '');
    return want('Web ajanı', () => { clearQ();
    chatTask({ cmd: t, via: 'Web', label: 'Sayfa okunuyor', run: async (set) => {
      set?.('Sayfa okunuyor…'); const pg = await G.page(url);
      await addSource(pg.title, pg.text);
      return { text: `**Kaynak eklendi · ${pg.title}**\n\n${url}\n\n${pg.text.slice(0, 360).trim()}${pg.text.length > 360 ? '…' : ''}` };
    } }).catch(() => {}); });
  }
  return false;
}
const MIN_AGENT_SCORE = 8;
function runAgent(route, t) {
  return want(route.name, () => {
    const files = pending; pending = []; renderPending();
    const rq = replyTo; cancelReply(); clearQ();
    if (route.pluginId !== 'image.edit') ingestFiles(files); /* düzenlenecek fotoğraf kaynak olarak eklenmez */
    window.defterAgents.run(route, { text: t, files, reply: rq });
  });
}
/* sohbetteki son fotoğraf: üretilen / düzenlenen görsel ya da kullanıcının eklediği görsel */
function lastChatImage() {
  for (let i = chat.length - 1; i >= 0; i--) {
    const m = chat[i];
    if (m.img || /^image\//.test(m.blob?.type || '')) return { m };
    const a = (m.atts || []).filter((x) => /^image\//.test(x.type || '') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(x.name || '')).at(-1);
    if (a) return { m, a };
  }
  return null;
}
async function chatImageFile({ m, a }) {
  let b = null;
  if (a) b = await attBlob(a);
  else if (m.blob instanceof Blob) b = m.blob;
  else if (m.img) b = await (await fetch(m.img)).blob();
  if (!b) throw new Error('Sohbetteki son fotoğrafın dosyası bu cihazda yok; fotoğrafı yeniden ekleyip yaz.');
  const name = a?.name || `class-gorsel.${b.type === 'image/jpeg' ? 'jpg' : 'png'}`;
  return new File([b], name, { type: b.type || 'image/png' });
}
/* komut kutusu yok: yazılan cümle önce ajanlara, sonra açık stüdyo emirlerine bakılır.
   Her yol işini want(ajan adı, iş) ile bildirir; naturalCmd önce yalnız planlar, sonra onay kartıyla sorar. */
const STUDIO_AGENT = { image: 'Görsel ajanı', tts: 'Seslendirme ajanı', music: 'Müzik ajanı', video: 'Video ajanı', web: 'Web araştırma ajanı', stt: 'Yazıya dökme ajanı' };
function routeCmd(t) {
  if (t.length > 400) return false;
  t = trRestore(t); /* "gorsel ciz", "ozet cikar" gibi Türkçe karaktersiz komut sözcükleri onarılır (agents/trfix.js) */
  const gm = t.match(/^(?:görev|kodlama görevi|yeni görev)\s*[:：]\s*([\s\S]+)$/i);
  if (gm && window.defterTasks) { q.value = ''; q.style.height = 'auto'; window.defterTasks.open({ description: gm[1].trim() }); return true; }
  /* bilimsel araştırma: sohbet kutusunda Bilim/Derin kipi açıksa ya da cümle makale/literatür istiyorsa */
  const sci = pending.length ? null : sciMode !== 'off' ? sciMode : sciIntent(t);
  if (sci) return want('Bilimsel araştırma ajanı', () => { clearQ(); sciAsk(t, sci).catch((e) => { if (!nb || /Başka bir işlem/.test(e?.message)) toast(e?.message || 'Araştırma başlatılamadı.'); }); });
  if (!pending.length && toolCmd(t)) return true;
  if (studioText(t)) return true;
  /* düzenleme isteği ama fotoğraf eklenmemiş: sohbetteki son fotoğraf düzenlenir ("bunu siyah beyaz yap") */
  if (!pending.some((p) => p.img) && window.defterAgents && editRequest(t, { hasImage: !!lastChatImage() })) {
    const src = lastChatImage();
    if (src) return want('Fotoğraf düzenleme ajanı', () => {
      clearQ();
      chatImageFile(src).then((file) => window.defterAgents.run({ pluginId: 'image.edit', score: 99, name: 'Fotoğraf düzenleme ajanı' }, { text: t, files: [file] }))
        .catch((e) => toast(e?.message || 'Fotoğraf açılamadı.'));
    });
  }
  const route = window.defterAgents?.match?.(t, { files: pending });
  if (route && route.score >= MIN_AGENT_SCORE) return runAgent(route, t);
  const nat = natMatch(t);
  if (nat) return want(STUDIO_AGENT[nat.kind] || 'Stüdyo', () => { clearQ(); studioCmd(nat.kind, nat.arg, t); });
  return false;
}
let planOnly = null;
const clearQ = () => { q.value = ''; q.style.height = 'auto'; };
/** Bir yol işini bildirir: plan aşamasındaysa yalnız kaydeder, değilse hemen çalıştırır. */
function want(name, fn) {
  if (planOnly) { planOnly.name = name; planOnly.fn = fn; return true; }
  fn(); return true;
}
/** Yazılan (ya da söylenen) cümle bir ajana gidiyorsa çalıştırmadan önce her zaman sorar (onay kartı). */
function naturalCmd(t) {
  const plan = {}; planOnly = plan;
  let hit = false; try { hit = routeCmd(t); } finally { planOnly = null; }
  if (!hit) return false;
  if (plan.fn) askAgentCard(t, plan);
  return true;
}

/* ---------------- Sohbet eylem kartları ----------------
   1) Ajan onayı: yazılan cümle bir ajana gidecekse önce "X ajanını çağırayım mı?" diye sorulur; "tamam" yazmak da yeter.
   2) Ayarlar sohbetten: "gemini anahtarımı kaydet", "sağlayıcıyı openrouter yap", "modeli … yap", "ayarlarımı göster"…
   Bekleyen kart sohbet geçmişine kaydedilmez; işleyicileri ve DOM'u yalnız bellekte durur. API anahtarı yalnız
   karttaki parola alanında yaşar: mesaj nesnesine, geçmişe, modele ya da loglara yazılmaz. */
const cardDom = new Map();
function pushCard(card, build) {
  const m = { id: uid(), role: 'assistant', via: card.via || 'Class', at: Date.now(), card, text: card.title || '' };
  const node = el('div', { className: 'ccCard' + (card.cls ? ' ' + card.cls : '') }); build(node, m);
  cardDom.set(m.id, node); chat.push(m); renderChat(); return m;
}
function dropCard(m) { cardDom.delete(m.id); const i = chat.indexOf(m); if (i >= 0) chat.splice(i, 1); }
/** Kartı düz bir sonuç mesajına çevirir (kaydedilir; anahtar içermez). */
function settleCard(m, text, extra = {}) { cardDom.delete(m.id); delete m.card; Object.assign(m, { text, ...extra }); renderChat(); persistChat(); }
const cardNode = (m) => cardDom.get(m.id) || el('div', { className: 'ccCard', textContent: 'Bu istek artık beklemiyor; yeniden yaz.' });
const cardBtn = (label, onclick, cls = '') => el('button', { type: 'button', className: 'btn sm ' + cls, textContent: label, onclick });

let askCard = null;
/* ---------- İşi kim yapsın: ajan mı, yapay zekâ mı ----------
   Ajan = yerel model: tarayıcıdaki GGUF (wllama), yerel sunucu (llama-server, Stable Diffusion, Whisper), Ollama / LM Studio.
   Yapay zekâ = çevrimiçi API: Gemini, OpenAI, OpenRouter, Groq… Görsel, yazı ya da ses fark etmez.
   Her taraf için yalnız doğrulanabilen durum gösterilir: hazır ('yes'), hazırlanabilir ('prep': son GGUF önbellekten açılır,
   kayıtlı anahtara geçilir), yok (''), bu iş için hiç yok ('none'). Hazır olmayan taraf seçilirse o işe ve tarafa uygun
   modeller açılır. Seçim CFG.route[iş] olarak kalır; "tamam" bir dahaki sefere aynı tarafı kullanır. */
const KIND_CAT = { text: 'chat', web: 'chat', vision: 'chat', image: 'image', tts: 'audio', stt: 'audio', music: 'music', video: 'video' };
const TEXT_KINDS = new Set(['text', 'web', 'vision']);
const MEDIA_KINDS = new Set(['image', 'tts', 'stt']);
const apiHost = () => { const b = CFG.api.base || ''; if (isGeminiBase(b)) return 'Gemini'; if (/openrouter\.ai/i.test(b)) return 'OpenRouter'; try { return new URL(b).host; } catch { return 'API'; } };
const mediaModel = (kind) => (kind === 'image' ? CFG.media.image || (isGeminiBase(CFG.api.base) ? GEMINI_IMAGE_MODEL : 'görsel modeli') : CFG.media[kind] || '');
/** Anahtarı kayıtlı bir çevrimiçi sağlayıcı (şu an seçili olan önce) */
function savedCloud() {
  const has = (p) => p.key && p.base && !isLocalBase(p.base) && (CFG.apiKeys?.[p.id] || (CFG.api.provider === p.id && CFG.api.key));
  const cur = presetOf(CFG.api.provider); if (cur && has(cur)) return cur.id;
  return PROVIDER_PRESETS.find(has)?.id || '';
}
async function sideState(kind) {
  const H = window.defterHub; let srv = { ok: false };
  try { srv = (await H?.server?.()) || srv; } catch {}
  const caps = H?.gen?.apiCaps?.() || {};
  const apiLocal = !!CFG.api.base && isLocalBase(CFG.api.base);
  const st = { local: { ok: '', text: '' }, ai: { ok: '', text: '' }, cur: '' };
  if (TEXT_KINDS.has(kind)) {
    const side = engineSide(engine.kind, CFG.api.base); st.cur = side;
    const plain = String(engine.label || '').replace(/^(API|Yerel sunucu) · /, '');
    const lm = lastSource();
    if (side === 'local') st.local = { ok: 'yes', text: plain };
    else if (lm) st.local = { ok: 'prep', how: 'gguf', text: `${lm.label} · cihazındaki GGUF açılır` };
    else if (apiLocal) st.local = { ok: 'prep', how: 'api', text: `${apiHost()} · ${CFG.api.model || 'yerel model'}` };
    else st.local = { ok: '', text: 'cihazına uygun bir GGUF modeli seçilir' };
    const cloud = savedCloud();
    if (side === 'ai') st.ai = { ok: 'yes', text: plain };
    else if (cloud) st.ai = { ok: 'prep', how: 'switch', id: cloud, text: `${provName(cloud)} · anahtar kayıtlı` };
    else st.ai = { ok: '', text: 'çevrimiçi bir model bağlanır (ör. ücretsiz Gemini anahtarı)' };
    if (engine.kind === 'demo') st.demo = true;
  } else if (MEDIA_KINDS.has(kind)) {
    const what = { image: 'Stable Diffusion', tts: 'Türkçe seslendirme', stt: 'Whisper' }[kind];
    st.local = srv.ok ? { ok: 'yes', text: `yerel sunucu · ${what}` } : caps[kind] && apiLocal ? { ok: 'yes', text: `${apiHost()} · ${mediaModel(kind)}` }
      : kind === 'image' && (await H?.gen?.browserImage?.()) ? { ok: 'yes', text: 'bu tarayıcıda · Janus-Pro 1B (WebGPU; ilk seferde 1 GB+ model iner)' } : { ok: '', text: /^(localhost|127\.|\[::1\])/.test(location.hostname) ? 'yerel sunucu bağlı değil' : 'yerel sunucu gerekir (bilgisayarda başlatıcıyla)' };
    st.ai = caps[kind] && !apiLocal ? { ok: 'yes', text: `${apiHost()} · ${mediaModel(kind)}` } : { ok: '', text: kind === 'image' ? 'çevrimiçi görsel modeli bağlanır (ör. Gemini)' : 'çevrimiçi ses modeli bağlanır (ör. OpenAI, Groq)' };
  } else {
    st.local = srv.ok ? { ok: 'yes', text: 'yerel sunucu' } : { ok: '', text: 'yerel sunucu gerekir (bilgisayarda başlatıcıyla)' };
    st.ai = { ok: 'none', text: 'bu iş için çevrimiçi seçenek yok' };
  }
  return st;
}
const usable = (s) => s.ok === 'yes' || s.ok === 'prep';
/** "tamam" denince: son seçilen taraf (kullanılabiliyorsa) → şu an çalışan → hazır olan (önce ajan) → hazırlanabilen */
function defaultSide(kind, st) {
  const pref = CFG.route?.[kind];
  if (pref && st[pref] && usable(st[pref])) return pref;
  if (st.cur && st[st.cur].ok === 'yes') return st.cur;
  for (const x of ['local', 'ai']) if (st[x].ok === 'yes') return x;
  for (const x of ['local', 'ai']) if (st[x].ok === 'prep') return x;
  return st.demo ? 'demo' : '';
}
/** Seçilen tarafı çalışır hâle getirir (gerekirse motoru değiştirir, son GGUF'u önbellekten açar) */
async function prepareSide(side, st) {
  const s = st[side]; if (s.ok === 'yes') return true; if (s.ok !== 'prep') return false;
  if (s.how === 'gguf') return restoreLastModel();
  if (s.how === 'api') { CFG.engine = 'openai'; saveCfg(); setEngine('openai', engineLabelApi(), CFG.ctx); return true; }
  if (s.how === 'switch') { useProvider(s.id, CFG.apiKeys?.[s.id] || ''); return true; }
  return false;
}
/* Sohbetten taraf değiştirme (bekleyen kart yokken): sonraki işler seçilen tarafta; sohbet motoru da geçer.
   Müzik ve video yalnız yerel sunucuda olduğu için onlara dokunulmaz. Sonuç sohbete yazılır; hazır değilse modeller açılır. */
const SWITCH_KINDS = ['text', 'web', 'vision', 'image', 'tts', 'stt'];
async function switchSide(side, t) {
  if (!nb) { toast('Önce bir not defteri aç.'); return ''; }
  if (busy) { toast('Önce süren işi bitir ya da Durdur’a bas.'); return ''; }
  const name = SIDE_NAME[side], other = SIDE_NAME[side === 'ai' ? 'local' : 'ai'];
  chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: t });
  const m = { id: uid(), role: 'assistant', via: 'Ayarlar', at: Date.now(), text: `${name} tarafına geçiliyor…` }; chat.push(m); renderChat();
  try {
    CFG.route = { ...(CFG.route || {}), ...Object.fromEntries(SWITCH_KINDS.map((k) => [k, side])) }; saveCfg();
    const st = await sideState('text'); let line;
    if (st[side].ok === 'yes') line = `Sohbet zaten bu tarafta: **${st[side].text}**.`;
    else if (st[side].ok === 'prep' && (await prepareSide(side, st))) line = `Sohbet modeli geçti: **${(await sideState('text'))[side].text || st[side].text}**.`;
    else { window.defterModels?.open('chat', { task: 'sohbet', side }); line = `${name} bağlı değil: ekranda ${side === 'ai' ? 'yapay zekâ (çevrimiçi)' : 'ajan (yerel)'} sohbet modelleri açıldı; birini seçince sohbet de bu tarafa geçer.`; }
    m.text = `Tamam: ${other.toLocaleLowerCase('tr')} yerine **${name}** (${side === 'ai' ? 'çevrimiçi' : 'yerel'}) ile devam.\n\n- ${line}\n- Görsel, seslendirme ve yazıya dökme işlerinde onay kartındaki “tamam” artık ${name.toLocaleLowerCase('tr')} tarafını seçer; o taraf hazır değilse kart hangisinin çalışacağını gösterir.${side === 'ai' ? '\n- Müzik ve video yalnız ajanla (yerel sunucu) yapılabiliyor; onlar değişmedi.' : ''}\n- Geri dönmek için: “${side === 'ai' ? 'yapay zekâ değil ajanla devam et' : 'ajanla değil yapay zekâ ile devam et'}”.`;
  } catch (e) { m.err = true; m.text = `Geçilemedi: ${e?.message || e}`; }
  renderChat(); persistChat(); return m.text;
}
/* Seçim tanımayan işler (dönüştürme, sistem): yalnız onay sorulur */
async function plainHint(kind) {
  if (kind === 'convert') return 'tarayıcı (dosyalar cihazdan çıkmaz)';
  let srv = { ok: false }; try { srv = (await window.defterHub?.server?.()) || srv; } catch {}
  return srv.ok ? 'yerel sunucu' : 'yerel sunucu gerekiyor (şu an bağlı değil)';
}
function askAgentCard(t, plan) {
  const files = pending; pending = []; renderPending();
  const rq = replyTo; cancelReply(); clearQ();
  if (askCard) { engineWatch.delete(askCard.refresh); dropCard(askCard.m); askCard = null; }
  const label = agentLabel(plan.name); const kind = agentKind(label); const cat = KIND_CAT[kind]; const choice = !!cat;
  const job = jobName(label);
  const title = choice ? `${job} işini kim yapsın: ajan mı, yapay zekâ mı?` : `${accusative(label)} çağırayım mı?`;
  let done = false, checking = false, st = null;
  const status = el('small', { className: 'ccWarn ccNeed', hidden: true });
  const say = (x) => { status.textContent = x; status.hidden = !x; };
  const pickModel = (side) => window.defterModels?.open(cat, { task: `${job} işi`, side });
  const finish = () => { done = true; engineWatch.delete(refresh); dropCard(m); askCard = null; renderChat(); pending = files; renderPending(); if (rq) { replyTo = rq; paintReplyBar(); } };
  const go = async (how) => {
    if (done || checking) return;
    if (!chat.includes(m)) { askCard = null; engineWatch.delete(refresh); return; } /* sohbet temizlendiyse eski onay çalışmaz */
    if (busy && how !== 'no') { toast('Önce süren işi bitir ya da Durdur’a bas.'); return; }
    if (how === 'no') { finish(); sendPlain(t); return 'plain'; }
    if (choice) {
      checking = true;
      try {
        st = await sideState(kind); paint();
        const side = how === 'ok' ? defaultSide(kind, st) : how;
        if (side !== 'demo') {
          if (!side) { say('Bu iş için bağlı model yok: ekranda bu işe ve cihazına uygun modeller açıldı.'); pickModel(''); return 'model'; }
          if (st[side].ok === 'none') { say(`${SIDE_NAME[side]}: ${st[side].text}. “Ajan” de ya da Ajan’a dokun.`); return 'none'; }
          if (st[side].ok === 'prep') say(`${SIDE_NAME[side]} hazırlanıyor: ${st[side].text}…`);
          if (!(await prepareSide(side, st))) {
            say(`${SIDE_NAME[side]} bağlı değil: ekranda bu işe uygun ${side === 'local' ? 'ajan (yerel) modelleri' : 'yapay zekâ (çevrimiçi) modelleri'} açıldı. Birini seçince yine “${side === 'local' ? 'ajan' : 'yapay zekâ'}” de.`);
            pickModel(side); st = await sideState(kind); paint(); return 'model';
          }
          CFG.route = { ...(CFG.route || {}), [kind]: side }; saveCfg();
        }
      } catch (e) { say('Hazırlanamadı: ' + (e?.message || e)); return 'model'; } finally { checking = false; }
      if (done || !chat.includes(m)) return;
    }
    finish(); plan.fn(); return 'ran';
  };
  /* iki taraf kutucuğu: başlık, ne olduğu, durumu; "tamam" ile seçilecek olan işaretli */
  const tiles = el('div', { className: 'ccSides' });
  function tile(side, sub) {
    const s = st?.[side]; const def = st && defaultSide(kind, st) === side;
    const mark = !s ? 'bakılıyor…' : s.ok === 'yes' ? `Hazır · ${s.text}` : s.ok === 'prep' ? `Hazırlanır · ${s.text}` : s.ok === 'none' ? s.text : `Bağlı değil · ${s.text}`;
    return el('button', { type: 'button', className: `ccSide ${side}${def ? ' def' : ''}${s?.ok === 'yes' ? ' ok' : ''}`, disabled: s?.ok === 'none', 'aria-pressed': 'false', onclick: () => go(side) },
      el('b', { textContent: SIDE_NAME[side] }), el('small', { className: 'ccSub', textContent: sub }), el('small', { className: 'ccSt', textContent: mark }),
      def ? el('i', { className: 'ccDef', textContent: '“tamam” = bu' }) : '');
  }
  function paint() {
    if (!choice) return;
    tiles.replaceChildren(tile('local', 'Yerel · GGUF, yerel sunucu, Ollama / LM Studio'), tile('ai', 'Çevrimiçi · Gemini, OpenAI, OpenRouter, Groq'));
  }
  function refresh() { if (done || checking || !choice) return; sideState(kind).then((x) => { st = x; paint(); }).catch(() => {}); }
  const m = pushCard({ title, via: label, cls: 'ccAsk' }, (node) => {
    let who = '';
    if (!choice) { who = el('small', { className: 'ccWho', textContent: 'İşi yapacak: bakılıyor…' }); plainHint(kind).then((h) => { who.textContent = 'İşi yapacak: ' + h; }).catch(() => { who.textContent = ''; }); }
    paint(); refresh();
    node.append(
      el('b', { className: 'ccTitle', textContent: title }),
      el('q', { className: 'ccQuote', textContent: t }),
      files.length ? el('small', { className: 'ccFiles', textContent: `${files.length} ek: ${files.map((f) => f.name).join(', ').slice(0, 120)}` }) : '',
      choice ? tiles : who, status,
      el('div', { className: 'ccBtns' }, choice ? '' : cardBtn('Tamam', () => go('ok'), 'primary'), cardBtn('Hayır, sohbet et', () => go('no')), choice ? cardBtn('Model seç', () => pickModel(''), 'ghost') : ''),
      el('small', { className: 'ccTip', textContent: choice ? '“ajan”, “yapay zekâ”, “tamam” ya da “hayır” yazman (ya da söylemen) de yeter.' : '“tamam” ya da “hayır” yazman da yeter.' }));
  });
  engineWatch.add(refresh);
  /* sesli kipte okunacak soru */
  const speakText = () => {
    if (!choice) return `${title} “Tamam” ya da “hayır” de.`;
    const d = st && defaultSide(kind, st);
    return `${title} “Ajan”, “yapay zekâ” ya da “hayır” de.${d && d !== 'demo' ? ` “Tamam” dersen ${SIDE_NAME[d].toLocaleLowerCase('tr')} yapar.` : ''}`;
  };
  askCard = { m, go, refresh, speakText };
}

/* ---------- ayarlar sohbetten ---------- */
const presetOf = (id) => PROVIDER_PRESETS.find((p) => p.id === id);
const provName = (id) => PROVIDER_NAMES[id] || presetOf(id)?.name || id || 'API';
const curProvider = () => CFG.api.provider || PROVIDER_PRESETS.find((p) => p.base && CFG.api.base && CFG.api.base.startsWith(p.base))?.id || '';
function engineLabelApi() { let h = ''; try { h = new URL(CFG.api.base, location.href).host; } catch {} return `API · ${CFG.api.model || h}`; }
function useProvider(id, key) {
  const p = presetOf(id); if (!p) throw new Error('Bilinmeyen sağlayıcı.');
  const same = CFG.api.provider === id;
  CFG.apiKeys = { ...(CFG.apiKeys || {}) }; if (key) CFG.apiKeys[id] = key;
  CFG.api = { base: p.base || (same ? CFG.api.base : ''), key: key || CFG.apiKeys[id] || (same ? CFG.api.key : '') || '', model: same && CFG.api.model ? CFG.api.model : p.model, provider: id };
  if (!same) CFG.media = { ...CFG_DEF.media, ...p.media };
  CFG.engine = 'openai'; saveCfg(); setEngine('openai', engineLabelApi(), CFG.ctx);
}
/* Kaydedilen anahtarı sağlayıcıya sorarak doğrular (yalnız durum kodu ve model sayısı; yanıt gövdesi gösterilmez) */
async function verifyKey(id, key) {
  const p = presetOf(id); if (!p?.base) return '';
  const url = id === 'openrouter' ? p.base + '/auth/key' : p.base + '/models';
  try {
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + key } });
    if (r.status === 401 || r.status === 403 || r.status === 400) return `Sağlayıcı anahtarı reddetti (HTTP ${r.status}); anahtarı denetle.`;
    if (!r.ok) return `Doğrulanamadı: sağlayıcı HTTP ${r.status} döndü.`;
    const j = await r.json().catch(() => ({})); const n = (j.data || j.models || []).length;
    return id === 'openrouter' ? 'Anahtar doğrulandı (OpenRouter).' : `Anahtar doğrulandı: ${n} model görünüyor.`;
  } catch { return 'Doğrulanamadı (ağ ya da CORS engeli); anahtar yine de kaydedildi.'; }
}
/* Yerel sunucu (ana deponun "Hibrit API & Bulut" ayarı): diğer anahtarlar maskeli gönderilir, sunucu onları korur */
async function serverKey(id, key) {
  const H = window.defterHub; let srv = { ok: false }; try { srv = (await H?.server?.()) || srv; } catch {}
  if (!srv.ok) return '';
  try {
    if (id === 'hf') {
      const r = await fetch('/api/hf-token', key ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: key }) } : { method: 'DELETE' });
      return r.ok ? (key ? 'Yerel sunucuya kaydedildi (model indirme için).' : 'Yerel sunucudan silindi.') : `Yerel sunucu kaydetmedi (HTTP ${r.status}).`;
    }
    const cur = await (await fetch('/api/providers/config')).json();
    const keys = { ...(cur.keys || {}) }; if (key) keys[id] = key; else delete keys[id];
    const r = await fetch('/api/providers/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys, customModels: cur.customModels || {} }) });
    return r.ok ? (key ? 'Yerel sunucuya da kaydedildi (sunucudaki görsel üretimi bu anahtarı kullanır).' : 'Yerel sunucudan da silindi.') : `Yerel sunucu kaydetmedi (HTTP ${r.status}).`;
  } catch { return 'Yerel sunucuya ulaşılamadı; anahtar yalnız bu tarayıcıda.'; }
}
const KEY_PROVIDERS = ['gemini', 'openai', 'openrouter', 'groq', 'hf'];
function keyCard(provider = '', value = '', said = '') {
  const opts = curProvider() === 'other' && CFG.api.base ? [...KEY_PROVIDERS, 'other'] : KEY_PROVIDERS;
  const supported = !provider || opts.includes(provider);
  let sel = supported ? (provider || (opts.includes(curProvider()) ? curProvider() : '') || 'gemini') : provider;
  if (said) chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: redactSecrets(said) });
  pushCard({ title: 'API anahtarı', via: 'Ayarlar', cls: 'ccKey' }, (node, m) => {
    const inp = el('input', { type: 'password', className: 'stIn', placeholder: 'Anahtarı buraya yapıştır', autocomplete: 'off', spellcheck: false, ariaLabel: 'API anahtarı' });
    inp.value = value; value = '';
    const hint = el('small', { className: 'ccWho' });
    const useChat = el('input', { type: 'checkbox', checked: ['none', 'demo', 'openai'].includes(engine.kind) });
    const useRow = el('label', { className: 'ccChk' }, useChat, el('span', { textContent: ' Sohbet de bu sağlayıcıyla çalışsın' }));
    const segs = el('div', { className: 'ccSeg', role: 'radiogroup', ariaLabel: 'Sağlayıcı' });
    const paint = () => {
      segs.replaceChildren(...opts.map((id) => el('button', { type: 'button', className: 'ccOpt' + (id === sel ? ' on' : ''), textContent: provName(id), ariaPressed: String(id === sel), onclick: () => { sel = id; paint(); } })));
      const p = presetOf(sel);
      hint.textContent = sel === 'hf' ? 'Hugging Face anahtarı yalnız yerel sunucuda, model indirmek için kullanılır.' : sel === 'other' ? 'Yazdığın adresin anahtarı · yalnız bu tarayıcıda saklanır.' : `Anahtarı buradan al: ${p?.key || '—'} · bu tarayıcıda saklanır; yerel sunucu açıksa ona da kaydedilir.`;
      useRow.hidden = sel === 'hf';
    };
    paint();
    const msg = el('small', { className: 'stMsg', role: 'status' });
    const save = async () => {
      const key = inp.value.trim();
      if (!key || /\s/.test(key) || key.length < 16) { msg.textContent = 'Geçerli bir anahtar yapıştır (boşluksuz, en az 16 karakter).'; return; }
      inp.value = ''; inp.disabled = true; msg.textContent = 'Kaydediliyor…';
      const lines = [];
      if (sel !== 'hf') {
        CFG.apiKeys = { ...(CFG.apiKeys || {}), [sel]: key };
        if (useChat.checked) { useProvider(sel, key); lines.push(`Sohbet artık **${provName(sel)} · ${CFG.api.model}** ile çalışıyor.`); }
        else { if (CFG.api.provider === sel) CFG.api.key = key; saveCfg(); lines.push(`Sohbet motoru değişmedi; “${provName(sel).toLocaleLowerCase('tr')}'ye geç” yazınca bu anahtar kullanılır.`); }
      }
      const [v, s] = await Promise.all([sel === 'hf' ? '' : verifyKey(sel, key), sel === 'other' ? '' : serverKey(sel, key)]);
      if (sel === 'hf' && !s) lines.push('Yerel sunucu bağlı değil; Hugging Face anahtarı kaydedilmedi.');
      settleCard(m, [`**${provName(sel)} anahtarı ${sel === 'hf' && !s ? 'kaydedilemedi' : 'kaydedildi'}** · anahtarın kendisi sohbete yazılmadı.`, ...lines, v, s].filter(Boolean).join('\n\n'), { via: 'Ayarlar' });
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } };
    node.append(el('b', { className: 'ccTitle', textContent: supported ? 'API anahtarını kaydet' : `${provName(provider)} anahtarı` }),
      said && findSecret(said) ? el('small', { className: 'ccWarn', textContent: 'Mesajında bir API anahtarı vardı: sohbete yazılmadı, modele gönderilmedi. Kaydetmek istersen onayla.' }) : '',
      supported ? segs : el('small', { className: 'ccWarn', textContent: 'Bu anahtar türü tarayıcıdan kullanılamıyor; yerel sunucu açıksa Ayarlar › Hibrit API bölümünden ekleyebilirsin.' }),
      hint, inp, useRow, el('div', { className: 'ccBtns' }, supported ? cardBtn('Kaydet', save, 'primary') : '', cardBtn('Vazgeç', () => { inp.value = ''; dropCard(m); renderChat(); persistChat(); }, 'ghost')), msg);
    setTimeout(() => { if (!inp.value) inp.focus(); }, 0);
  });
}
function forgetKey(id) {
  id = id || curProvider();
  const had = !!(CFG.apiKeys?.[id] || (CFG.api.provider === id && CFG.api.key));
  if (CFG.apiKeys) delete CFG.apiKeys[id];
  if (CFG.api.provider === id) CFG.api.key = '';
  saveCfg();
  return serverKey(id, '').then((s) => [`**${provName(id)} anahtarı ${had ? 'bu tarayıcıdan silindi' : 'bu tarayıcıda zaten yoktu'}.**`, CFG.api.provider === id && CFG.engine === 'openai' ? 'Sohbet bu sağlayıcıyla anahtarsız çalışmaz; yeni anahtar için “anahtarımı kaydet” yaz.' : '', s].filter(Boolean).join('\n\n'));
}
/* Ollama / LM Studio tarayıcıdan ancak izin verilen kökenlere yanıt verir */
const localNote = (id) => id === 'ollama' ? `\n\nOllama’yı tarayıcıdan kullanmak için \`OLLAMA_ORIGINS=${location.origin}\` ortam değişkeniyle başlat (sonra Ollama’yı yeniden aç). Başka bilgisayardaysa “ollama adresini http://IP:11434/v1 yap” yaz.`
  : id === 'lmstudio' ? '\n\nLM Studio’da yerel sunucuyu başlat ve sunucu ayarlarından CORS’u aç. Model adını görmek için “modelleri listele” yaz.' : '';
const providerDone = (id) => `Sohbet artık **${provName(id)} · ${CFG.api.model || 'model seçilmedi'}** ile çalışıyor. Modeli değiştirmek için “modelleri listele” yaz.${localNote(id)}`;
/* Sağlayıcı seçme kartı (eskiden Ayarlar › Yapay zekâ motoru'ndaki API kutusu) */
function providerCard(said) {
  if (said) chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: said });
  pushCard({ title: 'Yapay zekâ sağlayıcısı', via: 'Ayarlar', cls: 'ccProv' }, (node, m) => {
    const cur = curProvider();
    const choose = (id) => {
      if (id === 'other') { settleCard(m, 'OpenAI uyumlu bir sunucunun adresini yaz: “api adresi https://sunucu/v1 yap”. Anahtar gerekiyorsa sonra “api anahtarımı kaydet” yaz.', { via: 'Ayarlar' }); return; }
      const p = presetOf(id); const key = CFG.apiKeys?.[id] || (CFG.api.provider === id ? CFG.api.key : '');
      if (p.key && !key) { dropCard(m); keyCard(id); return; }
      useProvider(id, key); settleCard(m, providerDone(id), { via: 'Ayarlar' });
    };
    node.append(el('b', { className: 'ccTitle', textContent: 'Sohbet hangi yapay zekâyla çalışsın?' }),
      el('small', { className: 'ccWho', textContent: 'API’dekiler (Gemini, OpenAI, OpenRouter, Groq) anahtarla çalışır; anahtar yoksa sorulur. Ollama ve LM Studio bilgisayarında, internetsiz çalışır.' }),
      el('div', { className: 'ccSeg', role: 'group', ariaLabel: 'Sağlayıcı' }, ...PROVIDER_PRESETS.map((p) => el('button', { type: 'button', className: 'ccOpt' + (p.id === cur ? ' on' : ''), textContent: p.name, ariaPressed: String(p.id === cur), onclick: () => choose(p.id) }))),
      el('div', { className: 'ccBtns' }, cardBtn('Vazgeç', () => { dropCard(m); renderChat(); persistChat(); }, 'ghost')));
  });
}
/* Sağlayıcının /models listesi: model seçme kartı (eskiden "Modelleri getir") */
async function fetchModels() {
  const r = await fetch(CFG.api.base.replace(/\/+$/, '') + '/models', { headers: CFG.api.key ? { Authorization: 'Bearer ' + CFG.api.key } : {} });
  if (!r.ok) throw new Error(`Sağlayıcı HTTP ${r.status} döndü${r.status === 401 || r.status === 403 ? ' (anahtarı denetle: “anahtarımı kaydet”)' : ''}.`);
  const j = await r.json().catch(() => ({}));
  const gem = isGeminiBase(CFG.api.base);
  return [...new Set((j.data || j.models || []).map((x) => String(x.id || x.name || '')).filter(Boolean).map((x) => (gem ? x.replace(/^models\//, '') : x)))];
}
function modelsCard(said) {
  if (said) chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: said });
  if (!CFG.api.base) { chat.push({ id: uid(), role: 'assistant', via: 'Ayarlar', at: Date.now(), text: 'Önce bir sağlayıcı seç: “sağlayıcı seç” yaz.' }); renderChat(); persistChat(); return; }
  const prov = curProvider();
  pushCard({ title: 'Modeller', via: 'Ayarlar', cls: 'ccModels' }, (node, m) => {
    const list = el('div', { className: 'ccSeg ccList', role: 'group', ariaLabel: 'Modeller' });
    const find = el('input', { className: 'stIn', type: 'search', placeholder: 'Modelde ara…', ariaLabel: 'Modelde ara', hidden: true });
    const msg = el('small', { className: 'stMsg', role: 'status', textContent: `${provName(prov)} modelleri getiriliyor…` });
    let ids = [];
    const pick = (id) => { CFG.api.model = id; CFG.engine = 'openai'; saveCfg(); setEngine('openai', engineLabelApi(), CFG.ctx); settleCard(m, `Sohbet modeli **${id}** oldu (${provName(prov)}).`, { via: 'Ayarlar' }); };
    const paint = () => {
      const f = find.value.trim().toLocaleLowerCase('tr'); const hit = ids.filter((x) => !f || x.toLocaleLowerCase('tr').includes(f));
      list.replaceChildren(...hit.slice(0, 60).map((id) => el('button', { type: 'button', className: 'ccOpt' + (id === CFG.api.model ? ' on' : ''), textContent: id, ariaPressed: String(id === CFG.api.model), onclick: () => pick(id) })));
      msg.textContent = hit.length > 60 ? `${hit.length} modelden ilk 60’ı gösteriliyor; ara kutusuyla daralt.` : `${hit.length} model${f ? ' eşleşti' : ' bulundu'}.`;
    };
    find.oninput = paint;
    node.append(el('b', { className: 'ccTitle', textContent: `${provName(prov)} · sohbet modelini seç` }), find, list, msg,
      el('div', { className: 'ccBtns' }, cardBtn('Kapat', () => { dropCard(m); renderChat(); persistChat(); }, 'ghost')));
    fetchModels().then((x) => { ids = x; find.hidden = ids.length < 8; if (!ids.length) msg.textContent = 'Sağlayıcı boş liste döndürdü.'; else paint(); },
      (e) => settleCard(m, `Modeller getirilemedi: ${e instanceof TypeError ? 'ağ ya da CORS engeli (adres doğru mu, sunucu açık mı?)' : e.message}${localNote(prov)}`, { via: 'Ayarlar', err: true }));
  });
}
const MEDIA_LABEL = { image: 'Görsel modeli', tts: 'Ses modeli', stt: 'Yazıya dök modeli', voice: 'Birinci ses', voice2: 'İkinci ses' };
async function settingsSummary() {
  const H = window.defterHub; let srv = { ok: false }; try { srv = (await H?.server?.()) || srv; } catch {}
  let persisted = null; try { persisted = await navigator.storage?.persisted?.(); } catch {}
  const p = curProvider(); const keyed = Object.keys(CFG.apiKeys || {}).filter((k) => CFG.apiKeys[k]);
  if (CFG.api.key && p && !keyed.includes(p)) keyed.push(p);
  const img = CFG.media.image || (isGeminiBase(CFG.api.base) ? `${GEMINI_IMAGE_MODEL} (varsayılan)` : 'kapalı');
  return ['**Ayarlar**',
    `- Sohbet motoru: ${engine.kind === 'none' ? 'model seçilmedi' : engine.label}`,
    `- API sağlayıcısı: ${p ? provName(p) : '—'}${CFG.api.model ? ` · model ${CFG.api.model}` : ''}`,
    `- Kayıtlı anahtarlar (bu tarayıcıda): ${keyed.length ? keyed.map(provName).join(', ') : 'yok'} — anahtarlar gösterilmez`,
    `- Görsel modeli: ${img} · ses: ${CFG.media.tts || 'kapalı'}${CFG.media.tts ? ` (sesler ${CFG.media.voice || '—'} / ${CFG.media.voice2 || '—'})` : ''} · yazıya dök: ${CFG.media.stt || 'kapalı'}`,
    `- Sıcaklık ${CFG.temperature} · yanıt uzunluğu ${CFG.maxTokens} token`,
    '- Ajan onayı: her ajan çalışmadan önce sorulur (“tamam” yazman ya da demen yeter)',
    `- Yerel sunucu: ${srv.ok ? 'bağlı' : 'bağlı değil'}`,
    `- Kalıcı depolama: ${persisted === true ? 'verildi' : persisted === false ? 'verilmedi (tarayıcı yer açarken silebilir)' : 'bilinmiyor'}`,
    '', 'Yazarak değiştir: “sağlayıcı seç”, “sağlayıcıyı openrouter yap”, “modelleri listele”, “modeli … yap”, “ollama adresini http://… yap”, “görsel modelini … yap”, “ses modelini tts-1 yap”, “sesi nova yap”, “ikinci sesi onyx yap”, “yazıya dök modelini whisper-1 yap”, “gemini anahtarımı kaydet”, “anahtarımı sil”, “sıcaklığı 0.5 yap”, “yanıt uzunluğunu 1200 yap”, “kalıcı depolamayı aç”.'].join('\n');
}
/** Ayar komutu mu? Öyleyse uygular, sonucu sohbete yazar (anahtar asla yazılmaz). */
function settingsCmd(t) {
  const c = parseSettingCommand(t); if (!c) return false;
  clearQ();
  if (c.op === 'secret') { keyCard(c.provider, c.value, t); return true; }
  if (c.op === 'key') { keyCard(c.provider, '', t); return true; }
  if (c.op === 'pick') { providerCard(t); return true; }
  if (c.op === 'models') { modelsCard(t); return true; }
  const say = (fn) => {
    if (!nb) { toast('Ayarları sohbetten değiştirmek için önce bir not defteri aç.'); return true; }
    chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: t });
    const m = { id: uid(), role: 'assistant', via: 'Ayarlar', at: Date.now(), text: '…' }; chat.push(m); renderChat();
    Promise.resolve().then(fn).then((x) => { m.text = x; }, (e) => { m.err = true; m.text = String(e?.message || e); }).finally(() => { renderChat(); persistChat(); });
    return true;
  };
  switch (c.op) {
    case 'forget': return say(() => forgetKey(c.provider));
    case 'show': return say(settingsSummary);
    case 'provider': return say(() => {
      const p = presetOf(c.provider); const key = CFG.apiKeys?.[c.provider] || (CFG.api.provider === c.provider ? CFG.api.key : '');
      if (p.key && !key) { setTimeout(() => keyCard(c.provider), 0); return `${provName(c.provider)} için kayıtlı anahtar yok; aşağıdaki karta yapıştır.`; }
      useProvider(c.provider, key); return providerDone(c.provider);
    });
    case 'base': return say(() => {
      const host = new URL(c.url).host;
      const id = c.provider && presetOf(c.provider) ? c.provider : PROVIDER_PRESETS.find((p) => p.base && new URL(p.base).host === host)?.id || 'other';
      const same = CFG.api.provider === id;
      CFG.api = { base: c.url, key: CFG.apiKeys?.[id] || (same ? CFG.api.key : ''), model: same && CFG.api.model ? CFG.api.model : presetOf(id)?.model || '', provider: id };
      CFG.engine = 'openai'; saveCfg(); setEngine('openai', engineLabelApi(), CFG.ctx);
      return `API adresi **${host}** oldu (${provName(id)}). ${CFG.api.model ? `Model: ${CFG.api.model}. ` : ''}Modelleri görmek ve bağlantıyı denemek için “modelleri listele” yaz.${localNote(id)}`;
    });
    case 'media': return say(() => {
      CFG.media = { ...CFG.media, [c.kind]: c.model }; saveCfg();
      const L = MEDIA_LABEL[c.kind];
      if (c.model) return `${L} **${c.model}** oldu.${['tts', 'stt', 'voice', 'voice2'].includes(c.kind) ? ' Yerel sunucu yokken Ses ve Yazıya dök bu API modelleriyle çalışır.' : ''}`;
      return c.kind === 'image' && isGeminiBase(CFG.api.base) ? `Görsel modeli boşaltıldı; Gemini’de varsayılan ${GEMINI_IMAGE_MODEL} kullanılır.` : `${L} kapatıldı.`;
    });
    case 'model': return say(() => {
      if (!CFG.api.base) return 'Sohbet modeli API sağlayıcısı için ayarlanır; önce “sağlayıcıyı gemini yap” gibi bir sağlayıcı seç. Yerel sunucu modeli için “… modelini kullan” yaz.';
      CFG.api.model = c.model; CFG.engine = 'openai'; saveCfg(); setEngine('openai', engineLabelApi(), CFG.ctx);
      return `Sohbet modeli **${c.model}** oldu (${provName(curProvider())}). Model adı sağlayıcıda yoksa ilk mesajda hata görürsün.`;
    });
    case 'imageModel': return say(() => { CFG.media = { ...CFG.media, image: c.model }; saveCfg(); return `Görsel modeli **${c.model}** oldu.`; });
    case 'temperature': return say(() => { CFG.temperature = c.value; saveCfg(); return `Sıcaklık **${c.value}** oldu (0 = kararlı, 2 = çok yaratıcı).`; });
    case 'maxTokens': return say(() => { CFG.maxTokens = c.value; saveCfg(); return `Yanıt uzunluğu en fazla **${c.value}** token oldu.`; });
    case 'persist': return say(async () => {
      if (!navigator.storage?.persist) return 'Bu tarayıcı kalıcı depolama izni sormayı desteklemiyor.';
      if (await navigator.storage.persisted()) return 'Kalıcı depolama zaten açık: defterlerin tarayıcı yer açarken silinmez.';
      const ok = await navigator.storage.persist();
      return ok ? 'Kalıcı depolama verildi: defterlerin, kaynakların ve sohbetlerin tarayıcı yer açarken silinmez.' : 'Tarayıcı kalıcı depolamayı vermedi. Chrome bunu siteyle etkileşime ve yer imine göre kendisi karar verir; Firefox sorar. Verilerin yine kaydedilir ama yer daralırsa silinebilir.';
    });
  }
  return false;
}
q.addEventListener('keydown', (e) => { if (e.key === 'Escape' && replyTo && !(thr && replyTo.id === thr)) { e.stopPropagation(); cancelReply(); } });
let lastStopAt = 0;
const stopActive = () => { const now = Date.now(); if (now - lastStopAt < 150) return; lastStopAt = now; if (!abortTasks('Kullanıcı durdurdu')) toast('Durdurulacak bir işlem yok.'); };
$('#stop').addEventListener('click', stopActive);
$('#stop').addEventListener('pointerdown', stopActive);
$('#clearChat').onclick = async () => { if (busy) return; releaseBlobUrls(); chat = []; cancelReply(); await DB.set('chat:' + nb.id, []); renderChat(); };
function download(name, text) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/markdown' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
$('#expChat').onclick = () => download('defter-sohbet.md', '# Class sohbeti\n\n' + chat.map((m) => (m.role === 'user' ? `${m.reply ? `> @${m.reply.who}: ${m.reply.text}\n\n` : ''}**Sen:** ${m.text}${m.atts?.length ? `\n\n📎 ${m.atts.map((a) => a.name).join(', ')}` : ''}` : `**Class:**\n\n${m.text}`) + (m.rx ? `\n\n${m.rx}` : '')).join('\n\n---\n\n') + '\n');
$('#expNotes').onclick = () => download('defter-notlar.md', '# Class notları\n\n' + notes.slice().sort((a, b) => a.addedAt - b.addedAt).map((n) => `## ${n.title}\n\n${n.text}`).join('\n\n---\n\n') + '\n');
function setTab(t) { if (window.defterSlide?.take(t)) return; $('#cols').dataset.tab = t; document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); }
document.querySelectorAll('#tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
/* Stüdyo paneli kaldırıldı: araçlar ve stüdyolar sohbete yazarak/söyleyerek çalışır (toolCmd, studioCmd); notlar ve çıktılar Kaynaklar'ın altında */

/* ---------------- Not defterleri (ana ekran) ---------------- */
const ICONS = ['📘', '🔬', '📚', '🧪', '🌍', '💡', '📊', '🎓'];
const home = { filter: 'all', sort: 'recent', query: '', more: false, shown: 0 };
async function touchNb() { if (!nb) return; nb.updatedAt = Date.now(); try { await DB.put('notebooks', nb); } catch { /* yalnız zaman damgası; kaynak kaydını etkilemez */ } }
function fmtDate(t) { return new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }); }
const SORTS = { recent: 'Son kullanılan', name: 'Ada göre (A–Z)', created: 'Oluşturulma tarihi' };
const FILTERS = { all: 'Tümü', pinned: 'Sabitlenenler' };

function visibleNotebooks() {
  let list = notebooks.filter((n) => (home.filter === 'pinned' ? n.pinned : true) && (!home.query || n.title.toLocaleLowerCase('tr').includes(home.query.toLocaleLowerCase('tr'))));
  const by = { recent: (a, b) => b.updatedAt - a.updatedAt, name: (a, b) => a.title.localeCompare(b.title, 'tr'), created: (a, b) => b.createdAt - a.createdAt }[home.sort];
  return list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || by(a, b));
}
/* ---- Plus UI / Saved "pürüzsüz" yazı kartları (Saved LinkCard + BrandLogoCard + Sabitlenmiş Gönderi, 1:1) ----
   Kapak: deftere özgü renk tonu, nokta ızgara, cam simge kutusu ve hap; solda Sabitle, sağda mesaj sayısı.
   Altında kutusuz akış: meta, başlık, açıklama, zaman ve "Daha" (seçenekler). */
const PX = {
  add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.8 2H7.2C5.1 2 3.4 3.7 3.4 5.8v14.1c0 1.8 1.3 2.6 2.9 1.7l4.9-2.7c.5-.3 1.4-.3 1.9 0l4.9 2.7c1.6.9 2.9.1 2.9-1.7V5.8C20.6 3.7 18.9 2 16.8 2Z"/><path d="M12 7.5v6M9 10.5h6"/></svg>',
  tick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.8 2H7.2C5.1 2 3.4 3.7 3.4 5.8v14.1c0 1.8 1.3 2.6 2.9 1.7l4.9-2.7c.5-.3 1.4-.3 1.9 0l4.9 2.7c1.6.9 2.9.1 2.9-1.7V5.8C20.6 3.7 18.9 2 16.8 2Z"/><path d="m9.2 10.4 1.8 1.8 3.8-3.8"/></svg>',
  msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10v3c0 4-2 6-6 6h-.5c-.3 0-.6.2-.8.4l-1.5 2c-.7.9-1.7.9-2.4 0l-1.5-2c-.2-.2-.5-.4-.8-.4H8c-4 0-6-1-6-6V8c0-4 2-6 6-6h6"/><circle cx="19.5" cy="4.5" r="2.5"/></svg>',
  rank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4.5M12 2v5M16 2v4.5"/><circle cx="12" cy="15" r="7"/><path d="m12 11.6 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 7v10c0 3-1.5 5-5 5H8c-3.5 0-5-2-5-5V7c0-3 1.5-5 5-5h8c3.5 0 5 2 5 5Z"/><path d="M14.5 4.5v2c0 1.1.9 2 2 2h2M8 13h4M8 17h8"/></svg>',
  nb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h12v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H18"/></svg>',
};
const pxHue = (t) => { let h = 0; for (const ch of String(t || '')) h = (h * 31 + ch.codePointAt(0)) % 360; return h; };
function pxAgo(t) {
  const d = (Date.now() - (t || 0)) / 60000;
  if (d < 1) return 'Az önce'; if (d < 60) return `${Math.floor(d)} dk önce`; if (d < 1440) return `${Math.floor(d / 60)} sa önce`; if (d < 2880) return 'Dün';
  return fmtDate(t);
}
function nbMenu(anchor, n) {
  showMenu(anchor, [
    { icon: 'expand', label: 'Aç', run: () => openNb(n.id) },
    { icon: 'edit', label: 'Başlığı düzenle', run: () => renameNb(n) },
    { icon: 'pin', label: n.pinned ? 'Sabitlemeyi kaldır' : 'En üste sabitle', run: async () => { n.pinned = !n.pinned; await DB.put('notebooks', n); renderHome(); } },
    '-', { icon: 'trash', label: 'Sil', danger: true, run: () => deleteNb(n) }]);
}
function pxCover(n, info) {
  const h = pxHue(n.title + (n.icon || ''));
  const cov = el('div', { className: 'pxCov' }); cov.style.setProperty('--h', h);
  cov.append(el('span', { className: 'pxSpot', 'aria-hidden': 'true' }), el('span', { className: 'pxDots', 'aria-hidden': 'true' }),
    el('span', { className: 'pxTile', textContent: n.icon || '📘' }),
    el('span', { className: 'pxPill' }, el('i'), el('b', { textContent: info.src ? `${info.src} kaynak` : 'boş defter' })));
  const pin = el('button', { type: 'button', className: 'pxBm' + (n.pinned ? ' added' : ''), title: n.pinned ? 'Sabitlendi' : 'Sabitle', ariaLabel: n.pinned ? `${n.title}: sabitlemeyi kaldır` : `${n.title}: sabitle`, innerHTML: n.pinned ? PX.tick : PX.add },
    el('span', { className: 'pxBmT', textContent: n.pinned ? 'Sabitlendi' : 'Sabitle' }));
  pin.onclick = async (e) => { e.stopPropagation(); n.pinned = !n.pinned; await DB.put('notebooks', n); renderHome(); };
  const cm = el('span', { className: 'pxCm', title: `${info.msg} mesaj`, innerHTML: PX.msg }, el('b', { textContent: String(info.msg) }));
  cov.append(el('div', { className: 'pxTop' }, pin, cm));
  return cov;
}
function pxCard(n, info, { pinned = false } = {}) {
  const more = el('button', { type: 'button', className: 'pxMore', textContent: 'Daha', ariaLabel: `${n.title}: seçenekler`, ariaHaspopup: 'menu' });
  more.onclick = (e) => { e.stopPropagation(); nbMenu(more, n); };
  const label = n.pinned ? 'sabit' : 'defter';
  const desc = info.titles.length ? info.titles.slice(0, 3).join(' · ') + (info.titles.length > 3 ? ` +${info.titles.length - 3}` : '') : 'Henüz kaynak yok — PDF, metin ya da web adresi ekleyip sohbete başla.';
  const card = el('article', { className: 'pxCard' + (pinned ? ' pxPin' : ''), role: 'button', tabIndex: 0, ariaLabel: `${n.title} not defterini aç` },
    pxCover(n, info),
    el('div', { className: 'pxTxt' },
      el('div', { className: 'pxHd' },
        pinned ? el('div', { className: 'pxLbl', textContent: label }) : el('div', { className: 'pxMeta', innerHTML: PX.nb }, el('span', { textContent: `${info.src} kaynak` }), el('em', { textContent: '·' }), el('span', { className: 'pxLbl', textContent: label })),
        el('h3', { className: 'pxTtl', textContent: n.title || 'Adsız not defteri' }),
        el('p', { className: 'pxDesc', textContent: desc })),
      el('div', { className: 'pxFt' },
        pinned ? el('span', { className: 'pxUpd' }, el('b', { textContent: 'Güncellendi' }), el('time', { textContent: fmtDate(n.updatedAt || n.createdAt) }))
          : el('time', { textContent: pxAgo(n.updatedAt || n.createdAt), title: fmtDate(n.updatedAt || n.createdAt) }),
        more)));
  card.onclick = () => openNb(n.id);
  card.onkeydown = (e) => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openNb(n.id); } };
  card.oncontextmenu = (e) => { e.preventDefault(); nbMenu(more, n); };
  return card;
}
async function renderHome() {
  const grid = $('#nbGrid'); grid.replaceChildren();
  $('#homeTitle').textContent = home.filter === 'pinned' ? 'Sabitlenen not defterleri' : home.query ? `“${home.query}” için sonuçlar` : 'Son not defterleri';
  $('#filterLabel').textContent = FILTERS[home.filter];
  const hr = $('.homeMain .hRow'); if (hr && !hr.querySelector('.pxSecIc')) hr.prepend(el('span', { className: 'pxSecIc', innerHTML: PX.doc }));
  const counts = {}, titles = {}; (await DB.all('sources')).forEach((x) => { counts[x.nbId] = (counts[x.nbId] || 0) + 1; (titles[x.nbId] ||= []).push(x.title); });
  const msgN = {}; await Promise.all(notebooks.map(async (n) => { try { const c = await DB.get('chat:' + n.id); msgN[n.id] = Array.isArray(c) ? c.length : 0; } catch { msgN[n.id] = 0; } }));
  const info = (n) => ({ src: counts[n.id] || 0, titles: titles[n.id] || [], msg: msgN[n.id] || 0 });
  /* Sabitlenmiş Gönderi: ilk sabit defter (yoksa en son açılan) büyük kartla, listenin üstünde */
  let sec = $('#pxPinSec');
  if (!sec) { sec = el('section', { className: 'pxSec', id: 'pxPinSec', 'aria-label': 'Sabitlenmiş not defteri' }); hr?.before(sec); }
  const feat = !home.query && home.filter === 'all' ? [...notebooks].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0))[0] : null;
  sec.hidden = !feat;
  if (feat) sec.replaceChildren(el('h2', { className: 'pxSecH', innerHTML: PX.rank }, el('span', { textContent: feat.pinned ? 'Sabitlenmiş Gönderi' : 'Son Açılan' })), pxCard(feat, info(feat), { pinned: true }));
  if (!notebooks.length) { const add = el('button', { className: 'nbNew', type: 'button', ariaLabel: 'Yeni not defteri oluştur' }, el('span', { className: 'nbPlus', innerHTML: IC.plus }), el('b', { textContent: 'Yeni not defteri' })); add.onclick = createNb; grid.append(add); }
  const list = visibleNotebooks().filter((n) => n !== feat); const BATCH = 8; if (!home.shown) home.shown = BATCH;
  const mkCard = (n) => pxCard(n, info(n));
  let at = 0;
  const loadMore = () => { const next = list.slice(at, Math.min(list.length, at + (at ? BATCH : home.shown))); next.forEach((n) => grid.insertBefore(mkCard(n), sent || null)); at += next.length; home.shown = Math.max(home.shown, at); if (at >= list.length && sent) { sent.remove(); sent = null; } };
  let sent = null;
  if (list.length > home.shown) { sent = el('div', { className: 'nbSent', 'aria-hidden': 'true' }, el('span', { className: 'nbCard sk' }), el('span', { className: 'nbCard sk' })); grid.append(sent); }
  loadMore();
  home.off?.(); home.off = null;
  if (sent) {
    const hm = $('#home'); let raf = 0;
    const check = () => { raf = 0; if (!sent) return; const r = sent.firstChild.getBoundingClientRect(), b = hm.getBoundingClientRect(); if (r.top < b.bottom + 240) { loadMore(); if (sent) raf = requestAnimationFrame(check); } };
    const on = () => { if (!raf) raf = requestAnimationFrame(check); };
    hm.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
    home.off = () => { hm.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
    on();
  }
  $('#nbEmpty').hidden = list.length > 0 || notebooks.length === 0 ? true : false;
  if (!list.length && notebooks.length && !feat) { $('#nbEmpty').textContent = home.query ? 'Eşleşen not defteri bulunamadı.' : 'Sabitlenmiş not defteri yok.'; $('#nbEmpty').hidden = false; }
  else if (!notebooks.length) { $('#nbEmpty').textContent = 'Henüz not defterin yok. “Yeni not defteri” ile başla.'; $('#nbEmpty').hidden = false; }
  renderHomeSide(counts);
}
function renderHomeSide(counts = {}) {
  const pop = $('#homePopList');
  if (pop) {
    const top = [...notebooks].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 5);
    if (top.length) {
      pop.replaceChildren(...top.map((n, idx) => {
        const sc = counts[n.id] || 0;
        const cat = n.pinned ? 'sabit' : 'defter';
        const li = el('li', { className: 'npItem' + (idx === 0 ? ' isFirst' : ''), tabIndex: 0, role: 'button' },
          el('div', { className: 'npMeta' }, el('span', { textContent: fmtShortDate(n.updatedAt || n.createdAt) }), el('em', { textContent: '—' }), el('span', { className: 'npCat', textContent: cat })),
          el('div', { className: 'npRow' },
            el('span', { className: 'npNum', textContent: `#${idx + 1}` }),
            el('div', { className: 'npBody' },
              el('b', { textContent: n.title || 'Adsız not defteri' }),
              ...(idx === 0 ? [el('p', { className: 'npEx', textContent: sc ? `${sc} kaynak yüklü · sohbet, özet ve notlar için aç` : 'Kaynak ekle, sohbet et, not ve çıktı üret' })] : []))));
        li.onclick = () => openNb(n.id);
        li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNb(n.id); } };
        return li;
      }));
    } else {
      const items = [
        { cat: 'başlangıç', title: 'Yeni Not Defteri Oluştur', ex: 'PDF, metin veya web kaynaklarını ekleyip yapay zekâyla sohbet et.', run: createNb },
        { cat: 'edge gguf', title: 'Google Edge Gallery Modeli Seç', ex: '', run: () => $('#modelDlg').showModal() },
        { cat: 'stüdyo', title: 'Görsel, Ses & Video Stüdyoları', ex: '', run: () => window.defterHub?.open('image') },
      ];
      pop.replaceChildren(...items.map((it, idx) => {
        const li = el('li', { className: 'npItem' + (idx === 0 ? ' isFirst' : ''), tabIndex: 0, role: 'button', onclick: it.run },
          el('div', { className: 'npMeta' }, el('span', { textContent: 'Class' }), el('em', { textContent: '—' }), el('span', { className: 'npCat', textContent: it.cat })),
          el('div', { className: 'npRow' },
            el('span', { className: 'npNum', textContent: `#${idx + 1}` }),
            el('div', { className: 'npBody' },
              el('b', { textContent: it.title }),
              ...(it.ex ? [el('p', { className: 'npEx', textContent: it.ex })] : []))));
        li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); it.run(); } };
        return li;
      }));
    }
  }
  const tagsBox = $('#homeTags');
  if (tagsBox) {
    const totalSrc = Object.values(counts).reduce((a, b) => a + b, 0);
    const pills = [
      { label: 'defter', count: notebooks.length, run: () => { home.filter = 'all'; renderHome(); } },
      { label: 'kaynak', count: totalSrc, run: () => (notebooks[0] ? openNb(notebooks[0].id) : createNb()) },
      { label: 'modeller', run: () => $('#modelDlg').showModal() },
      { label: 'görsel', run: () => window.defterHub?.open('image') },
      { label: 'ses', run: () => window.defterHub?.open('tts') },
      { label: 'dönüştür', run: () => window.defterHub?.open('convert') },
    ];
    tagsBox.replaceChildren(...pills.map((p) => el('button', { type: 'button', className: 'lbPill', onclick: p.run },
      el('span', { textContent: p.label }),
      ...(p.count != null ? [el('small', { textContent: `(${p.count})` })] : []))));
    /* Saved .car-nav: sola/sağa kaydırılabiliyorsa ilgili çizgi etkin; tıklayınca 180 px kayar */
    const head = tagsBox.parentElement?.querySelector('.nsWTitle');
    if (head && !head.querySelector('.carNav')) {
      const mk = (dir, label) => el('button', { type: 'button', className: 'carB', ariaLabel: label, title: label, onclick: () => tagsBox.scrollBy({ left: dir * 180, behavior: 'smooth' }) });
      const prev = mk(-1, 'Önceki etiketler'), next = mk(1, 'Sonraki etiketler');
      head.classList.add('hasCar'); head.append(el('div', { className: 'carNav' }, prev, next));
      const sync = () => { const { scrollLeft: x, scrollWidth: w, clientWidth: c } = tagsBox; prev.classList.toggle('on', x > 4); next.classList.toggle('on', x < w - c - 4); };
      tagsBox.addEventListener('scroll', sync, { passive: true }); addEventListener('resize', sync); tagsBox._carSync = sync;
    }
    requestAnimationFrame(() => tagsBox._carSync?.());
  }
}
async function createNb() {
  const n = { id: uid(), title: 'Adsız not defteri', icon: ICONS[notebooks.length % ICONS.length], createdAt: Date.now(), updatedAt: Date.now() };
  notebooks.push(n); await DB.put('notebooks', n); await openNb(n.id); $('#srcDlg').showModal();
}
async function renameNb(n) {
  const t = prompt('Not defteri başlığı', n.title); if (t === null) return;
  n.title = t.trim() || 'Adsız not defteri'; await DB.put('notebooks', n); if (nb && nb.id === n.id) { $('#nbTitle').value = n.title; document.title = `${n.title} — Class`; } if (!nb) renderHome();
}
async function deleteNb(n) {
  if (busy) { toast('İşlem sürüyor; önce Durdur’a bas.'); return; }
  if (!confirm(`"${n.title}" not defteri, kaynakları ve notlarıyla birlikte silinsin mi?`)) return;
  for (const x of (await DB.all('sources')).filter((x) => x.nbId === n.id)) await DB.del('sources', x.id);
  for (const x of (await DB.all('notes')).filter((x) => x.nbId === n.id)) await DB.del('notes', x.id);
  for (const x of (await DB.all('outputs')).filter((x) => x.nbId === n.id)) await DB.del('outputs', x.id);
  await DB.del('notebooks', n.id); await DB.set('chat:' + n.id, []); await DB.set(histKey(n.id), []); notebooks = notebooks.filter((x) => x.id !== n.id);
  if (nb && nb.id === n.id) goHome(); else renderHome();
}
function setView(v) {
  const inNb = v === 'nb'; document.body.classList.toggle('in-nb', inNb);
  $('#home').hidden = inNb; $('#cols').hidden = !inNb; $('#tabs').hidden = !inNb;
  $('#backBtn').hidden = !inNb; $('#nbTitle').hidden = !inNb; $('#newNbBtn').hidden = !inNb; $('#shareBtn').hidden = !inNb; $('#moreBtn').hidden = !inNb;
  $('#filterBtn').hidden = inNb; $('#searchBtn').hidden = inNb; if (inNb) $('#searchBar').hidden = true;
}
let nbOpenToken = 0;
async function openNb(id) {
  const n = notebooks.find((x) => x.id === id); if (!n) return goHome();
  if (busy) return;
  const token = ++nbOpenToken; closeMenu();
  const rows = await Promise.all([DB.all('sources').then((a) => a.filter((x) => x.nbId === id).sort((a, b) => a.addedAt - b.addedAt)), DB.all('notes').then((a) => a.filter((x) => x.nbId === id)), DB.all('outputs').then((a) => a.filter((x) => x.nbId === id)), DB.get('chat:' + id).then((c) => c || [])]);
  if (token !== nbOpenToken || busy) return;
  releaseBlobUrls(); nb = n; [sources, notes, outputs, chat] = rows;
  setView('nb'); $('#nbTitle').value = n.title; document.title = `${n.title} — CLASS`;
  if (location.hash !== '#nb-' + id) history.pushState(null, '', '#nb-' + id);
  cancelReply(); pending.forEach((f) => f.url && URL.revokeObjectURL(f.url)); pending = []; renderPending();
  setTab('chat'); renderSources(); renderNotes(); renderOutputs(); renderChat(); updateHistN();
  loadTodos().then(() => { if (nb === n && chat.some((m) => m.kind === 'todo')) renderChat(); }).catch(() => {});
}
function goHome(force = false) {
  if (busy && !force) return;
  nbOpenToken++; releaseBlobUrls();
  nb = null; sources = []; notes = []; outputs = []; chat = []; closeMenu();
  setView('home'); document.title = 'CLASS';
  if (location.hash) history.pushState(null, '', location.pathname + location.search);
  renderHome();
}
$('#backBtn').onclick = goHome;
$('#homeLink').onclick = (e) => { e.preventDefault(); goHome(); };
$('#newPill').onclick = createNb; $('#newNbBtn').onclick = createNb;
$('#nbTitle').onchange = async (e) => { if (!nb) return; nb.title = e.target.value.trim() || 'Adsız not defteri'; e.target.value = nb.title; document.title = `${nb.title} — Class`; await touchNb(); };
$('#nbTitle').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
function applyRoute() { const m = location.hash.match(/^#nb-(.+)$/); return m ? openNb(m[1]) : goHome(); }
window.addEventListener('popstate', () => {
  if (!busy) return applyRoute();
  abortTasks('Sayfa değiştirildi');
  let tries = 0;
  const wait = () => { if (!busy) return applyRoute(); if (++tries < 100) setTimeout(wait, 50); };
  setTimeout(wait, 50);
});
window.addEventListener('pagehide', () => { if (busy) abortTasks('Sayfa kapatıldı'); });

// üst çubuk menüleri
$('#filterBtn').onclick = () => showMenu($('#filterBtn'), Object.entries(FILTERS).map(([k, v]) => ({ label: v, check: home.filter === k, run: () => { home.filter = k; home.more = false; home.shown = 0; renderHome(); } })), { align: 'left' });
$('#sortBtn').onclick = () => showMenu($('#sortBtn'), Object.entries(SORTS).map(([k, v]) => ({ label: v, check: home.sort === k, run: () => { home.sort = k; renderHome(); } })));
$('#searchBtn').onclick = () => { if (window.defterSearch) window.defterSearch.open(); else { $('#searchBar').hidden = false; $('#nbSearch').focus(); } };
$('#searchClose').onclick = () => { $('#searchBar').hidden = true; $('#nbSearch').value = ''; home.query = ''; renderHome(); };
$('#nbSearch').oninput = (e) => { home.query = e.target.value.trim(); home.more = false; home.shown = 0; renderHome(); };
$('#nbSearch').onkeydown = (e) => { if (e.key === 'Escape') $('#searchClose').click(); };
$('#gearBtn').onclick = () => {
  const th = getTheme();
  showMenu($('#gearBtn'), [
    { icon: 'cpu', label: engine.kind === 'none' ? 'Model seç' : 'Modeli değiştir', sub: engine.kind === 'none' ? 'Henüz model yüklenmedi' : engine.label, run: () => $('#modelDlg').showModal() },
    '-',
    { icon: 'sun', label: 'Açık mod', check: th === 'light', run: () => setTheme('light') },
    { icon: 'moon', label: 'Koyu mod', check: th === 'dark', run: () => setTheme('dark') },
    { icon: 'auto', label: 'Cihaz', check: th === 'system', run: () => setTheme('system') },
    '-',
    { icon: 'tune', label: 'Klavye ve oyun kolu', sub: 'Kısayollar ve düğme eşleşmeleri', run: () => window.defterHelp?.() },
    ...(window.defterShell?.menuItems() || []),
  ]);
};
$('#moreBtn').onclick = () => showMenu($('#moreBtn'), [
  { icon: 'edit', label: 'Başlığı düzenle', run: () => { $('#nbTitle').focus(); $('#nbTitle').select(); } },
  ...(window.defterShell?.wide?.() ? [{ icon: 'win', label: 'Pencere düzeni', check: window.defterShell?.dockOn?.(), run: () => window.defterShell?.toggleWm?.() }] : []),
  { icon: 'share', label: 'Notları indir (.md)', run: () => $('#expNotes').click() },
  { icon: 'share', label: 'Sohbeti indir (.md)', run: () => $('#expChat').click() },
  { icon: 'plus', label: 'Yeni sohbet', sub: 'Açık sohbet Konular’a taşınır', run: () => newChat() },
  { icon: 'chat', label: 'Konular', sub: 'Önceki sohbetler', run: () => openHist() },
  { icon: 'trash', label: 'Sohbeti temizle', run: () => $('#clearChat').click() },
  '-', { icon: 'trash', label: 'Not defterini sil', danger: true, run: () => nb && deleteNb(nb) },
]);
$('#shareBtn').onclick = () => $('#expChat').click();

// kaynak ekle penceresi
const drop = $('#drop');
drop.onclick = () => $('#fileInput').click();
drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#fileInput').click(); } };
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => ingestFiles([...e.dataTransfer.files]));
$('#dlgDoi').onclick = () => { $('#srcDlg').close(); srcEd.create(); };
$('#srcDlg').addEventListener('close', () => { for (const [id, j] of srcJobs) if (j.state !== 'busy') srcJobs.delete(id); renderJobs(); });
$('#dlgText').onclick = () => { $('#srcDlg').close(); $('#addText').click(); };
$('#dlgWeb').onclick = () => { $('#srcDlg').close(); window.defterHub?.open?.('web'); };

/* ---------------- Zengin Stüdyo çıktıları ---------------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function showGen(on, text = '') { $('#genBar').hidden = !on; $('#genText').textContent = text; }
$('#genStop').addEventListener('click', stopActive);
$('#genStop').addEventListener('pointerdown', stopActive);

/* Araçlar (Sesli özet, Quiz…) çıktısını üretir; çıktı kaydedilir, sohbete konmaz (çağıran koyar) */
async function richCore(type, signal, prog = () => {}) {
  const on = enabledSources(); const T = TYPES[type]; if (!on.length) throw new Error('Önce en az bir kaynak ekle ve seç.');
  let data;
  if (engine.kind === 'demo') { await sleep(600); data = demo(type, on); }
  else {
    const cap = budgetChars(T.max * 2 + 600); const per = Math.floor(cap / on.length);
    const body = on.map((s) => `### ${s.title}\n${s.text.slice(0, per)}`).join('\n\n');
    const messages = [{ role: 'system', content: `Sen kullanıcının kaynaklarıyla çalışan bir araştırma yardımcısısın. Yalnızca verilen kaynaklara dayan, Türkçe yaz, uydurma. Yalnızca geçerli JSON döndür.\n\nKAYNAKLAR:\n${body}` }, { role: 'user', content: T.prompt }];
    let last = null;
    for (const rf of [{ type: 'json_schema', json_schema: { name: type, schema: T.schema, strict: true } }, { type: 'json_object' }, undefined]) {
      let text = '';
      try { await chatStream(messages, { maxTokens: T.max, temperature: 0.4, signal, responseFormat: rf, onToken: (t) => { text += t; prog(`${T.label} hazırlanıyor… ${text.length} karakter`); } }); data = parseJson(text); break; }
      catch (e) { if (signal?.aborted) throw e; last = e; data = null; }
    }
    if (!data) throw last || new Error('Çıktı alınamadı');
  }
  const out = { id: uid(), nbId: nb.id, type, title: '', data: normalize(type, data), createdAt: Date.now() }; out.title = out.data.title;
  outputs.push(out); await DB.put('outputs', out); touchNb(); renderOutputs(); return out;
}
const richMsg = (out) => ({ kind: 'slides', outId: out.id, text: `${TYPES[out.type].emoji} ${out.title} (${TYPES[out.type].label})` });
async function makeRich(type, said) {
  if (busy || needModel()) return;
  const on = enabledSources(); const T = TYPES[type];
  if (!on.length) { toast('Önce en az bir kaynak ekle ve seç.'); setTab('sources'); return; }
  const ctl = beginTask('stüdyo'); if (!ctl) return;
  showGen(true, `${T.label} hazırlanıyor…`);
  chat.push({ id: uid(), at: Date.now(), role: 'user', cmd: true, text: said || T.label }); renderChat(); setTab('chat');
  try {
    const out = await richCore(type, ctl.signal, (t) => { $('#genText').textContent = t; });
    chat.push({ id: uid(), role: 'assistant', at: Date.now(), ...richMsg(out) }); renderChat(); persistChat(); setTab('chat'); toast(`${T.label} hazır.`);
    studioFollow(out);
  } catch (e) {
    const cancelled = ctl.signal.aborted;
    const msg = cancelled ? 'Üretim durduruldu.' : `${T.label} üretilemedi: ${e.message || e}. Tekrar dene ya da daha büyük bir model seç.`;
    toast(msg); chat.push({ id: uid(), role: 'assistant', err: !cancelled, text: msg, at: Date.now() }); renderChat(); persistChat();
  }
  finally { endTask(ctl); showGen(false); }
}
/* asistan için: Araçlar'ın tümü (metin olanlar dahil) tek yerden; dönen nesne sohbet mesajına yazılır */
async function studyMaterial(id, signal, set) {
  if (TYPES[id]) { const out = await richCore(id, signal, set); setTimeout(() => studioFollow(out), 0); return { ...richMsg(out), title: out.title }; }
  const t = STUDIO.find((x) => x.id === id); if (!t) throw new Error('Bilinmeyen araç: ' + id);
  const { messages, title, demoText } = studioMsgs(t); let text = '';
  await chatStream(messages, { maxTokens: 900, signal, demo: demoText, onToken: (x) => { text += x; set(`${t.label} yazılıyor… ${text.length} karakter`); } });
  if (!text.trim()) throw new Error('Boş çıktı geldi.');
  if (engine.kind !== 'demo') await saveNote(title, text, t.ic);
  return { text: `**${t.label}**\n\n${text}`, title };
}
/* Araçlar → Stüdyo: Sesli özet Ses stüdyosunda iki sesli dosyaya, Görsel özet Görsel stüdyosunda resme dönüşür; sonuç sohbete düşer.
   Yerel sunucu da API modeli de yoksa atlanır (Sesli özet yine tarayıcının sesiyle dinlenebilir). */
async function studioFollow(out) {
  const H = window.defterHub; if (!H?.gen) return;
  const srv = !!(await H.server()).ok, api = H.gen.apiCaps();
  if (out.type === 'podcast' ? !(srv || api.tts) : out.type === 'infographic' ? !(srv || api.image) : true) return;
  if (out.type === 'podcast' && out.data.turns?.length) {
    chatTask({ via: 'Ses', label: 'Ses stüdyosu seslendiriyor', run: async (set, signal) => { const blob = await H.gen.podcast(out.data.turns, {}, set, signal); out.audioBlob = blob; await DB.put('outputs', out); return { blob, text: `${out.title} · Sesli özet` }; } }).catch(() => {});
  } else if (out.type === 'infographic') {
    chatTask({ via: 'Görsel', label: 'Görsel stüdyosu çiziyor', run: async (set, signal) => {
      set('Görsel istemi yazılıyor…'); let p;
      try { if (engine.kind === 'demo') throw 0; p = await H.gen.imagePrompt(`${out.title}\n${JSON.stringify(out.data).slice(0, 3000)}`); } catch { p = `clean editorial infographic illustration about ${out.title}`; }
      return H.gen.image({ prompt: p }, set, signal);
    } }).catch(() => {});
  }
}

function fmtShortDate(t) {
  return new Date(t).toLocaleDateString('tr-TR', { month: 'short', day: 'numeric' });
}
function renderSideTags() {}
function renderOutputs() {
  const ul = $('#outList'); ul.replaceChildren();
  const all = [...outputs.filter((o) => TYPES[o.type]).map((o) => ({ o, at: o.createdAt })), ...notes.map((n) => ({ n, at: n.addedAt }))].sort((a, b) => b.at - a.at);
  all.forEach(({ o, n }) => {
    const T = o && TYPES[o.type]; const title = o ? o.title : n.title;
    const open = () => (o ? openOutput(o) : openNote(n));
    const menu = el('button', { type: 'button', className: 'x', title: 'Diğer', ariaLabel: `${title}: seçenekler`, innerHTML: IC.more || '⋯' });
    menu.onclick = (e) => { e.stopPropagation(); showMenu(menu, [
      { icon: 'expand', label: 'Aç', run: open },
      { icon: 'reply', label: 'Sohbette göster', run: () => (o ? outToChat(o) : noteToChat(n)) },
      ...(n ? [{ icon: 'share', label: 'Kopyala', run: () => navigator.clipboard?.writeText(n.text) }] : []),
      '-', { icon: 'trash', label: 'Sil', danger: true, run: async () => { if (o) { await DB.del('outputs', o.id); outputs = outputs.filter((x) => x.id !== o.id); renderOutputs(); } else await delNote(n); } },
    ]); };
    const li = el('li', { className: 'outItem', tabIndex: 0, role: 'button' },
      el('span', { className: 'tIc', innerHTML: o ? SIC[o.type] || '' : noteIc(n) }),
      el('div', { className: 't' }, el('b', { textContent: title, title }), el('small', { textContent: `${o ? T.label : 'Not'} · ${fmtDate(o ? o.createdAt : n.addedAt)}` })),
      menu);
    li.onclick = open; li.onkeydown = (e) => { if (e.target === li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } };
    ul.append(li);
  });
  $('#outHint').hidden = all.length > 0;
  { const no = outputs.filter((o) => TYPES[o.type]).length; $('#noteCount').textContent = `${notes.length} not` + (no ? ` · ${no} çıktı` : ''); }
}

let vwCleanup = null;
function openOutput(o) {
  const dlg = $('#vwDlg'); const actions = $('#vwActions'); actions.replaceChildren(); $('#vwBody').replaceChildren(); $('#vwTitle').textContent = o.title;
  vwCleanup?.(); const r = renderOutput(o, actions); actions.prepend(el('button', { className: 'btn sm', type: 'button', textContent: 'Sohbette göster', onclick: () => { dlg.close(); outToChat(o); } })); $('#vwBody').append(r.node); vwCleanup = r.cleanup || null;
  if (!dlg.open) dlg.showModal();
}
$('#vwClose').onclick = () => $('#vwDlg').close();
$('#vwDlg').addEventListener('close', () => { vwCleanup?.(); vwCleanup = null; });

/* ---------------- Cihaz tanılama ---------------- */
function diagnose() {
  const ua = navigator.userAgent; const yes = (v) => (v ? 'var' : 'YOK');
  let wasmOk = 'YOK';
  try { if (typeof WebAssembly === 'object') wasmOk = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])) ? 'var (çalışıyor)' : 'var ama doğrulama başarısız'; } catch (e) { wasmOk = 'hata: ' + e.message; }
  const hint = [];
  if (/; wv\)/.test(ua) || /FBAN|FBAV|Instagram|WhatsApp|Line\/|Telegram|Snapchat|Twitter/i.test(ua)) hint.push('Uygulama içi tarayıcı (WebView) görünüyor; sayfayı Chrome\'da aç.');
  if (/VivoBrowser|vivo/i.test(ua) && /Browser/i.test(ua)) hint.push('Vivo Tarayıcı görünüyor; Chrome ya da Firefox dene.');
  if (typeof WebAssembly !== 'object') hint.push('WebAssembly yok: tarayıcıda JIT/V8 optimizasyonu kapalı olabilir ya da bu tarayıcı desteklemiyor.');
  return [
    `Tarayıcı kimliği: ${ua}`, `WebAssembly: ${wasmOk}`, `SharedArrayBuffer: ${yes(typeof SharedArrayBuffer !== 'undefined')}`, `crossOriginIsolated: ${window.crossOriginIsolated}`,
    `WebGPU: ${yes(navigator.gpu)}`, `Güvenli bağlam (https): ${window.isSecureContext}`, `Çekirdek sayısı: ${navigator.hardwareConcurrency || '?'}`, `Bellek (yaklaşık, GB): ${navigator.deviceMemory || '?'}`,
    `Depolama sürekli izni: ${navigator.storage?.persist ? 'desteklenir' : 'yok'}`, hint.length ? `\nİpucu: ${hint.join(' ')}` : '',
  ].filter((x) => x !== '').join('\n');
}
$('#diagBox').addEventListener('toggle', () => { if ($('#diagBox').open) $('#diag').textContent = diagnose(); });
$('#diagCopy').onclick = async () => { const t = diagnose(); try { await navigator.clipboard.writeText(t); $('#diagCopy').textContent = 'Kopyalandı'; } catch { $('#diag').textContent = t; const r = document.createRange(); r.selectNodeContents($('#diag')); getSelection().removeAllRanges(); getSelection().addRange(r); $('#diagCopy').textContent = 'Seçildi, elle kopyala'; } setTimeout(() => ($('#diagCopy').textContent = 'Kopyala'), 1800); };
$('#loadBtn').addEventListener('click', () => { if (typeof WebAssembly === 'undefined') { $('#diagBox').open = true; } });

/* ---------------- Tam ekran pencereler + çerez bildirimi ---------------- */
function fsInit(d) {
  if (d.querySelector(':scope > .fsBar')) return;
  const bar = document.createElement('div'); bar.className = 'fsBar';
  bar.innerHTML = '<b></b><button type="button" title="Kapat (Esc)" aria-label="Kapat (Esc)"><svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>';
  bar.firstChild.textContent = d.dataset.title || '';
  bar.lastChild.onclick = () => d.close();
  d.append(bar);
  d.addEventListener('click', (e) => { if (e.target === d || e.target.classList.contains('dlg')) d.close(); });
}
document.querySelectorAll('dialog.fs').forEach(fsInit);
/* Hem PC hem mobilde alt pencereler (Arama, İletişim, Ayarlar, Çerez…): üstte sürüklemeli tutamaç + altta kapat çubuğu */
function fsGrip(d) {
  if (d.querySelector(':scope > .fsGrip')) return;
  const g = el('button', { type: 'button', className: 'fsGrip', title: 'Aşağı çekerek kapat', ariaLabel: 'Aşağı çekerek kapat' }, el('span'));
  g.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const y0 = e.clientY, t0 = performance.now(); let dy = 0;
    try { g.setPointerCapture(e.pointerId); } catch {}
    d.classList.add('fsDrag');
    const mv = (v) => { dy = Math.max(0, v.clientY - y0); d.style.transform = `translate3d(0,${dy}px,0)`; };
    const up = (v) => {
      g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      d.classList.remove('fsDrag'); d.style.transform = '';
      const fast = dy / Math.max(1, performance.now() - t0) > 0.5 && dy > 30;
      if (v.type === 'pointerup' && (dy > Math.min(160, d.offsetHeight * 0.25) || fast)) d.close();
    };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
  d.prepend(g);
}
document.querySelectorAll('dialog.fs, dialog.spot').forEach(fsGrip);
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches?.('dialog.fs, dialog.spot')) { fsGrip(n); if (n.matches('dialog.fs')) n.querySelector(':scope > .fsBar') || fsInit(n); } }).observe(document.body, { childList: true });
const CK = 'defter_cookie_ok_v1';
(() => {
  let seen = false; try { seen = localStorage.getItem(CK) === '1'; } catch {}
  const d = $('#cookieDlg'); if (seen) return;
  const ok = () => { try { localStorage.setItem(CK, '1'); } catch {} };
  d.addEventListener('close', ok); $('#ckOk').onclick = () => d.close();
  d.showModal(); $('#ckOk').focus();
})();

/* ---------------- Başlangıç ---------------- */
(async () => {
  try {
    mountUsageHome('#usageHome', usage, { onOpenModel: () => $('#modelDlg').showModal(), toast });
    perf.probe();
    mountRamPanel('#ramPanel', { getEngine: () => engine, perf, onOpenModel: () => $('#modelDlg').showModal() });
    $('#headSearchPill')?.addEventListener('click', () => (window.defterSearch?.open ? window.defterSearch.open() : $('#searchBtn')?.click()));
    notebooks = await DB.all('notebooks');

    if (params.has('demo')) { engine.kind = 'demo'; engine.hardStopped = false; setModelUi('ok', 'Demo kipi (model yok)'); }
    else if (CFG.engine === 'godmode') {
      const lbl = window.defterGodmode?.label?.() || '⚡ GodMode';
      engine.kind = 'godmode'; engine.label = lbl; engine.hardStopped = false; setModelUi('ok', lbl);
    }
    if (MOBILE) { $('#nctx').value = '2048'; $('#useGpu').checked = false; }
    const m = location.hash.match(/^#nb-(.+)$/);
    if (m && notebooks.some((x) => x.id === m[1])) await openNb(m[1]); else { setView('home'); await renderHome(); }
    if (!crossOriginIsolated && !params.has('nocoi')) toast('Not: çok çekirdekli mod için sayfa bir kez yenilenebilir (service worker).');
    const cap = capabilityNote();
    const mobileNote = MOBILE ? ' Mobilde Gemma 3 270M IT (240 MB) veya Qwen2.5 0.5B, 2048 bağlam ve CPU modu önerilir.' : '';
    if (cap.blocked) { $('#dlText').textContent = cap.text; $('#loadBtn').disabled = true; $('#loadBtn').title = 'Bu tarayıcıda WebAssembly kapalı'; }
    else {
      const base = [cap.text, mobileNote].filter(Boolean).join(' ');
      $('#dlText').textContent = base;
      navigator.storage?.estimate?.().then((e) => { if (e?.quota) $('#dlText').textContent = [base, `Tarayıcı depolama kotası: ≈${(e.quota / 1e9).toFixed(1)} GB`].filter(Boolean).join(' '); });
    }
  } catch (e) {
    console.error('Class başlatılamadı:', e);
    const g = $('#nbGrid');
    if (g) g.innerHTML = '<div class="welcome"><h3>Depolama açılamadı</h3><p>Tarayıcının kısıtlı/özel modunda IndexedDB kapalı olabilir. Normal bir pencerede açıp tekrar dene; verilerin silinmedi.</p></div>';
    setView('home');
  }
})();

/* kabuk (shell.js) için köprü */
/* yedek JSON'dur: sohbet eklerinin dosyaları ('att:') yedeğe girmez (JSON'da dosya taşınamaz) */
async function exportAll() { const o = { app: 'Class', version: 1, at: new Date().toISOString() }; for (const s of ['notebooks', 'sources', 'notes', 'outputs', 'kv']) o[s] = (await DB.all(s)).filter((r) => s !== 'kv' || !String(r.key).startsWith('att:')); return o; }
async function importAll(o) {
  if (!o || o.app !== 'Class') throw new Error('Bu bir Class yedeği değil.');
  if (busy) throw new Error('İşlem sürüyor; önce Durdur’a basıp yedeği geri yükle.');
  const stores = ['notebooks', 'sources', 'notes', 'outputs', 'kv'];
  for (const s of stores) await DB.clear(s);
  let n = 0; for (const s of stores) for (const v of o[s] || []) { await DB.put(s, v); n++; }
  notebooks = await DB.all('notebooks'); goHome(true); return n;
}
async function complete(messages, opts = {}) { if (needModel()) throw new Error('Önce bir model ya da motor seçin.'); let t = ''; await chatStream(messages, { ...opts, onToken: (x) => { t += x; }, onUsage: opts.onUsage || ((u) => usage.add({ ...u, kind: 'ajan', label: engine.label || CFG.engine })) }); return t; }
/* Sesli sohbet köprüsü: söylenen cümle sohbet kutusuna yazılmış gibi işlenir (araçlar/ajanlar dahil); son cevap döner */
async function submitText(t, { voice } = {}) {
  if (pane !== 'chat') setPane('chat');
  t = String(t || '').trim(); if (!t) return '';
  if (busy) throw Object.assign(new Error('Başka bir işlem sürüyor.'), { code: 'BUSY' });
  const before = chat.length;
  const settle = async () => { await new Promise((r) => setTimeout(r, 300)); for (let i = 0; i < 6000 && busy; i++) await new Promise((r) => setTimeout(r, 200)); };
  const waiting = askCard && chat.includes(askCard.m) ? askCard : null;
  const sw = parseSideSwitch(t);
  if (sw && !waiting) return switchSide(sw, t);
  const answer = !waiting ? '' : YES_RX.test(t) ? 'ok' : NO_RX.test(t) ? 'no' : AGENT_RX.test(t) ? 'local' : AI_RX.test(t) ? 'ai' : sw;
  if (answer) {
    const from = chat.indexOf(waiting.m);
    const r = await waiting.go(answer);
    if (r === 'model') return answer === 'ai' ? 'Yapay zekâ bağlı değil; ekranda bu işe uygun çevrimiçi modelleri açtım. Birini bağlayınca yine “yapay zekâ” de.' : answer === 'local' ? 'Ajan hazır değil; ekranda bu işe ve cihazına uygun yerel modelleri açtım. Birini seçince yine “ajan” de.' : 'Bu iş için bağlı model yok; ekranda bu işe uygun modelleri açtım. Birini seçince yine “tamam” de.';
    if (r === 'none') return 'Bu iş için çevrimiçi seçenek yok; “ajan” de.';
    if (r === undefined && chat.includes(waiting.m)) return '';
    await settle();
    const m = chat.slice(from).reverse().find((x) => x.role !== 'user' && !x.live); return m?.err ? '' : (m?.text || '');
  }
  { const sl = slideIntent(t); if (sl) return postSlide(sl, t); }
  { const j = await jarvisCmd(t, { voice: true }); if (j !== null) return String(j).replace(/[*_`]/g, ''); }
  if (settingsCmd(t)) {
    await new Promise((r) => setTimeout(r, 600));
    const m = chat.slice(before).reverse().find((x) => x.role !== 'user');
    return m?.card ? 'Anahtarı ekrandaki karta yapıştır; sesle söyleme.' : (m?.text || '').replace(/[*_`]/g, '');
  }
  if (naturalCmd(t)) {
    if (askCard && chat.includes(askCard.m)) { await new Promise((r) => setTimeout(r, 400)); return askCard.speakText(); } /* durum yoklaması bitsin, “tamam”ın hangi tarafı seçeceği söylensin */
    await new Promise((r) => setTimeout(r, 300));
    for (let i = 0; i < 6000 && busy; i++) await new Promise((r) => setTimeout(r, 200));
  } else if (window.defterJarvis?.watching()) {
    if (needModel()) throw new Error('Önce bir model seç.');
    if (!visionOk()) { await screenAsk(t); return SEE_HELP.replace(/[*_`]/g, ''); }
    await screenAsk(t);
  } else {
    if (needModel()) throw new Error('Önce bir model seç.');
    await ask(t, { voice });
  }
  const m = chat.slice(before).reverse().find((x) => x.role !== 'user' && !x.live);
  return m?.err ? '' : (m?.text || '');
}
/* Model seçimi ekranından tarayıcı modeli yükleme: mevcut model penceresinin ilerleme göstergesiyle */
function loadPreset(id) {
  const r = document.querySelector(`input[name=preset][value="${id}"]`); if (!r) throw new Error('Model bulunamadı.');
  r.checked = true; $('#modelDlg').showModal(); $('#loadBtn').click();
}
/* Görevler (çevrimdışı çalışma alanı): defterin kaynakları dosya gibi okunur; onaylanan değişiklik kaynağa yazılır */
const nbSourceFiles = () => (nb ? sources.map((s) => ({ title: s.title, text: s.text })) : []);
async function upsertSource(title, text) {
  if (!nb) throw new Error('Önce bir not defteri açın.');
  const s = sources.find((x) => x.title === title);
  if (!s) return addSource(title, text);
  s.text = String(text); s.updatedAt = Date.now(); await DB.put('sources', s); renderSources(); touchNb();
}
async function addSourceExt(title, text, kind, lang, extra) { if (!nb) throw new Error('Önce bir not defteri açın.'); return addSource(title, text, kind, lang, extra); }
async function addOutputExt(o) { if (!nb) throw new Error('Önce bir not defteri açın.'); outputs.push(o); await DB.put('outputs', o); return o; }
async function addChatMedia(m) { if (!nb) throw new Error('Önce bir not defteri açın.'); chat.push({ id: uid(), role: 'assistant', at: Date.now(), ...m }); renderChat(); await persistChat(); }
function setEngine(kind, label, nctx) { engine.kind = kind; engine.label = label; engine.hardStopped = false; if (nctx) engine.nctx = nctx; setModelUi(kind === 'none' ? '' : 'ok', label || 'Model yüklenmedi'); }
window.defterApp = { pickProvider: () => { if (!nb) return false; providerCard(); return true; },
  /* Model seçimindeki "Bağla / Geç": anahtar yoksa güvenli anahtar kartı, varsa doğrudan geçiş (sonuç sohbete yazılır) */
  connectProvider: (id) => {
    const p = presetOf(id); if (!nb || !p) return false;
    const key = CFG.apiKeys?.[id] || (CFG.api.provider === id ? CFG.api.key : '');
    if (p.key && !key) keyCard(id);
    else { useProvider(id, key); chat.push({ id: uid(), role: 'assistant', via: 'Ayarlar', at: Date.now(), text: providerDone(id) }); renderChat(); persistChat(); }
    setTab('chat'); return true;
  }, chatTask, chatFiles, newChat, thread: { open: openThread, close: closeThread, current: () => thr, context: () => ctxPool().map((m) => ({ role: m.role, text: m.text, th: m.th || null })) }, visionOk, todoOp, say: (text, via = 'Jarvis') => { if (!nb) { toast(String(text).replace(/[*_`]/g, '')); return; } chat.push({ id: uid(), role: 'assistant', via, at: Date.now(), text }); renderChat(); persistChat(); }, lastAnswer: () => lastAnswer(), saveNote, studioCmd, md, db: DB, wasmWorks, beginTask, endTask, abortTasks, hardStopWllama, putOutput: async (o) => { await DB.put('outputs', o); }, addOutput: addOutputExt, openOutput, complete, completeWllama: async (msgs, opts = {}) => { let t = ''; await chatStream(msgs, { ...opts, onToken: (x) => { t += x; } }); return t; }, addSource: addSourceExt, srcBatch, readFile: (f) => readFile(f), srcEdit: srcEd, nbSourceFiles, upsertSource, submitText, attach: (files) => addPending(files), presets: PRESETS, loadPreset, restoreLastModel, lastModel: () => lastSource(), addChatMedia, transcribe, enabledSources: () => enabledSources(), toast, CFG, saveCfg, engine, setEngine, exportAll, importAll, diagnose, setTab, searchData: async () => ({ notebooks, sources: await DB.all('sources'), notes: await DB.all('notes') }), notebooks: () => notebooks, current: () => nb, openNb, createNb, goHome, showMenu, closeMenu, setTheme, getTheme, IC, openModel: () => $('#modelDlg').showModal(), addUsage: (r) => usage.add(r), usage: { get: () => usage.get(), reset: () => usage.reset(), estimate: estimateTokens }, perf: { state: () => perf.state(), probe: () => perf.probe(true), count: (t) => perf.count(t), compact: (t, max) => perf.compact(t, max), search: (q, items, limit) => perf.search(q, items, limit) } };
document.dispatchEvent(new Event('defter-ready'));
setTimeout(gcAtts, 8000);
