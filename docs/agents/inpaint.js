/* İçerikle doldurma: fotoğrafta işaretlenen yeri (nesne, yazı, genişletilen kenar) fotoğrafın kendi dokularıyla doldurur.
   Modelsiz, cihazda çalışır; yeni nesne "üretmez", var olan dokuları taşır.
   Yöntem: çok ölçekli PatchMatch (Barnes ve ark. 2009) + yama oylaması (Wexler, Shechtman, Irani 2007).
   Saf fonksiyonlar: DOM yok, Node'da test edilir, Web Worker'da çalışır. */

/* tekrarlanabilir rastgele sayı (testler aynı sonucu versin) */
function rng(seed = 1) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/** Maskeyi r piksel kare komşulukla büyütür (fırça kenarı ve yazı hâlesi de dolsun) */
export function dilate(mask, w, h, r) {
  if (r <= 0) return mask.slice();
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let c = 0; const o = y * w;
    for (let x = -r; x < w; x++) { const a = x + r; if (a < w && mask[o + a]) c++; const b = x - r - 1; if (b >= 0 && mask[o + b]) c--; if (x >= 0) tmp[o + x] = c > 0 ? 1 : 0; } }
  for (let x = 0; x < w; x++) { let c = 0;
    for (let y = -r; y < h; y++) { const a = y + r; if (a < h && tmp[a * w + x]) c++; const b = y - r - 1; if (b >= 0 && tmp[b * w + x]) c--; if (y >= 0) out[y * w + x] = c > 0 ? 1 : 0; } }
  return out;
}

/** Maskenin sınır kutusu { x0, y0, x1, y1 } (x1, y1 hariç) ya da null */
export function bbox(mask, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/* RGBA → 3 kanallı Float32 */
function toF(rgba, n) { const f = new Float32Array(n * 3); for (let i = 0; i < n; i++) { f[i * 3] = rgba[i * 4]; f[i * 3 + 1] = rgba[i * 4 + 1]; f[i * 3 + 2] = rgba[i * 4 + 2]; } return f; }

/* bilinear yeniden örnekleme (3 kanal) */
function resampleF(src, w, h, W, H) {
  const out = new Float32Array(W * H * 3), sx = w / W, sy = h / H;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * sy - 0.5)), y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * sx - 0.5)), x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      for (let c = 0; c < 3; c++) {
        const a = src[(y0 * w + x0) * 3 + c], b = src[(y0 * w + x1) * 3 + c], d = src[(y1 * w + x0) * 3 + c], e = src[(y1 * w + x1) * 3 + c];
        out[(y * W + x) * 3 + c] = (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty;
      }
    }
  }
  return out;
}
/* maske küçültülürken kapsadığı alanda tek delik pikseli varsa delik sayılır (güvenli taraf) */
function resampleMask(mask, w, h, W, H) {
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const ya = Math.floor(y * h / H), yb = Math.max(ya + 1, Math.ceil((y + 1) * h / H));
    for (let x = 0; x < W; x++) { const xa = Math.floor(x * w / W), xb = Math.max(xa + 1, Math.ceil((x + 1) * w / W));
      let v = 0; for (let yy = ya; yy < yb && !v; yy++) for (let xx = xa; xx < xb; xx++) if (mask[yy * w + xx]) { v = 1; break; }
      out[y * W + x] = v; } }
  return out;
}

/* yarıya küçült: bilinen çocukların ortalaması; dörtte biri bile delikse delik */
function down(img, hole, w, h) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Float32Array(W * H * 3), m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let n = 0, r = 0, g = 0, b = 0, any = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const xx = Math.min(w - 1, 2 * x + dx), yy = Math.min(h - 1, 2 * y + dy), i = yy * w + xx;
      if (hole[i]) { any = 1; continue; }
      r += img[i * 3]; g += img[i * 3 + 1]; b += img[i * 3 + 2]; n++;
    }
    const j = y * W + x; m[j] = any;
    if (n) { o[j * 3] = r / n; o[j * 3 + 1] = g / n; o[j * 3 + 2] = b / n; }
  }
  return { img: o, hole: m, w: W, h: H };
}

