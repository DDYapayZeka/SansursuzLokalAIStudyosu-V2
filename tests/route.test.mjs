/* Yönlendirme derlemi: gerçek kullanıcı yazımına benzeyen Türkçe cümleler (şapkasız/Türkçe karaktersiz yazım,
   bitişik "misin", kibar biçimler, yazım hataları, sorular) ve beklenen yön.
   Amaç: ajanların yanlış işe gitmesini (ya da hiç gitmemesini) ölçmek ve geri gelmesini önlemek. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createAudit } from '../docs/agents/audit.js';
import { createAgents } from '../docs/agents/core.js';
import { createHarnesses } from '../docs/agents/harness.js';
import { createMemoryStore } from '../docs/agents/store.js';
import { registerCoreTools, createTools } from '../docs/agents/tools.js';
import { classify, trRestore, imageRequest, editRequest } from '../docs/agents/route.js';

const agents = (() => {
  const store = createMemoryStore();
  const bridge = { engine: { kind: 'none' }, complete: async () => '', current: () => null, enabledSources: () => [], toast: () => {} };
  const a = createAgents({ store, audit: createAudit(store), harnesses: createHarnesses({ bridge, fetchImpl: null }), tools: registerCoreTools(createTools()), bridge });
  a.registerBuiltins();
  return a;
})();
const IMG = [{ name: 'foto.jpg', type: 'image/jpeg', img: true }];
const PNG = [{ name: 'ekran.png', type: 'image/png', img: true }];
const DOC = [{ name: 'notlar.txt', type: 'text/plain' }];

/* [cümle, beklenen, bağlam] — bağlam: { files, hasChatImage, vision } */
const CORPUS = [
  /* ---- görsel üret ---- */
  ['kedi resmi çiz', 'agent:image.generate'],
  ['kedi resmi ciz', 'agent:image.generate'],
  ['bir kedi resmi cizer misin', 'agent:image.generate'],
  ['bana bir kedi resmi çizermisin', 'agent:image.generate'],
  ['gorsel olustur: gün batımında deniz', 'agent:image.generate'],
  ['Gorsel uret: kirmizi bir araba', 'agent:image.generate'],
  ['kahve dükkanı için logo tasarla', 'agent:image.generate'],
  ['uzayda bir astronot görseli oluşturur musun', 'agent:image.generate'],
  ['uzayda bir astronot gorseli olusturur musun', 'agent:image.generate'],
  ['dag manzarasi ciz', 'agent:image.generate'],
  ['kedi resmi lazım', 'agent:image.generate'],
  ['kedi resmi lazim', 'agent:image.generate'],
  ['orman fotoğrafı üret', 'agent:image.generate'],
  ['dondurma resmi çiz lütfen', 'agent:image.generate'],
  ['su resmi ciz', 'agent:image.generate'],
  ['yağmurlu bir şehir çiz', 'agent:image.generate'],
  ['bir poster hazırla: yaz konseri', 'agent:image.generate'],
  /* ---- video / müzik ---- */
  ['denizin videosunu oluştur', 'agent:video.generate'],
  ['denizin videosunu olustur', 'agent:video.generate'],
  ['dalga videosu yap', 'agent:video.generate'],
  ['uçan bir kuş videosu üretir misin', 'agent:video.generate'],
  ['kedi animasyonu olustur', 'agent:video.generate'],
  ['yağmur müziği oluştur', 'agent:music.generate'],
  ['yagmur muzigi olustur', 'agent:music.generate'],
  ['bir şarkı yap', 'agent:music.generate'],
  ['bir sarki yap', 'agent:music.generate'],
  ['sakin bir melodi yap', 'agent:music.generate'],
  ['muzik olustur', 'agent:music.generate'],
  /* ---- araçlar ---- */
  ['zihin haritası çıkar', 'tool:map'],
  ['zihin haritasi cikar', 'tool:map'],
  ['bir zihin haritası hazırlar mısın', 'tool:map'],
  ['zihin haritasi olusturur musun', 'tool:map'],
  ['zihin haritasi hazirlarmisin', 'tool:map'],
  ['sesli özet hazırla', 'tool:podcast'],
  ['sesli ozet yap', 'tool:podcast'],
  ['podcast oluştur', 'tool:podcast'],
  ['bilgi kartları oluştur', 'tool:cards'],
  ['bilgi kartlari yap', 'tool:cards'],
  ['ezber kartı hazırla', 'tool:cards'],
  ['quiz hazırla', 'tool:quiz'],
  ['quiz hazirla', 'tool:quiz'],
  ['test hazirla', 'tool:quiz'],
  ['10 soruluk test oluştur', 'tool:quiz'],
  ['SSS hazırla', 'tool:sss'],
  ['sss olustur', 'tool:sss'],
  ['sık sorulan sorular çıkar', 'tool:sss'],
  ['sik sorulan sorulari cikar', 'tool:sss'],
  ['çalışma rehberi hazırla', 'tool:rehber'],
  ['calisma rehberi olustur', 'tool:rehber'],
  ['infografik yap', 'tool:infographic'],
  ['ana fikri çıkar', 'tool:fikir'],
  ['ana fikri cikar', 'tool:fikir'],
  ['bu kaynağı özetle', 'agent:study.summary'],
  ['bu kaynagi ozetle', 'agent:study.summary'],
  /* ---- bilimsel araştırma ---- */
  ['uyku ve hafıza hakkında makale bul', 'sci:fast'],
  ['uyku ve hafiza hakkinda makale bul', 'sci:fast'],
  ['kreatin ile ilgili literatür taraması yap', 'sci:fast'],
  ['kreatin ile ilgili literatur taramasi yap', 'sci:fast'],
  ['pubmed\'de metformin ara', 'sci:fast'],
  ['aralıklı oruç için bilimsel kaynak bul', 'sci:fast'],
  ['araliikli oruc icin bilimsel kaynak bul', 'sci:fast'],
  ['makaleler ne diyor kahve kalp sağlığı', 'sci:fast'],
  ['kahve ve kalp sağlığı hakkında ayrıntılı makale ara', 'sci:deep'],
  ['kahve ve kalp sagligi hakkinda detayli makale ara', 'sci:deep'],
  /* ---- sohbetteki son fotoğrafı düzenle ---- */
  ['bunu siyah beyaz yap', 'edit:chat', { hasChatImage: true }],
  ['siyah beyaz yap', 'edit:chat', { hasChatImage: true }],
  ['fotoyu sola döndür', 'edit:chat', { hasChatImage: true }],
  ['fotoyu sola dondur', 'edit:chat', { hasChatImage: true }],
  ['öndeki nesneyi kaldır', 'edit:chat', { hasChatImage: true }],
  ['ondeki nesneyi kaldir', 'edit:chat', { hasChatImage: true }],
  ['yazıyı "İndirim" yap', 'edit:chat', { hasChatImage: true }],
  ['yaziyi "Indirim" yap', 'edit:chat', { hasChatImage: true }],
  ['yaziyi sil', 'edit:chat', { hasChatImage: true }],
  ['16:9 genişlet', 'edit:chat', { hasChatImage: true }],
  ['16:9 genislet', 'edit:chat', { hasChatImage: true }],
  ['fotografi kare kirp', 'edit:chat', { hasChatImage: true }],
  ['arka planı kaldır', 'edit:chat', { hasChatImage: true }],
  ['arka plani kaldir', 'edit:chat', { hasChatImage: true }],
  /* ---- eklenen fotoğrafla ---- */
  ['siyah beyaz yap', 'agent:image.edit', { files: IMG }],
  ['sola döndür', 'agent:image.edit', { files: IMG }],
  ['köşedeki yazıyı sil', 'agent:image.edit', { files: IMG }],
  ['kosedeki yaziyi sil', 'agent:image.edit', { files: IMG }],
  ['bu fotoğrafta ne var?', 'vision', { files: PNG, vision: true }],
  ['png\'ye çevir', 'convert', { files: IMG }],
  ['bunu pdf olarak dönüştür', 'convert', { files: DOC }],
  /* ---- dosya oluştur ---- */
  ['bu tabloyu csv dosyası olarak ver', 'agent:file.create'],
  ['bu tabloyu csv dosyasi olarak ver', 'agent:file.create'],
  ['yukarıdaki listeyi txt olarak kaydet', 'agent:file.create'],
  /* ---- modeller / sistem / stüdyo ---- */
  ['modelleri listele', 'hub:models'],
  ['gemma 3 1b indir', 'hub:download'],
  ['qwen2.5 0.5b modelini kullan', 'hub:use'],
  ['güncelleme var mı', 'hub:updateCheck'],
  ['guncelleme var mi', 'hub:updateCheck'],
  ['sistem durumu', 'hub:sysInfo'],
  ['önbelleği temizle', 'hub:cleanup'],
  ['onbellegi temizle', 'hub:cleanup'],
  ['ses stüdyosunu aç', 'studio:tts'],
  ['ses studyosunu ac', 'studio:tts'],
  ['muzik studyosunu ac', 'studio:music'],
  ['yazıya dök', 'stt'],
  ['yaziya dok', 'stt'],
  ['sesimi yazıya dök', 'stt'],
  ['kaydı yazıya döker misin', 'stt'],
  ['https://example.com/yazi kaynak ekle', 'url'],
  ['webde iklim değişikliği ara', 'agent:web.research'],
  ['internette yapay zeka haberlerini araştır', 'agent:web.research'],
  ['bunu seslendir', 'agent:audio.speak'],
  ['son cevabi seslendir', 'agent:audio.speak'],
  ['görev: giriş sayfasındaki hatayı düzelt', 'task'],
  /* ---- sohbet: ajana GİTMEMELİ ---- */
  ['resim nasıl çizilir?', 'chat'],
  ['resim nasil cizilir', 'chat'],
  ['kedi resmi çizmek zor mu?', 'chat'],
  ['fotosentez nedir', 'chat'],
  ['özet nedir?', 'chat'],
  ['zihin haritası nedir?', 'chat'],
  ['zihin haritasi ne ise yarar', 'chat'],
  ['bu makale ne anlatıyor?', 'chat'],
  ['videoyu izledim çok güzeldi', 'chat'],
  ['müzik dinlemeyi severim', 'chat'],
  ['merhaba nasılsın', 'chat'],
  ['tesekkurler', 'chat'],
  ['bunu açıkla', 'chat'],
  ['python da liste nasil siralanir', 'chat'],
  ['dondurma tarifi ver', 'chat'],
  ['su içmenin faydaları neler', 'chat'],
  ['bir hikaye yaz', 'chat'],
  ['kitap özetini anlat', 'chat'],
  ['resmi tatil ne zaman', 'chat'],
  ['acil durumda ne yapmalıyım', 'chat'],
  ['on tane örnek ver', 'chat'],
  ['siyah beyaz filmleri sever misin', 'chat'],
  ['siyah beyaz yap', 'chat'],
  ['yazıyı sil', 'chat'],
  ['araba sürmeyi nasıl öğrenirim', 'chat'],
  ['bilimsel yöntem nedir', 'chat'],
  ['şarkı sözlerini açıkla', 'chat'],
  ['bu fotoğrafta ne var?', 'chat', { files: PNG }],
  /* kuralları görmeden yazılmış ayrı set (ilk denemede 40'ta 39; yakalanan hata: fiilden sonra sözcük sınırı) */
  ['bana sevimli bir köpek resmi çizebilir misin', 'agent:image.generate'],
  ['sevimli kopek resmi cizebilir misin', 'agent:image.generate'],
  ['gece manzarasi gorseli yap', 'agent:image.generate'],
  ['bir robot çiz', 'agent:image.generate'],
  ['ejderha resmi olusturur musun', 'agent:image.generate'],
  ['okul için afiş hazırla', 'agent:image.generate'],
  ['selale videosu olustur', 'agent:video.generate'],
  ['neseli bir sarki olustur', 'agent:music.generate'],
  ['zihin haritasi yapar misin', 'tool:map'],
  ['bilgi karti olusturur musun', 'tool:cards'],
  ['quiz yapar misin', 'tool:quiz'],
  ['sesli ozet olustur', 'tool:podcast'],
  ['calisma rehberi yap', 'tool:rehber'],
  ['metni ozetle', 'agent:study.summary'],
  ['depresyon tedavisi hakkinda bilimsel makale ara', 'sci:fast'],
  ['bunu saga dondur', 'edit:chat', { hasChatImage: true }],
  ['arkadaki kisiyi sil', 'edit:chat', { hasChatImage: true }],
  ['yaziyi "Kampanya" olarak degistir', 'edit:chat', { hasChatImage: true }],
  ['fotografi kucult', 'agent:image.edit', { files: IMG }],
  ['gorsel studyosunu ac', 'studio:image'],
  ['videoyu yaziya dok', 'stt'],
  ['kopekler neden havlar', 'chat'],
  ['resim yapmayı seviyorum', 'chat'],
  ['resim yapmayi seviyorum', 'chat'],
  ['bu şarkıyı kim söyledi', 'chat'],
  ['quiz nasıl hazırlanır', 'chat'],
  ['makale yazmak için ipuçları', 'chat'],
];

