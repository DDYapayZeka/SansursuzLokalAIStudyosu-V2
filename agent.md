# AGENT.md — Kalıcı Proje Hafızası ve Mimari Kurallar

> Son güncelleme: 2026-11-29  
> Kapsam: `Aleyulala/class`, `Aleyulala/saved`, Blogger şablonları (`neg.xml`, `ali.xml`)

---

## 1. Kullanıcının Son 5 Sohbet Balonu (Ham Hafıza)

### Balon 1 — İlk Geliştirme ve Model / Arayüz Talebi
> `dostum @[class] burda önerilen modeller ve ses video dönüştürme gguf'ları hepsini google edge gallerydeki en düşük modelleri seçerek yap sitenin backendindeki tüm sorunları bul metin taban yapay zekada görsel üret dediğimde chatde görsel üreten modeli çalıştırıp görsel oluştursun falan hani arayüz @[neg.xml] buna daha çok benzesin sağ şablon sağ şablonda popüler post kısmındaki banner boyutunda ram falan kapestesini gösteren şey olsun altındada bloggerdaki yazılar stilinde başka birşey yerleştir oraya mobilde çok güzel görünüyor studio kısmı pc de öyle değil pc deki studio mobildeki gibi olsun hadi başla bakalım classı hem backend hem frontend geliştirmeye`

### Balon 2 — `saved` Düzeni, Temiz Not İçi, Offline Edge Gallery GGUF ve PC/Mobil Tutarlılığı
> `saved projesindende arayüze bakabilirsin bro çok bir alakası yok la bizim ana sayfadaki layout ile budaki layout çok alakasız not içinde sistem kapteside ve notlar çıktı diyor bro ne alaka ana sayfada popüler post gibi bir banner olucak bro ram gösterme kısmı falan notbook lm kadar kaliteli olucak bak saçma sapan birşeyden bahsediyorsam onun frontendini istemediğim sürece yapma oğlum tüm modeller offline google edge gallery gguf ları olsun dedim dimi video görsel resim ses yazı şimdi bunu backend yapabilirdin mesela kardeşim frontend olarak ben nasıl benzediğini söylerim yaparsın saçma sapan iş yapıyorsun ya mobildeki ile pc deki arayüzün zerre alakası yok ya mobil menü olmıcak tabi pc sürümündede yani benzerlik hiç yok be oğluım`

### Balon 3 — Token Kullanımı Başlığı ve Kenarlıksız (Borderless) Sağ Şablon Kartları
> `token kullanımı güzel gözüküyor ama başlığı sistem kapesine gibi güzel gözüklmüyor aşşağıdaki şablon güzel ama başlığı yukardaki gibi güzel değil token kullanımı ram kapestiesinin borderı olmasın bro`

### Balon 4 — Bağlam Menüleri (PC + Mobil), Google GGUF + Kodlama, Büyük `CLASS` Sekme Adı, Çevrimdışı Tek Sohbet Lokal Ajan (Astra AI) ve `agent.md`
> `blogger @[neg.xml] @[ali.xml] dostum savedda class'da ne haltsa mobil halinde context menüler nasıl açılıyorsa blogger ve diğer saved ve class'da öyle açılsın pc ve mobilde aşağı sürüklemeli bir pencere var onu context menülere aydınlık karanlık mod sorunsuz çalışssın yap hepsine pulls falan gönder`
>
> `class da tüm gguflar google olsun diğerleride kalsın ama kodlama diye yaz oraya`  
> `classa ve CLASS diye sekmede büyük gözüksün la ismi`  
> `Astra aı gibi sistem yapacaz offline a — Bu söylediğim şeyi local model sağlayabilmeli — gerektiğinde stüdyoları, araçları ve aramayı kendisi çağıracak. Modeller API üzerinden (Gemini, OpenAI, OpenRouter, Groq…) çalışacak, istersen çevrimdışı yerel modelle de. Aynı anda yüzlerce yapay zekaya mesaj atan bir yapı olmayacak, hep tek asistan. Local modeller saglayacak`  
> `Son yazdığım 5 sohbet balonunu hafıza kaydet agent.md dosyası olustur`

### Balon 5 — Sol Çekmece (PC/Mobil Eşitliği), `saved` Slides Uyumu ve Canlı Tarayıcı Doğrulaması
> `sol çekmece mobildeki ile pc dekli alakasız saveddaki slides ile classdaki alakasız bro son yazdıklarımı tarayıcıdan bak doğrula anlık neler değiştiğini gözümle görmek güzel oluyor`