/* soğan kabuğu gibi dıştan içe: her delik pikseli dolu komşularının ortalaması (en kaba düzeyin başlangıcı) */
function diffuse(img, hole, w, h) {
  const filled = new Uint8Array(w * h); let left = 0;
  for (let i = 0; i < w * h; i++) { if (!hole[i]) filled[i] = 1; else left++; }
  if (left === w * h) { img.fill(128); return; }
  let front = [];
  for (let i = 0; i < w * h; i++) if (!filled[i]) front.push(i);
  while (left > 0) {
    const ready = [];
    for (const i of front) {
      const x = i % w, y = (i / w) | 0; let n = 0, r = 0, g = 0, b = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx; if (!filled[j]) continue; r += img[j * 3]; g += img[j * 3 + 1]; b += img[j * 3 + 2]; n++;
      }
      if (n) ready.push(i, r / n, g / n, b / n);
    }
    if (!ready.length) break;
    for (let k = 0; k < ready.length; k += 4) { const i = ready[k]; img[i * 3] = ready[k + 1]; img[i * 3 + 1] = ready[k + 2]; img[i * 3 + 2] = ready[k + 3]; filled[i] = 1; left--; }
    front = front.filter((i) => !filled[i]);
  }
}

/* Yönlü ara değerleme: her delik pikseli satırındaki sol/sağ ve sütunundaki üst/alt ilk bilinen piksellerden doğrusal kestirilir.
   İki ucu birbirine benzeyen yön ağır basar (ufuk çizgisi yatay sürer, direk dikey sürer); kısa açıklık daha güvenilir. */