test('Türkçe karakter onarımı: komut sözcükleri düzelir, konu sözcükleri dokunulmaz', () => {
  assert.equal(trRestore('gorsel ciz'), 'görsel çiz');
  assert.equal(trRestore('zihin haritasi cikar'), 'zihin haritası çıkar');
  assert.equal(trRestore('yaziyi Merhaba olarak deistir'), 'yazıyı Merhaba olarak değiştir');
  assert.equal(trRestore('Gorsel Olustur'), 'Görsel Oluştur');
  assert.equal(trRestore('dondurma resmi ciz'), 'dondurma resmi çiz'); /* "döndür" sanılmaz */
  assert.equal(trRestore('su resmi ciz'), 'su resmi çiz'); /* "şu" sanılmaz */
  assert.equal(trRestore('acil durum'), 'acil durum'); /* "açıl" sanılmaz */
  assert.equal(trRestore('on tane soru hazirla'), 'on tane soru hazırla'); /* "ön" sanılmaz */
  assert.equal(trRestore('öndeki nesneyi kaldır'), 'öndeki nesneyi kaldır'); /* doğru yazım aynen kalır */
});

test('konu sözcükleri görsel isteğinde korunur', () => {
  assert.equal(imageRequest(trRestore('dondurma resmi ciz')).subject, 'dondurma');
  assert.equal(imageRequest(trRestore('kahve dukkani icin logo tasarla'))?.subject, 'kahve dukkani için logo');
});

