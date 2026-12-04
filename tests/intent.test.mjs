import test from 'node:test';
import assert from 'node:assert/strict';

import { imageRequest, videoRequest, editRequest, intentPoints } from '../docs/agents/intent.js';
import { applyPixels, colorOp, cropBox, blur, describe } from '../docs/agents/photoedit.js';
import { createAudit } from '../docs/agents/audit.js';
import { createAgents } from '../docs/agents/core.js';
import { createHarnesses } from '../docs/agents/harness.js';
import { createMemoryStore } from '../docs/agents/store.js';
import { registerCoreTools, createTools } from '../docs/agents/tools.js';

const agentsFor = () => {
  const b = { engine: { kind: 'none' }, complete: async () => '', current: () => ({ id: 'nb' }), enabledSources: () => [], putOutput: async () => {}, addOutput: async (o) => o, chatTask: async () => {}, toast: () => {} };
  const store = createMemoryStore();
  const agents = createAgents({ store, audit: createAudit(store), harnesses: createHarnesses({ bridge: b, fetchImpl: null }), tools: registerCoreTools(createTools()), bridge: b });
  agents.registerBuiltins();
  return agents;
};
const img = { name: 'kedi.jpg', type: 'image/jpeg' };

test('görsel isteği: kibar biçimler ve "lazım" da yakalanır, konu çıkarılır', () => {
  const cases = {
    'kedi resmi çiz': 'kedi',
    'bana bir kedi resmi çizer misin': 'kedi',
    'bir kedi görseli oluşturur musun': 'kedi',
    'uzayda astronot görseli yap lütfen': 'uzayda astronot',
    'bana bir köpek resmi lazım': 'köpek',
    'kırmızı bir araba resmi oluşturabilir misin': 'kırmızı bir araba',
    'resim çiz: dağ manzarası': 'dağ manzarası',
    'kahve dükkanı için logo tasarla': 'kahve dükkanı için logo',
  };
  for (const [t, subject] of Object.entries(cases)) assert.deepEqual(imageRequest(t), { subject }, t);
  assert.deepEqual(imageRequest('resim çiz'), { subject: '' });
  assert.deepEqual(imageRequest('görsel üret'), { subject: '' });
});

test('soru cümleleri ve sohbet görsel / video isteği sayılmaz', () => {
  for (const t of ['resim nasıl çizilir', 'video nedir', 'yapay zeka nedir', 'bugün çok yorgunum', 'nasılsın']) {
    assert.equal(imageRequest(t), null, t); assert.equal(videoRequest(t), null, t); assert.equal(editRequest(t), null, t);
  }
});

test('video isteği: kibar biçimler yakalanır', () => {
  assert.deepEqual(videoRequest('kedi videosu yap'), { subject: 'kedi' });
  assert.deepEqual(videoRequest('bana denizin videosunu oluşturur musun'), { subject: 'denizin' });
  assert.deepEqual(videoRequest('video yap: yağmur yağan şehir'), { subject: 'yağmur yağan şehir' });
  assert.deepEqual(videoRequest('bir animasyon oluştur'), { subject: '' });
});

test('fotoğraf düzenleme: yerel işlemler çözülür, üretken istekler ayrılır', () => {
  assert.deepEqual(editRequest('bu fotoğrafı siyah beyaz yap').ops, [{ op: 'gray' }]);
  assert.deepEqual(editRequest('fotoğrafı 90 derece döndür').ops, [{ op: 'rotate', deg: 90 }]);
  assert.deepEqual(editRequest('fotoğrafı sola döndür ve sepya yap').ops, [{ op: 'rotate', deg: 270 }, { op: 'sepia' }]);
  assert.deepEqual(editRequest('fotoğrafı kare kırp').ops, [{ op: 'crop', ratio: '1:1' }]);
  assert.deepEqual(editRequest('resmi yatay kırp').ops, [{ op: 'crop', ratio: '16:9' }]);
  assert.deepEqual(editRequest('bu resmi yarıya küçült').ops, [{ op: 'resize', scale: 0.5 }]);
  assert.deepEqual(editRequest('resmi aynala').ops, [{ op: 'flip', axis: 'h' }]);
  assert.deepEqual(editRequest('fotoğrafı netleştirir misin').ops, [{ op: 'sharpen' }]);
  const g = editRequest('fotoğrafın arka planını mavi yap');
  assert.equal(g.generative, true); assert.deepEqual(g.ops, []); assert.ok(g.prompt);
  assert.equal(editRequest('fotoğrafı anime tarzına çevir').generative, true);
  /* fotoğraf adı geçmese de görsel ekliyse */
  assert.deepEqual(editRequest('siyah beyaz yap', { hasImage: true }).ops, [{ op: 'gray' }]);
  assert.equal(editRequest('siyah beyaz yap'), null);
  /* düzenleme isteği görsel üretim isteği sayılmaz */
  assert.equal(imageRequest('bu fotoğrafı siyah beyaz yap'), null);
});

test('ajan eşleştirici: kibar görsel isteği görsel ajanına, ekli fotoğraf + düzenleme fotoğraf ajanına gider', () => {
  const a = agentsFor();
  assert.equal(a.match('bana bir kedi resmi çizer misin')?.pluginId, 'image.generate');
  assert.equal(a.match('bana denizin videosunu oluşturur musun')?.pluginId, 'video.generate');
  assert.equal(a.match('bunu siyah beyaz yap', { files: [img] })?.pluginId, 'image.edit');
  assert.equal(a.match('fotoğrafı anime tarzına çevir', { files: [img] })?.pluginId, 'image.edit');
  /* ekli fotoğraf + soru: düzenleme ajanı seçilmez */
  assert.notEqual(a.match('bu fotoğrafta ne var?', { files: [img] })?.pluginId, 'image.edit');
  assert.equal(intentPoints('edit', 'merhaba', [img]), 0);
});

