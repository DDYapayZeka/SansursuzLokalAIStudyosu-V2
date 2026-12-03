import test from 'node:test';
import assert from 'node:assert/strict';
import { fileRequest, mdToText, mdTables, toCsv, parseCsv, cleanModelOutput, validate, convertText, makeDocx, zipStore, crc32, fileName } from '../docs/agents/filemake.js';
import { zipEntries } from '../docs/agents/filekind.js';
import { createAudit } from '../docs/agents/audit.js';
import { createAgents } from '../docs/agents/core.js';
import { createHarnesses } from '../docs/agents/harness.js';
import { createMemoryStore } from '../docs/agents/store.js';
import { registerCoreTools, createTools } from '../docs/agents/tools.js';

const agentsFor = (extra = {}) => {
  const b = { engine: { kind: 'none' }, complete: async () => '', current: () => ({ id: 'nb' }), enabledSources: () => [], putOutput: async () => {}, addOutput: async (o) => o, chatTask: async () => {}, toast: () => {}, ...extra };
  const store = createMemoryStore();
  const agents = createAgents({ store, audit: createAudit(store), harnesses: createHarnesses({ bridge: b, fetchImpl: null }), tools: registerCoreTools(createTools()), bridge: b });
  agents.registerBuiltins();
  return agents;
};

test('dosya isteği: biçim, son cevap mı yeni içerik mi; sorular ve görsel istekleri sayılmaz', () => {
  assert.deepEqual(fileRequest('bunu word olarak ver'), { fmt: 'docx', fromLast: true, subject: '' });
  assert.equal(fileRequest('bunu Word belgesi yapar mısın').fmt, 'docx');
  assert.deepEqual(fileRequest('tabloyu excel’e aktar'), { fmt: 'xlsx', fromLast: true, subject: '' });
  assert.equal(fileRequest('son cevabı txt dosyası olarak kaydet').fmt, 'txt');
  assert.equal(fileRequest('bunu json olarak indir').fmt, 'json');
  const r = fileRequest('haftalık alışveriş listesi için bir txt dosyası oluştur');
  assert.equal(r.fmt, 'txt'); assert.equal(r.fromLast, false); assert.equal(r.subject, 'haftalık alışveriş listesi');
  assert.equal(fileRequest('öğrenci notları içeren bir csv dosyası hazırla').fromLast, false);
  assert.deepEqual(fileRequest('basit bir web sayfası oluştur'), { fmt: 'html', fromLast: false, subject: '' });
  assert.equal(fileRequest('bunu html sayfası yap').fromLast, true);
  for (const t of ['excel dosyası nasıl açılır', 'word nedir', 'kedi resmi çiz', 'bugün çok yorgunum', 'bu dosya ne']) assert.equal(fileRequest(t), null, t);
});

test('markdown → düz metin, tablo → CSV (Excel için ; ve BOM), CSV ayrıştırma', () => {
  assert.equal(mdToText('# Başlık\n\n**kalın** ve *eğik* [bağ](https://x.y)\n- madde'), 'Başlık\n\nkalın ve eğik bağ (https://x.y)\n• madde\n');
  const md = 'Liste:\n\n| Ad | Not |\n|---|---|\n| Ali | 85 |\n| Ayşe, Nur | "90" |\n';
  assert.deepEqual(mdTables(md), [[['Ad', 'Not'], ['Ali', '85'], ['Ayşe, Nur', '"90"']]]);
  assert.equal(toCsv(mdTables(md)[0]), 'Ad,Not\r\nAli,85\r\n"Ayşe, Nur","""90"""\r\n');
  assert.equal(toCsv([['a', 'b;c']], { sep: ';', bom: true }), '\ufeffa;"b;c"\r\n');
  assert.deepEqual(parseCsv('ad;yaş\r\n"Öz, Ali";3\n'), [['ad', 'yaş'], ['Öz, Ali', '3']]);
});

test('model çıktısı temizlenir ve doğrulanır', () => {
  assert.equal(cleanModelOutput('İşte dosyanız:\n```json\n{"a":1}\n```\nUmarım işine yarar.', 'json'), '{"a":1}');
  assert.equal(cleanModelOutput('Tabii! {"a": [1,2]} başka bir şey?', 'json'), '{"a": [1,2]}');
  assert.equal(validate('json', '{"a":1}').ok, true);
  assert.match(validate('json', '{"a":1,}').error, /JSON geçersiz/);
  assert.equal(validate('csv', 'a,b\n1,2').ok, true);
  assert.match(validate('csv', 'a,b\n1,2,3').error, /2\. satırda 3 sütun/);
  assert.equal(validate('ics', 'merhaba').ok, false);
});

