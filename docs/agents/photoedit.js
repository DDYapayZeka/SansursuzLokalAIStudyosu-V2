/* Yerel fotoğraf düzenleyici: model gerektirmez, telefonda da çalışır, aynı girdi her zaman aynı sonucu verir.
   - Renk / ton işlemleri (parlaklık, kontrast, doygunluk, siyah beyaz, sepya, negatif, sıcak / soğuk, bulanık, keskin)
     saf fonksiyonlardır: RGBA dizisi üzerinde çalışır, Node'da test edilir.
   - Geometri (döndür, aynala, kırp, boyutlandır) tarayıcıda canvas ile yapılır.
   - Büyük fotoğraflar önce en uzun kenarı MAX_SIDE olacak şekilde küçültülür (telefonda bellek taşmasın). */

export const MAX_SIDE = 2048;
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Bir piksel işlemini RGBA dizisine uygular (yerinde). */
export function colorOp(px, o) {
  const n = px.length;
  if (o.op === 'gray') for (let i = 0; i < n; i += 4) { const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; px[i] = px[i + 1] = px[i + 2] = y; }
  else if (o.op === 'sepia') for (let i = 0; i < n; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2]; px[i] = clamp(0.393 * r + 0.769 * g + 0.189 * b); px[i + 1] = clamp(0.349 * r + 0.686 * g + 0.168 * b); px[i + 2] = clamp(0.272 * r + 0.534 * g + 0.131 * b); }
  else if (o.op === 'invert') for (let i = 0; i < n; i += 4) { px[i] = 255 - px[i]; px[i + 1] = 255 - px[i + 1]; px[i + 2] = 255 - px[i + 2]; }
  else if (o.op === 'brightness') { const d = Math.max(-1, Math.min(1, o.v)) * 255; for (let i = 0; i < n; i += 4) { px[i] = clamp(px[i] + d); px[i + 1] = clamp(px[i + 1] + d); px[i + 2] = clamp(px[i + 2] + d); } }
  else if (o.op === 'contrast') { const c = Math.max(-0.95, Math.min(1, o.v)); const f = (1 + c) / (1 - c * 0.5); for (let i = 0; i < n; i += 4) { px[i] = clamp((px[i] - 128) * f + 128); px[i + 1] = clamp((px[i + 1] - 128) * f + 128); px[i + 2] = clamp((px[i + 2] - 128) * f + 128); } }
  else if (o.op === 'saturate') { const s = 1 + Math.max(-1, Math.min(1.5, o.v)); for (let i = 0; i < n; i += 4) { const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; px[i] = clamp(y + (px[i] - y) * s); px[i + 1] = clamp(y + (px[i + 1] - y) * s); px[i + 2] = clamp(y + (px[i + 2] - y) * s); } }
  else if (o.op === 'warm') for (let i = 0; i < n; i += 4) { px[i] = clamp(px[i] * 1.08 + 6); px[i + 2] = clamp(px[i + 2] * 0.9); }
  else if (o.op === 'cool') for (let i = 0; i < n; i += 4) { px[i] = clamp(px[i] * 0.9); px[i + 2] = clamp(px[i + 2] * 1.08 + 6); }
  return px;
}

/** Kutu bulanıklığı (yatay + dikey, 3 geçiş ≈ Gauss). Yeni dizi döner. */
export function blur(px, w, h, r = 2) {
  r = Math.max(1, Math.min(20, Math.round(r)));
  let src = Uint8ClampedArray.from(px), dst = new Uint8ClampedArray(px.length);
  const pass = (horiz) => {
    const len = horiz ? w : h, lines = horiz ? h : w, win = r * 2 + 1;
    for (let l = 0; l < lines; l++) {
      const at = (k) => (horiz ? (l * w + k) : (k * w + l)) * 4;
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += src[at(Math.min(len - 1, Math.max(0, k))) + c];
        for (let k = 0; k < len; k++) {
          dst[at(k) + c] = sum / win;
          sum += src[at(Math.min(len - 1, k + r + 1)) + c] - src[at(Math.max(0, k - r)) + c];
        }
      }
    }
    [src, dst] = [dst, src];
  };
  for (let i = 0; i < 3; i++) { pass(true); pass(false); }
  return src;
}
/** Keskinleştirme: bulanık kopyadan farkla (unsharp mask). Yeni dizi döner. */
export function sharpen(px, w, h, amount = 0.8) {
  const b = blur(px, w, h, 1); const out = new Uint8ClampedArray(px.length);
  for (let i = 0; i < px.length; i += 4) { for (let c = 0; c < 3; c++) out[i + c] = clamp(px[i + c] + (px[i + c] - b[i + c]) * amount); out[i + 3] = px[i + 3]; }
  return out;
}

