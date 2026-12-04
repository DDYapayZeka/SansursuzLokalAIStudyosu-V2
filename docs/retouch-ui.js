/* Fotoğraf rötuşu penceresi: nesne silme, yazı silme / değiştirme, genişletme.
   Kullanıcı silinecek yeri parmakla boyar ya da kutuyla seçer; doldurma cihazda, modelsiz yapılır (agents/inpaint.js).
   Yerel sunucuda görsel modeli varsa aynı maske modele de gönderilebilir. Sonuç önizlenir, onaylanınca sohbete gider. */
import { bbox, expandBox, textColors } from './agents/inpaint.js';

const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(p)) { if (v == null || v === false) continue; if (n.includes('-')) e.setAttribute(n, v === true ? '' : v); else e[n] = v; } e.append(...k.filter((x) => x != null && x !== false)); return e; };
const WORK_MAX = 1600; /* düzenleme çözünürlüğü (uzun kenar) */
const MODES = [
  ['object', 'Nesne sil', 'Silinecek nesnenin üstünü parmağınla boya. Biraz taşır, gölgesini de boya; yeri fotoğrafın kendi dokusuyla dolar.'],
  ['text-erase', 'Yazı sil', 'Silinecek yazıyı kutuyla çerçevele ya da üstünü boya.'],
  ['text', 'Yazı değiştir', 'Değişecek yazıyı kutuyla çerçevele, yeni yazıyı aşağıya yaz. Renk ve boyut eski yazıdan alınır.'],
  ['expand', 'Genişlet', 'Ne kadar genişleyeceğini seç. Yeni kenarlar fotoğrafın kendi dokularıyla doldurulur; yeni nesne çizilmez.'],
];
const EXPANDS = [
  ['all', 'Her yöne %25', { pct: 25 }], ['lr', 'Sağa-sola %25', { pct: 25, sides: ['left', 'right'] }], ['tb', 'Üste-alta %25', { pct: 25, sides: ['top', 'bottom'] }],
  ['16:9', '16:9 yatay', { ratio: '16:9' }], ['9:16', '9:16 dikey', { ratio: '9:16' }], ['1:1', '1:1 kare', { ratio: '1:1' }], ['4:5', '4:5', { ratio: '4:5' }],
];
const modeOf = (req) => (req?.kind === 'expand' ? 'expand' : req?.kind === 'text' ? 'text' : req?.target === 'text' ? 'text-erase' : 'object');
const expandOf = (req) => {
  if (req?.ratio) return EXPANDS.find((x) => x[2].ratio === req.ratio) ? req.ratio : 'custom';
  if (req?.sides?.length) return 'custom';
  return req?.pct ? 'custom' : 'all';
};

/* ---------- doldurma: ayrı iş parçacığında, olmazsa sayfada ---------- */
let worker = null, workerBroken = false, seq = 0;
function runJob(job, data, onProgress) {
  const viaMain = async () => {
    const M = await import('./agents/inpaint.js');
    await new Promise((r) => setTimeout(r, 30)); /* "dolduruluyor" yazısı görünsün */
    if (job === 'outpaint') { const r = M.outpaint(data.rgba, data.w, data.h, data.spec, { onProgress }); return { out: r.rgba, W: r.W, H: r.H, box: r.box }; }
    return { out: M.fillRegion(data.rgba, data.w, data.h, data.mask, { onProgress }), W: data.w, H: data.h };
  };
  if (workerBroken || typeof Worker === 'undefined') return viaMain();
  return new Promise((resolve, reject) => {
    try { worker ||= new Worker(new URL('./agents/inpaint-worker.js', import.meta.url), { type: 'module' }); } catch { workerBroken = true; viaMain().then(resolve, reject); return; }
    const id = ++seq;
    const fail = () => { workerBroken = true; try { worker.terminate(); } catch {} worker = null; viaMain().then(resolve, reject); };
    const onMsg = (e) => {
      const d = e.data || {}; if (d.id !== id) return;
      if (d.progress != null) { onProgress?.(d.progress); return; }
      worker?.removeEventListener('message', onMsg); worker?.removeEventListener('error', fail);
      if (d.error) reject(new Error(d.error)); else resolve(d);
    };
    worker.addEventListener('message', onMsg); worker.addEventListener('error', fail, { once: true });
    worker.postMessage({ id, job, rgba: data.rgba.slice(), w: data.w, h: data.h, mask: data.mask?.slice(), spec: data.spec });
  });
}