---

## 2. Kalıcı Mimari & Tasarım Kuralları

### A. Modeller (Offline-First Google AI Edge Gallery GGUF + Kodlama)
- Tüm birincil/varsayılan metin GGUF modelleri **Google (Gemma / Google AI Edge Gallery)** olur:
  - `Gemma 3 270M IT (Q4_K_M · Google Edge En Küçük)` (`unsloth/gemma-3-270m-it-GGUF`)
  - `Gemma 3 1B IT (Q4_K_M · Google Edge Önerilen)` (`unsloth/gemma-3-1b-it-GGUF`)
  - `Gemma 3n E2B IT (Q4_K_M · Google Edge E2B)` (`unsloth/gemma-3n-E2B-it-GGUF`)
  - `Gemma 3 4B IT (Q4_K_M · Google Edge 4B)` (`unsloth/gemma-3-4b-it-GGUF`)
- Diğer hafif GGUF modeller (Qwen2.5 serisi) listede kalır ancak açıkça **`Kodlama`** etiketiyle işaretlenir:
  - `Qwen2.5 0.5B · Kodlama (Edge Mini)`
  - `Qwen2.5 1.5B · Kodlama (Edge Dengeli)`
- Medya (tamamı çevrimdışı en hafif paket):
  - Görsel: `SD-Turbo (Q8_0 GGUF)` (`Green-Sky/SD-Turbo-GGUF/sd_turbo-f16-q8_0.gguf`, `CFG 1.0`, `4 adım`)
  - Ses Tanıma (ASR): `Whisper Tiny Q5_1` (`ggml-tiny-q5_1.bin`, `31 MB`)
  - Metinden Sese (TTS): `Antalia-2 Mini Türkçe` (`31 MB`)
  - Müzik / SFX: `MusicGen Small (300M)` / `AudioLDM-S Full v2`
  - Video: `AnimateDiff v1.5 v2` (`mm_sd_v15_v2.ckpt`)

### B. Tek Sohbet Çevrimdışı Lokal Ajan (Astra AI / Google AI Studio Tarzı)
- Tek sohbet penceresinde **tek asistan** çalışır; aynı anda yüzlerce yapay zekâ çağrısı atılmaz (sıralı, tek istek, mesaj başına en fazla 6 araç adımı).
- **Lokal modeller (`wllama` tarayıcı GGUF, yerel `llama-server` `/api/llm/chat`, Ollama, LM Studio) birincil desteklidir**: metin protokolü (`ARAÇ {...}`, `TOOL {...}`, JSON veya `[GORSEL_URET: ...]`) üzerinden tüm stüdyoları ve araçları (`search_sources`, `create_study_material`, `generate_image`, `text_to_speech`, `generate_music`, `generate_video`, `web_search`, `read_webpage`, `save_note`) sırayla çağırır.
- API modelleri (Gemini, OpenAI, OpenRouter, Groq) yerleşik OpenAI `tools` çağrısıyla çalışır; desteklemezse otomatik metin protokolüne düşer.
- Metin sohbetinde görsel istendiğinde gerçek görsel üretim motoru (`/api/images/generate` veya çevrimdışı yedek) çalışır ve görsel doğrudan sohbete düşer; sonrasında yerel LLM otomatik geri yüklenir.

### C. Arayüz Kuralları (`Class`, `Saved`, `neg.xml`, `ali.xml`)
- **Sekme adı:** Her zaman büyük harfle **`CLASS`** (`<title>CLASS</title>`, `${nb} — CLASS`).
- **Ana sayfa (`#home`):** `saved` / `neg.xml` ile uyumlu 2 sütunlu düzen (`1280px` konteyner, `25px` boşluk, `300px` sağ şablon):
  - Sol ana alan: bildirim şeridi → `saved` ile birebir Hero Slider (`#sldW`) → karşılama çipleri → not defterleri ızgarası.
  - Sağ şablon (`#homeSide`): `Sistem & Kapasite` başlığı + `16:9` kenarlıksız (`border: 0`) NotebookLM kalitesinde RAM & Kapasite bannerı + Blogger `#1..#5` liste → `Etiketler` hapları → `Token kullanımı` (aynı `.nsWTitle` başlık stili, kart kenarlıksız `border: 0`).
