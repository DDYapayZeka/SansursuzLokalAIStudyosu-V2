/* Class kabuğu: sol çekmece, pencere düzeni (Krita tarzı), uygulama kurulumu */
const $ = (s, r = document) => r.querySelector(s);
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(p)) { if (v == null) continue; if (n.includes('-')) e.setAttribute(n, v); else e[n] = v; } e.append(...k); return e; };
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const A = () => window.defterApp;
const ic = (n) => A()?.IC?.[n] || '';

/* ---------- Uygulama kurulumu ---------- */
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; maybeAsk(); });
window.addEventListener('appinstalled', () => { deferred = null; closeSheet(); });
let sheet = null;
function closeSheet() { sheet?.remove(); sheet = null; }
function installSheet(manual) {
  if (sheet || standalone()) return;
  const how = deferred ? 'Ana ekrana ya da masaüstüne eklenir, tam ekran açılır ve çevrimdışı da çalışır.'
    : isIOS() ? 'Safari’de Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokun.'
    : 'Tarayıcı menüsünden “Uygulamayı yükle” ya da “Ana ekrana ekle” seçeneğini kullan.';
  const no = () => { lsSet('defter-install-no', Date.now()); closeSheet(); };
  sheet = el('div', { className: 'sheetWrap' },
    el('div', { className: 'sheetScrim', onclick: no }),
    el('div', { className: 'sheet', role: 'dialog', 'aria-label': 'Uygulamayı kur' },
      el('div', { className: 'sheetIcon', innerHTML: '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>' }),
      el('h3', { textContent: 'Class’ı web uygulaması olarak kurmak ister misiniz?' }),
      el('p', { className: 'muted', textContent: how }),
      el('div', { className: 'row end' },
        el('button', { className: 'btn', type: 'button', textContent: manual ? 'Kapat' : 'Şimdi değil', onclick: no }),
        deferred ? el('button', { className: 'btn primary', type: 'button', textContent: 'Kur', onclick: async () => { const d = deferred; deferred = null; closeSheet(); d.prompt(); await d.userChoice.catch(() => {}); } }) : '')));
  if (window.defterSheet?.sheetize) window.defterSheet.sheetize(sheet.querySelector('.sheet'), { close: no });
  document.body.append(sheet); sheet.querySelector('.btn.primary, .btn')?.focus();
}
function maybeAsk() {
  if (standalone() || sheet ) return;
  if (Date.now() - lsGet('defter-install-no', 0) < 7 * 864e5) return;
  if (document.querySelector('dialog[open]')) { setTimeout(maybeAsk, 2500); return; }
  setTimeout(() => { if (!document.querySelector('dialog[open]')) installSheet(false); else maybeAsk(); }, 2500);
}
if (isIOS()) setTimeout(maybeAsk, 3000);

/* ---------- Pencere düzeni: dock.js (Dockview, Krita tarzı sekmeli ve yüzen pencereler) ---------- */
const cols = () => $('#cols');
const wide = () => innerWidth > 900;
const D = () => window.defterDock;
const dockOn = () => !!D()?.enabled();
const setWm = (on) => D()?.setOn(on);