test('Word belgesi gerçek bir ZIP: doğru parçalar, CRC, Türkçe metin, başlık/madde/tablo', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const z = zipStore([{ name: 'a.txt', data: 'merhaba' }]); assert.deepEqual(zipEntries(z).names, ['a.txt']);
  const doc = makeDocx('# Ders notu\n\nŞişli’de **ığdır** gezisi.\n\n- birinci\n- ikinci\n\n| A | B |\n|---|---|\n| 1 | 2 |', { title: 'Gezi' });
  const names = zipEntries(doc).names;
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml']) assert.ok(names.includes(n), n);
  const xml = new TextDecoder().decode(doc);
  assert.match(xml, /<w:t xml:space="preserve">Şişli’de <\/w:t><\/w:r><w:r><w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">ığdır<\/w:t>/);
  assert.match(xml, /w:val="Heading1"/); assert.match(xml, /• birinci/); assert.match(xml, /<w:tbl>/);
});

test('son cevaptan dönüşüm: txt, csv (tablo yoksa satır satır), json (tablodan nesne), html', () => {
  assert.equal(convertText('**Merhaba** dünya', 'txt').data, 'Merhaba dünya\n');
  const c = convertText('- elma\n- armut', 'xlsx'); assert.equal(c.data, '\ufeffSatır\r\nelma\r\narmut\r\n'); assert.match(c.note, /tablo yoktu/);
  assert.deepEqual(JSON.parse(convertText('| ad | yaş |\n|---|---|\n| Ali | 3 |', 'json').data), [{ ad: 'Ali', yaş: '3' }]);
  const h = convertText('# X', 'html', { title: 'Başlık', mdHtml: (m) => `<h1>${m.slice(2)}</h1>` }).data;
  assert.match(h, /^<!doctype html>/); assert.match(h, /<title>Başlık<\/title>/); assert.match(h, /<h1>X<\/h1>/);
  assert.equal(fileName('Alışveriş: liste/hafta', 'txt'), 'Alışveriş-liste-hafta.txt');
});

test('ajan: "bunu word olarak ver" dosya ajanına gider, son cevaptan Word dosyası çıkar; görsel istekleri karışmaz', async () => {
  const a = agentsFor({ lastAnswer: () => ({ text: '# Özet\n\nKağıt kayıklar **hafif** olduğu için yüzer.' }) });
  assert.equal(a.match('bunu word olarak ver')?.pluginId, 'file.create');
  assert.equal(a.match('tabloyu excel’e aktar')?.pluginId, 'file.create');
  assert.equal(a.match('kedi resmi çiz')?.pluginId, 'image.generate');
  assert.notEqual(a.match('bunu siyah beyaz yap', { files: [{ name: 'a.jpg', type: 'image/jpeg' }] })?.pluginId, 'file.create');
  const job = await a.run({ pluginId: 'file.create' }, { text: 'bunu word olarak ver' });
  assert.ok(['done', 'awaiting_review'].includes(job.status), job.error);
  const art = job.artifacts[0];
  assert.equal(art.filename, 'Özet.docx'); assert.equal(art.type, 'blob');
  const bytes = new Uint8Array(await art.blob.arrayBuffer());
  assert.ok(zipEntries(bytes).names.includes('word/document.xml'));
});

test('ajan: yeni içerik modelsizken sahte dosya üretmez; bozuk JSON bir kez düzelttirilir', async () => {
  const none = agentsFor();
  const j1 = await none.run({ pluginId: 'file.create' }, { text: 'öğrenci listesi için json dosyası oluştur' });
  assert.equal(j1.status, 'failed'); assert.match(String(j1.error), /model gerekli/);
  let calls = 0;
  const llm = agentsFor({ engine: { kind: 'openai' }, complete: async () => (++calls === 1 ? 'İşte: {"ogrenciler": [' : '```json\n{"ogrenciler": ["Ali", "Ayşe"]}\n```') });
  const j2 = await llm.run({ pluginId: 'file.create' }, { text: 'öğrenci listesi için json dosyası oluştur' });
  assert.ok(['done', 'awaiting_review'].includes(j2.status), j2.error); assert.equal(calls, 2);
  assert.deepEqual(JSON.parse(await j2.artifacts[0].blob.text()), { ogrenciler: ['Ali', 'Ayşe'] });
});
