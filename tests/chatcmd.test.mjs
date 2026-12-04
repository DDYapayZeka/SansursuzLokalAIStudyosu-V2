import test from 'node:test';
import assert from 'node:assert/strict';

import { parseSettingCommand as P, findSecret, redactSecrets, findProvider, YES_RX, NO_RX, AGENT_RX, AI_RX, jobName, agentLabel, accusative, agentKind } from '../docs/chatcmd.js';
import { parseSideSwitch } from '../docs/chatcmd.js';

const FAKE_GEMINI = 'AIza' + 'Sy' + 'X'.repeat(33);
const FAKE_OR = 'sk-or-v1-' + 'a1'.repeat(32);
const FAKE_OAI = 'sk-proj-' + 'Ab3_'.repeat(8);

test('yapıştırılan anahtar yakalanır, sağlayıcısı tanınır, metinden silinir', () => {
  assert.deepEqual(findSecret(`gemini anahtarım ${FAKE_GEMINI}`), { provider: 'gemini', value: FAKE_GEMINI });
  assert.equal(findSecret(FAKE_OR).provider, 'openrouter', 'sk-or- genel sk- kalıbına düşmemeli');
  assert.equal(findSecret(`şunu kullan ${FAKE_OAI} tamam mı`).provider, 'openai');
  assert.equal(findSecret('hf_' + 'Q'.repeat(30)).provider, 'hf');
  assert.equal(findSecret('gsk_' + 'z'.repeat(40)).provider, 'groq');
  assert.equal(findSecret('sk-ant-' + 'k'.repeat(30)).provider, 'anthropic');
  assert.equal(findSecret('skor 3-1 bitti, AIza kısa'), null, 'kısa/benzer sözcükler anahtar sayılmaz');
  assert.equal(findSecret('task-manager-v2 sürümü'), null);
  const r = redactSecrets(`a ${FAKE_GEMINI} b ${FAKE_OR}`);
  assert.ok(!r.includes('AIza') && !r.includes('sk-or'));
  assert.equal(r, 'a [gizli anahtar] b [gizli anahtar]');
  assert.deepEqual(P(`bunu kaydet ${FAKE_GEMINI}`), { op: 'secret', provider: 'gemini', value: FAKE_GEMINI }, 'uzun cümle içinde bile');
});

test('anahtar kaydet / sil komutları sağlayıcıyla ya da sağlayıcısız', () => {
  assert.deepEqual(P('gemini anahtarımı kaydet'), { op: 'key', provider: 'gemini' });
  assert.deepEqual(P('OpenRouter API anahtarı ekle'), { op: 'key', provider: 'openrouter' });
  assert.deepEqual(P('openai api key gir'), { op: 'key', provider: 'openai' });
  assert.deepEqual(P('hugging face token kaydet'), { op: 'key', provider: 'hf' });
  assert.deepEqual(P('api anahtarımı gir'), { op: 'key', provider: '' });
  assert.deepEqual(P('anahtarımı güncelle.'), { op: 'key', provider: '' });
  assert.deepEqual(P('gemini anahtarımı sil'), { op: 'forget', provider: 'gemini' });
  assert.deepEqual(P('anahtarı unut'), { op: 'forget', provider: '' });
});

test('sağlayıcı, sohbet modeli ve görsel modeli değiştirme', () => {
  assert.deepEqual(P('sağlayıcıyı openrouter yap'), { op: 'provider', provider: 'openrouter' });
  assert.deepEqual(P("api'yi groq yap"), { op: 'provider', provider: 'groq' });
  assert.deepEqual(P("gemini'ye geç"), { op: 'provider', provider: 'gemini' });
  assert.deepEqual(P("ollama'ya geç"), { op: 'provider', provider: 'ollama' });
  assert.deepEqual(P('sağlayıcı: openai'), { op: 'provider', provider: 'openai' });
  assert.equal(P('sonraki konuya geç'), null);
  assert.equal(P('derse geç'), null);
  assert.deepEqual(P('modeli gemini-3.8-flash yap'), { op: 'model', model: 'gemini-3.8-flash' });
  assert.deepEqual(P('model: gpt-4o-mini'), { op: 'model', model: 'gpt-4o-mini' });
  assert.deepEqual(P('görsel modelini gemini-3.1-flash-image yap'), { op: 'imageModel', model: 'gemini-3.1-flash-image' });
  assert.equal(P('qwen modelini kullan'), null, 'yerel sunucu modeli komutu (Modeller) bozulmamalı');
});