function directional(img, hole, w, h) {
  const n = w * h, L = new Int32Array(n), R = new Int32Array(n), U = new Int32Array(n), D = new Int32Array(n);
  for (let y = 0; y < h; y++) { let k = -1; for (let x = 0; x < w; x++) { const i = y * w + x; if (!hole[i]) k = x; L[i] = k; } k = -1; for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!hole[i]) k = x; R[i] = k; } }
  for (let x = 0; x < w; x++) { let k = -1; for (let y = 0; y < h; y++) { const i = y * w + x; if (!hole[i]) k = y; U[i] = k; } k = -1; for (let y = h - 1; y >= 0; y--) { const i = y * w + x; if (!hole[i]) k = y; D[i] = k; } }
  const S2 = 2 * 45 * 45, out = new Float32Array(n * 3), ok = new Uint8Array(n);
  const px = (j, c) => img[j * 3 + c];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!hole[i]) continue;
    let wh = 0, wv = 0; const eh = [0, 0, 0], ev = [0, 0, 0];
    const l = L[i], r = R[i], u = U[i], d = D[i];
    if (l >= 0 || r >= 0) {
      const a = l >= 0 ? y * w + l : y * w + r, b = r >= 0 ? y * w + r : y * w + l, t = l >= 0 && r >= 0 ? (x - l) / (r - l) : 0;
      let dd = 0; for (let c = 0; c < 3; c++) { eh[c] = px(a, c) * (1 - t) + px(b, c) * t; const q = px(a, c) - px(b, c); dd += q * q; }
      const span = l >= 0 && r >= 0 ? r - l : 4 * Math.abs((l >= 0 ? x - l : r - x)) + 8;
      wh = Math.exp(-dd / S2) / span;
    }
    if (u >= 0 || d >= 0) {
      const a = u >= 0 ? u * w + x : d * w + x, b = d >= 0 ? d * w + x : u * w + x, t = u >= 0 && d >= 0 ? (y - u) / (d - u) : 0;
      let dd = 0; for (let c = 0; c < 3; c++) { ev[c] = px(a, c) * (1 - t) + px(b, c) * t; const q = px(a, c) - px(b, c); dd += q * q; }
      const span = u >= 0 && d >= 0 ? d - u : 4 * Math.abs((u >= 0 ? y - u : d - y)) + 8;
      wv = Math.exp(-dd / S2) / span;
    }
    const ws = wh + wv; if (ws <= 0) continue;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = (eh[c] * wh + ev[c] * wv) / ws;
    ok[i] = 1;
  }
  for (let i = 0; i < n; i++) if (ok[i]) { img[i * 3] = out[i * 3]; img[i * 3 + 1] = out[i * 3 + 1]; img[i * 3 + 2] = out[i * 3 + 2]; }
}
/* delik içinde birkaç kez 3×3 ortalama: ara değerlemenin çizgilerini yumuşatır */
function smoothHole(img, hole, w, h, times = 2) {
  for (let t = 0; t < times; t++) { const src = img.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!hole[i]) continue; let n = 0; const a = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = (yy * w + xx) * 3; a[0] += src[j]; a[1] += src[j + 1]; a[2] += src[j + 2]; n++; }
      img[i * 3] = a[0] / n; img[i * 3 + 1] = a[1] / n; img[i * 3 + 2] = a[2] / n; } }
}
/** Deliğin hemen çevresindeki halkanın ortanca rengi ve renk saçılımı (düz zemin mi) */
export function ringStats(rgba, w, h, mask, r = 4) {
  const ring = dilate(mask, w, h, r); const ch = [[], [], []];
  for (let i = 0; i < w * h; i++) if (ring[i] && !mask[i]) { ch[0].push(rgba[i * 4]); ch[1].push(rgba[i * 4 + 1]); ch[2].push(rgba[i * 4 + 2]); }
  if (!ch[0].length) return { median: [128, 128, 128], spread: 255, n: 0 };
  const med = ch.map((a) => { const s = a.slice().sort((x, y) => x - y); return s[(s.length / 2) | 0]; });
  /* saçılım: ortancadan mutlak sapmaların ortancası (birkaç aykırı piksel yanıltmasın) */
  const dev = []; for (let k = 0; k < ch[0].length; k++) dev.push(Math.abs(ch[0][k] - med[0]) + Math.abs(ch[1][k] - med[1]) + Math.abs(ch[2][k] - med[2]));
  dev.sort((a, b) => a - b);
  return { median: med, spread: dev[(dev.length * 0.8) | 0] / 3, n: ch[0].length };
}