/** Piksel işlemlerinin hepsini sırayla uygular: { data, w, h } → yeni data */
export function applyPixels(data, w, h, ops) {
  let px = Uint8ClampedArray.from(data);
  for (const o of ops) {
    if (o.op === 'blur') px = blur(px, w, h, o.r || 3);
    else if (o.op === 'sharpen') px = sharpen(px, w, h);
    else colorOp(px, o);
  }
  return px;
}

/** Oranlı ortadan kırpma kutusu: ratio "16:9" → { x, y, w, h } */
export function cropBox(w, h, ratio) {
  const [a, b] = String(ratio || '1:1').split(':').map(Number); if (!(a > 0 && b > 0)) return { x: 0, y: 0, w, h };
  const want = a / b;
  if (w / h > want) { const nw = Math.round(h * want); return { x: Math.round((w - nw) / 2), y: 0, w: nw, h }; }
  const nh = Math.round(w / want); return { x: 0, y: Math.round((h - nh) / 2), w, h: nh };
}

export const GEOM_OPS = new Set(['rotate', 'flip', 'crop', 'resize']);
/** İşlemlerin Türkçe kısa açıklaması (sohbet balonunda) */
export function describe(ops) {
  const T = { gray: 'siyah beyaz', sepia: 'sepya', invert: 'negatif', warm: 'sıcak ton', cool: 'soğuk ton', blur: 'bulanık', sharpen: 'keskin' };
  return ops.map((o) => T[o.op]
    || (o.op === 'brightness' ? (o.v > 0 ? 'daha parlak' : 'daha koyu')
    : o.op === 'contrast' ? (o.v > 0 ? 'kontrast arttı' : 'kontrast azaldı')
    : o.op === 'saturate' ? (o.v > 0 ? 'renkler canlı' : 'renkler soluk')
    : o.op === 'rotate' ? `${o.deg}° döndürüldü`
    : o.op === 'flip' ? (o.axis === 'v' ? 'dikey çevrildi' : 'aynalandı')
    : o.op === 'crop' ? `${o.ratio} kırpıldı`
    : o.op === 'resize' ? (o.width ? `${o.width} px genişlik` : `%${Math.round(o.scale * 100)} boyut`) : o.op)).join(' · ');
}

/** Tarayıcıda: görsel dosyasına işlemleri uygular → { blob, width, height } */
export async function editImage(file, ops, { mime, maxSide = MAX_SIDE } = {}) {
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') throw new Error('Fotoğraf düzenleme tarayıcı gerektirir.');
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('Bu görsel açılamadı (biçim tarayıcıda desteklenmiyor olabilir; HEIC ise önce JPG’ye çevir).'); }
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  /* 1) çok büyükse küçült */
  let s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  let cv = mk(bmp.width * s, bmp.height * s); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close?.();
  /* 2) geometri (yazılan sırayla) */
  for (const o of ops.filter((x) => GEOM_OPS.has(x.op))) {
    const W = cv.width, H = cv.height; let n;
    if (o.op === 'rotate') { const q = ((o.deg % 360) + 360) % 360; n = q % 180 ? mk(H, W) : mk(W, H); const x = n.getContext('2d'); x.translate(n.width / 2, n.height / 2); x.rotate((q * Math.PI) / 180); x.drawImage(cv, -W / 2, -H / 2); }
    else if (o.op === 'flip') { n = mk(W, H); const x = n.getContext('2d'); if (o.axis === 'v') { x.translate(0, H); x.scale(1, -1); } else { x.translate(W, 0); x.scale(-1, 1); } x.drawImage(cv, 0, 0); }
    else if (o.op === 'crop') { const b = cropBox(W, H, o.ratio); n = mk(b.w, b.h); n.getContext('2d').drawImage(cv, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h); }
    else if (o.op === 'resize') { const k = o.width ? Math.min(4096, o.width) / W : o.scale; n = mk(W * k, H * k); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, n.width, n.height); }
    cv = n;
  }
  /* 3) renk / ton / bulanık / keskin */
  const px = ops.filter((x) => !GEOM_OPS.has(x.op));
  if (px.length) {
    const x = cv.getContext('2d'); const id = x.getImageData(0, 0, cv.width, cv.height);
    id.data.set(applyPixels(id.data, cv.width, cv.height, px)); x.putImageData(id, 0, 0);
  }
  const type = ['image/png', 'image/jpeg', 'image/webp'].includes(mime) ? mime : (/jpe?g/i.test(file.type || file.name || '') ? 'image/jpeg' : 'image/png');
  const blob = await new Promise((r) => cv.toBlob(r, type, 0.92));
  if (!blob) throw new Error('Düzenlenen görsel kaydedilemedi.');
  return { blob, width: cv.width, height: cv.height };
}
