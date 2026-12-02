import test from 'node:test';
import assert from 'node:assert/strict';

import { validateImageRequest, cloudConfigFromEnv, generateCloudImage, createImageGate, ImageError } from '../scripts/server/image-provider.cjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const cfg = { base: 'https://img.example/v1', key: 'sk-GIZLI-anahtar-123', model: 'gpt-image-1', size: '1024x1024', timeoutMs: 2000 };
const res = (status, body, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => Buffer.from(PNG, 'base64') });

test('istem doğrulama: boş, çok uzun, denetim karakteri reddedilir; boyutlar sınırlanır', () => {
  assert.throws(() => validateImageRequest({ prompt: '   ' }), (e) => e instanceof ImageError && e.status === 400 && /istem/i.test(e.message));
  assert.throws(() => validateImageRequest({ prompt: 'a'.repeat(1001) }), /1000/);
  assert.throws(() => validateImageRequest({ prompt: 'dağ\u0000' }), /geçersiz karakter/i);
  const v = validateImageRequest({ prompt: '  dağ   manzarası ', width: 999, height: 10, negative_prompt: 'bulanık' });
  assert.equal(v.prompt, 'dağ manzarası');
  assert.equal(v.width, 1024); assert.equal(v.height, 256);
  assert.equal(v.negativePrompt, 'bulanık');
  assert.throws(() => validateImageRequest({ prompt: 'dağ', negative_prompt: 'x'.repeat(1001) }), /olumsuz/i);
});

test('ortam değişkenleri: eksikse sağlayıcı yok ve nedeni anahtarı göstermeden söylenir', () => {
  assert.equal(cloudConfigFromEnv({}).config, null);
  assert.match(cloudConfigFromEnv({}).reason, /CLASS_IMAGE_API_KEY/);
  const half = cloudConfigFromEnv({ CLASS_IMAGE_API_KEY: 'sk-x' });
  assert.equal(half.config, null);
  assert.match(half.reason, /CLASS_IMAGE_MODEL/);
  const full = cloudConfigFromEnv({ CLASS_IMAGE_API_KEY: 'sk-x', CLASS_IMAGE_MODEL: 'dall-e-3', CLASS_IMAGE_API_BASE: 'https://api.openai.com/v1/' });
  assert.equal(full.config.base, 'https://api.openai.com/v1');
  assert.equal(full.config.size, '1024x1024');
  assert.throws(() => cloudConfigFromEnv({ CLASS_IMAGE_API_KEY: 'k', CLASS_IMAGE_MODEL: 'm', CLASS_IMAGE_API_BASE: 'ftp://x' }), /http/);
});

test('bulut sağlayıcı: b64 yanıtı data URL olur; istek gövdesi ve yetkilendirme doğru', async () => {
  let seen;
  const fetchImpl = async (url, opt) => { seen = { url, opt, body: JSON.parse(opt.body) }; return res(200, { data: [{ b64_json: PNG }] }); };
  const out = await generateCloudImage(cfg, { prompt: 'mountain landscape' }, { fetchImpl });
  assert.equal(seen.url, 'https://img.example/v1/images/generations');
  assert.equal(seen.opt.headers.Authorization, 'Bearer sk-GIZLI-anahtar-123');
  assert.deepEqual(seen.body, { model: 'gpt-image-1', prompt: 'mountain landscape', n: 1, size: '1024x1024' });
  assert.match(out.image, /^data:image\/png;base64,iVBOR/);
  assert.equal(out.backend, 'cloud');
});

test('bulut sağlayıcı: dall-e için b64 istenir; URL dönerse görsel sunucuda indirilip data URL yapılır', async () => {
  const calls = [];
  const fetchImpl = async (url, opt = {}) => { calls.push(url); if (url.endsWith('/images/generations')) { assert.equal(JSON.parse(opt.body).response_format, 'b64_json'); return res(200, { data: [{ url: 'https://cdn.example/x.png' }] }); } return res(200, {}, { 'content-type': 'image/png' }); };
  const out = await generateCloudImage({ ...cfg, model: 'dall-e-3' }, { prompt: 'dağ' }, { fetchImpl });
  assert.deepEqual(calls, ['https://img.example/v1/images/generations', 'https://cdn.example/x.png']);
  assert.match(out.image, /^data:image\/png;base64,/);
});

