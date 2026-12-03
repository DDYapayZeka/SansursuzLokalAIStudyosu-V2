/* Uygulama içi PDF görüntüleyici: sayfa, yakınlaştırma, döndürme, kalemle çizim, geri al, indir, yazdır.
   PDF önce doğrudan alınır (yayıncı CORS ile izin veriyorsa); olmazsa Class yerel sunucusu (/api/fetch-pdf) üzerinden;
   ikisi de olmazsa uydurma önizleme yok: "yeni sekmede aç" önerilir.
   Çizimler PDF koordinatında tutulur; yakınlaştırma ve döndürmede yerinde kalır, indirilen PDF'e çizgi olarak işlenir. */

const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(p)) { if (v == null || v === false) continue; if (n.includes('-')) e.setAttribute(n, v === true ? '' : v); else e[n] = v; } k.flat().forEach((c) => c != null && e.append(c)); return e; };
const S = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  prev: S('<path d="M15 18l-6-6 6-6"/>'), next: S('<path d="M9 18l6-6-6-6"/>'),
  minus: S('<path d="M5 12h14"/>'), plus: S('<path d="M12 5v14M5 12h14"/>'), fit: S('<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>'),
  rotate: S('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'), pen: S('<path d="M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M14 7l3 3"/>'),
  undo: S('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), download: S('<path d="M12 3v12M7 10l5 5 5-5M5 19h14"/>'),
  print: S('<path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>'), external: S('<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
};
const INK = { color: [0.86, 0.15, 0.15], css: '#dc2626', width: 2.2 };
const ZOOMS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4];

let PJ = null;
async function pdfjs() {
  if (PJ) return PJ;
  PJ = await import('./vendor/pdfjs/pdf.min.mjs');
  PJ.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return PJ;
}
const isPdf = (b) => b && b.byteLength > 4 && String.fromCharCode(...new Uint8Array(b, 0, 5)) === '%PDF-';