/* Tek ölçekte PatchMatch + oylama. nnf: hedef yama merkezi → kaynak yama merkezi (piksel sırası) */
function emLevel(img, hole, w, h, r, iters, rand, nnfInit, { sharp = false } = {}) {
  const n = w * h, P = 2 * r + 1;
  /* kaynak: yaması tamamen görüntüde ve tamamen bilinen merkezler */
  const holeD = dilate(hole, w, h, r);
  const srcOK = new Uint8Array(n); const src = [];
  for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) { const i = y * w + x; if (!holeD[i]) { srcOK[i] = 1; src.push(i); } }
  if (!src.length) return null;
  /* hedef: yaması deliğe değen merkezler (= büyütülmüş delik) */
  const targets = []; for (let i = 0; i < n; i++) if (holeD[i]) targets.push(i);
  const nnf = new Int32Array(n).fill(-1), dist = new Float32Array(n).fill(Infinity);
  /* yama farkı (piksel başına ortalama kare fark); lim aşılınca erken çıkar (lim = en iyi ortalama × yama alanı) */
  const D = (p, q, lim) => {
    const px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0; let s = 0, c = 0;
    for (let dy = -r; dy <= r; dy++) { const yy = py + dy; if (yy < 0 || yy >= h) continue;
      for (let dx = -r; dx <= r; dx++) { const xx = px + dx; if (xx < 0 || xx >= w) continue;
        const a = (yy * w + xx) * 3, b = ((qy + dy) * w + (qx + dx)) * 3;
        const d0 = img[a] - img[b], d1 = img[a + 1] - img[b + 1], d2 = img[a + 2] - img[b + 2];
        s += d0 * d0 + d1 * d1 + d2 * d2; c++; }
      if (s > lim) return Infinity; }
    return c ? s / c : Infinity;
  };
  const tryQ = (p, q) => { if (q < 0 || q >= n || !srcOK[q]) return; const d = D(p, q, dist[p] * P * P); if (d < dist[p]) { dist[p] = d; nnf[p] = q; } };
  const votes = new Float32Array(n * 3), wsum = new Float32Array(n);
  /* eşlemeden deliği yeniden kur: her delik pikseli, onu kapsayan yamaların kaynaktaki karşılıklarının (ağırlıklı) ortalaması */
  const vote = (wf) => {
    votes.fill(0); wsum.fill(0);
    for (const p of targets) {
      const q = nnf[p]; if (q < 0) continue; const wt = wf(p), px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0;
      for (let dy = -r; dy <= r; dy++) { const yy = py + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -r; dx <= r; dx++) { const xx = px + dx; if (xx < 0 || xx >= w) continue; const t = yy * w + xx; if (!hole[t]) continue;
          const s = ((qy + dy) * w + (qx + dx)) * 3; votes[t * 3] += wt * img[s]; votes[t * 3 + 1] += wt * img[s + 1]; votes[t * 3 + 2] += wt * img[s + 2]; wsum[t] += wt; } }
    }
    for (let t = 0; t < n; t++) if (hole[t] && wsum[t] > 0) { img[t * 3] = votes[t * 3] / wsum[t]; img[t * 3 + 1] = votes[t * 3 + 1] / wsum[t]; img[t * 3 + 2] = votes[t * 3 + 2] / wsum[t]; }
  };
  let inherited = 0;
  for (const p of targets) { const q0 = nnfInit ? nnfInit(p) : -1; if (q0 >= 0 && srcOK[q0]) { nnf[p] = q0; inherited++; } }
  /* kaba düzeyden gelen eşleme önce bu çözünürlüğün kendi pikselleriyle deliği kurar: büyütülmüş bulanık görüntü değil, gerçek doku başlangıç olur */
  if (inherited) vote(() => 1);
  for (const p of targets) { if (nnf[p] >= 0) dist[p] = D(p, nnf[p], Infinity); else { tryQ(p, src[(rand() * src.length) | 0]); if (nnf[p] < 0) { nnf[p] = src[0]; dist[p] = D(p, src[0], Infinity); } } }
  const isT = holeD;
  for (let it = 0; it < iters; it++) {
    /* PatchMatch: iki yönlü yayılım + gittikçe daralan rastgele arama */
    for (let pass = 0; pass < 2; pass++) {
      const fwd = (it + pass) % 2 === 0;
      for (let k = 0; k < targets.length; k++) {
        const p = targets[fwd ? k : targets.length - 1 - k]; const x = p % w;
        const sx = fwd ? -1 : 1, sy = fwd ? -w : w;
        const nx = p + sx; if (x + sx >= 0 && x + sx < w && isT[nx] && nnf[nx] >= 0) { const q = nnf[nx] - sx; if (((q % w) + w) % w === (nnf[nx] % w) - sx) tryQ(p, q); }
        const ny = p + sy; if (ny >= 0 && ny < n && isT[ny] && nnf[ny] >= 0) tryQ(p, nnf[ny] - sy);
        const q0 = nnf[p], qx = q0 % w, qy = (q0 / w) | 0;
        for (let R = Math.max(w, h); R >= 1; R >>= 1) {
          const rx = Math.min(w - 1 - r, Math.max(r, qx + Math.round((rand() * 2 - 1) * R))), ry = Math.min(h - 1 - r, Math.max(r, qy + Math.round((rand() * 2 - 1) * R)));
          tryQ(p, ry * w + rx);
        }
      }
    }
    /* son düzeyin son turu: her delik pikseli en iyi eşinin merkezini aynen alır (ortalama dokuyu bulanıklaştırır; kopya keskin kalır) */
    if (sharp && it === iters - 1) {
      for (const t of targets) if (hole[t] && nnf[t] >= 0) { const s = nnf[t] * 3; img[t * 3] = img[s]; img[t * 3 + 1] = img[s + 1]; img[t * 3 + 2] = img[s + 2]; }
      break;
    }
    /* oylama: delikteki her piksel, onu kapsayan yamaların kaynaklarındaki karşılığının ağırlıklı ortalaması */
    let sig = 0; { const ds = []; for (let k = 0; k < targets.length; k += Math.max(1, (targets.length / 400) | 0)) ds.push(dist[targets[k]]); ds.sort((a, b) => a - b); sig = Math.max(1, ds[(ds.length * 0.75) | 0] || 1); }
    vote((p) => Math.exp(-dist[p] / (2 * sig)));
    /* yeni değerlerle uzaklıklar yeniden hesaplanır */
    for (const p of targets) dist[p] = D(p, nnf[p], Infinity);
  }
  return nnf;
}

