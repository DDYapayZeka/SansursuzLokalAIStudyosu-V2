/* Kısa bildirim (snackbar): başarı, hata ya da bilgi; isteğe bağlı eylem düğmesi (ör. "Geri al", "Künyeyi getir").
   Açık bir modal pencere varken pencerenin içine eklenir; böylece hem görünür hem tıklanabilir kalır (pencerenin dışı etkisizdir).
   Ekran okuyucu: hata role="alert", diğerleri role="status" ile duyurulur. */
let host = null;
const MAX = 3;

function place() {
  if (!host) { host = document.createElement('div'); host.className = 'snackHost'; }
  const modal = [...document.querySelectorAll('dialog[open]')].filter((d) => { try { return d.matches(':modal'); } catch { return false; } }).pop();
  const parent = modal || document.body;
  if (host.parentNode !== parent) parent.append(host);
  return host;
}

/** Bildirim gösterir. kind: 'ok' | 'err' | 'info'. action: { label, run }. Dönen nesnenin close() ile kapatılır. */
export function notify(text, { kind = 'info', action = null, timeout } = {}) {
  const h = place();
  const box = document.createElement('div');
  box.className = `snack ${kind}`;
  box.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  const msg = document.createElement('span'); msg.className = 'snackT';
  box.append(msg);
  let timer = 0, left = timeout ?? (kind === 'err' ? 9000 : action ? 8000 : 4500), started = 0;
  const close = () => { clearTimeout(timer); box.classList.add('out'); setTimeout(() => box.remove(), 180); };
  if (action?.label) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'snackA'; b.textContent = action.label;
    b.onclick = () => { close(); try { action.run?.(); } catch (e) { notify(String(e?.message || e), { kind: 'err' }); } };
    box.append(b);
  }
  const x = document.createElement('button'); x.type = 'button'; x.className = 'snackX'; x.setAttribute('aria-label', 'Bildirimi kapat'); x.textContent = '×'; x.onclick = close;
  box.append(x);
  const run = () => { started = Date.now(); timer = setTimeout(close, left); };
  const pause = () => { clearTimeout(timer); left = Math.max(1500, left - (Date.now() - started)); };
  box.addEventListener('pointerenter', pause); box.addEventListener('pointerleave', run);
  box.addEventListener('focusin', pause); box.addEventListener('focusout', run);
  while (h.children.length >= MAX) h.firstElementChild.remove();
  h.append(box);
  /* boş eklenip sonra doldurulan canlı bölge, ekran okuyucularda daha güvenilir duyurulur */
  requestAnimationFrame(() => { msg.textContent = String(text); });
  run();
  return { close };
}
