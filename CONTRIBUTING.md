# Katkıda Bulunma Rehberi / Contributing Guide

> 🇹🇷 [Türkçe](#türkçe) | 🇬🇧 [English](#english)

---

## Türkçe

**Sansürsüz Lokal AI Stüdyosu - DD:YZ V2** (yerel görsel, sohbet, Türkçe ses, müzik ve video stüdyosu) projesine katkıda bulunmak istediğiniz için teşekkürler!

Başlamadan önce lütfen [Davranış Kurallarımızı (CODE_OF_CONDUCT.md)](CODE_OF_CONDUCT.md) okuyun.

### 1. Temel Proje İlkeleri

* **Yerel-Öncelikli ve Gizli:** Varsayılan çalışma modunda telemetri, takip veya zorunlu bulut bağımlılığı eklemeyin.
* **Taşınabilirlik (Portable):** Proje kendi klasörü içinde (`app/tools/python-env`, taşınabilir Node.js ve yerel arka uç motorları) çalışabilmelidir. Yeni bir Python bağımlılığı eklerseniz `scripts/setup/requirements-ai.txt` veya `scripts/setup/requirements-ai-nodeps.txt` dosyalarını güncelleyin.
* **Çoklu Platform Desteği:** Değişikliklerin **Windows (`windows.bat`)**, **Linux (`linux.sh`)** ve **macOS (`mac.sh`)** başlatıcıları ile uyumlu kalmasına dikkat edin.
* **Güvenlik Varsayılanları:** Sunucunun varsayılan `127.0.0.1` dinleme, `Host` başlığı ve CORS/cross-site korumalarını zayıflatmayın.
* **Büyük Dosyaları ve Gizli Anahtarları Commit Etmeyin:** Model ağırlıkları (`.safetensors`, `.gguf`, `.ckpt`, `.onnx`), `app/tools/` altındaki çalışma zamanları, Hugging Face token'ları veya üretilen medya dosyaları repoya eklenmemelidir.

### 2. Hata Bildirme ve Özellik İsteme

* **Hata Bildirimi:** Önce mevcut Issue'ları arayın. Hata bildirirken `.github/ISSUE_TEMPLATE/bug_report.yml` formunu kullanarak ilgili modülü (Görsel, LLM, STT, Türkçe TTS, Müzik/SFX, Video), işletim sisteminizi, GPU/VRAM bilginizi ve terminal loglarını paylaşın.
* **Özellik İsteği:** Yeni motor veya arayüz özelliği geliştirmeden önce bir Özellik İsteği (*Feature Request*) Issue'su açarak tasarım üzerinde anlaşmanız önerilir.
* **Güvenlik Açıkları:** Herkese açık Issue **açmayın**; [SECURITY.md](SECURITY.md) adımlarını izleyin.

### 3. Geliştirme Ortamı ve Test

```bash
# 1. Repoyu fork edin ve klonlayın
git clone https://github.com/<kullanici-adiniz>/SansursuzLokalAIStudyosu-V2.git
cd SansursuzLokalAIStudyosu-V2

# 2. Yeni bir branch (dal) oluşturun
git checkout -b fix/kisa-aciklama   # veya feat/yeni-ozellik

# 3. Uygulamayı platformunuza göre başlatıp test edin
# Windows:
windows.bat
# Linux:
./linux.sh
# macOS:
./mac.sh
```

* Windows'ta Türkçe TTS / Müzik / Video Python ortamını sıfırdan doğrulamak için `scripts/setup/setup-python.ps1` betiğini kullanabilirsiniz.
* Mevcut testleri (`scripts/tests/`) çalıştırdığınızdan ve etkilenen modülü doğruladığınızdan emin olun.

### 4. Pull Request (PR) Süreci

1. Değişikliklerinizi temiz ve anlaşılır commit'ler halinde toplayın.
2. PR'ınızı `main` dalına hedefleyin ve PR şablonunu eksiksiz doldurun.
3. Arayüz (`app/frontend/`) değişikliklerinde öncesi/sonrası ekran görüntüsü ekleyin.
4. İlgili Issue varsa `Closes #<issue-no>` şeklinde bağlayın.

---

## English

Thank you for contributing to **Uncensored Local AI Studio - DD:YZ V2** (local image, LLM chat, Turkish TTS/STT, music, and video studio)!

Please review our [Code of Conduct](CODE_OF_CONDUCT.md) before getting started.

### 1. Core Project Principles

* **Local-First & Private:** Do not introduce telemetry, tracking, or mandatory cloud dependencies.
* **Portable & Self-Contained:** Keep the studio runnable from its own directory (`app/tools/python-env`, portable Node.js, local inference backends). If adding Python dependencies, update `scripts/setup/requirements-ai.txt` or `scripts/setup/requirements-ai-nodeps.txt`.
* **Cross-Platform Compatibility:** Maintain compatibility across **Windows (`windows.bat`)**, **Linux (`linux.sh`)**, and **macOS (`mac.sh`)**.
* **Preserve Security Defaults:** Do not weaken `127.0.0.1` loopback binding, `Host` header validation, or cross-site/CORS protections.
* **No Large Binaries or Secrets in Git:** Never commit model weights (`.safetensors`, `.gguf`, `.ckpt`, `.onnx`), downloaded runtimes under `app/tools/`, Hugging Face tokens, or generated media.

### 2. Reporting Bugs & Requesting Features

* **Bug Reports:** Search existing issues first, then use the Bug Report form with affected module (Image, LLM, STT, Turkish TTS, Music/SFX, Video), OS, GPU/VRAM, backend, and terminal logs.
* **Feature Requests:** Please open a Feature Request issue before starting large architectural changes or new backend integrations.
* **Security Vulnerabilities:** **Do not open public issues**; follow [SECURITY.md](SECURITY.md).

### 3. Local Development & Testing

```bash
# 1. Fork and clone the repository
git clone https://github.com/<your-username>/SansursuzLokalAIStudyosu-V2.git
cd SansursuzLokalAIStudyosu-V2

# 2. Create a feature or fix branch
git checkout -b fix/short-description   # or feat/feature-name

# 3. Launch and test on your platform
# Windows:
windows.bat
# Linux:
./linux.sh
# macOS:
./mac.sh
```

* On Windows, you can verify or rebuild the isolated Python environment with `scripts/setup/setup-python.ps1`.
* Run relevant tests under `scripts/tests/` before opening a PR.

### 4. Pull Request Process

1. Keep commits focused and well-described.
2. Target `main` and fill out the Pull Request template completely.
3. Include before/after screenshots for UI (`app/frontend/`) changes.
4. Reference related issues with `Closes #<issue-number>`.
