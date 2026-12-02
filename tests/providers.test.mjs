import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { cloudErrorMessage, geminiFallback, isGeminiBase, isLocalBase, engineSide, SIDE_NAME, GEMINI_CHAT_FALLBACK, GEMINI_IMAGE_MODEL, PROVIDER_PRESETS } from '../docs/providers.js';

const GEM = 'https://generativelanguage.googleapis.com/v1beta/openai';
const resp = (status) => ({ status, ok: status >= 200 && status < 300, body: { cancel: async () => {} } });

test('hata gövdesi: Google’ın dizi biçimi, düz nesne, düz metin ve boş gövde okunur', () => {
  assert.equal(cloudErrorMessage('[{"error":{"code":404,"message":"models/gemini-2.5-flash is no longer available to new users."}}]', 404), 'models/gemini-2.5-flash is no longer available to new users.');
  assert.equal(cloudErrorMessage('{"error":{"message":"API key not valid."}}', 400), 'API key not valid.');
  assert.equal(cloudErrorMessage('{"error":"kota doldu"}', 429), 'kota doldu');
  assert.equal(cloudErrorMessage('', 502), 'HTTP 502');
  assert.match(cloudErrorMessage('<html>Bad Gateway</html>', 502), /^HTTP 502: <html>/);
});

test('Gemini 404: bir kez yedek modelle dener; başka sağlayıcıda ya da başka hatada denemez', async () => {
  const seen = [];
  const call404 = async (m) => { seen.push(m); return resp(m === GEMINI_CHAT_FALLBACK ? 200 : 404); };
  const a = await geminiFallback(GEM, 'gemini-2.5-flash', call404);
  assert.deepEqual(seen, ['gemini-2.5-flash', GEMINI_CHAT_FALLBACK]);
  assert.equal(a.fellBack, true); assert.equal(a.model, GEMINI_CHAT_FALLBACK); assert.equal(a.res.status, 200);

  seen.length = 0;
  const b = await geminiFallback('https://api.openai.com/v1', 'gpt-x', call404);
  assert.deepEqual(seen, ['gpt-x']); assert.equal(b.fellBack, false); assert.equal(b.res.status, 404);

  seen.length = 0;
  const c = await geminiFallback(GEM, GEMINI_CHAT_FALLBACK, async (m) => { seen.push(m); return resp(404); });
  assert.deepEqual(seen, [GEMINI_CHAT_FALLBACK], 'yedek model kendisi 404 verirse döngüye girmez');
  assert.equal(c.fellBack, false);

  seen.length = 0;
  await geminiFallback(GEM, 'gemini-2.5-flash', async (m) => { seen.push(m); return resp(400); });
  assert.deepEqual(seen, ['gemini-2.5-flash'], '404 dışındaki hatada yeniden denenmez');

  seen.length = 0;
  const img = await geminiFallback(GEM, 'gemini-2.5-flash-image', call404, GEMINI_IMAGE_MODEL);
  assert.equal(img.model, GEMINI_IMAGE_MODEL);
});

test('Gemini tabanı tanınır; varsayılan modeller 2.5 değildir (yeni anahtarlara kapalı)', () => {
  assert.ok(isGeminiBase(GEM)); assert.ok(!isGeminiBase('https://openrouter.ai/api/v1')); assert.ok(!isGeminiBase(''));
  const gem = PROVIDER_PRESETS.find((p) => p.id === 'gemini');
  assert.equal(gem.model, 'gemini-3.5-flash-lite');
  assert.ok(isGeminiBase(gem.base));
  const settings = fs.readFileSync(new URL('../docs/settings.js', import.meta.url), 'utf8');
  assert.ok(!/PROVIDER_PRESETS|stApi|Modelleri getir/.test(settings), 'API kutusu Ayarlar’dan kalktı; sağlayıcı sohbetten seçilir');
  const app = fs.readFileSync(new URL('../docs/app.js', import.meta.url), 'utf8');
  assert.match(app, /PROVIDER_PRESETS\.map\(\(p\) => el\('button'/, 'sohbetteki sağlayıcı kartı aynı listeyi kullanır');
  const serve = fs.readFileSync(new URL('../scripts/server/serve.cjs', import.meta.url), 'utf8');
  assert.match(serve, /GEMINI_FALLBACK_CHAT_MODEL = "gemini-3\.8-flash"/);
  assert.match(serve, /GEMINI_FALLBACK_IMAGE_MODEL = "gemini-3\.1-flash-image"/);
  assert.ok(!/addCloudModel\("gemini", "gemini-2\.5/.test(serve), 'Gemini API listesinde 2.5 kalmamalı');
});

test('ajan / yapay zekâ: GGUF, yerel sunucu, Ollama / LM Studio ajan; çevrimiçi API yapay zekâ', () => {
  assert.equal(engineSide('wllama', ''), 'local', 'tarayıcıdaki GGUF');
  assert.equal(engineSide('server', ''), 'local', 'yerel sunucu (llama-server)');
  const base = (id) => PROVIDER_PRESETS.find((p) => p.id === id).base;
  for (const id of ['ollama', 'lmstudio']) { assert.ok(isLocalBase(base(id)), id); assert.equal(engineSide('openai', base(id)), 'local', id); }
  for (const id of ['gemini', 'openai', 'openrouter', 'groq']) { assert.ok(!isLocalBase(base(id)), id); assert.equal(engineSide('openai', base(id)), 'ai', id); }
  assert.equal(engineSide('openai', 'http://192.168.1.20:11434/v1'), 'local', 'aynı ağdaki bilgisayar');
  assert.equal(engineSide('demo', ''), ''); assert.equal(engineSide('none', ''), '');
  assert.deepEqual(SIDE_NAME, { local: 'Ajan', ai: 'Yapay zekâ' });
  const hub = fs.readFileSync(new URL('../docs/hub.js', import.meta.url), 'utf8');
  assert.match(hub, /export async function route\(kind\)/, 'stüdyolar seçilen tarafa (CFG.route) göre çalışır');
  for (const fn of ['genImage', 'genSpeech']) assert.match(hub, new RegExp(`function ${fn}[\\s\\S]{0,200}await route\\(`), fn);
  const app = fs.readFileSync(new URL('../docs/app.js', import.meta.url), 'utf8');
  assert.match(app, /işini kim yapsın: ajan mı, yapay zekâ mı\?/);
  assert.match(app, /w\.modelManager\.getModels\(\)/, 'son model yalnız önbellekteyse açılır (kendiliğinden indirmez)');
});