test('ayar gösterme, ajan onayı kapatılamaz, sıcaklık, yanıt uzunluğu, kalıcı depolama', () => {
  for (const s of ['ayarlarımı göster', 'ayarlar', 'hangi modeli kullanıyorum?', 'şu anki model ne']) assert.deepEqual(P(s), { op: 'show' }, s);
  assert.equal(P('ajan onayını kapat'), null, 'ajan onayı kapatılamaz: her ajan çalışmadan önce sorulur');
  assert.equal(P('sormadan çalıştır'), null);
  assert.deepEqual(P('sıcaklığı 0,7 yap'), { op: 'temperature', value: 0.7 });
  assert.deepEqual(P('temperature 5'), { op: 'temperature', value: 2 }, 'üst sınır 2');
  assert.deepEqual(P('yanıt uzunluğunu 1200 yap'), { op: 'maxTokens', value: 1200 });
  assert.deepEqual(P('max token 99999'), { op: 'maxTokens', value: 8192 });
  assert.deepEqual(P('kalıcı depolamayı aç'), { op: 'persist' });
});

test('sıradan sorular ve ajan emirleri ayar sayılmaz', () => {
  for (const s of ['dağ resmi çiz', 'quiz hazırla', 'bu makalenin anahtar kavramları neler?', 'anahtar kelimeleri çıkar', 'Gemini nedir?', 'model nasıl eğitilir', 'GPT ile Gemini arasındaki fark ne']) assert.equal(P(s), null, s);
});

test('onay cevapları ve ajan adları', () => {
  for (const s of ['tamam', 'Evet', 'olur!', 'çağır', 'ok']) assert.ok(YES_RX.test(s), s);
  for (const s of ['hayır', 'gerek yok', 'sohbet et', 'vazgeç']) assert.ok(NO_RX.test(s), s);
  assert.ok(!YES_RX.test('tamam ama önce özetle'), 'cümle içindeki tamam onay değildir');
  assert.equal(agentLabel('Görsel ajanı'), 'Görsel ajanı');
  assert.equal(agentLabel('Quiz'), 'Quiz ajanı');
  assert.equal(agentLabel('dönüştürme'), 'Dönüştürme ajanı');
  assert.equal(accusative('Görsel ajanı'), 'Görsel ajanını');
  assert.equal(agentKind('Görsel ajanı'), 'image');
  assert.equal(agentKind('Görsel soru ajanı'), 'vision');
  assert.equal(agentKind('Seslendirme ajanı'), 'tts');
  assert.equal(agentKind('Web araştırma ajanı'), 'web');
  assert.equal(agentKind('Kaynak özeti ajanı'), 'text');
  assert.equal(findProvider('LM Studio'), 'lmstudio');
});

test('Ayarlar’daki API kutusu sohbete taşındı: sağlayıcı kartı, adres, model listesi, medya modelleri', () => {
  for (const s of ['sağlayıcı seç', 'sağlayıcıyı değiştir', 'api bağla', 'yapay zekâ seç', 'motor seç', 'api ayarları', 'sağlayıcı']) assert.deepEqual(P(s), { op: 'pick' }, s);
  for (const s of ['modelleri listele', 'modelleri göster', 'hangi modeller var', 'model listesi', 'bağlantıyı test et']) assert.deepEqual(P(s), { op: 'models' }, s);
  assert.deepEqual(P('ollama adresini http://192.168.1.5:11434/v1 yap'), { op: 'base', provider: 'ollama', url: 'http://192.168.1.5:11434/v1' });
  assert.deepEqual(P('api adresi: https://example.com/v1/'), { op: 'base', provider: '', url: 'https://example.com/v1' }, 'sondaki / atılır');
  assert.equal(P('adresi ftp://x.y yap'), null, 'yalnız http(s)');
  assert.deepEqual(P('ses modelini tts-1 yap'), { op: 'media', kind: 'tts', model: 'tts-1' });
  assert.deepEqual(P('yazıya dök modelini whisper-1 yap'), { op: 'media', kind: 'stt', model: 'whisper-1' });
  assert.deepEqual(P('sesi nova yap'), { op: 'media', kind: 'voice', model: 'nova' });
  assert.deepEqual(P('ikinci sesi onyx yap'), { op: 'media', kind: 'voice2', model: 'onyx' });
  assert.deepEqual(P('görsel modelini kapat'), { op: 'media', kind: 'image', model: '' });
  assert.deepEqual(P('ses modelini kapat'), { op: 'media', kind: 'tts', model: '' });
  for (const s of ['sesi kapat', 'sesi aç', 'sesli özet hazırla', 'ses kaydını yazıya dök', 'bu sesi dinle', 'sağlayıcılar arasındaki fark ne']) assert.equal(P(s), null, s);
});