test('yönlendirme derlemi: her cümle doğru yere gider', () => {
  const wrong = [];
  for (const [text, want, ctx = {}] of CORPUS) {
    const got = classify(text, { ...ctx, match: agents.match });
    if (got !== want) wrong.push(`${JSON.stringify(text)} → ${got} (beklenen ${want})`);
  }
  const acc = (1 - wrong.length / CORPUS.length) * 100;
  /* karşılaştırma: Türkçe karakter onarımı kapalıyken kaç cümle doğru gider (yalnız bilgi) */
  const raw = CORPUS.filter(([text, want, ctx = {}]) => classify(text, { ...ctx, match: agents.match, noRestore: true }) === want).length;
  console.log(`derlem: ${CORPUS.length} cümle · onarımsız %${((raw / CORPUS.length) * 100).toFixed(1)} · onarımlı %${acc.toFixed(1)}`);
  if (wrong.length) console.log(`doğruluk %${acc.toFixed(1)} (${CORPUS.length - wrong.length}/${CORPUS.length})\n  ` + wrong.join('\n  '));
  assert.deepEqual(wrong, []);
});

test('düzenleme çözümleyicisi şapkasız yazımı da anlar', () => {
  assert.deepEqual(editRequest(trRestore('fotoyu sola dondur'), { hasImage: true }).ops, [{ op: 'rotate', deg: 270 }]);
  assert.equal(editRequest(trRestore('ondeki nesneyi kaldir'), { hasImage: true }).retouch.target, 'object');
});
