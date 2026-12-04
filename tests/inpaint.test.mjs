import test from 'node:test';
import assert from 'node:assert/strict';
import { fillRegion, outpaint, expandBox, textColors, dilate, bbox } from '../docs/agents/inpaint.js';

/* Yardımcılar: sentetik fotoğraf + maske */
const make = (w, h, f) => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = 255; } return a; };
const rect = (w, h, x0, y0, x1, y1) => { const m = new Uint8Array(w * h); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * w + x] = 1; return m; };
const err = (a, truth, w, h, m) => { let s = 0, n = 0; for (let i = 0; i < w * h; i++) if (m[i]) { for (let c = 0; c < 3; c++) s += Math.abs(a[i * 4 + c] - truth[i * 4 + c]); n += 3; } return s / n; };

test('dilate ve bbox', () => {
  const m = rect(10, 10, 4, 4, 5, 5);
  assert.deepEqual(bbox(m, 10, 10), { x0: 4, y0: 4, x1: 5, y1: 5 });
  assert.deepEqual(bbox(dilate(m, 10, 10, 2), 10, 10), { x0: 2, y0: 2, x1: 7, y1: 7 });
  assert.equal(bbox(new Uint8Array(100), 10, 10), null);
});

test('düz zeminde nesne kaldırma: delik zeminin rengiyle dolar, delik dışı hiç değişmez', () => {
  const w = 120, h = 90, bg = (x, y) => [70 + (x % 3), 140, 200 - (y % 2)];
  const truth = make(w, h, bg);
  const img = make(w, h, (x, y) => (x >= 50 && x < 70 && y >= 30 && y < 55 ? [10, 10, 10] : bg(x, y)));
  const m = rect(w, h, 50, 30, 70, 55);
  const out = fillRegion(img, w, h, m, { grow: 1 });
  assert.ok(err(out, truth, w, h, m) < 4, 'delik zemine benzemeli');
  const far = rect(w, h, 0, 0, w, h); for (let y = 27; y < 58; y++) for (let x = 47; x < 73; x++) far[y * w + x] = 0;
  for (let i = 0; i < w * h; i++) if (far[i]) for (let c = 0; c < 4; c++) assert.equal(out[i * 4 + c], img[i * 4 + c]);
});

test('çizgili dokuda doldurma dokuyu sürdürür (bulanık gri leke değil)', () => {
  const w = 160, h = 120, stripe = (x) => (x % 12 < 6 ? [230, 60, 40] : [30, 40, 220]);
  const truth = make(w, h, (x) => stripe(x));
  const img = make(w, h, (x, y) => (x >= 60 && x < 90 && y >= 40 && y < 75 ? [128, 128, 128] : stripe(x)));
  const m = rect(w, h, 60, 40, 90, 75);
  const out = fillRegion(img, w, h, m, { grow: 0 });
  const e = err(out, truth, w, h, m);
  /* düz ortalama ile doldurmanın hatası ≈ 87; doku sürdürülürse çok daha düşük */
  assert.ok(e < 35, `doku hatası ${e.toFixed(1)}`);
  /* deliğin ortasındaki piksellerin çoğu iki renkten birine yakın (karışık mor değil) */
  let pure = 0, n = 0; for (let y = 50; y < 65; y++) for (let x = 66; x < 84; x++) { const i = (y * w + x) * 4; n++; if (Math.abs(out[i] - 230) < 50 || Math.abs(out[i] - 30) < 50) pure++; }
  assert.ok(pure / n > 0.8, `saf renk oranı ${(pure / n).toFixed(2)}`);
});

test('genişletme ölçüsü: oran ve kenar yüzdesi', () => {
  assert.deepEqual(expandBox(400, 400, { ratio: '16:9' }), { W: 711, H: 400, ox: 156, oy: 0 });
  assert.deepEqual(expandBox(1600, 900, { ratio: '9:16' }), { W: 1600, H: 2844, ox: 0, oy: 972 });
  assert.deepEqual(expandBox(200, 100, { pct: 50, sides: ['right'] }), { W: 300, H: 100, ox: 0, oy: 0 });
  assert.deepEqual(expandBox(200, 100, {}), { W: 300, H: 150, ox: 50, oy: 25 });
  /* zaten o oranda: yine de büyür */
  assert.deepEqual(expandBox(160, 90, { ratio: '16:9' }), { W: 200, H: 113, ox: 20, oy: 12 });
});

test('genişletme: eski fotoğraf aynen ortada, yeni kenarlar dokuyla dolu ve opak', () => {
  const w = 80, h = 60, f = (x, y) => [100 + (x % 5) * 10, 160, 90 + (y % 4) * 10];
  const img = make(w, h, f);
  const r = outpaint(img, w, h, { pct: 25 });
  assert.equal(r.W, 120); assert.equal(r.H, 90);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, d = ((r.box.oy + y) * r.W + r.box.ox + x) * 4; assert.equal(r.rgba[d], img[s]); assert.equal(r.rgba[d + 2], img[s + 2]); }
  let alpha = 0, g = 0, n = 0; for (let i = 0; i < r.W * r.H; i++) { if (r.rgba[i * 4 + 3] === 255) alpha++; g += r.rgba[i * 4 + 1]; n++; }
  assert.equal(alpha, n, 'her piksel opak');
  assert.ok(Math.abs(g / n - 160) < 6, 'yeni alanın rengi fotoğrafınkine benzer');
});

