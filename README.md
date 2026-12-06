# Class — tarayıcıda çalışan yerel yapay zekâ stüdyosu

Class, NotebookLM ve Google AI Studio tarzı bir çalışma alanıdır: kaynak yüklersin, not defteri açarsın, kaynaklarınla sohbet edersin; özet, quiz, görsel ve dosya dönüştürme işlerini de sohbetten yönetirsin. Uygulama tamamen tarayıcıda çalışır. Veriler cihazında, IndexedDB içinde tutulur.

Bu depo, [Sansürsüz Lokal AI Stüdyosu - DD:YZ](https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2) projesinin bir fork'udur. Class, upstream güncellemelerine doğrudan bağlı kalmadan kendi yolunu çizer: mevcut devasa masaüstü paketini kopyalamak yerine, onun sunduğu yerel motorları opsiyonel servis olarak kullanır ve ana deneyimi tarayıcıda kurar.

Yeni sürümde eklenen ajan altyapısı, [SoduWork](https://github.com/mdiri-ai/SoduWork) projesinden esinlenilmiştir: görev kaydı, job queue, adapter/harness katmanı, araç kayıt defteri, kabul kriterleri, insan onayı ve zincirlenmiş denetim kaydı. Ancak SoduWork kurmak gerekmez; hiçbir ek program yüklenmeden Class içinde çalışır.

## Neden Class

- Internet varken bir kez aç, PWA olarak indir; evde internet yokken de çalışır.
- Fakir interneti olan ya da interneti olmayan çocuklar için tasarlanmıştır: kaynaklar, notlar, sohbet ve ajan çıktıları cihazda kalır.
- SoduWork benzeri bir ajan/altyapı katmanı vardır; fakat SoduWork'ü ayrıca kurmana gerek yoktur.
- Yerel Class sunucusu varsa görsel üretimi, ses/video dönüştürme, yazıya dökme ve web araması ek araçlarla genişler; yoksa tarayıcıdaki çevrimdışı araçlar devreye girer.
- Model olarak cihazda wllama/WASM, yerel sunucu ya da OpenAI uyumlu API kullanılabilir. Model yoksa çoğu ajan yine çalışır.
- Mobil cihazlarda varsayılan olarak Qwen2.5 1.5B, 2048 bağlam, 420 token ve CPU modu seçilir; WebGPU kapalı başlar.
- Sohbet varsayılan olarak doğrudan modelle çalışır; araçlar düz yazıyla tetiklenir (`görsel üret`, `özet çıkar`, `seslendir`, `web’de ara`, `dosya dönüştür`). `/` komut kutusu kaldırıldı; yazdığın cümle ilgili ajana yönlenir. Aynı anda yalnızca tek işlem çalışır; stüdyo/ajan işleri de aynı sıraya girer. 180 saniye ilerleme olmadan iş otomatik iptal eder; bekleme göstergesi olarak Class mesajının başlığında, “Class” adının hemen yanında küçük dairesel spinner ve saniye sayacı döner (“Yanıt” / ajan etiketi sağda, ⋮ düğmesinin yanında durur), yazının üstüne binmez. Model cevabında sayaç son sözcükten beri geçen süreyi, araç / ajan işinde işin başından beri geçen süreyi sayar. **Durdur** askıda kalan akışı anında bitirir (iOS/Android/macOS/Linux/Windows dâhil); yerel model ilk sözcükte takıldıysa worker güvenle sonlandırılır ve bir sonraki mesajda modeli yeniden yüklemen gerekir. Sayfa kapatılırken veya geri tuşuna basılırken açık işler iptal edilir.
- **Komutlar ve Konular sohbetin içinde:** sabit bir şerit yok.
  - “komutlar” yazınca, üstteki **Konular**’a dokununca ya da “konular” yazınca sohbete kaydırmalı bir şerit mesajı düşer. Üst şeritte ayrıca bir Komutlar sekmesi yoktur. Görünümü Konular şeridiyle aynıdır; istek de sohbette görünür, modele gitmez, onay sorulmaz.
  - Boş sohbette komut şeridi karşılama yazısının içindedir.
  - **Komut şeridi:** zihin haritası çıkar, sesli özet hazırla, bilgi kartları yap, quiz hazırla, … web’de ara. Bir komuta dokununca komut yazılıp gönderilmiş gibi sohbete gider: aynı onay kartı, aynı ajan, cevap da sohbete gelir. Kutuda yazılmış bir taslak varsa ezilmez; bir iş sürerken gönderilmez.
  - **Konu şeridi:** **Yeni sohbet**, önceki sohbetler ve **Düzenle** (silmek için listeyi açar). Bir konuya dokununca o sohbet açılır, açık sohbet Konular’a taşınır. Şerit eskidiyse ve konu artık listede değilse bu açıkça söylenir.
- **Konu görünümü (Blogger şablonundaki gibi):** sohbette bir mesaja dokununca o mesaj ve yanıtları listelenir.
  - Üstte geri düğmesi, “Konu 2 / 5” ve önceki / sonraki konu çizgileri var; arama ve üst şerit bu sırada gizlenir.
  - Kök mesajın altında “N Yanıt” ayracı durur, yanıtlar sırayla ve girintili listelenir. Yanıt yoksa “İlk yanıtı aşağıdaki kutudan gönderebilirsin” yazar.
  - Yazma kutusunun üstünde “@Class konusuna yanıt yazıyorsun” görünür. Gönderilen soru da Class’ın cevabı da konunun içine düşer.
  - Konudaki bir yanıta **Yanıtla** denince yanıt yine aynı konuda kalır ve üstünde alıntısı görünür (Blogger’daki gibi tek kat). ✕ ile konuya yanıta dönülür.
  - Ana sohbette konu yanıtları görünmez. Yanıtı olan mesajın altında “💬 N · N Yanıt · Son yanıt @Class: …” çubuğu durur; Yanıtla düğmesi de konuyu açar.
  - Konuda modele giden geçmiş, kökten önceki mesaj + kök + konunun son yanıtlarıdır. Ana sohbette konu yanıtları modele gitmez.
  - Konu yanıtları cihazda saklanır. Bir mesaj silinince yanıtları da silinir.
- **Sol ray (Blogger şablonundaki `.cmPkr` gibi):** mesajların solunda tek çerçeveli dikey bir grup içinde üç simge var. Eski Tümü / Tepkiler / Alıntılar süzgeç çipleri kaldırıldı; üst şeritte yalnız **＋ Yeni** ve **Konular** kaldı.
  - 💬 **Sohbet:** normal sohbet akışı. Rozet mesaj sayısını gösterir.
  - ⚡ **Son Aktiviteler (N):** bütün mesajlar en yeniden eskiye kart olarak listelenir. Her kartta yazar, saat, defter adı, “Ana Yorum” ya da “Reply” etiketi, tepkiler ve sabitleme durumu görünür. Yanıtlarda kime yanıt verildiği (“↩ @Class: …”) de yazar. Üstteki kutudan yazar, defter ya da mesaj metninde arama yapılır. Karta dokununca sohbete dönülür ve mesaj (gerekirse konusu açılarak) vurgulanır. Bağlantı ve Yanıtla düğmeleri de kartın altındadır.
  - 🌳 **Tartışma Konuları (N Konu):** ana sohbetteki her mesaj bir konu sayılır ve son hareketi olan konu üstte durur. Kartın altında “💬 N · N Yanıt • Son yanıt: @Class” yazar. Karta dokununca konu açılır.
  - Panel açıkken bir şey gönderilirse sohbete dönülür. Seçili simge şablondaki gibi kenarlıklı ve vurgulu görünür (açık temada beyaz zemin + mavi). Ok tuşları, Home ve End ile simgeler arasında gezilebilir. Telefonda ray kaydırırken sabit kalır ve dokunma hedefleri 44 px’tir.
- iOS/Android dâhil tüm platformlarda sanal klavye, güvenli alan (safe-area), 16 px giriş yazısı ve 44 px dokunma hedefleri desteklenir. Eski tarayıcılarda `<dialog>` için yedek, IndexedDB hatalarında anlaşılır uyarı vardır.
- Ayarlar > Veri: Chrome/Edge (Windows, Linux, Android) üzerinde bir klasör seçip onu kalıcı depolama alanı yapabilirsin; seçilen klasöre `class-yedek.json` yazılır ve oradan geri yüklenir. iOS Safari/Firefox'ta keyfi klasör seçimi yoktur, OPFS yedeği kullanılır.

## Hızlı başlangıç

En basit yol, `docs/` klasörünü bir statik sunucuyla yayınlamaktır:

```bash
python3 -m http.server 1420 --directory docs
```

Sonra tarayıcıdan `http://localhost:1420` adresini aç. GitHub Pages üzerinden de yayınlanabilir; `.nojekyll` dosyası hazırdır.

İsteğe bağlı yerel motorları kurmak istersen depo kökündeki `linux.sh`, `mac.sh` veya `windows.bat` betiklerini kullanabilirsin. Bu betikler yalnızca gelişmiş yerel servisler içindir; temel Class deneyimi için gerekli değildir.

## Ne yapabilirsin

### Not defteri ve sohbet

- PDF, metin, Markdown, CSV, HTML, JSON, Word, PowerPoint, Excel, EPUB ve daha fazlasını kaynak olarak ekle.
- Ruby, Python, Java, JavaScript ve Go kaynak dosyalarını dil etiketiyle ekle; arama bunları sınıf/fonksiyon sınırlarına göre böler.
- Kaynakları seç/seçme, sohbette alıntılarla cevap al; kod alıntıları renklendirilmiş blok olarak açılır.
- Özet, ana fikirler, SSS, çalışma rehberi, zihin haritası, bilgi kartları, podcast ve quiz üret.
- Mesajlara tepki ver, yanıtla, sabitle, ara, sesli oku ve `.md` olarak dışa aktar.

### Sohbetten yönet: ajan onayı ve ayarlar

- Yazdığın ya da söylediğin cümle bir ajana gidecekse (görsel, müzik, video, seslendirme, quiz, web…) ajan çalışmadan önce **“Görsel ajanını çağırayım mı?”** kartı çıkar. Kart işi kimin yapacağını da söyler: yerel sunucu, API (hangi model) ya da “bağlı motor yok”. **“tamam”** yazmak ya da Tamam'a dokunmak yeter. Sesli sohbette soru sesli sorulur, “tamam” demen yeter. “hayır” dersen cümle sıradan bir soru olarak sohbet modeline gider.
- Ayarlar yazıyla değişir: “gemini anahtarımı kaydet”, “sağlayıcıyı openrouter yap”, “gemini'ye geç”, “modeli gemini-3.8-flash yap”, “görsel modelini … yap”, “anahtarımı sil”, “sıcaklığı 0.5 yap”, “yanıt uzunluğunu 1200 yap”, “kalıcı depolamayı aç”, “ayarlarımı göster”.
- **API anahtarı sohbete yazılmaz.** Anahtar karttaki parola alanına girilir. Yalnız bu tarayıcıda saklanır; yerel sunucu açıksa onun `app/config/api-providers.json` dosyasına da yazılır. Kaydedince sağlayıcıya sorulup doğrulanır. Sohbet kutusuna yanlışlıkla bir anahtar yapıştırırsan (Gemini `AIza…`, OpenAI `sk-…`, OpenRouter `sk-or-…`, Groq `gsk_…`, Hugging Face `hf_…`) mesaj modele gönderilmez. Geçmişe “[gizli anahtar]” olarak geçer ve anahtar kayıt kartına taşınır.
- Gemini 2.5 modelleri yeni anahtarlara kapalı (HTTP 404). Böyle bir modelde istek bir kez `gemini-3.8-flash` ile yinelenir ve sana söylenir. Görsel için `gemini-3.1-flash-image` kullanılır.

### SoduWork esintili ajanlar

Sohbete doğal dilde yazman yeterli:

| Yazdığın şey | Çalışan ajan | Çevrimdışı davranış |
| :--- | :--- | :--- |
| `görsel üret`, `kayık resmi çiz` | Görsel ajanı | Yerel SD sunucusu yoksa SVG poster motoru çalışır |
| `dosya dönüştür` ve bir dosya ekle | Dosya dönüştürme ajanı | CSV/JSON, JSON/Markdown, HTML/metin, kod dosyaları ve görsel biçimleri tarayıcıda dönüşür |
| `kodunu incele`, `kod analizi` | Kod inceleme ajanı | Ruby, Python, Java, JavaScript ve Go için satır/tanım istatistiği çıkarır |
| `kaynaklardan özet çıkar` | Özet ajanı | Model yoksa metinden çıkarımsal özet üretir |
| `quiz hazırla` | Quiz ajanı | Kaynaklardan çoktan seçmeli sorular üretir |
| `web'de ara` | Araştırma ajanı | Internet yoksa yalnızca yerel kaynaklarda arar |
| `bunu seslendir` | Seslendirme ajanı | Tarayıcının yerel konuşma motorunu kullanır |
| `sesi yazıya dök` | Yazıya dökme ajanı | Yerel Whisper sunucusu gerektirir |

Ajan katmanı arayüz düğmesi olmadan çalışır: tablodaki ifadeleri sohbete yazdığında ilgili ajan kendiliğinden devreye girer, işi yapar ve sonucu aynı sohbete koyar. Motorlar, eklentiler, işler, kabul kriterleri, denetim kayıtları ve yedekler `window.defterAgents` üzerinden yönetilebilir.

Ajan işleri şu durumlardan geçer: `queued` → `running` → `awaiting_review` / `needs_revision` → `done` / `rejected`. Hata ve iptal durumları da kaydedilir. Onay gerektiren işler otomatik kabul edilir; elle karar için `window.defterAgents.review()` kullanılabilir.

Ana sayfadaki **Token kullanımı** kartı; sohbet, stüdyo ve ajan isteklerinde tahmini girdi/çıktı token sayısını gösterir. Sağdaki **Stüdyo** panelindeki **RAM kullanımı** kartı tarayıcının ölçebildiği sayfa/JS yığını belleğini ve cihaz RAM bilgisini canlı gösterir.

### NotebookLM Toolkit (yerel sunucu)

`notebooklm-toolkit` akışı Class ajanlarına taşındı. Kurulum için yerel sunucuyu başlat (`linux.sh` / `mac.sh` / `windows.bat`), ardından `pip install notebooklm-py yt-dlp` ve `notebooklm login` çalıştır. Sohbete şunları yazman yeterli; ayrıca komut gerekmez:

| Yazdığın şey | Yapılan iş |
| :--- | :--- |
| `notebooklm durumu` | `notebooklm` ve `yt-dlp` kurulumunu kontrol eder |
| `playlist listele <URL>` / `kanalı içe aktar <URL>` | Video listeler veya deftere toplu ekler |
| `web linklerini çıkar <URL>` / `linkleri içe aktar <URL>` | Sayfadaki bağlantıları çıkarır / ekler |
| `youtube transkript <URL>` | Alt yazıyı metne çevirir, zaman damgalarını korur |
| `rss içe aktar <URL>` / `rss listele <URL>` | RSS/Atom girdilerini listeler veya ekler |
| `youtube ara <konu>` | Sonuçları getirir, istersen deftere ekler |
| `kanal tara <URL>` | Kanalın playlistlerini tarar |
| `defterlerde ara <kelime>` / `mükerrer tara` / `yedek al` | Defterler arası arama, tekrar tespiti ve JSON yedek |

Uçlar: `GET /api/nlm/status`, `POST /api/nlm/youtube`, `/api/nlm/web-links`, `/api/nlm/transcript`, `/api/nlm/rss`, `/api/nlm/yt-search`, `/api/nlm/channel-scan`, `/api/nlm/notebooks`. Sunucu yoksa ilgili ajan net bir kurulum mesajı gösterir; statik Pages sürümünde sohbet ve yerel araçlar çalışmaya devam eder.

## Kod dosyası desteği

`docs/code.js` Ruby (`.rb`, `.rake`, `.gemspec`), Python (`.py`, `.pyw`), Java (`.java`), JavaScript (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.tsx`) ve Go (`.go`) dosyalarını tanır. Dosya eklendiğinde kaynak listesinde dil etiketi görünür; arama dizini sınıf, fonksiyon, metod ve paket bildirimlerini parça sınırı olarak kullanır. Sohbette üç backtickli kod blokları da aynı renklendirmeyle gösterilir.

Kod dönüştürme ajanı bu dosyaları sözdizimi vurgulu HTML'ye çevirir; `code.inspect` aracı satır sayısı, karakter sayısı ve bulunan tanımları JSON olarak döndürür. Hiçbiri için derleyici, yorumlayıcı ya da ek paket kurulumu gerekmez.

## Ajan altyapısı

`docs/agents/` klasörü bağımsız bir tarayıcı içi motor katmanıdır:

| Dosya | Görev |
| :--- | :--- |
| `util.js` | Metin, dosya, şablon ve yardımcı fonksiyonlar |
| `store.js` | Ayrı `class-agents` IndexedDB deposu; `defter` v3 ile çakışmaz |
| `audit.js` | SHA-256 zincirli, doğrulanabilir olay kaydı |
| `harness.js` | `browser`, `llm`, `server` adaptörleri ve yetenek tespiti |
| `tools.js` | Dönüştürme, görsel, özet, quiz, web, ses ve onay araçları |
| `plugins.js` | Doğal dil tetikleyicileri ve iş akışları |
| `core.js` | Job queue, DAG akışı, iptal, kabul kriterleri, onay ve yedekleme |
| `index.js` | Sessiz bootstrap; eşleşen emirleri otomatik çalıştırır ve `window.defterAgents` API'sini sunar |

Yeni bir eklenti eklemek için:

```js
window.defterAgents.registerPlugin({
  id: 'ornek.ajan',
  name: 'Örnek ajan',
  description: 'Yaptığı iş',
  icon: 'AJ',
  triggers: { any: ['örnek tetikleyici'] },
  workflow: {
    output: 'sonuc',
    nodes: [{ id: 'sonuc', type: 'tool', tool: 'text.write', config: {} }],
  },
});
```

Kullanılabilir araçları `window.defterAgents.tools()` ile, aktif motorları `window.defterAgents.harnesses()` ile görebilirsin.

## Motorlar ve çevrimdışı davranış

- `browser`: her zaman var, hiçbir kurulum istemez. Metin dönüşümleri, SVG poster, tarayıcı TTS, IndexedDB ve yerel kaynak araması burada çalışır.
- `llm`: wllama/WASM, demo veya OpenAI uyumlu API olabilir. wllama/demo çevrimdışıdır; API internet ister.
- `server`: `GET /api/health` ile algılanır. Varsa `POST /api/llm/chat`, `POST /sdapi/v1/txt2img`, `POST /api/convert/media`, `POST /api/web-search` ve ses servisleri kullanılır.
- `rust`: `GET /api/perf/health` ile algılanır. Varsa token sayımı, bağlam sıkıştırma ve hızlı kaynak sıralaması bu serviste yapılır; yoksa aynı iş tarayıcıda JavaScript ile yapılır.

Yerel sunucu yoksa bu servisler çağrılmaz; ilgili ajan çevrimdışı yedeğe düşer ya da net bir hata mesajı gösterir.

## Görsel üretimi (“dağ resmi çiz”)

Sohbete “dağ resmi çiz” gibi bir istek yazınca Görsel ajanı çalışır ve sonuç sohbette görsel olarak görünür. Görsel şu sırayla üretilir:

1. **Yerel sunucu açıksa** (`windows.bat` / `linux.sh` / `mac.sh`): `POST /api/images/generate`.
   - Önce yerel Stable Diffusion (sd.cpp) ya da OpenVINO modeli kullanılır; model Stüdyo › Modeller'den indirilir (SD-Turbo ≈1.6 GB).
   - Yerel model yoksa `.env` dosyasında tanımlı **OpenAI uyumlu bulut sağlayıcı** kullanılır. Anahtar yalnız sunucuda kalır.
2. **Sunucu yoksa:** Ayarlar › Yapay zekâ motoru › API'de seçilen görsel modeli (tarayıcıdan çağrılır).
3. **Hiçbiri yoksa:** sahte görsel üretilmez; sohbette ne gerektiğini söyleyen bir hata çıkar. Çevrimdışı SVG poster yalnız açıkça “… posteri hazırla” denince yapılır.

Bulut sağlayıcıyı açmak için `.env.example` dosyasını `.env` olarak kopyala ve sunucuyu yeniden başlat. `.env` okuma Node 20.12+ ister; daha eski Node'da aynı değişkenleri ortamda tanımla.

| Değişken | Gerekli | Açıklama |
| --- | --- | --- |
| `CLASS_IMAGE_API_KEY` | evet | Sağlayıcı anahtarı (yalnız sunucuda; yanıtlara ve loglara yazılmaz) |
| `CLASS_IMAGE_MODEL` | evet | Ör. `gpt-image-1`, `dall-e-3` |
| `CLASS_IMAGE_API_BASE` | hayır | Varsayılan `https://api.openai.com/v1` |
| `CLASS_IMAGE_SIZE` | hayır | Varsayılan `1024x1024` |
| `CLASS_IMAGE_TIMEOUT_MS` | hayır | Varsayılan `120000` |

**Sunucunun davranışı:**

- **Doğrulama:** boş, 1000 karakterden uzun ya da denetim karakteri içeren istem 400 alır.
- **Eşzamanlılık:** aynı anda tek üretim yapılır; ikinci istek 429 alır.
- **Sağlayıcı hataları:**
  - Zaman aşımı 504 döner.
  - Hız sınırında (429) kısa bekleme süresinde bir kez yeniden denenir; değilse `Retry-After` ile 429 döner.
  - Anahtar reddi, içerik reddi ve diğer sağlayıcı hataları kullanıcıya anlaşılır Türkçe mesajla döner. Sağlayıcının ham yanıtı yalnız sunucu loguna, anahtar maskelenerek yazılır.
- **Sağlayıcı yoksa:** `503 NO_IMAGE_PROVIDER` döner.

## Rust hızlandırma (opsiyonel)

Class'ın temel deneyimi kurulum gerektirmez. İstersen `scripts/rust/class-perf` klasöründeki bağımlılıksız Rust servisini çalıştırabilirsin:

```bash
cd scripts/rust/class-perf
cargo run --release
```

Servis yalnızca `127.0.0.1:18080` üzerinde dinler. Node sunucusu `docs/` arayüzüne `GET /api/perf/health`, `POST /api/perf/tokenize`, `POST /api/perf/compact` ve `POST /api/perf/search` yollarını aynı kökenden sunar. Arayüz servisi otomatik algılar; RAM kartında `Rust hazır` yazar. Servis kapalıysa hiçbir şey bozulmaz: token kullanımı, bağlam sıkıştırma ve hızlı arama tarayıcıda çalışmaya devam eder.

Bu katman, [Odysseus](https://github.com/pewdiepie-archdaemon/odysseus-1) projesindeki bağlam bütçeleme ve token muhasebesi fikirlerinden ilham alır; AGPL kaynak kodu kopyalanmaz. Class MIT lisansını korur.

Ajanlar için yeni araçlar: `perf.tokenize`, `perf.compact`, `perf.search`. Sohbette `bağlamı sıkıştır` veya `hızlı ara` dersen ilgili ajan Rust servisi varsa onu, yoksa tarayıcı yedeğini kullanır.

## Veri ve gizlilik

- Class sohbeti, notlar, kaynaklar ve çıktılar `defter` IndexedDB veritabanındadır.
- Ajan işleri, olaylar, onaylar ve meta veriler ayrı `class-agents` veritabanındadır.
- Denetim kaydı her olayın özetini ve zincir hash'ini saklar; `window.defterAgents.verifyAudit()` ile doğrulanabilir.
- Web araması açıkça istendiğinde çalışır. Internet yoksa arama yerel kaynaklara döner.
- Ajan yedekleri Ajanlar panelinden JSON olarak indirilebilir ve geri yüklenebilir.

## Klasör yapısı

```text
class/
├── docs/                 # Tarayıcı uygulaması ve PWA
│   ├── app.js            # Ana uygulama, sohbet ve köprü
│   ├── perf.js           # Rust/JS hızlandırma adaptörü
│   ├── code.js           # Ruby/Python/Java/JS/Go algılama ve renklendirme
│   ├── hub.js            # Yerel stüdyo servisleri
│   ├── coi-sw.js         # Service worker
│   └── agents/           # SoduWork esintili ajan altyapısı
├── scripts/server/       # Opsiyonel Node.js sunucusu
├── scripts/rust/         # Opsiyonel bağımlılıksız Rust perf servisi
├── scripts/search/       # PDF/DOCX/EPUB vb. metin çıkarma
├── tests/                # Ajan, kullanım, hızlandırma ve kod dili testleri
├── linux.sh / mac.sh / windows.bat
└── README.md
```

## Geliştirme ve test

Node.js 18 veya üzeri yeterlidir.

```bash
node --test tests/*.test.mjs
```

Testler dönüşüm araçlarını, denetim zincirini, adapter tespitini, görsel ajanını, dosya dönüştürme ajanını, Rust/JS hızlandırma yedeğini, kod dili algılamayı ve yedek aktarımını kapsar. Tarayıcı kodu ESM modülleridir; `docs/agents/` içinde `npm install` gerekmez.

Kaynak ekleme akışının tarayıcı testi (Playwright kurulu olmalı; ağ istekleri taklit edilir, gerçek Crossref/OpenAlex'e gidilmez):

```bash
node --test tests/e2e/sources.e2e.mjs
E2E_DEVICE=phone node --test tests/e2e/sources.e2e.mjs
```

Bu test başarılı kaydı ve hata senaryolarını (IndexedDB yazamıyor, DOI servisi 503 / ağ yok / 404, silme hatası) dener; girilen bilginin kaybolmadığını ve hayalet kaynak oluşmadığını doğrular.

### Torrent (kendi dosyaların)

- **Dönüştür › Torrent** (ya da sohbette dosyaları ekleyip “torrent yap”): seçtiğin dosyalardan veya klasörden `.torrent` dosyası ve magnet bağlantısı üretilir. Parmak izleri (SHA-1) tarayıcıda hesaplanır, dosyalar cihazdan çıkmaz. İzleyici, web kaynağı (BEP 19), açıklama ve özel torrent seçilebilir.
- **Oku:** `.torrent` dosyasının ya da magnet bağlantısının içindeki ad, dosyalar, boyut, bilgi kimliği ve izleyiciler gösterilir. Sohbete `.torrent` ekleyip “içinde ne var” yazmak da olur.
- Class torrent indirmez ve paylaşmaz (seed etmez). Paylaşmak için üretilen dosyayı bilgisayarındaki torrent istemcisinde (qBittorrent, Transmission…) dosyaların bulunduğu klasörle açarsın. Yalnız paylaşma hakkın olan dosyalar için kullan.

```bash
node --test tests/e2e/torrent.e2e.mjs
```

### Wayback arşivi (Internet Archive) — her şey sohbetten

Ayrı bir form yok; Wayback'in her işi sohbete yazılır. Sohbete **“wayback”** yazınca (onay sormadan) kısa yardım gelir.

- **İndir:** “example.com’u wayback’ten indir” → sitenin en yeni arşivi ZIP olarak sohbete düşer.
  - Tarih: “example.com’un 2015 halini indir”, “Mart 2015”, “01.03.2015”, “en eski halini”.
  - Türler: “pdf’leriyle”, “görselleriyle”, “ses ve videolarıyla”, “yalnız sayfaları”, “her şeyiyle”. “PDF’leri indir” yalnız belgeleri alır.
  - Sınır: “en fazla 500 dosya” (yazmazsan 150, en çok 1000). Tek sayfa için: “yalnız bu sayfayı”. Dosyaları olduğu gibi bırakmak için: “bağlantıları düzeltme”.
  - Yanıt hangi seçeneklerin kullanıldığını yazar. Altındaki **Ana sayfayı kaynaklara ekle** düğmesi indirilen sayfayı künyesiyle kaynak yapar.
- **Tarihler:** “example.com wayback’te hangi tarihler var” (ya da “arşiv kopyalarını listele”, “ne zaman arşivlenmiş”). Kopyalar yıllara göre listelenir (günde bir kopya sayılır), ilk ve son tarihle birlikte.
- **Kaynak ekle:** “example.com’un 2015 arşivini kaynak ekle”, “bu sayfanın arşivini kaynak ekle” ya da `web.archive.org/web/…` bağlantısı + “kaynak ekle”.
  - Sayfanın arşiv kopyası metniyle kaynak olur. Künyesi “web sayfası”, bağlantısı kalıcı arşiv adresi; metnin başında asıl adres ve arşiv tarihi yazar.
  - Kaynak ekle penceresine arşiv bağlantısı yapıştırmak da olur.
- **Adres yazmadan:** “2010 halini indir”, “hangi tarihler var” gibi isteklerde sohbetteki son site kullanılır. Hiç adres yoksa sorar.
- **ZIP içeriği:** `WAYBACK-BILGI.txt` ve `wayback-liste.csv`, her dosyanın asıl adresini, arşiv zamanını ve arşiv bağlantısını listeler. Alınamayan dosyalar da `WAYBACK-BILGI.txt`’de yazılıdır.
  - İndirilen dosyalar arasındaki bağlantılar çevrimdışı açılacak biçimde düzeltilir; sayfanın kodlaması bozulmaz.
  - İndirilmeyen aynı site sayfaları arşivdeki kopyaya gider.
- **Ağ:** Önce tarayıcıdan doğrudan web.archive.org’a gidilir. Tarayıcı ulaşamazsa (CORS/ağ) Class yerel sunucusunun `/api/wayback` ucu kullanılır.
  - Bu uç yalnız web.archive.org’un arşiv listesini ve kopyalarını aktarır; yönlendirmeler de arşivde kalmalıdır.
  - Arşivi yormamak için dosyalar ikişer ikişer iner; 429/503’te beklenir.
  - Yerel ağ / IP adresleri reddedilir.
- İçerik asıl sahiplerine aittir; kişisel arşiv, araştırma ve alıntı için kullan.
- Bu ortamda gerçek web.archive.org denenemedi (ağ kapalı); testler sahte arşivle yapılır. Doğrulanmadı:
  - tarayıcının web.archive.org’a doğrudan (CORS ile) ulaşıp ulaşamadığı;
  - CDX’in `collapse=timestamp:8` ile gerçek yanıtı.

```bash
node --test tests/wayback.test.mjs tests/e2e/wayback.e2e.mjs
```

### Kaynaklar ve atıflar

- Kaynaklar tarayıcının IndexedDB deposunda, yalnız bu cihazda saklanır; ekleme, düzenleme, silme (geri alınabilir), arama ve listeleme bu depo üzerinden çalışır. Yazma başarısız olursa form açık kalır ve hata yazılır.
- Künye bilgisi yalnız kullanıcıdan, DOI sorgusundan (Crossref; bulunamazsa OpenAlex) ya da araştırma kipindeki makale kaydından gelir; boş alanlar tahminle doldurulmaz.
- Kaynakça biçimleri: APA 7, MLA 9, Chicago (yazar-tarih), Harvard, IEEE, ayrıca BibTeX ve RIS dışa aktarımı. Biçimler yaygın kaynak türlerini kapsar; editör, çevirmen ve baskı bilgisi desteklenmez, teslimden önce dergi/kurum kurallarıyla karşılaştırın.

### Kaynak ekle ↔ sohbet (aynı komutlar, eş zamanlı)

- **Kaynak ekle** penceresinde tek bir kutu var. Ne yapıştırırsan yazdıkça ne olduğunu söyler: DOI (künye Crossref’ten, yoksa OpenAlex’ten), magnet (torrentin kimliği ve izleyicileri), `web.archive.org` bağlantısı (arşiv kopyası), web adresi (sayfanın metni), künye satırı (dolu künye formu açılır), uzun metin (not) ya da kısa bir konu (Vikipedi’de / yerel sunucuyla web’de aranır, seçtiklerin tam metniyle eklenir). Dosya alanı `.torrent` dosyalarını da alır (içindekiler listesi kaynak olur; dosyalar indirilmez).
- Aynı işler sohbette yazıyla yapılır: yalnız bir DOI yapıştırmak ya da **“10.1038/… kaynak ekle”**, **“magnet:… kaynaklara ekle”**, **“künye: Soyad, A. (2020). Başlık. Dergi, 3(1), 1–9.”**, ekli `.torrent` + **“kaynaklara ekle”**. Yalın magnet yapıştırınca bilgisi yazılır ve altında **Kaynaklara ekle** düğmesi çıkar.
- **DOI / künye yalnız sohbetten:** Kaynaklar panelinde ayrı “DOI / künye” düğmesi yok.
  - Sohbete **“doi”** ya da **“künye”** (ya da “doi ile kaynak ekle”, “künye nasıl girilir”) yazınca onay sormadan kısa yardım gelir.
  - **“künyeyi elle gir”** alanları tek tek doldurduğun formu açar.
  - Okunamayan bir **“künye: …”** satırı tahminle doldurulmaz; form o satır başlık alanında olacak şekilde açılır.
  - Kaydedilen kaynak sohbete yazılır.
  - “DOI nedir?” gibi sorular yardım sayılmaz, modele gider.
  - Satır “künye:” ile başlıyorsa içinde DOI olsa da “kaynak ekle” yazmak gerekmez.
- **Eş zamanlama:** pencereden, dosyayla ya da keşiften eklenen her kaynak sohbete tek satır olarak düşer (art arda eklenenler tek mesajda toplanır); sohbetten eklenenler anında Kaynaklar listesinde görünür.
- **“Kaynakları torrent olarak paylaş”**: defterdeki açık kaynakların metni (her biri bir `.txt`), `BENIOKU.txt` ve künyesi olanlar için `KAYNAKCA.txt` (APA) bir klasörde toplanır; `.torrent` ve aynı klasörün ZIP’i sohbete düşer. ZIP’i açıp `.torrent`’i torrent istemcinde o klasörün üst klasörüyle açınca paylaşım başlar. Class kendisi paylaşmaz; yalnız paylaşma hakkın olan içerik için kullan.
- DOI servisi yanıt vermezse ve satırda künye de yazılıysa kaynak yazdığın satırdan eklenir ve bu sohbette belirtilir; yalın DOI’de anlaşılır hata verilir, uydurma kaynak oluşmaz. Künye satırı çözümleyicisi APA benzeri tek satırları okur, okuyamadığı satırda tahmin yürütmez.
- Testler Crossref ve Vikipedi yanıtlarını taklit eder; canlı servislerle bu akış bu ortamda **doğrulanmadı**.

```bash
node --test tests/srcadd.test.mjs tests/e2e/srcadd.e2e.mjs
```

## Blogger ve başka bir siteye taşıma

Uygulama `docs/` altında bağımsız ESM modüllerinden oluşur; sunucu mantığı opsiyoneldir. Blogger’a taşırken `docs/` klasörü statik olarak yayınlanır, tema şablonuna tek bir kapsayıcı (`<div id="class-root">`) ve `app.js` girişi konur. Veri katmanı IndexedDB, dil metinleri arayüzde Türkçe ve ajan tetikleyicileri düz metin olduğu için çeviri eklenti tetikleyicileri ve `CFG.sys` üzerinden yapılabilir; sunucu uçları (`/api/llm/*`, stüdyo uçları) yalnızca yerel kurulumda gerekir, bulunmadığında tarayıcı içi yedekler çalışır. Bu nedenle özellikleri Blogger sayfasına eklemek için yeniden yazmak yerine modülleri kopyalayıp kök seçicisini değiştirmek yeterlidir.

## Upstream ile ilişki

Bu proje upstream Sansürsüz Lokal AI Stüdyosu'nun kaynak kodundan türetilmiştir. Class'ın kendi yolu:

- Masaüstü kurulumunu zorunlu hale getirmez.
- Ana veri katmanı tarayıcı IndexedDB'dir.
- Upstream'in yerel motorlarını yalnızca opsiyonel servis olarak kullanır.
- Sunduğu ajan altyapısını doğrudan kopyalamaz; aynı fikirleri tarayıcıya uyarlar.

Bu sayede upstream güncellemeleri gelse bile Class'ın temel davranışı bozulmaz.

## GodMode AI Çalışma Alanı (`docs/godmode.js` + `server/godmode_gateway.py`)

`CLASS` içine `smol-ai/GodMode`, `google-research/harness2`, `JustVugg/colibri`, `CodebuffAI/freebuff`, `ErgoAI` ve `Deepgram` mimarilerinden esinlenen ancak `CLASS` Plus arayüzüne ve tek depo yapısına uyarlanmış çok panelli AI çalışma alanı eklendi:

- **Çok Panelli Süper İstem (Ctrl+Shift+G veya üst çubuk `GodMode`):** Aynı istemi veya seçili iş akışını (`Genel Sohbet`, `Kod Üret`, `Kodu Açıkla`, `Hata Ayıkla`, `Birim Test Yaz`) birden fazla sağlayıcıya paralel gönderir.
- **Harness Stratejileri & Prompt Critic:** `Standart`, `Kısa ve Net`, `Adım Adım`, `Eleştirel İnceleme` sistem istemleri ve gönderim öncesi `Prompt Critic` iyileştirme puanlaması.
- **Bağlam Ekleme:** Aktif defter kaynakları ve yerel dosya yükleme (`contextFiles`) ile kod/metin bağlamı eklenir.
- **Deepgram Sesli Giriş/Çıkış:** `DEEPGRAM_API_KEY` ayarlıysa `/api/deepgram/stt` ve `/api/deepgram/tts` üzerinden resmi Deepgram API kullanılır; anahtar yoksa güvenli tarayıcı Speech/Mock yedeğine düşer.
- **Kota ve Sınır Yönetimi:** Sağlayıcı `429` kota/haftalık sınır hatalarını atlatmaya çalışmaz; kullanıcıya anlaşılır hata ve güvenli alternatifler (`Mock Moda Geç`, `Tarayıcı GGUF`, `Ollama`) sunar.
- **Veri Saklama & Güvenlik:** API anahtarları yalnızca sunucu ortam değişkenlerinden (`.env`) okunur ve ön yüze aktarılmaz. Konuşma geçmişi yalnızca kullanıcının tarayıcısında (`localStorage`) tutulur; Python ağ geçidi durum tutmaz. Lisans atıfları için [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) dosyasına bakın.

### Çalıştırma ve Ortam Değişkenleri

```bash
cp .env.example .env
# İsteğe bağlı olarak .env içine kendi anahtarlarınızı ekleyin (boş bırakılırsa Mock mod çalışır)
python3 server/godmode_gateway.py --host 127.0.0.1 --port 8787
```

Tarayıcıda `http://127.0.0.1:8787/` adresini açın.

### Python Testleri

```bash
python3 -m unittest discover -s tests_py -v
```

## Lisans

MIT. Ayrıntılar için `LICENSE` dosyasına bak.
