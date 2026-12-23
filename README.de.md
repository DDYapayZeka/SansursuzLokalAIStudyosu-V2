[Türkçe](README.md) · [English](README.en.md) · **Deutsch** · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md) · [Bahasa Indonesia](README.id.md) · [हिन्दी](README.hi.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>Portables, lokales KI-Studio für Windows, Linux und macOS: Stable Diffusion (Bilderzeugung), LLMs (KI-Chat), Whisper / Duyu / Seda (Sprache zu Text), türkisches TTS (Antalia, Ahenk, EMA, Supertonic, OmniVoice), Musik und Soundeffekte (Stable Audio 3, MusicGen, AudioLDM) und Video (AnimateDiff, Wan 2.1, SVD). Läuft mit Beschleunigung durch NVIDIA-/AMD-/Intel-GPUs und Apple Silicon.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Offline-100%25-green?style=for-the-badge&logo=offline" alt="100% Offline" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-blue?style=for-the-badge" alt="Platforms" />
  <img src="https://img.shields.io/badge/License-MIT-orange?style=for-the-badge" alt="License" />
</p>

<p align="center">
  <a href="https://youtu.be/jqFI4pxobBY">
    <img src="https://img.shields.io/badge/YouTube-Watch%20the%20intro%20and%20setup%20video-red?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch the intro and setup video" />
  </a>
</p>

<p align="center">
  <a href="https://youtu.be/jqFI4pxobBY">📺 Schritt-für-Schritt-Video zur Vorstellung und Installation ansehen (Kanal DD:YZ, auf Türkisch)</a>
</p>

> ℹ️ Die Oberfläche der App ist auf Türkisch. Menünamen stehen unten auf Türkisch, die Bedeutung in Klammern.

---

## 📑 Inhalt

* [Was ist Sansürsüz Lokal AI Stüdyosu?](#nedir)
* [Wichtigste Funktionen](#ozellikler)
* [Arbeitsbereiche und Engine-Architektur](#mimari)
* [Unterstützte Modelle](#modeller)
* [Ordnerstruktur](#yapi)
* [Erste Schritte (Installation und Start)](#baslarken)
  * [Installation unter Windows](#windows-kurulumu)
  * [Installation unter Linux](#linux-kurulumu)
  * [Installation unter macOS](#macos-kurulumu)
* [Hardware-Kompatibilität und Beschleunigung](#donanim)
* [Fehlerbehebung und häufige Fragen](#sss)
* [Aus dem Quellcode kompilieren (für Fortgeschrittene)](#derleme)
* [Lizenz](#lisans)
* [Kontakt und Community](#iletisim)

---

## <a id="nedir"></a> 💡 Was ist Sansürsüz Lokal AI Stüdyosu?

**Sansürsüz Lokal AI Stüdyosu - DD:YZ** (türkisch für „Unzensiertes lokales KI-Studio“) ist eine vollständig offline laufende, portable und eigenständige (*self-contained*) All-in-one-Zentrale für lokale KI unter Windows, Linux und macOS. Anders als Cloud-Dienste läuft es komplett auf Ihrer eigenen Hardware: ohne Zensur, Inhaltsfilter, Tracking, Abogebühren oder Anmeldezwang.

Es vereint diese lokalen KI-Funktionen in einer einfach bedienbaren Oberfläche:

1. 🎨 **Bilderzeugung (Stable Diffusion):** Text zu Bild und Bild zu Bild (img2img) mit SD-1.5- und SDXL-Modellen als `.safetensors` / `.ckpt`.
2. 💬 **Textchat (LLMs):** privater Chat mit offenen Sprachmodellen im GGUF-Format auf Basis von `llama.cpp` (optional mit Websuche und Cloud-Modellen).
3. 🎙️ **Sprache zu Text (Whisper / Duyu / Seda):** Audio-/Videodateien und Mikrofonaufnahmen transkribieren mit `whisper.cpp`, dem für Türkisch optimierten Duyu-small und Seda-v0.2, das Satzzeichen selbst setzt; türkische Zeichensetzung mit Harfiyen, SRT-/VTT-Untertitel und Videoexport mit Karaoke-Untertiteln.
4. 🔊 **Text zu Sprache (türkisches TTS):** Antalia-2 Mini (männlich), Ahenk Cep (weiblich, 7 Stile), EMA Lightning, Supertonic-3 (10 Stimmen) und OmniVoice (Zero-Shot-Stimmklonen). Kokoro hat nur englische Stimmen.
5. 🎵 **Musik und Soundeffekte:** Musik mit Stable Audio 3 (Small Music / Medium, 44,1 kHz Stereo) und MusicGen (Small / Medium / Large); Soundeffekte mit Stable Audio 3 Small SFX und AudioLDM / AudioLDM 2.
6. 🎬 **Video:** Text zu Video mit AnimateDiff und Wan 2.1 T2V 1.3B, Bild zu Video mit Stable Video Diffusion XT 1.1.

---

## <a id="ozellikler"></a> ✨ Wichtigste Funktionen

* 🔒 **Lokal und privat:** Alle Berechnungen (Inferenz) mit lokalen Modellen laufen auf Ihrer eigenen Hardware. Cloud-Modelle (OpenRouter, OpenAI, Gemini, Anthropic, ElevenLabs, MiniMax) werden nur genutzt, wenn Sie einen API-Schlüssel eingeben und sie auswählen; dabei werden Inhalte an den jeweiligen Dienst gesendet und es können Kosten entstehen.
* 📦 **Portable Installation (Windows):** Node.js, die Engines für Bild / Text / Spracherkennung und die eigene Python-Umgebung (Python 3.12 + PyTorch + Pakete) für türkisches TTS, Duyu / Seda, Musik und Video werden beim ersten Start in den Projektordner (`app/tools/`) installiert; systemweit wird nichts installiert. NVIDIA-Karten erhalten die zum Treiber passende CUDA-Version von PyTorch, andere Systeme die CPU-Version.
* ⚡ **Automatische Hardwarebeschleunigung:** erkennt Ihr System und aktiviert NVIDIA (CUDA), AMD (ROCm / Vulkan), Intel (Vulkan / OpenVINO NPU) oder Apple Silicon (Metal).
* 📥 **Integrierter Modellmanager:** offene Modelle von Hugging Face mit einem Klick direkt in der App herunterladen und verwalten.
* 📊 **Live-Leistungsmonitor:** CPU-, RAM-, GPU- und VRAM-Auslastung live in der Weboberfläche verfolgen.
* 🖼️ **Lokale Ausgabegalerie:** speichert alle erzeugten Bilder mit Prompt-Parametern und JSON-Metadaten in einer geordneten Galerie.

---

## <a id="mimari"></a> 🏗️ Arbeitsbereiche und Engine-Architektur

Damit weder Arbeitsspeicher (RAM) noch Grafikspeicher (VRAM) unnötig belegt wird, schließen sich Text- und Bild-Engine standardmäßig gegenseitig aus. In der Oberfläche wechseln Sie mit einem Klick zwischen den Arbeitsbereichen:

* **Arbeitsbereich Bilderzeugung:** nutzt die optimierte Engine `stable-diffusion.cpp`. Heruntergeladene Bildmodelle liegen in `app/models/`.
* **Arbeitsbereich Textchat:** nutzt die portable Server-Engine `llama.cpp`. Sprachmodelle (`.gguf`) liegen in `app/llm-models/`.
* **Spracherkennung (Whisper / Duyu / Seda):** Whisper-Modelle laufen mit `whisper.cpp`, Duyu und Seda mit Python-Workern (`scripts/workers/speech-*.py`), Ablage in `app/speech-models/`.
* **Text zu Sprache (TTS):** Die türkischen Engines laufen mit Python-Workern (`scripts/workers/tts-*.py`), Kokoro mit `kokoro-js` (`app/tts-models/`).
* **Musik / Soundeffekte und Video:** Worker mit PyTorch + diffusers / transformers (`scripts/workers/music-worker.py`, `stable-audio-worker.py`, `video-generator-worker.py`); die Modelle liegen in `app/music-models/` und `app/video-models/`.

---

## <a id="modeller"></a> 🧠 Unterstützte Modelle

Die App ist für lokale Modelle aus einer einzelnen Datei optimiert, die die integrierten Engines direkt laden können.

### Modelle für die Bilderzeugung

| Modelltyp | Unterstützung | Speicherort | Hinweise |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ Voll unterstützt | `app/models/` | Höchste Geschwindigkeit und Kompatibilität. Verwendet `.safetensors`- oder `.ckpt`-Dateien. |
| **SDXL Checkpoint** | ✅ Voll unterstützt | `app/models/` | Hohe Auflösung und Qualität. Benötigt mehr VRAM als SD 1.5. |
| **SD/SDXL-GGUF als Einzeldatei** | ⚠️ Eingeschränkt | `app/models/` | Nur GGUF-Checkpoints, die als eigenständige Einzeldatei gepackt sind. |
| **OpenVINO-Bildmodelle** | ⚡ Intel NPU | `app/openvino-models/` | Nach der Einrichtung der Intel Core Ultra NPU im Model Yöneticisi (Modellmanager) herunterladbar. |
| **CoreML-Bildmodelle** | 🍎 Apple Silicon | `app/models/` | Läuft unter macOS mit Apple Silicon und CoreML-Optimierung. |
| **Flux, Hunyuan, Wan, Z-Image aus mehreren Dateien** | ❌ Nicht unterstützt | - | Komplexe Workflows mit getrennten Diffusions-, VAE- und Text-Encoder-Dateien lassen sich nicht mit einem Klick laden. |
| **LoRA / ControlNet / einzelnes VAE** | ❌ Nicht unterstützt | - | Hilfskomponenten können nicht als eigenständige Modelle gestartet werden. |

#### Einige im Modellmanager empfohlene Bildmodelle:

| Modellname | Dateiname | Architektur | Größe | Empfohlener Einsatz |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | Fotorealistische Porträts und Landschaften (4-6 Schritte, CFG 1.5, Euler + SGM Uniform). |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | Illustration, digitale Kunst, Fantasy und 3D-Render-Stil (4-6 Schritte, Euler + SGM Uniform). |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | Fotorealistische Porträts und Szenen (30 Schritte, CFG 4-6, DPM++ 2M + Karras). |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | Fotorealistisches SD 1.5; auch AnimateDiff-Videos basieren auf diesem Modell. |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | Schnelle, speicherschonende Allzweck-Erzeugung für GPUs der Einstiegs- und Mittelklasse. |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | Leichtes SD-1.5-Modell für realistische Menschen und Umgebungsdetails. |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | Anime, stilisierte Zeichnung und 2.5D-Stil (die Datei ist groß, weil sie in fp32 vorliegt). |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | Das ursprüngliche Basismodell SD 1.5. |

---

### Modelle für Text, Spracherkennung und Sprachausgabe

| Arbeitsbereich | Unterstützte Formate | Speicherort | Hinweise |
| :--- | :--- | :--- | :--- |
| **Textchat (LLM)** | `.gguf` (llama.cpp) | `app/llm-models/` | Alle offenen Sprachmodelle im GGUF-Format: Qwen 2.5, Llama 3, Mistral, Gemma usw. Für Bildverständnis (Vision) kann eine passende `mmproj`-Datei ergänzt werden. |
| **Sprache zu Text (STT)** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper (tiny, base, small, large-v3-turbo); für Türkisch Duyu-small (Kaan Aydınlı, FLEURS-tr 7,87 % WER) und Seda-v0.2 (Ahmet Atasoğlu, FLEURS-tr 6,38 % WER; schreibt Satzzeichen, Großbuchstaben und Ziffern selbst, CC BY-SA 4.0). |
| **Text zu Sprache (TTS)** | Modellordner / `.json`-Definitionen | `app/tts-models/` | Türkisch: Antalia-2 Mini, Ahenk Cep, EMA Lightning, Supertonic-3, OmniVoice. Kokoro nur Englisch. XTTS, Chatterbox, CosyVoice und Piper sind in dieser Version nicht integriert. |
| **Musik / Soundeffekte** | Ordner für Stable Audio 3 / Diffusers / AudioCraft | `app/music-models/` | Stable Audio 3 Small Music, Small SFX (bis 120 s) und Medium (NVIDIA-GPU, bis 300 s), 44,1 kHz Stereo; erfordert die Lizenzzustimmung auf Hugging Face und ein HF-Token (Stability AI Community License). MusicGen Small/Medium/Large (32 kHz), AudioLDM-S, AudioLDM 2, AudioLDM 2 Large (16 kHz). |
| **Video** | Diffusers-Ordner / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2, Wan 2.1 T2V 1.3B (480p), SVD-XT 1.1 (Bild zu Video). LTX-Video ist nicht integriert. In der Cloud: MiniMax Hailuo 02 / 2.3. |

---

## <a id="yapi"></a> 📁 Ordnerstruktur

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Windows-Starter (per Doppelklick öffnen)
├── linux.sh                   # Linux-Starter (im Terminal ausführen)
├── mac.sh                     # macOS-Starter (im Terminal ausführen)
├── LICENSE                    # MIT-Open-Source-Lizenz
├── README.md                  # Ausführliche Dokumentation auf Türkisch
├── scripts/
│   ├── setup/                 # Automatische Installationsskripte je Plattform
│   ├── reset/                 # Werkzeuge für Neuinstallation und Zurücksetzen
│   ├── server/                # Lokaler Node.js-Webserver und Prozessverwaltung
│   ├── workers/               # Python-/Node-Worker für TTS, Spracherkennung, Musik und Video
│   └── build/                 # Optionale Hilfen zum Kompilieren aus dem Quellcode
└── app/
    ├── frontend/              # Quellcode der Weboberfläche (React + Vite)
    ├── models/                # Bildmodelle (.safetensors, .ckpt)
    ├── llm-models/            # Sprachmodelle (.gguf)
    ├── speech-models/         # Spracherkennungsmodelle Whisper (.bin), Duyu und Seda
    ├── tts-models/            # Modelle für die Sprachausgabe (TTS)
    ├── music-models/          # Modelle Stable Audio 3 / MusicGen / AudioLDM
    ├── video-models/          # Modelle AnimateDiff / Wan 2.1 / SVD
    ├── reference-voices/      # Referenzaufnahmen zum Stimmklonen
    └── outputs/               # Erzeugte Bilder und ihre Parameter
```

---

## <a id="baslarken"></a> 🚀 Erste Schritte (Installation und Start)

> 📺 **Videoanleitung:** Installation und Bedienung sehen Sie Schritt für Schritt im [Vorstellungs- und Installationsvideo](https://youtu.be/jqFI4pxobBY) (auf Türkisch).

Stellen Sie sicher, dass ein moderner Browser (Chrome, Edge, Brave, Firefox usw.) installiert ist, und folgen Sie den Schritten für Ihr Betriebssystem:

### <a id="windows-kurulumu"></a> 🪟 Installation unter Windows

1. **Starten:** Doppelklicken Sie auf `windows.bat`.
   > *Beim ersten Start lädt das Skript die portable Node.js-Umgebung, die passenden GPU-/CPU-Engines und die Python-Komponenten für türkische Sprachausgabe / Musik / Video herunter und richtet sie ein. Der Download umfasst insgesamt etwa 7-9 GB (ohne Modelle) und kann je nach Verbindung lange dauern.*
2. **Modelle hinzufügen:** Legen Sie heruntergeladene Modelle in die passenden Ordner oder laden Sie sie mit einem Klick im Tab **Model Yöneticisi** (Modellmanager).
3. **Loslegen:** `http://localhost:1420` öffnet sich automatisch im Browser.

---

### <a id="linux-kurulumu"></a> 🐧 Installation unter Linux

#### 1. Normale Installation und Start im Terminal
So installieren Sie das Studio im Terminal unter Ubuntu, Debian, Fedora, Arch, Linux Mint und ähnlichen Distributionen:

1. **Repository klonen:**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **Ausführungsrechte vergeben:**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **App starten:**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **Erster Start:** Das Skript installiert die portable Node.js-Umgebung für Linux und die GPU-/CPU-Engines unter `app/` und öffnet den Browser.
   > - **NVIDIA:** Die CUDA-Beschleunigung wird automatisch erkannt oder installiert.
   > - **AMD-Radeon-GPU:** Mit `./linux.sh --max-perf` ergänzen Sie ROCm-Unterstützung.
   > - **Intel Core Ultra NPU:** Für OpenVINO-NPU-Unterstützung verwenden Sie `./linux.sh --setup-openvino`.

4. **Modelle laden:** Laden Sie Modelle mit einem Klick im Tab **Model Yöneticisi** (Modellmanager) oder verschieben Sie eigene Modelle nach `app/models/` bzw. `app/llm-models/`.

#### 2. Installation auf USB-Stick / externer Festplatte (portable Nutzung)
Das Projekt ist **100 % eigenständig (self-contained)** und installiert keine globalen Pakete im Betriebssystem. Alle Engines, Einstellungen und Modelle bleiben im Projektordner (`app/`). So läuft das Studio per Plug-and-play direkt von einem USB-Stick oder einer externen SSD.

* **⚠️ Dateisystem des USB-Sticks (wichtig):**
  * **Kein FAT32 verwenden:** FAT32 unterstützt keine Einzeldateien **über 4 GB**. KI-Modelle sind meist 4-8 GB oder größer, der Download würde also abbrechen.
  * **Empfohlene Formate:** **exFAT** oder **NTFS** für die gemeinsame Nutzung unter Windows und Linux, **ext4** nur für Linux (USB 3.0+ oder externe SSD empfohlen).

* **Schritt für Schritt vom USB-Stick starten:**
  1. Stecken Sie den USB-Stick ein und wechseln Sie im Terminal in sein Verzeichnis:
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. Klonen Sie das Projekt direkt auf den USB-Stick:
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. Starten Sie es:
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **Bei fehlender Berechtigung:** Manche Linux-Distributionen binden externe USB-Laufwerke aus Sicherheitsgründen mit dem Flag `noexec` ein. Wird `./linux.sh` abgelehnt, starten Sie mit `bash linux.sh`.

---

### <a id="macos-kurulumu"></a> 🍏 Installation unter macOS

1. **Ausführungsrechte vergeben:** Öffnen Sie das Terminal und führen Sie im Projektordner aus:
   ```bash
   chmod +x mac.sh
   ```
2. **Starten:**
   ```bash
   ./mac.sh
   ```
   > Die vorkompilierte macOS-Engine ist für **Apple Silicon (M1, M2, M3, M4 oder neuer)** optimiert und nutzt die GPU-Beschleunigung **Metal**.
3. **Loslegen:** Öffnen Sie `http://localhost:1420` im Browser.

---

## <a id="donanim"></a> 🖥️ Hardware-Kompatibilität und Beschleunigung

### Hardware-Unterstützung unter Windows

| Grafikkarte / Hardware | Verwendete Technik | Beschleunigung | Hinweise |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 Native Hardware | Höchste Leistung mit CUDA-12-Optimierungen (`sd-cuda.exe`). |
| **AMD Radeon** | Vulkan | 🟢 Native Hardware | Hohe Leistung durch Beschleunigung über die Vulkan-API (`sd-vulkan.exe`). |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 Native Hardware | Für Intel-GPUs wird Vulkan-Beschleunigung verwendet. |
| **Integrierte Grafik / nur CPU** | CPU | 🟡 CPU-Modus | Läuft ohne Hardwarebeschleunigung auf den CPU-Kernen (langsamer). |

### Hardware-Unterstützung unter Linux

| Grafikkarte / Hardware | Haupt-Engine | Ersatz-Engine | Hinweise |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | NVIDIA-Karten werden automatisch erkannt. Installiert die fertige CUDA-Binärdatei oder kompiliert sie aus dem Quellcode. |
| **AMD Radeon** | ROCm | Vulkan | Bietet die höchste AMD-Leistung, wenn die ROCm-Treiber installiert sind. |
| **Intel Arc / integriert** | Vulkan | CPU | Herstellerübergreifende Unterstützung über die Vulkan-API. |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | Erfordert den Intel-NPU-Treiber für Linux, Kernel 6.6+ und `./linux.sh --setup-openvino`. |
| **Nur CPU** | CPU | - | Läuft auf jedem System auf dem Prozessor. |

### Hardware-Unterstützung unter macOS

| Hardware-Architektur | Hauptbeschleunigung | Hinweise |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | Hervorragende Speicher- und GPU-Effizienz mit der offiziellen ARM64-Engine. |

---

## <a id="sss"></a> ❓ Fehlerbehebung und häufige Fragen

* **Umgebung zurücksetzen und reparieren:**  
  Wurde eine Komponente unvollständig geladen oder möchten Sie die Umgebung bereinigen, führen Sie `scripts/reset/reset.ps1` (Windows) oder `scripts/reset/reset.sh` (Linux/macOS) aus. Modelle und erzeugte Bilder werden dabei **nicht** gelöscht, nur Engines und Cache werden erneuert.

* **Linux-Fehler `GLIBC_2.38 not found`:**  
  Die vorkompilierten Linux-Engines benötigen moderne Bibliotheken `glibc 2.38+` (Ubuntu 24.04, Fedora 40+, Mint 22 usw.). Bei einer älteren Distribution aktualisieren Sie das Betriebssystem oder kompilieren die Engines selbst.

* **Portkonflikt (Port bereits belegt):**  
  Die Weboberfläche nutzt standardmäßig Port `1420`. Ist er belegt, sucht die App automatisch den nächsten freien Port.

* **Auswahl bei zwei GPUs / integrierter Grafik:**  
  Die Vulkan-Engine wählt mit `vulkaninfo` unter Windows und Linux automatisch die dedizierte Grafikkarte (z. B. integrierte AMD-Ryzen-Grafik + NVIDIA-Karte). Manuell erzwingen: `SD_VULKAN_DEVICE=vulkan1 ./linux.sh` (unter Windows `set SD_VULKAN_DEVICE=vulkan1`).

* **Fehler „Python-Pakete nicht gefunden“ bei türkischem TTS / Musik / Video:**  
  Diese Funktionen nutzen die eigene Python-Umgebung, die bei der Erstinstallation in `app/tools/python-env` angelegt wird. Wurde die Installation unterbrochen oder ist sie fehlgeschlagen, schließen Sie die App und führen Sie `scripts\setup\setup-python.ps1` per Rechtsklick > „Mit PowerShell ausführen“ erneut aus. Bringt ein Update neue Pakete mit, ergänzt `windows.bat` die fehlenden beim nächsten Start selbst. Unter Linux / macOS durchsucht die App conda- / System-Python-Umgebungen und wählt eine, die die nötigen Pakete importieren kann; zum eigenen Installieren führen Sie nach PyTorch `pip install -r scripts/setup/requirements-ai.txt` und danach `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt` aus. Für eine bestimmte Umgebung tragen Sie in `app/config/python-paths.json` zum Beispiel `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}` ein.

* **Download von Stable Audio 3 meldet „gated“ / 401:**  
  Stable-Audio-3-Modelle verlangen eine Lizenzzustimmung auf Hugging Face. Melden Sie sich auf der Modellseite an (z. B. `huggingface.co/stabilityai/stable-audio-3-small-music`), akzeptieren Sie die Lizenz, speichern Sie dann unter Model Merkezi (Modellzentrale) > **HF Token Ekle** (HF-Token hinzufügen) ein Token mit „Read“-Berechtigung und starten Sie den Download neu. Small Music, Small SFX und Medium brauchen jeweils eine eigene Zustimmung.

* **Zugriff von einem anderen Gerät (über das Netzwerk):**  
  Aus Sicherheitsgründen lauscht der Server nur auf `127.0.0.1` und lehnt fremde `Host`-Header sowie Browseranfragen anderer Websites ab. Für den Zugriff aus dem lokalen Netz starten Sie mit den Umgebungsvariablen `LISTEN_HOST=0.0.0.0` und `ALLOWED_HOSTS=192.168.1.20` (IP Ihres Computers).

* **Fehler „llama“ beim Laden eines Modells / Windows `0xC0000135` (fehlende DLL):**  
  Häufigste Ursache ist eine fehlende oder veraltete Laufzeit **Microsoft Visual C++ 2015-2022 x64**. `windows.bat` prüft das bei jedem Start und installiert sie bei Bedarf von Microsoft (bestätigen Sie die Windows-Administratorabfrage mit „Ja“). Wurde die Erlaubnis verweigert oder ist die Installation fehlgeschlagen, installieren Sie das Paket manuell über [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe), schließen das offene PowerShell- / Befehlsfenster und starten `windows.bat` neu. Besteht das Problem weiter, aktualisieren Sie den Grafiktreiber (NVIDIA Game Ready / AMD Adrenalin / Intel); möglicherweise fehlt die Vulkan-/CUDA-Laufzeit.

---

## <a id="derleme"></a> 🛠️ Aus dem Quellcode kompilieren (für Fortgeschrittene)

Mit einer älteren Linux-Distribution oder spezieller Hardware können Sie die Backend-Engines auf dem eigenen System selbst kompilieren:

### Voraussetzungen
* `git`, `cmake`, `make` (oder `ninja`) und ein moderner C++17-Compiler (`g++` / `clang++`).
* **Für CUDA:** NVIDIA CUDA Toolkit (`nvcc`).
* **Für Vulkan:** Vulkan SDK und das Paket `glslc`.

### Schritte:
```bash
# 1. Quell-Repository klonen
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. Passend zur Hardware konfigurieren (eine Variante wählen):
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. Kompilieren
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. Erzeugte Binärdateien in den passenden Projektordner kopieren
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 Lizenz

Dieses Projekt steht unter der **[MIT-Lizenz](LICENSE)**. Die verwendeten Projekte `stable-diffusion.cpp` und `llama.cpp` haben eigene Open-Source-Lizenzen (MIT). Für heruntergeladene KI-Modelle gelten deren eigene Nutzungsbedingungen.

---

## <a id="iletisim"></a> 📢 Kontakt und Community

* 🎬 **Vorstellungs- und Installationsvideo:** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **Unser YouTube-Kanal:** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **E-Mail:** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

Wenn Ihnen das Projekt gefällt, unterstützen Sie uns mit einem **⭐ Stern** auf GitHub und einem Abo unseres YouTube-Kanals!