test('fotoğraf ajanı: üretken düzenleme sunucu yokken sahte sonuç vermez', async () => {
  const a = agentsFor();
  const job = await a.run({ pluginId: 'image.edit' }, { text: 'arka planı deniz yap', files: [{ name: 'a.png', type: 'image/png', file: new Blob(['x'], { type: 'image/png' }) }] });
  assert.equal(job.status, 'failed');
  assert.match(String(job.error), /görsel modeli ister|sahte sonuç gönderilmedi/);
});

test('piksel işlemleri: siyah beyaz, negatif, parlaklık, sepya', () => {
  const px = () => new Uint8ClampedArray([200, 100, 50, 255]);
  const g = colorOp(px(), { op: 'gray' }); assert.equal(g[0], g[1]); assert.equal(g[1], g[2]); assert.equal(g[3], 255);
  assert.deepEqual([...colorOp(px(), { op: 'invert' })], [55, 155, 205, 255]);
  const b = colorOp(px(), { op: 'brightness', v: 0.2 }); assert.ok(b[0] > 200 && b[1] > 100 && b[2] > 50);
  const s = colorOp(px(), { op: 'sepia' }); assert.ok(s[0] >= s[1] && s[1] >= s[2]);
  const sat = applyPixels(px(), 1, 1, [{ op: 'saturate', v: -1 }]); assert.equal(sat[0], sat[2]);
});

test('bulanıklık düz renkli görüntüyü değiştirmez, keskin kenarı yumuşatır; kırpma kutusu ortalanır', () => {
  const w = 6, h = 2; const flat = new Uint8ClampedArray(w * h * 4).fill(120);
  assert.ok(blur(flat, w, h, 2).every((v) => Math.abs(v - 120) <= 1));
  const edge = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const v = i % w < 3 ? 0 : 255; edge.set([v, v, v, 255], i * 4); }
  const out = blur(edge, w, h, 1); assert.ok(out[2 * 4] > 0 && out[3 * 4] < 255);
  assert.deepEqual(cropBox(1600, 900, '1:1'), { x: 350, y: 0, w: 900, h: 900 });
  assert.deepEqual(cropBox(900, 1600, '16:9'), { x: 0, y: 547, w: 900, h: 506 });
  assert.equal(describe([{ op: 'gray' }, { op: 'rotate', deg: 90 }]), 'siyah beyaz · 90° döndürüldü');
});

test('rötuş istekleri: nesne / yazı silme, yazı değiştirme, genişletme (Türkçe karaktersiz yazım dahil)', async () => {
  const { retouchRequest, editRequest } = await import('../docs/agents/intent.js');
  const R = (t) => retouchRequest(t);
  assert.deepEqual(R('öndeki nesneyi kaldır'), { kind: 'erase', target: 'object' });
  assert.deepEqual(R('arkadaki adamı sil'), { kind: 'erase', target: 'object' });
  assert.deepEqual(R('kabloları kaldırır mısın'), { kind: 'erase', target: 'object' });
  assert.deepEqual(R('fotoğraftaki yazıyı sil'), { kind: 'erase', target: 'text' });
  assert.deepEqual(R('yaziyi sil'), { kind: 'erase', target: 'text' });
  assert.deepEqual(R('logoyu kaldır'), { kind: 'erase', target: 'text' });
  assert.deepEqual(R('yazıyı "İndirim %50" yap'), { kind: 'text', newText: 'İndirim %50', oldText: '' });
  assert.deepEqual(R('"SALE" yazısını "İNDİRİM" yap'), { kind: 'text', newText: 'İNDİRİM', oldText: 'SALE' });
  assert.deepEqual(R('yazıyı Merhaba yap'), { kind: 'text', newText: 'Merhaba', oldText: '' });
  assert.deepEqual(R('yazıyı deistir'), { kind: 'text', newText: '', oldText: '' });
  assert.deepEqual(R('fotoyu expend et'), { kind: 'expand', ratio: '', pct: 0, sides: [] });
  assert.deepEqual(R('16:9 genişlet'), { kind: 'expand', ratio: '16:9', pct: 0, sides: [] });
  assert.deepEqual(R('kare olarak genişlet'), { kind: 'expand', ratio: '1:1', pct: 0, sides: [] });
  assert.deepEqual(R('sağa doğru %50 genişlet'), { kind: 'expand', ratio: '', pct: 50, sides: ['right'] });
  /* rötuş olmayanlar */
  assert.equal(R('arka planı kaldır'), null); /* görsel modeli yolu */
  assert.equal(R('yazıyı ingilizceye çevir'), null);
  assert.equal(R('fotoğraf hakkında şiir yaz'), null);
  assert.equal(R('yazı nedir'), null);
  /* düzenleme yönlendiricisi: rötuş fotoğraf varken düzenleme sayılır, fotoğraf yokken sayılmaz */
  assert.deepEqual(editRequest('logoyu kaldır', { hasImage: true }).retouch, { kind: 'erase', target: 'text' });
  assert.equal(editRequest('logoyu kaldır', { hasImage: false }), null);
  assert.equal(editRequest('arka planı kaldır', { hasImage: true }).generative, true);
});