- **Not defteri içi (`#cols`):** Temiz NotebookLM 3 sütunu (`Kaynaklar | Sohbet | Stüdyo`); not içinde RAM/Blogger bileşenleri yer almaz. PC Stüdyo, Mobil Stüdyo listesi (`.tlList`/`.tlItem` + panel içi açılış + `‹` geri) ile birebir aynıdır; PC'de mobil alt menü gösterilmez.
- **Sol Çekmece (PC & Mobil):** Mobil sol çekmece ile PC sol kenar rayı birebir aynı klasör/bağlantı yapısını paylaşır.
- **Bağlam Menüleri (Context Menus):** `Class`, `Saved`, `neg.xml` ve `ali.xml`'in tamamında hem **PC hem Mobil** cihazlarda aşağı sürüklenerek kapanan alt pencere (`.cSheet` + tutamaç + arka plan scrim) kullanılır; **aydınlık ve karanlık modda** sorunsuz çalışır.
- **İstenmeyen özellik kuralı:** Kullanıcının talep etmediği dolgu frontend widget'ları eklenmez; değişiklikler canlı tarayıcıda doğrulandıktan sonra GitHub'a PR (`pull request`) olarak gönderilir.

---

## 3. Kuzey Yıldızı — ASLA UNUTMA

> `bunun gelişmiş halini yapıyoruz bro asla unutma https://github.com/google-ai-edge/gallery`

**Class = Google AI Edge Gallery'nin gelişmiş hâli** (Apache-2.0; kod kopyalanmaz, fikir ve deneyim örnek alınır). Edge Gallery'nin her özelliğinin Class'ta (web + yerel sunucu + API) daha gelişmiş bir karşılığı olmalı:

| Edge Gallery | Class karşılığı (hedef) |
|---|---|
| Agent Skills (Wikipedia, harita, özet kartları, kendi becerini yükle) | Tek sohbet asistanı + araçlar (`agent.js`), stüdyolar, web, kaynaklar, notlar; beceriler genişletilebilir |
| AI Chat + ASR & TTS (mikrofon, sesli okuma, otomatik okuma) | Sohbet + Canlı mod (dinle → düşün → konuş, söz kesme), Yazıya dök, Ses stüdyosu |
| XR Language Teacher (kamera + ses + metin) | Canlı mod kamerası (Astra gibi): kameradan sor, sesli cevap |
| Instant Media Search / Video Moment Finder | Kaynaklarda anlamsal arama, videoda an bulma (Yazıya dök + zaman damgası) |
| Ask Image | Görsel kaynak / ekle + çok kipli model |
| Audio Scribe | Yazıya dök stüdyosu (çeviri dahil) |
| Prompt Lab | Model ve sıcaklık / top-k ayarlarıyla tek seferlik istem alanı |
| Mobile Actions / Tiny Garden (FunctionGemma 270M) | Küçük yerel modelle araç çağırma (metin protokolü) |
| Model Management & Benchmark | Model Merkezi + hız/bellek ölçümü |
| %100 cihaz üstü gizlilik | Çevrimdışı öncelikli: tarayıcı GGUF, yerel sunucu, Ollama, LM Studio |

## 4. Bekleyen İstekler (2 Ara 2026)

- **Ana sayfa Plus UI / Saved gibi "pürüzsüz" olacak:** Sabitlenmiş Gönderi büyük kartı + En Son Yayınlar kartları (Saved `LinkCard` / `BrandLogoCard` görünümü).
- **Aydınlık / karanlık tema** Saved ile aynı yüzeylerde olacak (aydınlıkta alt menü beyaz, başlık altında çizgi yok).
- **Canlı mod (Gemini Live / Astra gibi), yerel:** konuşmadan konuşmaya, söz kesmeye duyarlı, istenirse kamera.
  - Türkçe için modüler yerel boru hattı: Faster-Whisper (STT) → Gemma 3 / Qwen 3 GGUF (LLM) → Kokoro / Piper (TTS).
  - Açık çok kipli alternatifler: MiniCPM-o, Gemma 3n, LFM-Audio.
  - "Standart chat modelleri yerine bu tip şeyler yapacağız."
- **OpenChamber'daki modeller / sağlayıcılar da desteklenecek:** OpenCode Zen ücretsiz modeller, DeepSeek, xAI, Kimi, z.ai, MiniMax, NanoGPT, DeepInfra, ZenMux, Ollama Cloud…
- **Kaggle Code ve SoduWork'ten yararlanılacak:**
  - Kaggle: kod defteri (Python hücreleri, tarayıcıda).
  - SoduWork: işe göre doğru model (akıllı yönlendirme), işi yapan + kontrol eden.
