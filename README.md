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
- Kaynakları seç/seçme, sohbette alıntılarla cevap al.
- Özet, ana fikirler, SSS, çalışma rehberi, zihin haritası, bilgi kartları, podcast ve quiz üret.
- Mesajlara tepki ver, yanıtla, sabitle, ara, sesli oku ve `.md` olarak dışa aktar.

### SoduWork esintili ajanlar

Sohbete doğal dilde yazman yeterli:

| Yazdığın şey | Çalışan ajan | Çevrimdışı davranış |
| :--- | :--- | :--- |
| `görsel üret`, `kayık resmi çiz` | Görsel ajanı | Yerel SD sunucusu yoksa SVG poster motoru çalışır |
| `dosya dönüştür` ve bir dosya ekle | Dosya dönüştürme ajanı | CSV/JSON, JSON/Markdown, HTML/metin, görsel biçimleri tarayıcıda dönüşür |
| `kaynaklardan özet çıkar` | Özet ajanı | Model yoksa metinden çıkarımsal özet üretir |
| `quiz hazırla` | Quiz ajanı | Kaynaklardan çoktan seçmeli sorular üretir |
| `web'de ara` | Araştırma ajanı | Internet yoksa yalnızca yerel kaynaklarda arar |
| `bunu seslendir` | Seslendirme ajanı | Tarayıcının yerel konuşma motorunu kullanır |
| `sesi yazıya dök` | Yazıya dökme ajanı | Yerel Whisper sunucusu gerektirir |

Ajan katmanı arayüz düğmesi olmadan çalışır: tablodaki ifadeleri sohbete yazdığında ilgili ajan kendiliğinden devreye girer, işi yapar ve sonucu aynı sohbete koyar. Motorlar, eklentiler, işler, kabul kriterleri, denetim kayıtları ve yedekler `window.defterAgents` üzerinden yönetilebilir.

Ajan işleri şu durumlardan geçer: `queued` → `running` → `awaiting_review` / `needs_revision` → `done` / `rejected`. Hata ve iptal durumları da kaydedilir. Onay gerektiren işler otomatik kabul edilir; elle karar için `window.defterAgents.review()` kullanılabilir.

Ana sayfadaki **Token kullanımı** kartı; sohbet, stüdyo ve ajan isteklerinde tahmini girdi/çıktı token sayısını gösterir. Sağdaki **Stüdyo** panelindeki **RAM kullanımı** kartı tarayıcının ölçebildiği sayfa/JS yığını belleğini ve cihaz RAM bilgisini canlı gösterir.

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
| `index.js` | Sessiz bootstrap; eşleşen emirleri otomatik çalıştırır |
| `index.js` | Bootstrap ve `window.defterAgents` API'si |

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

Yerel sunucu yoksa bu servisler çağrılmaz; ilgili ajan çevrimdışı yedeğe düşer ya da net bir hata mesajı gösterir.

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
│   ├── hub.js            # Yerel stüdyo servisleri
│   ├── coi-sw.js         # Service worker
│   └── agents/           # SoduWork esintili ajan altyapısı
├── scripts/server/       # Opsiyonel Node.js sunucusu
├── scripts/search/       # PDF/DOCX/EPUB vb. metin çıkarma
├── tests/agents.test.mjs # Ajan motoru testleri
├── linux.sh / mac.sh / windows.bat
└── README.md
```

## Geliştirme ve test

Node.js 18 veya üzeri yeterlidir.

```bash
node --test tests/*.test.mjs
```

Testler dönüşüm araçlarını, denetim zincirini, adapter tespitini, görsel ajanını, dosya dönüştürme ajanını ve yedek aktarımını kapsar. Tarayıcı kodu ESM modülleridir; `docs/agents/` içinde `npm install` gerekmez.

## Upstream ile ilişki

Bu proje upstream Sansürsüz Lokal AI Stüdyosu'nun kaynak kodundan türetilmiştir. Class'ın kendi yolu:

- Masaüstü kurulumunu zorunlu hale getirmez.
- Ana veri katmanı tarayıcı IndexedDB'dir.
- Upstream'in yerel motorlarını yalnızca opsiyonel servis olarak kullanır.
- Sunduğu ajan altyapısını doğrudan kopyalamaz; aynı fikirleri tarayıcıya uyarlar.

Bu sayede upstream güncellemeleri gelse bile Class'ın temel davranışı bozulmaz.

## Lisans

MIT. Ayrıntılar için `LICENSE` dosyasına bak.