/** PDF baytları: doğrudan → yerel sunucu → hata (code: NO_CORS | NOT_PDF | FETCH) */
export async function loadPdfBytes(url, { signal } = {}) {
  let directWhy = '';
  try {
    const r = await fetch(url, { signal, mode: 'cors', credentials: 'omit', redirect: 'follow' });
    if (r.ok) { const b = await r.arrayBuffer(); if (isPdf(b)) return { bytes: b, via: 'direct' }; directWhy = 'NOT_PDF'; } else directWhy = `HTTP ${r.status}`;
  } catch (e) { if (signal?.aborted) throw e; directWhy = 'NO_CORS'; }
  /* içerik alındı ama PDF değilse sunucu da aynı sayfayı alır; boşuna deneme */
  if (directWhy === 'NOT_PDF') throw Object.assign(new Error('Bu bağlantı PDF değil, yayıncının sayfasına gidiyor (çoğunlukla giriş ya da abonelik ister).'), { code: 'NOT_PDF' });
  let srv = null; try { srv = await window.defterHub?.server?.(); } catch {}
  if (srv?.ok) {
    const r = await fetch('/api/fetch-pdf', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    if (r.ok) { const b = await r.arrayBuffer(); if (isPdf(b)) return { bytes: b, via: 'server' }; }
    let j = {}; try { j = await r.json(); } catch {}
    throw Object.assign(new Error(j.error || 'Yerel sunucu PDF’i alamadı.'), { code: j.code || 'FETCH' });
  }
  throw Object.assign(new Error('Yayıncı bu PDF’in uygulama içinde açılmasına izin vermiyor. Yeni sekmede açabilirsin; bilgisayarda Class yerel sunucusu açıksa uygulama içinde de açılır.'), { code: 'NO_CORS' });
}

const safeName = (t) => String(t || 'makale').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'makale';
const save = (blob, name) => { const u = URL.createObjectURL(blob); const a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

/**
 * Görüntüleyiciyi açar. { url | bytes, title, landing } — dönen söz pencere kapanınca biter.
 */
export function openPdf({ url = '', bytes = null, title = 'PDF', landing = '' } = {}) {
  const btn = (ic, label, extra = {}) => el('button', { type: 'button', className: 'pdfB', title: label, 'aria-label': label, innerHTML: I[ic], ...extra });
  const bPrev = btn('prev', 'Önceki sayfa'), bNext = btn('next', 'Sonraki sayfa');
  const pg = el('input', { className: 'pdfPg', type: 'text', inputMode: 'numeric', value: '1', 'aria-label': 'Sayfa numarası' });
  const pgN = el('span', { className: 'pdfPgN', textContent: '/ –' });
  const bOut = btn('minus', 'Uzaklaştır'), bIn = btn('plus', 'Yakınlaştır'), bFit = btn('fit', 'Genişliğe sığdır');
  const zl = el('span', { className: 'pdfZ', textContent: 'Sığdır' });
  const bRot = btn('rotate', 'Döndür'), bPen = btn('pen', 'Kalemle çiz', { 'aria-pressed': 'false' }), bUndo = btn('undo', 'Çizimi geri al', { disabled: true });
  const bDl = btn('download', 'İndir'), bPr = btn('print', 'Yazdır'), bExt = btn('external', 'Yeni sekmede aç');
  const tools = el('div', { className: 'pdfTools', role: 'toolbar', 'aria-label': 'PDF araçları' },
    el('div', { className: 'pdfGrp' }, bPrev, pg, pgN, bNext), el('div', { className: 'pdfGrp' }, bOut, zl, bIn, bFit),
    el('div', { className: 'pdfGrp' }, bRot, bPen, bUndo), el('div', { className: 'pdfGrp' }, bDl, bPr, (url || landing) ? bExt : null));
  const cv = el('canvas', { className: 'pdfCv' }), ink = el('canvas', { className: 'pdfInk' });
  const pageBox = el('div', { className: 'pdfPage' }, cv, ink);
  const stage = el('div', { className: 'pdfStage', tabIndex: 0 }, pageBox);
  const msg = el('div', { className: 'pdfMsg', role: 'status' });
  const head = el('div', { className: 'pdfHead' }, el('b', { className: 'pdfTitle', textContent: title }), msg);
  const d = el('dialog', { className: 'fs pdfDlg', 'data-title': '#PDF', 'aria-label': `PDF: ${title}` }, el('div', { className: 'pdfBody' }, head, tools, stage));
  document.body.append(d);

  let doc = null, raw = null, n = 1, total = 0, rot = 0, fit = true, zoom = 1, task = null, vp = null, pen = false, painting = null, closed = false;
  const strokes = new Map(); const undoStack = [];
  const setMsg = (t, err) => { msg.textContent = t || ''; msg.classList.toggle('err', !!err); };
  const sync = () => {
    pg.value = String(n); pgN.textContent = `/ ${total || '–'}`;
    bPrev.disabled = n <= 1 || !doc; bNext.disabled = n >= total || !doc;
    zl.textContent = fit ? 'Sığdır' : `%${Math.round(zoom * 100)}`;
    bUndo.disabled = !undoStack.length; bPen.setAttribute('aria-pressed', String(pen)); bPen.classList.toggle('on', pen);
    pageBox.classList.toggle('inking', pen);
    for (const b of [bOut, bIn, bFit, bRot, bPen, bDl, bPr]) b.disabled = !doc;
  };
  const drawInk = () => {
    if (!vp) return; const c = ink.getContext('2d'); const dpr = ink.width / parseFloat(ink.style.width || ink.width || 1);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, ink.width, ink.height); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = INK.css;
    for (const s of strokes.get(n) || []) {
      c.lineWidth = s.w * vp.scale; c.beginPath();
      s.pts.forEach(([x, y], i) => { const [vx, vy] = vp.convertToViewportPoint(x, y); i ? c.lineTo(vx, vy) : c.moveTo(vx, vy); });
      if (s.pts.length === 1) { const [vx, vy] = vp.convertToViewportPoint(...s.pts[0]); c.lineTo(vx + 0.01, vy); }
      c.stroke();
    }
  };
  const render = async () => {
    if (!doc || closed) return;
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1, rotation: rot });
    const avail = Math.max(120, stage.clientWidth - 16);
    const scale = fit ? avail / base.width : zoom;
    vp = page.getViewport({ scale, rotation: rot });
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.floor(vp.width), H = Math.floor(vp.height);
    for (const c of [cv, ink]) { c.width = Math.floor(W * dpr); c.height = Math.floor(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px'; }
    pageBox.style.width = W + 'px'; pageBox.style.height = H + 'px';
    try { task?.cancel(); } catch {}
    task = page.render({ canvasContext: cv.getContext('2d'), viewport: page.getViewport({ scale: scale * dpr, rotation: rot }) });
    try { await task.promise; } catch (e) { if (e?.name !== 'RenderingCancelledException') setMsg('Sayfa çizilemedi: ' + (e?.message || e), true); return; }
    drawInk(); sync();
  };
  const go = (k) => { if (!doc) return; const t = Math.min(total, Math.max(1, k | 0)); if (t === n) { sync(); return; } n = t; stage.scrollTop = 0; render(); };
  const setZoom = (dir) => {
    const cur = fit && vp ? vp.scale : zoom; fit = false;
    zoom = dir > 0 ? ZOOMS.find((z) => z > cur + 0.01) || ZOOMS[ZOOMS.length - 1] : [...ZOOMS].reverse().find((z) => z < cur - 0.01) || ZOOMS[0];
    render();
  };
  bPrev.onclick = () => go(n - 1); bNext.onclick = () => go(n + 1);
  pg.onchange = () => go(parseInt(pg.value, 10) || n);
  pg.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(parseInt(pg.value, 10) || n); } };
  bOut.onclick = () => setZoom(-1); bIn.onclick = () => setZoom(1); bFit.onclick = () => { fit = true; render(); };
  bRot.onclick = () => { rot = (rot + 90) % 360; render(); };
  bPen.onclick = () => { pen = !pen; sync(); setMsg(pen ? 'Kalem açık: sayfanın üstüne çiz. Kaydırmak için kalemi kapat.' : ''); };
  bUndo.onclick = () => { const u = undoStack.pop(); if (!u) return; const l = strokes.get(u.page) || []; const i = l.lastIndexOf(u.s); if (i >= 0) l.splice(i, 1); if (u.page !== n) go(u.page); else drawInk(); sync(); };
  bExt.onclick = () => window.open(url || landing, '_blank', 'noopener');

  /* çizim: işaretçi koordinatı → PDF koordinatı */
  const pt = (e) => { const r = ink.getBoundingClientRect(); return vp.convertToPdfPoint(e.clientX - r.left, e.clientY - r.top); };
  ink.addEventListener('pointerdown', (e) => {
    if (!pen || !vp) return; e.preventDefault(); ink.setPointerCapture?.(e.pointerId);
    painting = { pts: [pt(e)], w: INK.width }; const l = strokes.get(n) || []; l.push(painting); strokes.set(n, l); drawInk();
  });
  ink.addEventListener('pointermove', (e) => { if (!painting) return; e.preventDefault(); painting.pts.push(pt(e)); drawInk(); });
  const end = () => { if (!painting) return; undoStack.push({ page: n, s: painting }); painting = null; sync(); };
  ink.addEventListener('pointerup', end); ink.addEventListener('pointercancel', end); ink.addEventListener('lostpointercapture', end);

  /* indir: çizim yoksa özgün dosya; varsa çizgiler PDF'e işlenir (pdf-lib) */
  bDl.onclick = async () => {
    if (!raw) return;
    const has = [...strokes.values()].some((l) => l.length);
    if (!has) { save(new Blob([raw], { type: 'application/pdf' }), safeName(title) + '.pdf'); return; }
    setMsg('Çizimler PDF’e işleniyor…');
    try {
      const L = await import('./vendor/pdf-lib/pdf-lib.esm.min.js');
      const pdf = await L.PDFDocument.load(raw.slice(0), { ignoreEncryption: true });
      for (const [p, list] of strokes) {
        const page = pdf.getPage(p - 1);
        for (const s of list) for (let i = 1; i < Math.max(2, s.pts.length); i++) {
          const a = s.pts[i - 1], b = s.pts[i] || [a[0] + 0.01, a[1]];
          page.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness: s.w, color: L.rgb(...INK.color), ...(L.LineCapStyle ? { lineCap: L.LineCapStyle.Round } : {}) });
        }
      }
      save(new Blob([await pdf.save()], { type: 'application/pdf' }), safeName(title) + '-notlu.pdf');
      setMsg('Çizimli PDF indirildi.');
    } catch (e) { setMsg('Çizimli PDF hazırlanamadı (' + (e?.message || e) + '); özgün dosya indiriliyor.', true); save(new Blob([raw], { type: 'application/pdf' }), safeName(title) + '.pdf'); }
  };
  /* yazdır: sayfalar görüntüye çevrilip (çizimler dahil) ayrı çerçevede yazdırılır */
  bPr.onclick = async () => {
    if (!doc) return; const MAX = 80, count = Math.min(total, MAX);
    setMsg(`Yazdırmaya hazırlanıyor (${count} sayfa)…`);
    const imgs = [];
    for (let p = 1; p <= count && !closed; p++) {
      const page = await doc.getPage(p); const v = page.getViewport({ scale: 1.6, rotation: rot });
      const c = el('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      const x = c.getContext('2d'); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = INK.css;
      for (const s of strokes.get(p) || []) { x.lineWidth = s.w * v.scale; x.beginPath(); s.pts.forEach(([a, b], i) => { const [vx, vy] = v.convertToViewportPoint(a, b); i ? x.lineTo(vx, vy) : x.moveTo(vx, vy); }); x.stroke(); }
      imgs.push(c.toDataURL('image/jpeg', 0.9));
    }
    if (closed) return;
    const fr = el('iframe', { className: 'pdfPrint', title: 'Yazdırma', 'aria-hidden': 'true' });
    fr.srcdoc = `<!doctype html><meta charset="utf-8"><title>${title.replace(/[<&]/g, '')}</title><style>@page{margin:8mm}body{margin:0}img{display:block;width:100%;page-break-after:always;break-after:page}</style>${imgs.map((s) => `<img src="${s}">`).join('')}`;
    fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch {} setTimeout(() => fr.remove(), 60000); };
    d.append(fr);
    setMsg(total > MAX ? `İlk ${MAX} sayfa yazdırmaya gönderildi (dosya ${total} sayfa).` : '');
  };
  d.addEventListener('keydown', (e) => {
    if (e.target === pg) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(n + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(n - 1); }
    else if ((e.key === '+' || e.key === '=') && !e.metaKey) { e.preventDefault(); setZoom(1); }
    else if (e.key === '-' && !e.metaKey) { e.preventDefault(); setZoom(-1); }
  });
  let rz = 0; const ro = new ResizeObserver(() => { if (fit && doc) { clearTimeout(rz); rz = setTimeout(render, 120); } }); ro.observe(stage);

  return new Promise((resolve) => {
    d.addEventListener('close', () => { closed = true; ro.disconnect(); try { task?.cancel(); } catch {} doc?.destroy?.(); d.remove(); resolve(); }, { once: true });
    d.showModal(); sync();
    (async () => {
      try {
        setMsg('PDF alınıyor…');
        const got = bytes ? { bytes, via: 'file' } : await loadPdfBytes(url);
        if (closed) return;
        raw = got.bytes.slice(0);
        const pj = await pdfjs();
        doc = await pj.getDocument({ data: new Uint8Array(got.bytes.slice(0)), isEvalSupported: false }).promise;
        total = doc.numPages; n = 1;
        setMsg(got.via === 'server' ? 'Yerel sunucu üzerinden açıldı.' : '');
        await render(); stage.focus({ preventScroll: true });
      } catch (e) {
        setMsg(e?.message || String(e), true);
        if (url || landing) stage.replaceChildren(el('div', { className: 'pdfFail' }, el('p', { textContent: e?.message || String(e) }), el('button', { type: 'button', className: 'btn primary', textContent: 'Yeni sekmede aç', onclick: () => window.open(url || landing, '_blank', 'noopener') })));
        sync();
      }
    })();
  });
}

if (typeof window !== 'undefined') window.defterPdf = { open: openPdf, load: loadPdfBytes };