/* ---------- yazı çizme: kutuya sığacak en büyük boyut, gerekirse satırlara bölünür ---------- */
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
function wrapLines(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
  if (cur) lines.push(cur); return lines;
}
export function drawFitText(ctx, text, bb, rgb) {
  const pad = Math.round(Math.min(bb.w, bb.h) * 0.06), bw = Math.max(4, bb.w - 2 * pad), bh = Math.max(4, bb.h - 2 * pad);
  for (let size = Math.max(8, Math.floor(bh)); size >= 6; size = Math.floor(size * 0.92)) {
    ctx.font = `700 ${size}px ${FONT}`;
    const lines = wrapLines(ctx, text, bw), lh = size * 1.12;
    if (lines.length * lh <= bh + 1 && lines.every((l) => ctx.measureText(l).width <= bw + 1)) {
      ctx.fillStyle = `rgb(${rgb.map((v) => Math.round(v)).join(',')})`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const y0 = bb.y + bb.h / 2 - ((lines.length - 1) * lh) / 2;
      lines.forEach((l, i) => ctx.fillText(l, bb.x + bb.w / 2, y0 + i * lh));
      return size;
    }
  }
  return 0;
}

const toBlob = (cv, type) => new Promise((res) => cv.toBlob((b) => res(b), type, 0.92));
const dataUrl = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(new Error('okunamadı')); fr.readAsDataURL(blob); });

/**
 * Pencereyi açar. Dönen söz: { blob, note, width, height, mode }; vazgeçilirse Error (cancelled: true).
 * file: File/Blob (görsel), req: intent.js retouchRequest sonucu, server: yerel sunucu koşum (fetchApi) ya da null.
 */
