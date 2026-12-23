[Türkçe](README.md) · **English** · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md) · [Bahasa Indonesia](README.id.md) · [हिन्दी](README.hi.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>A portable, local AI studio for Windows, Linux and macOS: Stable Diffusion (image generation), LLMs (AI chat), Whisper / Duyu / Seda (speech to text), Turkish TTS (Antalia, Ahenk, EMA, Supertonic, OmniVoice), music and sound effects (Stable Audio 3, MusicGen, AudioLDM) and video (AnimateDiff, Wan 2.1, SVD). Runs with NVIDIA/AMD/Intel GPU and Apple Silicon acceleration.</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 Watch the step-by-step intro and setup video (DD:YZ channel, in Turkish)</a>
</p>

> ℹ️ The app's interface is in Turkish. Menu names below are given in Turkish with their meaning in brackets.

---

## 📑 Contents

* [What is Sansürsüz Lokal AI Stüdyosu?](#nedir)
* [Key features](#ozellikler)
* [Workspaces and engine architecture](#mimari)
* [Supported models](#modeller)
* [Folder structure](#yapi)
* [Getting started (setup and launch)](#baslarken)
  * [Windows setup](#windows-kurulumu)
  * [Linux setup](#linux-kurulumu)
  * [macOS setup](#macos-kurulumu)
* [Hardware compatibility and acceleration](#donanim)
* [Troubleshooting and FAQ](#sss)
* [Building from source (advanced)](#derleme)
* [Licence](#lisans)
* [Contact and community](#iletisim)

---

## <a id="nedir"></a> 💡 What is Sansürsüz Lokal AI Stüdyosu?

**Sansürsüz Lokal AI Stüdyosu - DD:YZ** (Turkish for "Uncensored Local AI Studio") is a fully offline, portable, *self-contained* all-in-one local AI hub for Windows, Linux and macOS. Unlike cloud services, it runs entirely on your own hardware, with no censorship, content filtering, tracking, subscription fees or mandatory login.

It brings these local AI capabilities together in one easy interface:

1. 🎨 **Image generation (Stable Diffusion):** text-to-image and image-to-image (img2img) with SD 1.5 and SDXL `.safetensors` / `.ckpt` models.
2. 💬 **Text chat (LLMs):** private chat with open language models in GGUF format, powered by `llama.cpp` (optional web search and cloud models included).
3. 🎙️ **Speech to text (Whisper / Duyu / Seda):** transcribe audio/video files and microphone recordings with `whisper.cpp`, the Turkish-optimised Duyu-small, and Seda-v0.2, which adds punctuation by itself; Turkish punctuation with Harfiyen, SRT/VTT subtitles and video export with karaoke-style captions.
4. 🔊 **Text to speech (Turkish TTS):** Antalia-2 Mini (male), Ahenk Cep (female, 7 styles), EMA Lightning, Supertonic-3 (10 voices) and OmniVoice (zero-shot voice cloning). Kokoro has English voices only.
5. 🎵 **Music and sound effects:** music with Stable Audio 3 (Small Music / Medium, 44.1 kHz stereo) and MusicGen (Small / Medium / Large); sound effects with Stable Audio 3 Small SFX and AudioLDM / AudioLDM 2.
6. 🎬 **Video:** text-to-video with AnimateDiff and Wan 2.1 T2V 1.3B, image-to-video with Stable Video Diffusion XT 1.1.

---

## <a id="ozellikler"></a> ✨ Key features

* 🔒 **Local and private:** all inference with local models happens on your own hardware. Cloud models (OpenRouter, OpenAI, Gemini, Anthropic, ElevenLabs, MiniMax) are used only when you enter an API key and select them; those requests send your content to the provider and may be billed.
* 📦 **Portable setup (Windows):** Node.js, the image / text / speech recognition engines and the private Python environment (Python 3.12 + PyTorch + packages) needed for Turkish TTS, Duyu / Seda, music and video are installed into the project folder (`app/tools/`) on first run; nothing is installed system-wide. NVIDIA cards get the CUDA build of PyTorch that matches their driver, other systems get the CPU build.
* ⚡ **Automatic hardware acceleration:** detects your system and enables NVIDIA (CUDA), AMD (ROCm / Vulkan), Intel (Vulkan / OpenVINO NPU) or Apple Silicon (Metal) acceleration.
* 📥 **Built-in model manager:** download and manage open models from Hugging Face with one click, inside the app.
* 📊 **Live performance monitor:** watch CPU, RAM, GPU and VRAM usage live in the web interface.
* 🖼️ **Local output gallery:** keeps every generated image, its prompt parameters and JSON metadata in an organised gallery.

---

## <a id="mimari"></a> 🏗️ Workspaces and engine architecture

To avoid wasting system RAM or graphics memory (VRAM), the text and image engines exclude each other by default. You can switch between workspaces with one click in the interface:

* **Image generation workspace:** uses the optimised `stable-diffusion.cpp` engine. Downloaded image models are stored in `app/models/`.
* **Text chat workspace:** uses the portable `llama.cpp` server engine. Language models (`.gguf`) are stored in `app/llm-models/`.
* **Speech recognition (Whisper / Duyu / Seda):** Whisper models run on `whisper.cpp`, Duyu and Seda on Python workers (`scripts/workers/speech-*.py`), stored in `app/speech-models/`.
* **Text to speech (TTS):** the Turkish engines run on Python workers (`scripts/workers/tts-*.py`), Kokoro on `kokoro-js` (`app/tts-models/`).
* **Music / sound effects and video:** PyTorch + diffusers / transformers workers (`scripts/workers/music-worker.py`, `stable-audio-worker.py`, `video-generator-worker.py`); models live in `app/music-models/` and `app/video-models/`.

---

## <a id="modeller"></a> 🧠 Supported models

The app is optimised for single-file local models that the built-in engines can load directly.

### Image generation models

| Model type | Support | File location | Notes |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ Full support | `app/models/` | Best speed and compatibility. Uses `.safetensors` or `.ckpt` files. |
| **SDXL Checkpoint** | ✅ Full support | `app/models/` | High resolution and quality. Needs more VRAM than SD 1.5. |
| **Single-file SD/SDXL GGUF** | ⚠️ Limited | `app/models/` | Only GGUF checkpoints packed as one standalone file are supported. |
| **OpenVINO image models** | ⚡ Intel NPU | `app/openvino-models/` | Can be downloaded from the Model Yöneticisi (Model Manager) after the Intel Core Ultra NPU setup. |
| **CoreML image models** | 🍎 Apple Silicon | `app/models/` | Runs on macOS with Apple Silicon and CoreML optimisation. |
| **Multi-file Flux, Hunyuan, Wan, Z-Image** | ❌ Not supported | - | Complex workflows that need separate diffusion, VAE and text-encoder files cannot be loaded with one click. |
| **LoRA / ControlNet / standalone VAE** | ❌ Not supported | - | Helper components cannot be started as independent models. |

#### Some image models recommended in the Model Manager:

| Model name | File name | Architecture | Size | Recommended use |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | Photorealistic portraits and landscapes (4-6 steps, CFG 1.5, Euler + SGM Uniform). |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | Illustration, digital art, fantasy and 3D render style (4-6 steps, Euler + SGM Uniform). |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | Photorealistic portraits and scenes (30 steps, CFG 4-6, DPM++ 2M + Karras). |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | Photorealistic SD 1.5; AnimateDiff videos are based on this model too. |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | Fast, low-memory general-purpose generation for entry-level and mid-range GPUs. |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | Lightweight SD 1.5 model for realistic people and environment details. |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | Anime, stylised drawing and 2.5D style (the file is large because it is fp32). |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | The original SD 1.5 base model. |

---

### Text, speech and voice models

| Workspace | Supported formats | File location | Notes |
| :--- | :--- | :--- | :--- |
| **Text chat (LLM)** | `.gguf` (llama.cpp) | `app/llm-models/` | All open language models in GGUF format: Qwen 2.5, Llama 3, Mistral, Gemma and more. A matching `mmproj` file can be added for vision. |
| **Speech to text (STT)** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper (tiny, base, small, large-v3-turbo); for Turkish, Duyu-small (Kaan Aydınlı, FLEURS-tr 7.87% WER) and Seda-v0.2 (Ahmet Atasoğlu, FLEURS-tr 6.38% WER; writes punctuation, capitals and digits by itself, CC BY-SA 4.0). |
| **Text to speech (TTS)** | Model folders / `.json` definitions | `app/tts-models/` | Turkish: Antalia-2 Mini, Ahenk Cep, EMA Lightning, Supertonic-3, OmniVoice. Kokoro is English only. XTTS, Chatterbox, CosyVoice and Piper are not integrated in this version. |
| **Music / sound effects** | Stable Audio 3 / Diffusers / AudioCraft folders | `app/music-models/` | Stable Audio 3 Small Music, Small SFX (up to 120 s) and Medium (NVIDIA GPU, up to 300 s), 44.1 kHz stereo; requires accepting the licence on Hugging Face and an HF token (Stability AI Community License). MusicGen Small/Medium/Large (32 kHz), AudioLDM-S, AudioLDM 2, AudioLDM 2 Large (16 kHz). |
| **Video** | Diffusers folders / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2, Wan 2.1 T2V 1.3B (480p), SVD-XT 1.1 (image to video). LTX-Video is not integrated. In the cloud: MiniMax Hailuo 02 / 2.3. |

---

## <a id="yapi"></a> 📁 Folder structure

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Windows launcher (double-click to open)
├── linux.sh                   # Linux launcher (run from the terminal)
├── mac.sh                     # macOS launcher (run from the terminal)
├── LICENSE                    # MIT open source licence
├── README.md                  # Detailed documentation in Turkish
├── scripts/
│   ├── setup/                 # Automatic setup scripts for each platform
│   ├── reset/                 # Clean setup and environment reset tools
│   ├── server/                # Node.js local web server and process manager
│   ├── workers/               # Python / Node workers for TTS, speech recognition, music and video
│   └── build/                 # Optional helpers for building from source
└── app/
    ├── frontend/              # Web interface source code (React + Vite)
    ├── models/                # Image models (.safetensors, .ckpt)
    ├── llm-models/            # Language models (.gguf)
    ├── speech-models/         # Whisper (.bin), Duyu and Seda speech recognition models
    ├── tts-models/            # Text-to-speech (TTS) models
    ├── music-models/          # Stable Audio 3 / MusicGen / AudioLDM models
    ├── video-models/          # AnimateDiff / Wan 2.1 / SVD models
    ├── reference-voices/      # Reference recordings for voice cloning
    └── outputs/               # Generated images and their parameters
```

---

## <a id="baslarken"></a> 🚀 Getting started (setup and launch)

> 📺 **Video guide:** watch the [intro and setup video](https://youtu.be/jqFI4pxobBY) (in Turkish) to see the setup and use step by step.

Make sure a modern web browser (Chrome, Edge, Brave, Firefox etc.) is installed, then follow the steps for your operating system:

### <a id="windows-kurulumu"></a> 🪟 Windows setup

1. **Start:** double-click `windows.bat`.
   > *On first run the script downloads and configures the portable Node.js environment, the GPU/CPU engines for your system and the Python components for Turkish speech / music / video. The total download is about 7-9 GB (without models) and can take a long time on a slow connection.*
2. **Add models:** drop your downloaded models into the matching folders, or download them with one click from the **Model Yöneticisi** (Model Manager) tab.
3. **Start using it:** `http://localhost:1420` opens in your browser automatically.

---

### <a id="linux-kurulumu"></a> 🐧 Linux setup

#### 1. Standard terminal setup and launch
To install from the terminal on Ubuntu, Debian, Fedora, Arch, Linux Mint and similar distributions:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **Make the scripts executable:**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **Start the app:**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **First run:** the script installs the portable Linux Node.js environment and the GPU/CPU engines under `app/` and opens your browser.
   > - **NVIDIA users:** CUDA acceleration is detected or installed automatically.
   > - **AMD Radeon GPU:** run `./linux.sh --max-perf` to add ROCm support.
   > - **Intel Core Ultra NPU:** use `./linux.sh --setup-openvino` for OpenVINO NPU support.

4. **Add models:** download models with one click from the **Model Yöneticisi** (Model Manager) tab, or move your own models into `app/models/` or `app/llm-models/`.

#### 2. Setup on a USB stick / external drive (portable use)
The project is **100% self-contained**; it installs no global packages on your operating system. All engines, settings and downloaded models stay inside the project's own folder (`app/`), so you can run the studio plug-and-play from a USB stick or an external SSD.

* **⚠️ USB file system format (important):**
  * **Do not use FAT32:** FAT32 does not support single files **larger than 4 GB**. AI models are usually 4-8 GB or more, so the download would stop halfway.
  * **Recommended formats:** **exFAT** or **NTFS** for shared use on Windows and Linux, **ext4** if you only use Linux (USB 3.0+ or an external SSD is recommended).

* **Running from USB, step by step:**
  1. Plug in the USB stick and go to its folder in the terminal:
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. Clone the project directly onto the USB stick:
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. Start it:
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **If you get a permission error:** some Linux distributions mount external USB drives with the `noexec` flag for security. If `./linux.sh` is refused, start it with `bash linux.sh`.

---

### <a id="macos-kurulumu"></a> 🍏 macOS setup

1. **Make the script executable:** open the terminal and run this in the project folder:
   ```bash
   chmod +x mac.sh
   ```
2. **Start:**
   ```bash
   ./mac.sh
   ```
   > The prebuilt macOS engine is optimised for **Apple Silicon (M1, M2, M3, M4 or newer)** and uses **Metal** GPU acceleration.
3. **Start using it:** open `http://localhost:1420` in your browser.

---

## <a id="donanim"></a> 🖥️ Hardware compatibility and acceleration

### Windows hardware support

| Graphics card / hardware | Technology used | Acceleration | Notes |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 Native hardware | Best performance with CUDA 12 optimisations (`sd-cuda.exe`). |
| **AMD Radeon** | Vulkan | 🟢 Native hardware | High performance with Vulkan API acceleration (`sd-vulkan.exe`). |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 Native hardware | Vulkan acceleration is used for Intel GPUs. |
| **Integrated graphics / CPU only** | CPU | 🟡 CPU mode | Runs on the CPU cores without hardware acceleration (slower). |

### Linux hardware support

| Graphics card / hardware | Primary engine | Fallback engine | Notes |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | NVIDIA cards are detected automatically. Installs the prebuilt CUDA binary or builds it from source. |
| **AMD Radeon** | ROCm | Vulkan | Gives the best AMD performance if the ROCm drivers are installed. |
| **Intel Arc / integrated** | Vulkan | CPU | Multi-vendor Vulkan API support. |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | Requires the Intel Linux NPU driver, kernel 6.6+ and `./linux.sh --setup-openvino`. |
| **CPU only** | CPU | - | Runs on the processor on every system. |

### macOS hardware support

| Hardware architecture | Primary acceleration | Notes |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | Excellent memory and GPU efficiency with the official ARM64 engine. |

---

## <a id="sss"></a> ❓ Troubleshooting and FAQ

* **Resetting and repairing the environment:**  
  If a component was not downloaded completely or you want a clean environment, run `scripts/reset/reset.ps1` (Windows) or `scripts/reset/reset.sh` (Linux/macOS). This does **not** delete your models or generated images; it only renews the engines and the cache.

* **Linux `GLIBC_2.38 not found` error:**  
  The prebuilt Linux engines need the modern `glibc 2.38+` libraries (Ubuntu 24.04, Fedora 40+, Mint 22 etc.). On an older distribution, upgrade your operating system or build the engines from source.

* **Port conflict (port in use warning):**  
  The web interface uses port `1420` by default. If it is taken, the app finds the next free port and starts there.

* **Choosing between two GPUs / integrated graphics:**  
  The Vulkan engine uses `vulkaninfo` to pick the discrete graphics card automatically on Windows and Linux (e.g. AMD Ryzen integrated graphics + NVIDIA card). To force one by hand: `SD_VULKAN_DEVICE=vulkan1 ./linux.sh` (on Windows `set SD_VULKAN_DEVICE=vulkan1`).

* **"Python packages not found" error in Turkish TTS / music / video:**  
  These features use the private Python environment installed into `app/tools/python-env` during the first setup. If the setup was interrupted or failed, close the app and run `scripts\setup\setup-python.ps1` again with right-click > "Run with PowerShell". When an update adds new packages, `windows.bat` installs the missing ones at the next start. On Linux / macOS the app scans conda / system Python environments and picks one that can import the required packages; to install them yourself, run `pip install -r scripts/setup/requirements-ai.txt` after PyTorch, then `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt`. To use a specific environment, add a line such as `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}` to `app/config/python-paths.json`.

* **Stable Audio 3 download fails with "gated" / 401:**  
  Stable Audio 3 models require you to accept a licence on Hugging Face. Sign in on the model page (e.g. `huggingface.co/stabilityai/stable-audio-3-small-music`), accept the licence, then save a token with "Read" permission under Model Merkezi (Model Hub) > **HF Token Ekle** (Add HF token) and restart the download. Small Music, Small SFX and Medium each need their own approval.

* **Access from another device (over the network):**  
  For security the server listens only on `127.0.0.1` and rejects foreign `Host` headers and browser requests from other sites. For access from your local network, start it with the environment variables `LISTEN_HOST=0.0.0.0` and `ALLOWED_HOSTS=192.168.1.20` (your computer's IP).

* **"llama" error while loading a model / Windows `0xC0000135` (missing DLL) error:**  
  The most common cause is a missing or outdated **Microsoft Visual C++ 2015-2022 x64** runtime. `windows.bat` checks for it at every start and, if needed, downloads it from Microsoft and installs it (choose "Yes" if Windows asks for administrator permission). If permission was refused or the installation failed, install the package yourself from [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe), close the open PowerShell / command window and start `windows.bat` again. If the problem continues, update your graphics driver (NVIDIA Game Ready / AMD Adrenalin / Intel); the Vulkan/CUDA runtime may be missing.

---

## <a id="derleme"></a> 🛠️ Building from source (advanced)

If you use an older Linux distribution or special hardware, you can build the backend engines from scratch on your own system:

### Requirements
* `git`, `cmake`, `make` (or `ninja`) and a modern C++17 compiler (`g++` / `clang++`).
* **For CUDA:** NVIDIA CUDA Toolkit (`nvcc`).
* **For Vulkan:** the Vulkan SDK and the `glslc` package.

### Build steps:
```bash
# 1. Clone the source repository
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. Configure for your hardware (choose one):
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. Start the build
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. Copy the resulting binaries into the matching project folder
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 Licence

This project is released under the **[MIT License](LICENSE)**. The `stable-diffusion.cpp` and `llama.cpp` projects it uses have their own open source licences (MIT). The AI models you download are subject to their own terms of use.

---

## <a id="iletisim"></a> 📢 Contact and community

* 🎬 **Intro and setup video:** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **Our YouTube channel:** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **Email:** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

If you like the project, you can support it with a **⭐ star** on GitHub and by subscribing to our YouTube channel!