/** Çok ölçekli doldurma (çalışma boyutunda). img: Float32 3 kanal (yerinde değişir), hole: Uint8. Dönen: en ince düzeyin eşleme alanı (nnf) */
export function completeF(img, hole, w, h, { patch = 7, seed = 1, sharp = true, onProgress } = {}) {
  const r = patch >> 1, rand = rng(seed);
  const levels = [{ img, hole, w, h }];
  for (;;) {
    const L = levels[levels.length - 1], bb = bbox(L.hole, L.w, L.h);
    if (!bb || Math.min(L.w, L.h) < 8 * (2 * r + 1) || Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) <= 2 * (2 * r + 1) || levels.length >= 7) break;
    levels.push(down(L.img, L.hole, L.w, L.h));
  }
  const top = levels[levels.length - 1];
  diffuse(top.img, top.hole, top.w, top.h); /* her yer dolsun (satırında/sütununda bilinen olmayanlar dahil) */
  directional(top.img, top.hole, top.w, top.h); /* sonra yönlü kestirim: ufuk, direk gibi çizgiler sürer */
  let prev = null;
  for (let li = levels.length - 1; li >= 0; li--) {
    const L = levels[li];
    if (prev) {
      /* bir üst (kaba) düzeyin sonucu delikteki başlangıç olur */
      const up = resampleF(prev.L.img, prev.L.w, prev.L.h, L.w, L.h);
      for (let i = 0; i < L.w * L.h; i++) if (L.hole[i]) { L.img[i * 3] = up[i * 3]; L.img[i * 3 + 1] = up[i * 3 + 1]; L.img[i * 3 + 2] = up[i * 3 + 2]; }
    }
    const pw = prev?.L.w, ph = prev?.L.h, pn = prev?.nnf;
    const init = pn ? (p) => { const x = p % L.w, y = (p / L.w) | 0, cx = Math.min(pw - 1, x >> 1), cy = Math.min(ph - 1, y >> 1), qc = pn[cy * pw + cx]; if (qc < 0) return -1; const qx = Math.min(L.w - 1, 2 * (qc % pw) + (x & 1)), qy = Math.min(L.h - 1, 2 * ((qc / pw) | 0) + (y & 1)); return qy * L.w + qx; } : null;
    const iters = li === levels.length - 1 ? 8 : li === 0 ? 3 : 5;
    const nnf = emLevel(L.img, L.hole, L.w, L.h, r, iters, rand, init, { sharp: sharp && li === 0 });
    if (!nnf && li === levels.length - 1) diffuse(L.img, L.hole, L.w, L.h);
    prev = { L, nnf: nnf || new Int32Array(L.w * L.h).fill(-1) };
    onProgress?.((levels.length - li) / levels.length);
  }
  return prev?.nnf || null;
}