test('işi kim yapsın: "ajan" yerel model, "yapay zekâ" çevrimiçi API; cümle içinde geçerse cevap sayılmaz', () => {
  for (const s of ['ajan', 'Ajan', 'ajana', 'ajan yapsın', 'yerel', 'yerelde', 'cihazda', 'çevrimdışı', 'gguf', 'ajan olsun!']) assert.ok(AGENT_RX.test(s), s);
  for (const s of ['yapay zekâ', 'yapay zeka', 'Yapay Zekâ yapsın', 'yapayzeka', 'yz', 'AI', 'online', 'çevrimiçi', 'bulutta', 'internetten']) assert.ok(AI_RX.test(s), s);
  for (const s of ['ajan nedir', 'yapay zekâ nedir?', 'yapay zekâ seç', 'yerel sunucuyu aç', 'tamam']) { assert.ok(!AGENT_RX.test(s), s); assert.ok(!AI_RX.test(s), s); }
  assert.ok(!YES_RX.test('ajan') && !NO_RX.test('yapay zekâ'), 'onay / ret kalıplarına karışmaz');
  assert.deepEqual(P('yapay zekâ seç'), { op: 'pick' }, 'kart yokken "yapay zekâ seç" yine sağlayıcı kartını açar');
  assert.equal(jobName('Görsel ajanı'), 'Görsel');
  assert.equal(jobName('Kaynak özeti ajanı'), 'Kaynak özeti');
  assert.equal(jobName(''), 'Bu');
});

test('taraf değiştirme: "ajanla değil yapay zekâ ile devam et" ve benzerleri', () => {
  const ai = ['ajanla değil yapay zekâ ile devam et', 'Ajanla değil, yapay zeka ile devam et.', 'yapay zekâ ile devam et', 'yapay zekayla devam', 'yapay zekaya geç', 'artık çevrimiçi devam et', 'online devam'];
  const local = ['yapay zeka değil ajanla devam et', 'ajana geç', 'bundan sonra ajan yapsın', 'gguf ile devam et lütfen', 'yerelde devam et'];
  for (const t of ai) assert.equal(parseSideSwitch(t), 'ai', t);
  for (const t of local) assert.equal(parseSideSwitch(t), 'local', t);
  /* soru, tek kelime ve anlamsız karşıtlık komut sayılmaz */
  for (const t of ['yapay zeka ile devam etmek ne demek?', 'ajan nedir', 'yapay zekâ', 'devam et', 'ajanla değil ajanla devam et', 'kedi değil yapay zeka ile devam et', 'yapay zeka ile devam et ve özetle']) assert.equal(parseSideSwitch(t), '', t);
});

test('sohbete şerit düşüren istekler: "komutlar" / "konular" (modele gitmez), cümleler karışmaz', async () => {
  const { slideIntent } = await import('../docs/chatcmd.js');
  for (const s of ['komutlar', 'Komutlar', 'komutları göster', 'Komutları listele.', 'komut listesi', 'hangi komutlar var?', 'lütfen komutları aç'])
    assert.equal(slideIntent(s), 'cmds', s);
  for (const s of ['konular', 'Konular!', 'konuları göster', 'eski sohbetler', 'eski sohbetleri aç', 'sohbet geçmişi', 'sohbet geçmişini göster', 'geçmiş sohbetler'])
    assert.equal(slideIntent(s), 'topics', s);
  for (const s of ['konular hakkında bilgi ver', 'bu konular zor', 'komutlar nasıl çalışıyor anlat', 'zihin haritası çıkar', 'komut', '', 'konuları özetle'])
    assert.equal(slideIntent(s), null, s);
});