test('bulut sağlayıcı: 401, 400, 5xx anlaşılır hata verir; anahtar ve sağlayıcı ayrıntısı sızmaz', async () => {
  const logs = [];
  const log = (m) => logs.push(m);
  for (const [status, rx] of [[401, /anahtar/i], [403, /anahtar|yetki/i], [400, /reddetti/i], [502, /sağlayıcısı hatası/i]]) {
    const fetchImpl = async () => res(status, { error: { message: 'Incorrect API key provided: sk-GIZLI-anahtar-123 internal-detail-xyz' } });
    await assert.rejects(() => generateCloudImage(cfg, { prompt: 'dağ' }, { fetchImpl, log }), (e) => {
      assert.ok(e instanceof ImageError); assert.match(e.message, rx);
      assert.ok(!e.message.includes('sk-GIZLI'), 'anahtar hata mesajına sızmamalı');
      assert.ok(!e.message.includes('internal-detail'), 'sağlayıcı ayrıntısı kullanıcıya gitmemeli');
      return true;
    });
  }
  assert.ok(logs.length >= 4);
  assert.ok(logs.every((l) => !l.includes('sk-GIZLI')), 'loglarda da anahtar olmamalı');
});

test('bulut sağlayıcı: 429 kısa Retry-After ile bir kez yeniden dener, uzunsa 429 döner', async () => {
  let n = 0;
  const once = async () => (++n === 1 ? res(429, {}, { 'retry-after': '0' }) : res(200, { data: [{ b64_json: PNG }] }));
  const ok = await generateCloudImage(cfg, { prompt: 'dağ' }, { fetchImpl: once, sleep: async () => {} });
  assert.match(ok.image, /^data:image/); assert.equal(n, 2);
  const long = async () => res(429, {}, { 'retry-after': '120' });
  await assert.rejects(() => generateCloudImage(cfg, { prompt: 'dağ' }, { fetchImpl: long, sleep: async () => {} }), (e) => e.status === 429 && e.retryAfter === 120 && /hız sınırı/i.test(e.message));
});

test('bulut sağlayıcı: zaman aşımı ve boş yanıt kontrollü hata verir', async () => {
  const hang = (url, opt) => new Promise((_, reject) => opt.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  await assert.rejects(() => generateCloudImage({ ...cfg, timeoutMs: 30 }, { prompt: 'dağ' }, { fetchImpl: hang }), (e) => e.status === 504 && /zaman aşımı/i.test(e.message));
  await assert.rejects(() => generateCloudImage(cfg, { prompt: 'dağ' }, { fetchImpl: async () => res(200, { data: [] }) }), /görsel döndürmedi/i);
});

test('kapı: aynı anda ikinci istek 429 alır, ilki bitince yenisi kabul edilir', async () => {
  const gate = createImageGate();
  let release; const first = gate.run(() => new Promise((r) => { release = r; }));
  await assert.rejects(() => gate.run(async () => 'x'), (e) => e.status === 429 && /zaten/i.test(e.message));
  release('ilk'); assert.equal(await first, 'ilk');
  assert.equal(await gate.run(async () => 'ikinci'), 'ikinci');
});

import { pickProviderImageModel } from '../scripts/server/image-provider.cjs';
import fs from 'node:fs';

test('kayıtlı sağlayıcı anahtarlarından görsel modeli seçilir (Gemini → OpenAI → OpenRouter → MiniMax)', () => {
  assert.equal(pickProviderImageModel({ keys: {} }), null);
  assert.equal(pickProviderImageModel(null), null);
  assert.equal(pickProviderImageModel({ keys: { gemini: 'g' } }), 'gemini:gemini-2.5-flash-image');
  assert.equal(pickProviderImageModel({ keys: { openai: 'o', minimax: 'm' } }), 'openai:gpt-image-1');
  assert.equal(pickProviderImageModel({ keys: { openrouter: 'r' } }), 'openrouter:google/gemini-2.5-flash-image');
  assert.equal(pickProviderImageModel({ keys: { minimax: 'm' } }), 'minimax:image-01');
  assert.equal(pickProviderImageModel({ keys: { gemini: 'g', openai: 'o' }, imageModel: 'openai:gpt-image-1' }), 'openai:gpt-image-1');
  assert.equal(pickProviderImageModel({ keys: { gemini: 'g' }, imageModel: 'openai:gpt-image-1' }), 'gemini:gemini-2.5-flash-image', 'anahtarı olmayan tercih atlanır');
});

test('serve.cjs: requestJson(url, gövde, süre) imzasıyla çağrılır (yöntem adı adres yerine geçmez)', () => {
  const src = fs.readFileSync(new URL('../scripts/server/serve.cjs', import.meta.url), 'utf8');
  const bad = [...src.matchAll(/requestJson\(\s*["'](GET|POST|PUT|DELETE)["']/g)].map((m) => m[0]);
  assert.deepEqual(bad, [], 'requestJson ilk argümanı URL olmalı');
});