/**
 * Fotoğraftaki maskeli yeri doldurur. rgba: Uint8ClampedArray (w*h*4), mask: Uint8Array (1 = doldur).
 * Büyük fotoğrafta yalnız maskenin çevresi (kenar payıyla) ve en fazla maxSide pikselde çalışılır, sonuç geri büyütülüp yalnız deliğe yapıştırılır.
 * Dönen: yeni Uint8ClampedArray (delik dışı aynen korunur).
 */
export function fillRegion(rgba, w, h, mask, { maxSide = 480, patch = 7, seed = 1, grow = 2, onProgress } = {}) {
  const out = new Uint8ClampedArray(rgba);
  const m = dilate(mask, w, h, grow);
  const bb = bbox(m, w, h); if (!bb) return out;
  const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0, pad = Math.max(32, Math.round(Math.max(bw, bh) * 1.2));
  const cx0 = Math.max(0, bb.x0 - pad), cy0 = Math.max(0, bb.y0 - pad), cx1 = Math.min(w, bb.x1 + pad), cy1 = Math.min(h, bb.y1 + pad);
  const cw = cx1 - cx0, ch = cy1 - cy0;
  const crop = new Float32Array(cw * ch * 3), cm = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const s = (cy0 + y) * w + cx0 + x, d = y * cw + x; crop[d * 3] = rgba[s * 4]; crop[d * 3 + 1] = rgba[s * 4 + 1]; crop[d * 3 + 2] = rgba[s * 4 + 2]; cm[d] = m[s]; }
  /* düz zemin (tabela, duvar, gök): doku aramadan çevre renkleriyle ara değerleme, tam çözünürlükte */
  const flat = ringStats(rgba, w, h, m, 4).spread < 9;
  const k = flat ? 1 : Math.min(1, maxSide / Math.max(cw, ch)), W = Math.max(8, Math.round(cw * k)), H = Math.max(8, Math.round(ch * k));
  const work = k < 1 ? resampleF(crop, cw, ch, W, H) : crop, wm = k < 1 ? resampleMask(cm, cw, ch, W, H) : cm;
  let res;
  if (flat) { diffuse(work, wm, W, H); directional(work, wm, W, H); smoothHole(work, wm, W, H, 3); onProgress?.(1); res = work; }
  else {
    const prog = k < 1 ? (p) => onProgress?.(p * 0.8) : onProgress;
    const nnf = completeF(work, wm, W, H, { patch, seed, sharp: k >= 1, onProgress: prog });
    res = k < 1 ? resampleF(work, W, H, cw, ch) : work;
    if (k < 1 && nnf) {
      /* küçültülmüş boyutta bulunan eşleme tam çözünürlüğe taşınır ve orada inceltilir: ince doku (çimen, kumaş) bulanıklaşmaz */
      for (let i = 0; i < cw * ch; i++) if (!cm[i]) { res[i * 3] = crop[i * 3]; res[i * 3 + 1] = crop[i * 3 + 1]; res[i * 3 + 2] = crop[i * 3 + 2]; }
      const init = (p) => {
        const x = p % cw, y = (p / cw) | 0, xw = Math.min(W - 1, Math.round(x * k)), yw = Math.min(H - 1, Math.round(y * k)), qc = nnf[yw * W + xw];
        if (qc < 0) return -1;
        const qx = Math.round((qc % W) / k) + (x - Math.round(xw / k)), qy = Math.round(((qc / W) | 0) / k) + (y - Math.round(yw / k));
        return qx < 0 || qy < 0 || qx >= cw || qy >= ch ? -1 : qy * cw + qx;
      };
      let holeN = 0; for (let i = 0; i < cw * ch; i++) holeN += cm[i];
      emLevel(res, cm, cw, ch, patch >> 1, holeN > 90000 ? 2 : 3, rng(seed + 7), init, { sharp: true });
      onProgress?.(1);
    }
  }
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const d = y * cw + x; if (!cm[d]) continue; const s = ((cy0 + y) * w + cx0 + x) * 4;
    out[s] = res[d * 3]; out[s + 1] = res[d * 3 + 1]; out[s + 2] = res[d * 3 + 2]; out[s + 3] = 255;
  }
  /* dikiş: deliğin hemen dışındaki tek piksellik halka yarı yarıya karışır */
  const ring = dilate(m, w, h, 1);
  for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) {
    const i = y * w + x; if (!ring[i] || m[i]) continue; const d = (y - cy0) * cw + (x - cx0);
    out[i * 4] = (rgba[i * 4] + res[d * 3]) / 2; out[i * 4 + 1] = (rgba[i * 4 + 1] + res[d * 3 + 1]) / 2; out[i * 4 + 2] = (rgba[i * 4 + 2] + res[d * 3 + 2]) / 2;
  }
  return out;
}