/* ---------- Sol çekmece ---------- */
let drawer = null;
function closeDrawer() { if (!drawer) return; const d = drawer; drawer = null; d.classList.remove('in'); setTimeout(() => d.remove(), 200); document.removeEventListener('keydown', drawerKey, true); $('#menuBtn')?.setAttribute('aria-expanded', 'false'); }
function drawerKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); closeDrawer(); $('#menuBtn')?.focus(); return; }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && drawer) { const f = [...drawer.querySelectorAll('.dwItem:not([disabled])')]; const i = f.indexOf(document.activeElement); if (f.length) { e.preventDefault(); f[(i + (e.key === 'ArrowDown' ? 1 : -1) + f.length) % f.length].focus(); } return; }
  if (e.key !== 'Tab' || !drawer) return;
  const f = [...drawer.querySelectorAll('button:not([disabled])')]; if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
}
const SVG = (p) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const DI = {
  /* çekmecede ve rayda Ana Sayfa (defterdeyken görünür): alt menüdeki ev simgesiyle aynı */
  home: SVG('<path d="M9 2.8 3.6 7C2.7 7.7 2 9.2 2 10.4v7.4C2 20.1 3.9 22 6.2 22h11.6c2.3 0 4.2-1.9 4.2-4.2v-7.3c0-1.2-.8-2.8-1.8-3.5l-6.2-4.3c-1.4-1-3.7-1-5 .1z"/><path d="M12 17.5v-3"/>'),
  tree: SVG('<rect x="3" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="16" width="7" height="5" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><path d="M6.5 8v8.5a1.5 1.5 0 0 0 1.5 1.5H14M6.5 12H14"/>'),
  flash: SVG('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  tools: SVG('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z"/>'),
  folder: SVG('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  note: SVG('<path d="M5 4h11l3 3v13H5z"/><path d="M8 11h8M8 15h5"/>'),
  verify: SVG('<path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  gamepad: SVG('<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.5 12.5h5M16 11.5h.01M18.5 14h.01"/>'),
  github: SVG('<path d="M9 19c-4 1.2-4-2-6-2.5M15 21v-3.2a2.8 2.8 0 0 0-.8-2.2c2.6-.3 5.3-1.3 5.3-5.8a4.5 4.5 0 0 0-1.2-3.1 4.2 4.2 0 0 0-.1-3.1s-1-.3-3.2 1.2a11 11 0 0 0-5.8 0C7 3.4 6 3.7 6 3.7a4.2 4.2 0 0 0-.1 3.1A4.5 4.5 0 0 0 4.7 10c0 4.5 2.7 5.5 5.3 5.8a2.8 2.8 0 0 0-.8 2.2V21"/>'),
  eye: SVG('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  insta: SVG('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>'),
  tg: SVG('<path d="m21 4-9.5 17-2.5-7.5L3 11z"/><path d="m9 13.5 12-9.5"/>'),
  tt: SVG('<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.3 2.5 2 4.2 5 4.5"/>'),
  mx: SVG('<path d="M5 3H3v18h2M19 3h2v18h-2M8 8v8M8 10l4 3 4-3M16 8v8"/>'),
  vk: SVG('<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7 9c.5 3.5 2.3 6 5 6v-3.5c1.5.3 2.4 1.4 3 3.5h2.5c-.5-2-1.6-3.3-2.8-4 1.2-.7 2.2-2 2.5-3.5h-2.4c-.4 1.4-1.4 2.4-2.8 2.7V8H9.5"/>'),
  plus: SVG('<path d="M12 5v14M5 12h14"/>'),
  swap: SVG('<circle cx="6" cy="6" r="2.2" fill="currentColor"/><path d="M5 12h14M15 8l4 4-4 4M5 18h14"/>'),
  pen: SVG('<path d="M4 20h6M14 4l6 6-9.5 9.5H5v-5.5z"/><path d="M13 5l6 6"/>'),
  users: SVG('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 5.5M18 14.5c1.8.7 3 2.5 3 5.5"/>'),
  sms: SVG('<path d="M21 11V9c0-4-2-6-6-6H9C5 3 3 5 3 9v5c0 4 2 6 6 6h2"/><path d="m8 9 3.4 2.6a2 2 0 0 0 2.4 0L17 9"/><path d="m14 21 2-.5 4.5-4.5a1.4 1.4 0 0 0-2-2L14 18.5z"/>'),
  labs: SVG('<path d="M9 3h6M10 3v6.5L4.7 18a2 2 0 0 0 1.7 3h11.2a2 2 0 0 0 1.7-3L14 9.5V3"/><path d="M7.5 15h9"/>'),
  foldercode: SVG('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m10 11-2 2 2 2M14 11l2 2-2 2"/>'),
  search: SVG('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  speed: SVG('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="14" r="2"/><path d="m13.4 12.6 3-3"/>'),
  mailf: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.5h18a1 1 0 0 1 1 1v11a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 17.5v-11a1 1 0 0 1 1-1Zm1 2.2v.3l8 5.2 8-5.2v-.3l-8 5.1z"/></svg>',
  verifyf: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 1.8 3-.2 1 2.8 2.5 1.7-.9 2.9.9 2.9-2.5 1.7-1 2.8-3-.2L12 22l-2.4-1.8-3 .2-1-2.8L3.1 15.9 4 13l-.9-2.9 2.5-1.7 1-2.8 3 .2z"/><path d="m8.6 12 2.3 2.3 4.5-4.6" fill="none" stroke="#1e1e1e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const ico = (k) => (String(k).startsWith('<svg') ? k : DI[k] || ic(k));
/* Klasörler Saved ve Blogger'daki gibi kapalı başlar; kullanıcı açar. Açtığı klasör sayfa açık kaldıkça açık kalır,
   sayfa yenilenince yine kapalı başlar (kalıcı olarak saklanmaz). */
const FOPEN = {};
try { localStorage.removeItem('defter-folders'); } catch {}
function folder(id, icon, title, badge, items) {
  const input = el('input', { type: 'checkbox', id: 'dwf-' + id, checked: FOPEN[id] === true, hidden: true });
  input.addEventListener('change', () => { FOPEN[id] = input.checked; });
  const label = el('label', { htmlFor: 'dwf-' + id, role: 'button', tabIndex: 0, className: 'dwItem dwFolder', 'aria-label': title },
    el('span', { className: 'mi', innerHTML: ico(icon) }), el('span', { className: 'ml', textContent: title }), badge ? el('span', { className: 'dwBadge', textContent: badge }) : '');
  label.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.checked = !input.checked; input.dispatchEvent(new Event('change')); } });
  return el('div', { className: 'dwGroup' }, input, label, el('div', { className: 'dwSub' }, ...items));
}
function item(icon, label, run, extra = {}) {
  return el('button', { type: 'button', className: 'dwItem' + (extra.on ? ' on' : ''), disabled: !!extra.disabled, onclick: () => { closeDrawer(); run(); } }, el('span', { className: 'mi', innerHTML: ico(icon) }), el('span', { className: 'ml', textContent: label }), extra.on ? el('span', { className: 'mc', textContent: '✓' }) : '');
}
/* XML'deki .pl2-slider-wrap: tek satırlık, 4,5 sn'de bir dönen, sağında "+" olan mini slider */
function miniSlider(slides) {
  const wrap = el('div', { className: 'plSl' }); let cur = 0, paused = false;
  const els = slides.map((s, i) => {
    const a = el('a', { className: 'plLink', href: s.href || '#', title: s.label, ...(s.href ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, el('span', { className: 'plIc', innerHTML: ico(s.icon) }), el('span', { textContent: s.label }));
    if (s.run) a.onclick = (e) => { e.preventDefault(); s.run(); };
    const nx = el('button', { type: 'button', className: 'plNext', 'aria-label': 'Sonraki', innerHTML: ico('plus') });
    const d = el('div', { className: 'plSlide' + (i === 0 ? ' active' : '') }, a, nx); wrap.append(d); return { d, nx };
  });
  const go = () => { cur = (cur + 1) % els.length; els.forEach((x, i) => x.d.classList.toggle('active', i === cur)); };
  els.forEach((x) => x.nx.addEventListener('click', go));
  wrap.addEventListener('mouseenter', () => (paused = true)); wrap.addEventListener('mouseleave', () => (paused = false));
  wrap.addEventListener('focusin', () => (paused = true)); wrap.addEventListener('focusout', () => (paused = false));
  wrap.addEventListener('touchstart', () => { paused = true; setTimeout(() => (paused = false), 8000); }, { passive: true });
  const t = setInterval(() => { if (!wrap.isConnected) clearInterval(t); else if (!paused && !matchMedia('(prefers-reduced-motion:reduce)').matches) go(); }, 4500);
  return wrap;
}
const link = (icon, label, href) => el('a', { className: 'dwItem', href, target: '_blank', rel: 'noopener noreferrer nofollow', onclick: () => closeDrawer() }, el('span', { className: 'mi', innerHTML: ico(icon) }), el('span', { className: 'ml', textContent: label }));
/* Ortak sol menü grupları ve alt mini-sliderlar: Blogger XML (.mnMn) ve Saved 1:1 aynı */
function navGroups(app) {
  const toggleMirror = () => { const r = document.documentElement; const on = r.dir !== 'rtl'; r.dir = on ? 'rtl' : 'ltr'; try { localStorage.setItem('class-dir', on ? 'rtl' : 'ltr'); } catch {} };
  return [
    { id: 'apps', icon: 'tree', title: 'Uygulamalar', badge: 'Yeni!', items: [
      { icon: 'eye', label: 'NESCİONE', href: 'https://aleyulala.github.io/saved/' },
      { icon: 'pen', label: 'CLASS', run: () => app.goHome() },
      { icon: 'flash', label: 'GodMode', run: () => window.defterGodmode?.open() },
      { icon: 'users', label: 'Formlar', href: 'https://docs.google.com/forms/u/0/' }] },
    { id: 'comm', icon: 'flash', title: 'Topluluk', badge: 'Canlı', items: [
      { icon: 'sms', label: 'Chat', href: 'https://script.google.com/macros/s/AKfycby2BbaRplWrOLZDiTba4Wnn9LAy6m2IuIBDmhFS6aSYr-fagSGVKbw_PYb9aajK39jZ/exec' },
      { icon: 'users', label: 'Tartışmalar', href: 'https://github.com/Aleyulala/saved/discussions/?pli=1' },
      { icon: 'labs', label: 'Labs', href: 'https://labs.google.com/' }] },
    { id: 'tools', icon: 'foldercode', title: 'Araçlar', items: [
      { icon: 'foldercode', label: 'Görevler', run: () => window.defterTasks?.open() },
      { icon: 'swap', label: 'Ayna', run: toggleMirror },
      { icon: 'search', label: 'SEO', href: 'https://search.google.com/test/rich-results' },
      { icon: 'speed', label: 'Hız', href: 'https://pagespeed.web.dev/analysis' }] },
  ];
}
function navFoot(onClose) {
  return el('div', { className: 'drFoot' },
    miniSlider([
      { icon: 'mailf', label: 'E-posta', run: () => { onClose?.(); window.defterContact?.open(); } },
      { icon: 'verifyf', label: 'Gizlilik', href: 'https://aleyulala.github.io/saved/?view=privacy' },
      /* Saved ile aynı: her yorum düğmesi İletişim penceresini açar */
      { icon: 'sms', label: 'Yorumlar', run: () => { onClose?.(); window.defterContact?.open(); } }]),
    miniSlider([
      { icon: 'insta', label: 'Instagram', href: 'https://www.instagram.com/aleyul.ala/' },
      { icon: 'tg', label: 'Telegram', href: 'https://t.me/aleyyulala' },
      { icon: 'tt', label: 'TikTok', href: 'https://www.tiktok.com/@Aleyyu.Ala' },
      { icon: 'mx', label: 'Matrix', href: 'https://matrix.to/#/#negronn-show:matrix.org' },
      { icon: 'vk', label: 'VKontakte', href: 'https://vk.com/negronn' },
      { icon: 'github', label: 'GitHub', href: 'https://github.com/Aleyulala/Class' }]));
}
/* Sol çekmece (mobil): Saved BloggerDrawer ve PC kenar rayıyla 1:1 aynı */
function openDrawer() {
  if (drawer) { closeDrawer(); return; }
  const app = A(); if (!app) return; app.closeMenu();
  const inNb = Boolean(app.current());
  const homeBtn = inNb ? item('home', 'Ana Sayfa', () => app.goHome(), { on: false }) : null;
  homeBtn?.classList.add('dwHome');
  const renderEntry = (it) => it.href
    ? link(it.icon, it.label, it.href)
    : item(it.icon, it.label, it.run || (() => {}), { on: !!it.on, disabled: !it.run });
  drawer = el('div', { className: 'drWrap' },
    el('div', { className: 'drScrim', onclick: closeDrawer }),
    el('aside', { className: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menü' },
      el('div', { className: 'drHead' }, el('span', { className: 'wm', textContent: 'CLASS' })),
      el('div', { className: 'drBody' },
        el('ul', { className: 'dwList' },
          ...(homeBtn ? [homeBtn] : []),
          ...navGroups(app).flatMap((g) => {
            const f = folder(g.id, g.icon, g.title, g.badge || '', g.items.map(renderEntry));
            return g.br ? [f, el('div', { className: 'dwBr' })] : [f];
          }))),
      navFoot(closeDrawer)));
  document.body.append(drawer); $('#menuBtn')?.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => drawer?.classList.add('in'));
  document.addEventListener('keydown', drawerKey, true); setTimeout(() => drawer?.querySelector('.dwItem')?.focus({ preventScroll: true, focusVisible: false }), 60);
}

/* ---------- Mobil menü (XML: sec_Mobile_Menu / .mobM .mobC) ---------- */
const MI = {
  home: SVG('<path d="M9 2.8 3.6 7C2.7 7.7 2 9.2 2 10.4v7.4C2 20.1 3.9 22 6.2 22h11.6c2.3 0 4.2-1.9 4.2-4.2v-7.3c0-1.2-.8-2.8-1.8-3.5l-6.2-4.3c-1.4-1-3.7-1-5 .1z"/><path d="M12 17.5v-3"/>'),
  search: SVG('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
  menu: SVG('<circle cx="7.5" cy="7.5" r="3.5"/><circle cx="16.5" cy="7.5" r="3.5"/><circle cx="7.5" cy="16.5" r="3.5"/><circle cx="16.5" cy="16.5" r="3.5"/>'),
  /* Saved'deki "Yukarı" simgesi (Iconly Arrow - Up 4: yuvarlatılmış üçgen) */
  top: SVG('<g transform="translate(2.5 3)"><path d="M9.5,18 C3.00557739,18 0.456662548,17.5386801 0.0435259337,15.2033146 C-0.36961068,12.8679491 2.27382642,8.47741935 3.08841712,7.02846996 C5.81256986,2.18407813 7.66371927,0 9.5,0 C11.3362807,0 13.1874301,2.18407813 15.9115829,7.02846996 C16.7261736,8.47741935 19.3696107,12.8679491 18.9564741,15.2033146 C18.5443995,17.5386801 15.9944226,18 9.5,18 Z"/></g>'),
  src: SVG('<path d="M5 4h11l3 3v13H5z"/><path d="M8 11h8M8 15h5"/>'),
  chat: SVG('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  /* #İletişim: Saved'deki mobil menünün ve şerit slaytının simgesi (SmsEditIcon) */
  smsEdit: SVG('<path d="M12 20.5H7C4 20.5 2 19 2 15.5V8.5C2 5 4 3.5 7 3.5H17C20 3.5 22 5 22 8.5V11.5"/><path d="M17 9L13.87 11.5C12.84 12.32 11.15 12.32 10.12 11.5L7 9"/><path d="M19.21 14.77L15.67 18.31C15.53 18.45 15.4 18.71 15.37 18.9L15.18 20.25C15.11 20.74 15.45 21.08 15.94 21.01L17.29 20.82C17.48 20.79 17.75 20.66 17.88 20.52L21.42 16.98C22.03 16.37 22.32 15.66 21.42 14.76 20.53 13.87 19.82 14.16 19.21 14.77Z"/><path d="M18.7 15.28C19 16.36 19.84 17.2 20.92 17.5"/>'),
  sun: SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: SVG('<path d="M21 13a8 8 0 1 1-10-10 7 7 0 0 0 10 10z"/>'),
  back: SVG('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
  tools: SVG('<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7M14 17.5h7"/>'),
};
function buildMobileMenu() {
  if ($('#mobM')) return;
  const bar = el('nav', { className: 'mobM', id: 'mobM', 'aria-label': 'Mobil menü' }, el('ul', { className: 'mobC' }));
  document.body.append(bar);
  const view = () => (cols().hidden ? 'home' : 'nb');
  const tab = () => cols().dataset.tab;
  const hs = () => document.body.dataset.hs || '';
  const press = (t) => $(`#tabs [data-tab="${t}"]`)?.click();
  /* #İletişim: Saved'deki gibi alt menüde İletişim; #Sohbet bildirim şeridindeki yazı slaytında kalır */
  const contactOn = () => !!$('#contactDlg')?.open;
  const openContact = () => { window.defterContact?.open(); render(); };
  /* Yukarı: açık olan kaydırılabilir alanı (Kaynaklar sayfası, sohbet, kaynaklar, ana sayfa) başa alır */
  const toTop = () => {
    for (const s of ['#hubSheet.on .hsBody', '#panelChat', '#msgs', '#panelSources', '#home']) { const e = $(s); if (e && e.scrollTop > 0) e.scrollTo({ top: 0, behavior: 'smooth' }); }
    scrollTo({ top: 0, behavior: 'smooth' });
  };
  const defs = () => view() === 'nb'
    ? [{ k: 'home', i: 'home', t: 'Ana sayfa', run: () => A().goHome() },
       /* Kaynaklar aç / kapa: kayan modda alttan sayfa, sekme modunda Kaynaklar ↔ Sohbet */
       { k: 'sources', i: 'src', t: 'Kaynaklar', on: tab() === 'sources' || document.body.dataset.hs === 'sources', run: () => press(tab() === 'sources' ? 'chat' : 'sources') },
       { k: 'menu', i: 'menu', t: 'Menü', run: openDrawer },
       /* Saved ile aynı düzen: Yukarı en sağda, bir önceki yerde #İletişim (#Sohbet şeritteki yazı slaytında) */
       { k: 'contact', i: 'smsEdit', t: '#İletişim', on: contactOn(), run: openContact },
       { k: 'top', i: 'top', t: 'Yukarı', run: toTop }]
    : [{ k: 'home', i: 'home', t: 'Ana sayfa', on: true, run: () => scrollTo({ top: 0 }) || $('#home').scrollTo?.({ top: 0, behavior: 'smooth' }) },
       { k: 'search', i: 'search', t: 'Ara', run: () => $('#searchBtn').click() },
       { k: 'menu', i: 'menu', t: 'Menü', run: openDrawer },
       /* Saved ile aynı: Yukarı en sağda, bir önceki yerde #İletişim. #Sohbet şeritteki yazı slaytında; tema üst çubuktaki düğmede */
       { k: 'contact', i: 'smsEdit', t: '#İletişim', on: contactOn(), run: openContact },
       { k: 'top', i: 'top', t: 'Yukarı', run: toTop }];
  function render() {
    bar.classList.toggle('isHome', view() === 'home');
    const ul = bar.firstChild; ul.replaceChildren();
    for (const d of defs()) {
      const b = el('button', { type: 'button', className: 'mobB' + (d.on ? ' on' : ''), 'aria-label': d.t, 'aria-current': d.on ? 'page' : null, innerHTML: MI[d.i] }, el('span', { textContent: d.t }));
      b.onclick = d.run; ul.append(el('li', {}, b));
    }
  }
  render();
  new MutationObserver(render).observe(cols(), { attributes: true, attributeFilter: ['hidden', 'data-tab'] });
  new MutationObserver(render).observe(document.body, { attributes: true, attributeFilter: ['data-hs'] });
  $('#contactDlg')?.addEventListener('close', render);
  addEventListener('resize', render);
}


/* ---------- Masaüstü ray (XML: .navI, ≥896px — kapalıyken 75px yalnız ikon, açıkken 230px ikon + yazı) ---------- */
const RKEY = 'defter-rail';
let rail = null, railFly = null;
const railOpen = () => lsGet(RKEY, false) === true;
function railItem(it) {
  if (it.href) {
    return el('a', { className: 'rlSubItem', href: it.href, target: '_blank', rel: 'noopener noreferrer nofollow', title: it.label, onclick: () => closeFly() },
      el('span', { className: 'mi', innerHTML: ico(it.icon) }), el('span', { className: 'ml', textContent: it.label }));
  }
  return el('button', { type: 'button', className: 'rlSubItem' + (it.on ? ' on' : ''), disabled: !it.run, title: it.label, onclick: () => { closeFly(); it.run?.(); renderRail(); } },
    el('span', { className: 'mi', innerHTML: ico(it.icon) }), el('span', { className: 'ml', textContent: it.label }), it.on ? el('span', { className: 'mc', textContent: '✓' }) : '');
}
function closeFly() { if (!railFly) return; railFly.classList.remove('fly'); railFly.querySelector('.rlFolder')?.setAttribute('aria-expanded', 'false'); railFly = null; }
function renderRail() {
  const app = A(); if (!app || !rail) return;
  const open = railOpen(); const fo = FOPEN;
  const inNb = Boolean(app.current());
  rail.classList.toggle('open', open); document.body.style.setProperty('--railW', open ? '230px' : '75px');
  const home = inNb ? el('button', { type: 'button', className: 'rlItem', title: 'Ana Sayfa', 'aria-label': 'Ana Sayfa', onclick: () => { closeFly(); app.goHome(); renderRail(); } },
    el('span', { className: 'mi', innerHTML: ico('home') }), el('span', { className: 'ml', textContent: 'Ana Sayfa' })) : null;
  const groups = navGroups(app).flatMap((g) => {
    const isOpen = open && fo[g.id] === true;
    const btn = el('button', { type: 'button', className: 'rlItem rlFolder', title: g.title, 'aria-label': g.title, 'aria-expanded': String(isOpen), 'aria-haspopup': open ? null : 'true' },
      el('span', { className: 'mi', innerHTML: ico(g.icon) }), el('span', { className: 'ml', textContent: g.title }), g.badge ? el('span', { className: 'rlBadge', textContent: g.badge }) : '', el('span', { className: 'rlChev', innerHTML: SVG('<path d="m6 9 6 6 6-6"/>') }));
    const sub = el('div', { className: 'rlSub', role: 'group', 'aria-label': g.title }, ...g.items.map(railItem));
    const wrap = el('div', { className: 'rlGroup' + (isOpen ? ' x' : '') }, btn, sub);
    btn.onclick = (e) => {
      e.stopPropagation();
      if (railOpen()) { FOPEN[g.id] = !wrap.classList.contains('x'); wrap.classList.toggle('x', FOPEN[g.id]); btn.setAttribute('aria-expanded', String(FOPEN[g.id])); return; }
      const same = railFly === wrap; closeFly(); if (same) return;
      railFly = wrap; wrap.classList.add('fly'); btn.setAttribute('aria-expanded', 'true'); setTimeout(() => sub.querySelector('button:not([disabled]), a')?.focus(), 30);
    };
    return g.br ? [wrap, el('div', { className: 'rlBr' })] : [wrap];
  });
  const tog = el('button', { type: 'button', className: 'rlItem rlTog', title: open ? 'Menüyü daralt' : 'Gezinme Menüsü (Genişlet)', 'aria-label': 'Navigation menu', 'aria-expanded': String(open), onclick: toggleRail },
    el('span', { className: 'mi', innerHTML: SVG('<path d="M6 12H18"/><path d="M12 18V6"/>') }), el('span', { className: 'ml', textContent: 'Daralt' }));
  rail.replaceChildren(el('nav', { className: 'rlList', 'aria-label': 'Kenar menüsü' }, ...(home ? [home] : []), ...groups), ...(open ? [navFoot(closeFly)] : [tog]));
  $('#menuBtn')?.setAttribute('aria-expanded', String(open));
}
function toggleRail() { closeFly(); lsSet(RKEY, !railOpen()); renderRail(); }
function syncRail() {
  const on = wide();
  document.body.classList.toggle('hasRail', on);
  if (on && !rail) { rail = el('aside', { className: 'rail', id: 'rail' }); document.body.append(rail); renderRail(); }
  if (!on && rail) { rail.remove(); rail = null; railFly = null; }
  const top = $('#top'); if (top) document.body.style.setProperty('--railTop', top.offsetHeight + 'px');
}
document.addEventListener('pointerdown', (e) => { if (railFly && !railFly.contains(e.target)) closeFly(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && railFly) { const b = railFly.querySelector('.rlFolder'); e.stopPropagation(); closeFly(); b?.focus(); } }, true);

function boot() {
  buildMobileMenu();
  $('#menuBtn').onclick = () => (wide() ? toggleRail() : openDrawer());
  syncRail(); addEventListener('resize', () => { if (wide() && drawer) closeDrawer(); syncRail(); });
  new MutationObserver(() => renderRail()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  new MutationObserver(() => renderRail()).observe(cols(), { attributes: true, attributeFilter: ['hidden'] });
  window.defterShell = {
    toggleWm: () => setWm(!dockOn()), install: () => installSheet(true), standalone, wide,
    menuItems: () => [
      '-',
      ...(D()?.wide() ? [{ icon: 'win', label: 'Pencere düzeni', sub: dockOn() ? 'Açık: sekmeleri sürükle, yüzdür, yerleştir' : 'Krita gibi sekmeli ve yüzen pencereler', check: dockOn(), run: () => setWm(!dockOn()) }] : []),
      ...(dockOn() && D()?.wide() ? Object.entries(D()?.WS || {}).map(([k, w]) => ({ icon: 'win', label: 'Çalışma alanı: ' + w.t, sub: w.d, check: D().ws() === k, run: () => D().setWs(k) })) : []),
      ...(standalone() ? [] : [{ icon: 'install', label: 'Uygulama olarak kur', run: () => installSheet(true) }]),
    ],
  };
  maybeAsk();
}
if (window.defterApp) boot(); else document.addEventListener('defter-ready', boot, { once: true });