export async function openRetouch(file, req = {}, { signal, server } = {}) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Fotoğraf açılamadı (biçim desteklenmiyor olabilir).');
  const k0 = Math.min(1, WORK_MAX / Math.max(bmp.width, bmp.height));
  let W = Math.max(1, Math.round(bmp.width * k0)), H = Math.max(1, Math.round(bmp.height * k0));
  const outType = /jpe?g/i.test(file.type || '') ? 'image/jpeg' : 'image/png';
  const S = { mode: modeOf(req), tool: modeOf(req) === 'object' ? 'brush' : 'box', size: 28, exp: expandOf(req), undo: [], result: null, busy: false, model: '' };
  const customSpec = { ratio: req?.ratio || '', pct: req?.pct || 25, sides: req?.sides || [] };

  const cv = el('canvas', { className: 'rtCv', width: W, height: H });
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, W, H);
  const mk = el('canvas', { className: 'rtMk', width: W, height: H, 'aria-label': 'İşaretleme katmanı' });
  const mx = mk.getContext('2d', { willReadFrequently: true });
  const pv = el('canvas', { className: 'rtPv', hidden: true });
  const wrap = el('div', { className: 'rtWrap' }, cv, mk);
  const stage = el('div', { className: 'rtStage' }, wrap, pv);

  const title = el('b', { className: 'rtTitle' });
  const hint = el('p', { className: 'hint rtHint' });
  const msg = el('p', { className: 'rtMsg', role: 'status', 'aria-live': 'polite' });
  const modeSeg = el('div', { className: 'stSeg rtModes', role: 'tablist' });
  const toolSeg = el('div', { className: 'stSeg' });
  const size = el('input', { type: 'range', className: 'stRange', min: 6, max: 90, value: S.size, 'aria-label': 'Fırça boyutu' });
  const undoB = el('button', { type: 'button', className: 'btn sm', textContent: 'Geri al' });
  const clearB = el('button', { type: 'button', className: 'btn sm', textContent: 'Temizle' });
  const tools = el('div', { className: 'rtTools' }, toolSeg, el('label', { className: 'stRg rtSize' }, el('span', { className: 'hint', textContent: 'Fırça' }), size), undoB, clearB);
  const txt = el('input', { type: 'text', className: 'stIn rtTxt', placeholder: 'Yeni yazı', value: req?.newText || '', maxLength: 120, 'aria-label': 'Yeni yazı' });
  const txtRow = el('div', { className: 'rtTxtRow' }, txt);
  const expSeg = el('div', { className: 'stSeg rtExp' });
  const applyB = el('button', { type: 'button', className: 'btn primary', textContent: 'Uygula' });
  const modelB = server ? el('button', { type: 'button', className: 'btn', textContent: 'Görsel modeliyle', title: 'Aynı maskeyi yerel sunucudaki görsel modeline gönderir' }) : null;
  const sendB = el('button', { type: 'button', className: 'btn primary', textContent: 'Sohbete gönder', hidden: true });
  const moreB = el('button', { type: 'button', className: 'btn', textContent: 'Üstüne devam et', hidden: true });
  const resetB = el('button', { type: 'button', className: 'btn', textContent: 'Baştan', hidden: true });
  const foot = el('div', { className: 'rtFoot' }, msg, el('div', { className: 'rtBtns' }, resetB, moreB, modelB, applyB, sendB));
  const body = el('div', { className: 'dlg rtBody' }, el('div', { className: 'rtHead' }, title, hint), modeSeg, stage, tools, txtRow, expSeg, foot);
  const d = el('dialog', { className: 'fs rtDlg', 'data-title': '#Fotoğraf', 'aria-label': 'Fotoğraf rötuşu' }, body);
  document.body.append(d);

  /* ---------- işaretleme ---------- */
  const marked = () => { const a = mx.getImageData(0, 0, W, H).data; for (let i = 3; i < a.length; i += 4) if (a[i] > 16) return true; return false; };
  const maskArr = () => { const a = mx.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = a[i * 4 + 3] > 16 ? 1 : 0; return m; };
  const snap = () => { S.undo.push(mx.getImageData(0, 0, W, H)); if (S.undo.length > 15) S.undo.shift(); };
  const toXY = (e) => { const r = mk.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height), W / r.width]; };
  mk.addEventListener('pointerdown', (e) => {
    if (S.busy || S.result || S.mode === 'expand' || e.button > 0) return;
    e.preventDefault(); try { mk.setPointerCapture(e.pointerId); } catch {}
    snap(); const base = mx.getImageData(0, 0, W, H); const [x0, y0, k] = toXY(e);
    mx.globalCompositeOperation = S.tool === 'erase' ? 'destination-out' : 'source-over';
    mx.fillStyle = mx.strokeStyle = '#ff3b30'; mx.lineCap = mx.lineJoin = 'round'; mx.lineWidth = S.size * k;
    let lx = x0, ly = y0;
    if (S.tool !== 'box') { mx.beginPath(); mx.arc(x0, y0, (S.size * k) / 2, 0, Math.PI * 2); mx.fill(); }
    const mv = (v) => {
      const [x, y] = toXY(v);
      if (S.tool === 'box') { mx.putImageData(base, 0, 0); mx.fillRect(Math.min(x0, x), Math.min(y0, y), Math.abs(x - x0), Math.abs(y - y0)); }
      else { mx.beginPath(); mx.moveTo(lx, ly); mx.lineTo(x, y); mx.stroke(); lx = x; ly = y; }
    };
    const up = () => { mk.removeEventListener('pointermove', mv); mk.removeEventListener('pointerup', up); mk.removeEventListener('pointercancel', up); mx.globalCompositeOperation = 'source-over'; paintState(); };
    mk.addEventListener('pointermove', mv); mk.addEventListener('pointerup', up); mk.addEventListener('pointercancel', up);
  });
  undoB.onclick = () => { const s = S.undo.pop(); if (s) mx.putImageData(s, 0, 0); paintState(); };
  clearB.onclick = () => { snap(); mx.clearRect(0, 0, W, H); paintState(); };
  size.oninput = () => { S.size = Number(size.value); };

  /* ---------- genişletme önizlemesi ---------- */
  const expSpec = () => (S.exp === 'custom' ? customSpec : EXPANDS.find((x) => x[0] === S.exp)?.[2] || { pct: 25 });
  function drawPreview() {
    const b = expandBox(W, H, expSpec());
    pv.width = b.W; pv.height = b.H; const p = pv.getContext('2d');
    const c = 24; for (let y = 0; y < b.H; y += c) for (let x = 0; x < b.W; x += c) { p.fillStyle = ((x + y) / c) % 2 ? 'rgba(127,127,127,.32)' : 'rgba(127,127,127,.14)'; p.fillRect(x, y, c, c); }
    p.drawImage(cv, b.ox, b.oy);
    p.strokeStyle = '#ff3b30'; p.lineWidth = Math.max(2, b.W / 300); p.setLineDash([b.W / 60, b.W / 90]); p.strokeRect(b.ox, b.oy, W, H);
    return b;
  }

  /* ---------- durum ---------- */
  function paintState() {
    const m = MODES.find((x) => x[0] === S.mode);
    title.textContent = S.result ? 'Sonuç' : m[1]; hint.textContent = S.result ? 'Beğendiysen sohbete gönder. Kalan iz varsa “Üstüne devam et” ile o yeri yeniden işaretle.' : m[2];
    modeSeg.replaceChildren(...MODES.map(([id, label]) => el('button', { type: 'button', className: 'stSegB' + (S.mode === id ? ' on' : ''), role: 'tab', 'aria-selected': String(S.mode === id), textContent: label, disabled: S.busy || !!S.result, onclick: () => { S.mode = id; S.tool = id === 'object' ? 'brush' : 'box'; paintState(); } })));
    toolSeg.replaceChildren(...[['brush', 'Fırça'], ['box', 'Kutu'], ['erase', 'Silgi']].map(([id, label]) => el('button', { type: 'button', className: 'stSegB' + (S.tool === id ? ' on' : ''), textContent: label, onclick: () => { S.tool = id; paintState(); } })));
    expSeg.replaceChildren(...[...EXPANDS, ...(S.exp === 'custom' ? [['custom', 'İstenen', customSpec]] : [])].map(([id, label]) => el('button', { type: 'button', className: 'stSegB' + (S.exp === id ? ' on' : ''), textContent: label, disabled: S.busy, onclick: () => { S.exp = id; paintState(); } })));
    const isExp = S.mode === 'expand';
    tools.hidden = isExp || !!S.result; txtRow.hidden = S.mode !== 'text' || !!S.result; expSeg.hidden = !isExp || !!S.result;
    mk.hidden = isExp || !!S.result; wrap.hidden = isExp && !S.result; pv.hidden = !isExp || !!S.result;
    if (isExp && !S.result) { const b = drawPreview(); msg.textContent = S.busy ? msg.textContent : `Yeni boyut ${b.W}×${b.H} (şimdi ${W}×${H})`; }
    else if (!S.busy && !S.result) msg.textContent = marked() ? '' : S.mode === 'object' ? 'Henüz işaret yok.' : 'Henüz işaret yok: yazıyı kutuyla çerçevele.';
    undoB.disabled = !S.undo.length;
    applyB.hidden = !!S.result; if (modelB) modelB.hidden = !!S.result;
    sendB.hidden = moreB.hidden = resetB.hidden = !S.result;
    applyB.disabled = S.busy; if (modelB) modelB.disabled = S.busy;
  }

  const original = cx.getImageData(0, 0, W, H);
  const setCanvas = (rgba, w, h) => { W = w; H = h; cv.width = mk.width = w; cv.height = mk.height = h; cx.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0); mx.clearRect(0, 0, w, h); S.undo = []; };

  /* ---------- uygula: cihazda doldur ---------- */
  async function applyLocal() {
    if (S.busy) return;
    if (S.mode === 'text' && !txt.value.trim()) { msg.textContent = 'Yeni yazıyı yaz (boş bırakmak istersen “Yazı sil”i seç).'; txt.focus(); return; }
    if (S.mode !== 'expand' && !marked()) { msg.textContent = S.mode === 'object' ? 'Önce silinecek yerin üstünü boya.' : 'Önce yazıyı kutuyla çerçevele.'; return; }
    S.busy = true; paintState();
    const prog = (p) => { msg.textContent = `Dolduruluyor… %${Math.round(p * 100)}`; };
    prog(0);
    try {
      const src = cx.getImageData(0, 0, W, H);
      if (S.mode === 'expand') {
        const r = await runJob('outpaint', { rgba: src.data, w: W, h: H, spec: expSpec() }, prog);
        const w0 = W, h0 = H; setCanvas(r.out, r.W, r.H);
        S.note = `Fotoğraf genişletildi (${w0}×${h0} → ${r.W}×${r.H}) · yeni kenarlar fotoğrafın kendi dokularıyla dolduruldu (cihazda, modelsiz); yeni nesne çizilmedi`;
      } else {
        const mask = maskArr();
        const r = await runJob('fill', { rgba: src.data, w: W, h: H, mask }, prog);
        if (S.mode === 'text') {
          const col = textColors(src.data, r.out, W, H, mask), b = bbox(mask, W, H);
          setCanvas(r.out, W, H);
          const fit = drawFitText(cx, txt.value.trim(), { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }, col.fg);
          S.note = `Yazı “${txt.value.trim()}” olarak değiştirildi · eski yazının yeri dolduruldu, yeni yazı eski yazının renginde ${fit ? `(${fit} px)` : ''} yazıldı (cihazda, modelsiz)`;
        } else {
          setCanvas(r.out, W, H);
          S.note = (S.mode === 'text-erase' ? 'Yazı silindi' : 'Nesne silindi') + ' · yeri fotoğrafın kendi dokusuyla dolduruldu (cihazda, modelsiz)';
        }
      }
      S.result = true; msg.textContent = '';
    } catch (e) { msg.textContent = `Doldurulamadı: ${e?.message || e}`; }
    S.busy = false; paintState();
  }

  /* ---------- uygula: yerel sunucudaki görsel modeli (maskeli img2img) ---------- */
  async function applyModel() {
    if (S.busy || !server) return;
    if (S.mode !== 'expand' && !marked()) { msg.textContent = 'Önce değişecek yeri işaretle.'; return; }
    S.busy = true; paintState(); msg.textContent = 'Görsel modeli çalışıyor… (ilk açılışta model yüklenir, biraz sürebilir)';
    try {
      /* model 512–768 px ile çalışır; kenarlar 64'ün katı */
      const src0 = cx.getImageData(0, 0, W, H), mask0 = S.mode === 'expand' ? null : maskArr();
      let base = cv, mask;
      if (S.mode === 'expand') {
        const b = expandBox(W, H, expSpec()); base = el('canvas', { width: b.W, height: b.H }); const bc = base.getContext('2d'); bc.fillStyle = '#808080'; bc.fillRect(0, 0, b.W, b.H); bc.drawImage(cv, b.ox, b.oy);
        mask = el('canvas', { width: b.W, height: b.H }); const m = mask.getContext('2d'); m.fillStyle = '#fff'; m.fillRect(0, 0, b.W, b.H); m.fillStyle = '#000'; m.fillRect(b.ox, b.oy, W, H);
      } else {
        mask = el('canvas', { width: W, height: H }); const m = mask.getContext('2d'); m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
        const a = maskArr(), id = m.getImageData(0, 0, W, H); for (let i = 0; i < W * H; i++) if (a[i]) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; } m.putImageData(id, 0, 0);
      }
      const k = Math.min(1, 768 / Math.max(base.width, base.height)), r64 = (v) => Math.max(256, Math.round((v * k) / 64) * 64);
      const tw = r64(base.width), th = r64(base.height);
      const scaled = (c) => { const o = el('canvas', { width: tw, height: th }); o.getContext('2d').drawImage(c, 0, 0, tw, th); return o; };
      const prompt = S.mode === 'expand' ? 'extend the scene naturally, seamless continuation, same lighting and style' : 'clean seamless background, remove object, no text, no watermark';
      const res = await server.fetchApi('/api/images/edit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify({ prompt, negative_prompt: 'text, letters, watermark, logo, blurry', image: await dataUrl(await toBlob(scaled(base), 'image/png')), mask: await dataUrl(await toBlob(scaled(mask), 'image/png')), strength: 0.9, width: tw, height: th }) });
      const raw = res?.image || res?.images?.[0] || ''; if (!raw) throw new Error('model görsel döndürmedi');
      const img = new Image(); img.src = raw.startsWith('data:') ? raw : `data:image/png;base64,${raw}`; await img.decode();
      const out = el('canvas', { width: base.width, height: base.height }); const oc = out.getContext('2d'); oc.drawImage(img, 0, 0, base.width, base.height);
      const w0 = W, h0 = H;
      setCanvas(oc.getImageData(0, 0, base.width, base.height).data, base.width, base.height);
      if (S.mode === 'text' && txt.value.trim() && mask0) { /* yeni yazıyı model değil cihaz yazar: model harfleri bozar */
        const col = textColors(src0.data, cx.getImageData(0, 0, W, H).data, W, H, mask0), b = bbox(mask0, W, H);
        drawFitText(cx, txt.value.trim(), { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }, col.fg);
      }
      S.model = res?.model || ''; S.note = `${S.mode === 'expand' ? `Fotoğraf genişletildi (${w0}×${h0} → ${W}×${H})` : 'İşaretli yer'} görsel modeliyle${S.model ? ` (${S.model})` : ''} yeniden çizildi · modelin çıktısıdır, gerçeği yansıtmayabilir`;
      S.result = true; msg.textContent = '';
    } catch (e) { msg.textContent = `Görsel modeli çalışmadı: ${e?.message || e}. “Uygula” cihazda modelsiz doldurur.`; }
    S.busy = false; paintState();
  }

  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn) => { if (done) return; done = true; signal?.removeEventListener?.('abort', onAbort); try { if (d.open) d.close(); } catch {} d.remove(); bmp.close?.(); fn(); };
    const onAbort = () => finish(() => reject(Object.assign(new Error('İptal edildi; fotoğraf değiştirilmedi.'), { cancelled: true })));
    signal?.addEventListener?.('abort', onAbort, { once: true });
    d.addEventListener('close', () => finish(() => reject(Object.assign(new Error('Pencere kapatıldı; fotoğraf değiştirilmedi.'), { cancelled: true }))));
    applyB.onclick = applyLocal;
    if (modelB) modelB.onclick = applyModel;
    moreB.onclick = () => { S.result = false; S.mode = S.mode === 'expand' ? 'object' : S.mode; paintState(); };
    resetB.onclick = () => { setCanvas(original.data, original.width, original.height); S.result = false; S.note = ''; paintState(); };
    sendB.onclick = async () => {
      sendB.disabled = true;
      const blob = await toBlob(cv, outType);
      finish(() => resolve({ blob, note: S.note || 'Rötuş yapıldı', width: W, height: H, mode: S.mode }));
    };
    paintState();
    d.showModal();
    if (S.mode === 'text' && !txt.value) setTimeout(() => txt.focus({ preventScroll: true }), 300);
  });
}

window.defterRetouch = { open: openRetouch };