test('yazı rengi: açık zeminde koyu yazı', () => {
  const w = 60, h = 30, m = rect(w, h, 10, 8, 50, 22);
  const orig = make(w, h, (x, y) => (m[y * w + x] && x % 4 < 2 ? [15, 20, 25] : [245, 240, 235]));
  const filled = make(w, h, () => [244, 241, 236]);
  const c = textColors(orig, filled, w, h, m);
  assert.ok(c.bg[0] > 230 && c.fg[0] < 40, JSON.stringify(c));
  /* yazı seçilmemişse (fark yok) zeminin tersine kontrast renk */
  const c2 = textColors(filled, filled, w, h, m); assert.ok(c2.fg[0] < 40);
});

test('hız: 480 px çalışma boyutunda büyük delik makul sürede dolar', () => {
  const w = 640, h = 480, img = make(w, h, (x, y) => [(x * 7 + y * 3) % 255, (x ^ y) & 255, (x * y) % 251]);
  const m = rect(w, h, 250, 180, 390, 300);
  const t0 = Date.now(); fillRegion(img, w, h, m); const ms = Date.now() - t0;
  assert.ok(ms < 15000, `${ms} ms`);
  console.log(`  640×480, 140×120 delik: ${ms} ms`);
});

test('ufuk çizgisini kesen delik: gökyüzü yukarıda, çimen aşağıda kalır (çimene gök rengi taşmaz)', () => {
  const w = 240, h = 180, hz = 100;
  const scene = (x, y) => (y < hz ? [90 + y * 0.6, 140 + y * 0.5, 215 + y * 0.2] : [55 + ((x * 7 + y * 13) % 23), 120 + ((x * 11 + y * 5) % 37), 35 + ((x * 3 + y * 17) % 11)]);
  const img = make(w, h, (x, y) => ((x - 120) ** 2 + (y - 112) ** 2 < 30 ** 2 ? [210, 40, 40] : scene(x, y)));
  const m = rect(w, h, 82, 88, 158, 150); /* ufku (y=100) kesiyor */
  const out = fillRegion(img, w, h, m);
  let skyBad = 0, grassBad = 0, ns = 0, ng = 0;
  for (let y = 88; y < 150; y++) for (let x = 82; x < 158; x++) {
    const i = (y * w + x) * 4, blueish = out[i + 2] > out[i + 1];
    if (y < hz - 2) { ns++; if (!blueish) skyBad++; } else if (y > hz + 2) { ng++; if (blueish) grassBad++; }
  }
  assert.ok(grassBad / ng < 0.03, `çimene taşan gök: %${((grassBad / ng) * 100).toFixed(1)}`);
  assert.ok(skyBad / ns < 0.05, `göğe taşan çimen: %${((skyBad / ns) * 100).toFixed(1)}`);
});

test('düz tabeladaki yazı: zemin tabelanın renginde dolar, yazı rengi koyu çıkar', () => {
  const w = 300, h = 200;
  const sky = (x, y) => [90 + y * 0.3, 150, 220];
  const onSign = (x, y) => x >= 40 && x < 260 && y >= 40 && y < 150;
  const letters = (x, y) => x >= 60 && x < 240 && y >= 70 && y < 120 && (x % 20 < 7 || y % 25 < 6);
  const img = make(w, h, (x, y) => (letters(x, y) ? [15, 15, 15] : onSign(x, y) ? [244, 240, 232] : sky(x, y)));
  const m = rect(w, h, 50, 58, 250, 132); /* yazı kutusu: tabelanın içinde, kenara yakın */
  const out = fillRegion(img, w, h, m);
  let off = 0, n = 0; for (let y = 58; y < 132; y++) for (let x = 50; x < 250; x++) { const i = (y * w + x) * 4; n++; if (Math.abs(out[i] - 244) + Math.abs(out[i + 1] - 240) + Math.abs(out[i + 2] - 232) > 30) off++; }
  assert.ok(off / n < 0.03, `tabela renginden sapan: %${((off / n) * 100).toFixed(1)}`);
  const c = textColors(img, out, w, h, m);
  assert.ok(c.fg[0] < 60 && c.bg[0] > 220, JSON.stringify(c));
});

test('ince gürültülü doku (çimen) büyük fotoğrafta da bulanıklaşmaz', () => {
  /* çalışma boyutu küçültülse bile sonuç tam çözünürlükte inceltilir: delik içi komşu farkı delik dışına yakın kalmalı */
  const w = 900, h = 640, grass = (x, y) => { const v = 90 + (Math.sin((x & ~1) * 0.9 + y * 1.7) + Math.sin((x & ~1) * 0.13 * y)) * 18; return [40 + v * 0.2, v + 40, 30]; };
  const img = make(w, h, (x, y) => ((x - 450) ** 2 + (y - 330) ** 2 < 85 ** 2 ? [212, 42, 42] : grass(x, y)));
  const m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - 450) ** 2 + (y - 330) ** 2 < 95 ** 2) m[y * w + x] = 1;
  const out = fillRegion(img, w, h, m, {});
  const g = (x, y) => out[(y * w + x) * 4 + 1];
  let a = 0, na = 0, o = 0, no = 0, red = 0;
  for (let y = 290; y < 370; y++) { for (let x = 410; x < 490; x++) { a += Math.abs(g(x + 1, y) - g(x, y)); na++; if (out[(y * w + x) * 4] > 150) red++; } for (let x = 60; x < 140; x++) { o += Math.abs(g(x + 1, y) - g(x, y)); no++; } }
  const ratio = (a / na) / (o / no);
  assert.equal(red, 0, 'kırmızı nesneden iz kalmamalı');
  assert.ok(ratio > 0.6, `doku oranı ${ratio.toFixed(2)} (1 = dışarıyla aynı keskinlik)`);
});
