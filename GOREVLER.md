# Class Görevler — kabul kriterli kodlama akışı

Görevler ekranı serbest sohbetin yanında yapılandırılmış bir geliştirme akışı sunar:

```
görev + kabul kriterleri
  → uygulayıcı model değişiklik önerir (FILE / SEARCH / REPLACE blokları)
  → değişiklik çalışma alanına geri alınabilir biçimde uygulanır
  → testler (senin yazdığın komut, senin onayınla)
  → bağımsız inceleme (ayrı bağlam; mümkünse ayrı model) — her kriter için somut kanıt
  → geçmezse gerekçeler kaybolmadan düzeltme turu (otomatik en fazla 3 tur)
  → sen onaylarsın (değişiklik kalır) ya da reddedersin (tüm turlar geri alınır)
```

İş/denetçi ayrımı, açık kabul kriterleri, başarısız inceleme sonrası düzeltme, insan onayı ve denetlenebilir kayıt fikirleri [SoduWork](https://github.com/mdiri-ai/SoduWork)'ten esinlenildi; kod alınmadı.

## Açma

- Sol çekmece → **Araçlar → Görevler**
- Sohbete `görev: <ne yapılacak>` yaz → ekran, görev metni doldurulmuş olarak açılır.

## Çalışma alanları

| Alan | Ne zaman | Testler | Onay |
| --- | --- | --- | --- |
| **Yerel depo** | Class yerel sunucudan açıldıysa (`linux.sh` / `mac.sh` / `windows.bat`, `http://127.0.0.1:1420`) ve bir git deposunun tam yolu bağlandıysa | Senin yazdığın komut depo klasöründe çalışır | Dosyalar diskte kalır |
| **Not defteri kaynakları** | Sunucu yoksa (GitHub Pages, telefon) | Çalıştırılamaz — ekranda “Test çalıştırılmadı” ve nedeni yazar | Son içerik defterin kaynağına yazılır |

### Yerel depo güvenlik sınırları (`scripts/server/workspace.cjs`)

- Sunucu yalnız `127.0.0.1`'e bağlanır; başka sitelerden gelen istekler (`Sec-Fetch-Site: cross-site`) mevcut origin denetimiyle reddedilir.
- Yalnız **açılmış git depolarına** erişilir; dosya sistemi kökü ve ev klasörünün kendisi açılamaz.
- Yol kaçışı reddedilir: mutlak yol, `..`, sembolik bağla depo dışına çıkma, `.git/`.
- Her yazımdan önce özgün içerik **anlık görüntü** olarak `app/config/workspace-snapshots/` altına kaydedilir; sunucu yeniden başlasa da “Reddet ve geri al” tüm turları geri alır, görevin açtığı yeni dosyaları siler. Var olan dosya silinmez.
- Model dosyayı okuduktan sonra dosya değiştiyse (SHA-256) yazma **409** ile reddedilir.
- **Test komutunu model değil sen yazarsın**; görev başlamadan önce onay istenir. Komut kabukta çalışır, varsayılan 5 dk zaman aşımı vardır; “Durdur” ve zaman aşımı süreç grubunu sonlandırır.
- Model çıktısı asla komut olarak çalıştırılmaz; yalnız düzenleme blokları olarak ayrıştırılır ve depo içine yazılır.

## Modeller

Görevler Class'ın mevcut model seçimini kullanır (Ayarlar → Yapay zekâ motoru); ayrı bir çalışma zamanı yoktur.

| Motor | Uygulayıcı | İnceleyici |
| --- | --- | --- |
| API (OpenAI uyumlu: Gemini, OpenAI, OpenRouter, Groq, Ollama, LM Studio, Diğer = kendi adresin) | Ayarlar'daki model | Görevler ekranında **aynı sağlayıcıdan başka bir model adı** yazılabilir; boşsa aynı model, ayrı bağlam |
| Yerel sunucu (llama-server) | Sunucudaki model | Aynı model, ayrı ve temiz bağlam |
| Tarayıcı (wllama) | Yüklü GGUF | Aynı model, ayrı ve temiz bağlam |
| Demo / model yok | — | Görev başlatılamaz (ekran açıkça söyler) |

İnceleyici uygulayıcının sohbetini görmez: yalnız görev, kriterler, toplam diff ve test çıktısını alır. Her kriter için JSON karar ve kanıt döndürmek zorundadır; “iyi görünüyor” gibi belirsiz ya da 15 karakterden kısa gerekçeler **geçersiz sayılır**, eksik kriter başarısız sayılır, başarısız test hiçbir kriterle geçirilemez.

### Yetenek etiketleri (yalnız doğrulanmış olan işaretlenir)

- **Metin üretimi / Akış:** “Bağlantıyı test et” küçük bir akışlı istek gönderir; yanıt gelirse ✓ ve gecikme kaydedilir. Test yapılmadan `?` görünür.
- **Araç çağrısı, görüntü/ses girişi:** bu ekran kullanmaz; `?` (doğrulanmadı) olarak kalır, seçilebilir gibi sunulmaz.
- **Canlı ses:** bu sürümde yok (üstü çizili). Aşağıdaki matrise bak.

### Yerel model bağlama

- **Yerel sunucu:** `linux.sh` / `mac.sh` / `windows.bat` → Ayarlar → Yerel sunucu → model seç.
- **OpenAI uyumlu yerel uç nokta** (LM Studio, llama-server, Ollama'nın `/v1` uç noktası): Ayarlar → API → adres `http://127.0.0.1:<port>/v1`. Class yerel adreslerde system mesajını ilk kullanıcı mesajına katlar ve rolleri sıraya sokar (Gemma gibi Jinja şablonlarının “roles must alternate” hatasına karşı, `docs/roles.js`). Tarayıcıdan yerel sunucuya erişim için sunucunun CORS izni vermesi gerekir (ör. Ollama'da `OLLAMA_ORIGINS`). **Bu oturumda Ollama ve LM Studio ile denenmedi**; llama-server ve taklit OpenAI uyumlu API ile denendi.
- API anahtarları yalnız tarayıcının yerel ayarında (`class-cfg`) durur; görev kayıtlarına, denetim kaydına ya da hata mesajlarına yazılmaz.

## Birden çok modelle karşılaştırma

API motorunda görev formundaki **Karşılaştır** alanına ikinci bir model adı yazılırsa ilk tur iki modelle yapılır:

- İki modelin planı ve diff'i yan yana gösterilir; dosyalara henüz dokunulmaz.
- Hangi model ne üretti açıkça görünür.
- Seçtiğin aday uygulanır, test edilir ve bağımsız incelemeden geçer.
- Turda adaylar ve seçilen model kaydedilir; denetim kaydına `round.candidates` ve `round.chosen` yazılır.

Yerel sunucu ve tarayıcı motorunda tek model olduğu için alan kapalıdır ve nedeni yazılıdır.

## Kayıtlar

- Görevler ayrı bir IndexedDB veritabanında (`class-tasks`) tutulur; her turun uygulayıcı/inceleyici modeli, planı, diff'i, test komutu/sonucu, inceleme kararları ve ham model çıktısı saklanır.
- Olaylar (`task.created`, `round.implemented`, `round.tested`, `round.reviewed`, `task.approved` / `task.rejected`, …) ajanlarla aynı **hash zincirli denetim kaydına** yazılır; görev ekranında “Denetim kaydı” altında görünür.
- “Yama indir (.patch)” toplam diff'i `git apply` ile uygulanabilir biçimde indirir.

## Model seçimi (sohbet kutusunda “Model”)

Google AI Studio'daki model listesi görünümü ve Google Edge Gallery özellikleri:

- **Arama ve kategoriler:** Tümü, Öne çıkan, Sohbet, Yerel, API, Gemma, Canlı, Görsel, Video, Ses, Müzik, Ajanlar.
- **Kartlar:** ad, kimlik, rozetler, açıklama ve boyut. Fiyat, bağlam ve çıkış tarihi yalnız sağlayıcı verirse görünür (ör. OpenRouter `/models`). Yıldızla, kimliği kopyala, model sayfası.
- **Kaynaklar:**
  - Tarayıcı GGUF'ları (Edge Gallery hafif paketi, “İndir ve kullan”).
  - Yerel sunucudaki modeller (“Kullan”).
  - API sağlayıcısının `/models` listesi (“Kullan”).
  - Stüdyo modelleri ve ajanlar.
- **Hızı ölç:** seçili modelle gerçek bir istek gönderir, token/sn'yi bu cihazda ölçer ve kaydeder.
- **Görüntü girişini test et:** yalnız API modelinde çalışır. “73” yazan bir görsel gönderilir; model okursa görüntü girişi doğrulanır. Ancak o zaman sohbete eklenen görseller (kamera / ekran karesi dahil) modele gider.
- **Kendi GGUF dosyamı içe aktar, API sağlayıcısı ekle.**

## Sohbet ekleri

- **Model okur:** Kaynaklar panelinin okuduğu her şey; PDF, TXT/MD/CSV/HTML/JSON, DOCX/PPTX/XLSX/ODT/EPUB ve kod dosyaları.
- **Ses ve video:** Whisper ile yazıya dökülür; yerel sunucu ya da API'de yazıya dökme modeli gerekir.
- **Görseller:** yalnız görüntü girişi doğrulanmış bir API modeline gider. Aksi hâlde ekte “model görmez” yazar.

## Sesli sohbet, kamera ve ekran (sohbet kutusunda mikrofon / ekran / kamera)

- **Mikrofon:** modüler sesli sohbet.
  - Dinler, susunca Whisper'a gönderir. Yazıya dökme yoksa tarayıcının konuşma tanıması (tr-TR) kullanılır.
  - Cümle sohbete yazılmış gibi işlenir; araçlar ve ajanlar da çalışır.
  - Cevap Türkçe sesle okunur: Ses stüdyosu ya da API TTS, ikisi de yoksa tarayıcı sesi. Sonra yeniden dinler.
  - **Söz kesme:** konuşurken mikrofona ya da “Kes”e bas.
  - **Tam çift yönlü değildir:** konuşurken dinlemez. Çubukta bu yazar ve Canlı kategorisine bağlantı verir.
- **Kamera / Ekran:** tek kare alınıp sohbet kutusuna ek olarak eklenir; akış hemen kapatılır.
- **Gizlilik:**
  - İzin yalnız düğmeye basınca istenir.
  - İzin verilmezse hiçbir şey başlatılmaz ve nedeni yazılır.
  - Ses yalnız yazıya dökülene kadar bellekte tutulur; kalıcı kayıt yoktur. Kapatınca mikrofon bırakılır.
- **Denetleyici:** `docs/voice.js` (dinle → cevap → konuş, söz kesme, izin reddi, hata). Testler: `tests/voice.test.mjs`.

## Hızlı başlatmalar

| Düğme | Ne yapar | Gerekir |
| --- | --- | --- |
| Kod tabanını keşfet | Dosya ağacı + seçili dosyalarla mimari özeti; dosyaya dokunmaz | Model |
| Hata ayıkla | Hata görevi şablonu ve kriterleri | — |
| Değişiklikleri incele | `git diff HEAD`'i inceleyici modele kriterlerle inceletir | Yerel depo |
| Özellik planla | Özellik görevi şablonu ve kriterleri | — |
| Testleri çalıştır | Test komutunu onayınla çalıştırır, çıktıyı gösterir | Yerel depo |

## Testler

```bash
node --test tests/*.test.mjs
```

- `tests/devtask.test.mjs` — Myers diff, düzenleme blokları, yol güvenliği, kriter/inceleme doğrulama, uygula → incele → düzelt → onay/ret döngüsü, iptal ve model hatası (çevrimdışı, sahte modeller).
- `tests/workspace.test.mjs` — gerçek geçici git deposunda open/read/stage/revert/commit, yol kaçışı ve sembolik bağ, 409 çakışma, sunucu yeniden başlasa da geri alma, test komutu (geçti/kaldı/zaman aşımı/iptal).
- `tests/server-requires.test.mjs` — `serve.cjs`'deki yerel `require` yollarının gerçekten çözüldüğü.
- Harici servis gerektiren test yok; hepsi çevrimdışı çalışır.

---

## Gerçek zamanlı ses — doğrulama matrisi ve taslak

Ses, kodlama ajanından **ayrı bir yetenek alanıdır**; hiçbir kodlama modelinin canlı ses desteklediği varsayılmaz. Çalışan prototip modüler yoldur (yukarıda “Sesli sohbet”); aşağıdaki adaylar Model seçimi → Canlı'da durumlarıyla listelenir ve doğrulanana kadar seçilemez. “Doğrulanmadı” = bu araştırmada birincil kaynakla teyit edilemedi.

| Aday | Lisans | Çalışma biçimi | Donanım | Türkçe | Ses / görüntü | Akış / söz kesme | Class'a entegrasyon |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [MiniCPM-o 4.5](https://huggingface.co/openbmb/MiniCPM-o-4_5) | Apache-2.0 (model kartı) | 9B omni model; [GGUF](https://huggingface.co/openbmb/MiniCPM-o-4_5-gguf) var | Rapor: <12 GB RAM ile uçta ([arXiv](https://arxiv.org/abs/2604.27393)) | **Konuşma: hayır** — sesli sohbet İngilizce/Çince ([README](https://github.com/openbmb/MiniCPM-V)); 30+ dil metin içindir | Ses + video girişi, ses + metin çıkışı | Tam çift yönlü (Omni-Flow) | llama.cpp ile omni ses yolu **doğrulanmadı** |
| [Haru-4B](https://huggingface.co/hyperakrep/Haru-4B) | Apache-2.0 (ikincil kaynaklar) | Qwen3.5-4B tabanlı, tam çift yönlü konuşma temel modeli ([özet](https://ai-tldr.dev/releases/higurashi-haru-4b/index.md)) | MacBook'ta ~65 ms bildirimi (ikincil) | 9 ana dil; Türkçe aralarında mı **doğrulanmadı** | Yalnız ses | Tam çift yönlü | Asistan değil (talimat izlemez); araştırma amaçlı temel model — kodlama ajanı için uygun değil |
| [LFM3-Audio-2B](https://huggingface.co/LiquidAI/LFM3-Audio-2B) | LFM Open License v1.0 (ticari kısıt olabilir) | 2B ses modeli; [Ollama listesi](https://ollama.com/library/lfm3-audio:2b-bf16/blobs/4d28ca14dedc) var | Küçük (2B) | 18 dil; liste ve Türkçe **doğrulanmadı** | Ses girişi/çıkışı, çeviri | **Doğrulanmadı** | Ollama üzerinden ses akışı Class'ta denenmedi |
| [Gemma 3n](https://ai.google.dev/gemma/docs/gemma-3n/model_card) (E2B/E4B) | Gemma kullanım şartları | Ses girişi (USM tabanlı kodlayıcı, ~6 token/sn, klip ≤30 sn) ([geliştirici rehberi](https://developers.googleblog.com/en/introducing-gemma-3n-developer-guide/)) | 2 GB (E2B) / 3 GB (E4B) bellek | Çok dilli anlama 35 dil; Türkçe ses kalitesi **doğrulanmadı** | Ses + görüntü girişi, **yalnız metin çıkışı** | Ses çıkışı yok → çift yönlü değil | STT+LLM olarak kullanılabilir; TTS ayrıca gerekir |
| **Modüler: Whisper STT → LLM → Türkçe TTS** | Whisper MIT; TTS sese göre değişir ([Piper tr_TR](https://huggingface.co/rhasspy/piper-voices/tree/main/tr) — sesin kartına bak, bazıları ticari olmayan) | Class'ta **zaten var**: sunucuda Whisper yazıya dökme, Türkçe TTS motorları (Stüdyo → Ses) | CPU'da çalışır; GPU hızlandırır | Whisper ve mevcut Türkçe sesler Türkçe | Ses girişi/çıkışı | Yarı çift yönlü; söz kesme istemci tarafında (oynatmayı durdur + yeni kayıt) | **En küçük çalışan prototip için önerilen yol** |

Kaynak araştırması: [Kokoro'nun Türkçe desteği](https://www.ssdnodes.com/learn/lang/tr/open-source-turkish-tts-models-compared) bu araştırmada doğrulanamadı; [açık Türkçe TTS taraması](https://danielquillanroxas.github.io/turkish-tts-survey) lisansların sese göre değiştiğini gösteriyor.

### Taslak: modüler sesli sohbet (sonraki dilim)

Bileşenler birbirinden ayrı ve değiştirilebilir:

1. **İzin:** mikrofon/kamera/ekran yalnız kullanıcı düğmeye basınca `getUserMedia` ile istenir; reddedilirse durum “izin reddedildi” olur, sohbet yazıyla sürer.
2. **Yakalama:** `MediaRecorder` + basit ses etkinliği eşiği; ses yalnız bellekte tutulur, kalıcı kayıt yok.
3. **STT:** sunucu Whisper (`/api/speech/transcribe`) ya da API'nin `audio/transcriptions` uç noktası.
4. **Yanıt:** mevcut tek sohbet ajanı (aynı model seçimi).
5. **TTS:** Stüdyo'daki Türkçe ses motorları ya da tarayıcı `speechSynthesis`.
6. **Söz kesme:** kullanıcı konuşmaya başlayınca oynatma durur, istek iptal edilir (mevcut `abortTasks`).
7. **Durum/bağlantı:** dinliyor / yazıya döküyor / düşünüyor / konuşuyor / hata; çift yönlü model yoksa arayüz “gerçek zamanlı çift yönlü ses yok — modüler mod” der.