/** Genişletme ölçüsü: { ratio: '16:9' } ya da { pct: 25, sides: ['left','right'] } → yeni tuval { W, H, ox, oy } (yalnız büyür) */
export function expandBox(w, h, { ratio, pct, sides } = {}) {
  if (ratio) {
    const [a, b] = String(ratio).split(/[:/x]/).map(Number); const target = a > 0 && b > 0 ? a / b : w / h;
    let W = w, H = h; if (w / h < target) W = Math.round(h * target); else H = Math.round(w / target);
    if (W === w && H === h) { W = Math.round(w * 1.25); H = Math.round(h * 1.25); }
    return { W, H, ox: Math.round((W - w) / 2), oy: Math.round((H - h) / 2) };
  }
  const p = Math.min(100, Math.max(5, Number(pct) || 25)) / 100;
  const S = new Set(sides?.length ? sides : ['left', 'right', 'top', 'bottom']);
  const l = S.has('left') ? Math.round(w * p) : 0, rr = S.has('right') ? Math.round(w * p) : 0, t = S.has('top') ? Math.round(h * p) : 0, bo = S.has('bottom') ? Math.round(h * p) : 0;
  return { W: w + l + rr, H: h + t + bo, ox: l, oy: t };
}

/** Fotoğrafı yeni tuvale koyar, dışarıda kalan yeri içerikle doldurur. Dönen { rgba, W, H, box } */
export function outpaint(rgba, w, h, spec, opts = {}) {
  const box = expandBox(w, h, spec), { W, H, ox, oy } = box;
  const big = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H).fill(1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, d = ((oy + y) * W + ox + x) * 4; big[d] = rgba[s]; big[d + 1] = rgba[s + 1]; big[d + 2] = rgba[s + 2]; big[d + 3] = 255; mask[(oy + y) * W + ox + x] = 0; }
  return { rgba: fillRegion(big, W, H, mask, { grow: 0, ...opts }), W, H, box };
}

/** Yazı değiştirme için renkler: arka plan (doldurulmuş yerin ortancası) ve yazı rengi (eski yazının arka plandan en uzak pikselleri) */
export function textColors(orig, filled, w, h, mask) {
  const bg = [[], [], []], fgc = [];
  for (let i = 0; i < w * h; i++) if (mask[i]) { bg[0].push(filled[i * 4]); bg[1].push(filled[i * 4 + 1]); bg[2].push(filled[i * 4 + 2]); }
  const med = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[(s.length / 2) | 0]; };
  /* zemin: işaretin hemen çevresi (yazının üstünde durduğu yüzey); çevre yoksa doldurulan yerin ortancası */
  const ring = ringStats(orig, w, h, mask, 3);
  const B = ring.n ? ring.median : bg.map(med);
  for (let i = 0; i < w * h; i++) if (mask[i]) { const d = Math.hypot(orig[i * 4] - B[0], orig[i * 4 + 1] - B[1], orig[i * 4 + 2] - B[2]); if (d > 60) fgc.push(i); }
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  let F;
  if (fgc.length >= Math.max(4, bg[0].length * 0.02)) F = [0, 1, 2].map((c) => med(fgc.map((i) => orig[i * 4 + c])));
  else F = lum(B) > 140 ? [20, 20, 20] : [250, 250, 250];
  return { bg: B, fg: F };
}
