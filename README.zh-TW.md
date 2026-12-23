[Türkçe](README.md) · [English](README.en.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md) · [Bahasa Indonesia](README.id.md) · [हिन्दी](README.hi.md) · [简体中文](README.zh-CN.md) · **繁體中文**

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>適用於 Windows、Linux 和 macOS 的可攜式本機 AI 工作室：Stable Diffusion（圖片生成）、LLM（AI 聊天）、Whisper / Duyu / Seda（語音轉文字）、土耳其文 TTS（Antalia、Ahenk、EMA、Supertonic、OmniVoice）、音樂與音效（Stable Audio 3、MusicGen、AudioLDM）以及影片（AnimateDiff、Wan 2.1、SVD）。支援 NVIDIA/AMD/Intel GPU 和 Apple Silicon 加速。</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 觀看應用程式介紹與安裝的分步影片（DD:YZ 頻道，土耳其文）</a>
</p>

> ℹ️ 應用程式介面為土耳其文。下文中的選單名稱保留土耳其文原文，括號內為中文含義。

---

## 📑 目錄

* [Sansürsüz Lokal AI Stüdyosu 是什麼？](#nedir)
* [主要特點](#ozellikler)
* [工作區與引擎架構](#mimari)
* [支援的模型](#modeller)
* [資料夾結構](#yapi)
* [快速開始（安裝與執行）](#baslarken)
  * [Windows 安裝](#windows-kurulumu)
  * [Linux 安裝](#linux-kurulumu)
  * [macOS 安裝](#macos-kurulumu)
* [硬體相容性與加速](#donanim)
* [故障排除與常見問題](#sss)
* [從原始碼編譯（進階）](#derleme)
* [授權條款](#lisans)
* [聯絡與社群](#iletisim)

---

## <a id="nedir"></a> 💡 Sansürsüz Lokal AI Stüdyosu 是什麼？

**Sansürsüz Lokal AI Stüdyosu - DD:YZ**（土耳其文，意為「無審查本機 AI 工作室」）是適用於 Windows、Linux 和 macOS 的一體化本機 AI 中心，完全離線、可攜、自成一體（*self-contained*）。與雲端服務不同，它完全在您自己的硬體上執行，沒有審查、內容過濾、資料追蹤、訂閱費用，也不強制登入。

它把以下本機 AI 功能集中在一個簡單易用的介面中：

1. 🎨 **圖片生成（Stable Diffusion）：** 使用 SD 1.5 和 SDXL 的 `.safetensors` / `.ckpt` 模型進行文生圖和圖生圖（img2img）。
2. 💬 **文字聊天（LLM）：** 基於 `llama.cpp`，用 GGUF 格式的開放語言模型私密聊天（可選網頁搜尋和雲端模型）。
3. 🎙️ **語音轉文字（Whisper / Duyu / Seda）：** 使用 `whisper.cpp`、針對土耳其文最佳化的 Duyu-small，以及能自動加上標點的 Seda-v0.2 轉寫影音檔案和麥克風錄音；支援 Harfiyen 土耳其文標點、SRT/VTT 字幕和卡拉 OK 式字幕影片匯出。
4. 🔊 **文字轉語音（土耳其文 TTS）：** Antalia-2 Mini（男聲）、Ahenk Cep（女聲，7 種風格）、EMA Lightning、Supertonic-3（10 種聲音）和 OmniVoice（零樣本聲音複製）。Kokoro 只有英文聲音。
5. 🎵 **音樂與音效：** 用 Stable Audio 3（Small Music / Medium，44.1 kHz 立體聲）和 MusicGen（Small / Medium / Large）生成音樂；用 Stable Audio 3 Small SFX 和 AudioLDM / AudioLDM 2 生成音效。
6. 🎬 **影片：** 用 AnimateDiff 和 Wan 2.1 T2V 1.3B 文生影片，用 Stable Video Diffusion XT 1.1 圖生影片。

---

## <a id="ozellikler"></a> ✨ 主要特點

* 🔒 **本機且私密：** 本機模型的所有推論都在您自己的硬體上完成。雲端模型（OpenRouter、OpenAI、Gemini、Anthropic、ElevenLabs、MiniMax）只有在您輸入 API 金鑰並選中時才會使用；此時內容會發送給相應服務，並可能產生費用。
* 📦 **可攜式安裝（Windows）：** Node.js、圖片 / 文字 / 語音辨識引擎，以及土耳其文 TTS、Duyu / Seda、音樂和影片所需的專用 Python 環境（Python 3.12 + PyTorch + 套件）會在首次執行時安裝到專案資料夾（`app/tools/`），不會在系統中全域安裝任何東西。NVIDIA 顯示卡會安裝與驅動程式相符的 CUDA 版 PyTorch，其他系統安裝 CPU 版。
* ⚡ **自動硬體加速：** 自動偵測系統，並啟用 NVIDIA（CUDA）、AMD（ROCm / Vulkan）、Intel（Vulkan / OpenVINO NPU）或 Apple Silicon（Metal）加速。
* 📥 **內建模型管理器：** 在應用程式內一鍵下載並管理 Hugging Face 上的開放模型。
* 📊 **即時效能監控：** 在網頁介面中即時查看 CPU、RAM、GPU 和 VRAM 的使用情況。
* 🖼️ **本機作品庫：** 自動整理並儲存所有生成的圖片、提示詞參數和 JSON 中繼資料。

---

## <a id="mimari"></a> 🏗️ 工作區與引擎架構

為避免浪費記憶體（RAM）和顯示記憶體（VRAM），文字引擎與圖片引擎預設互斥執行。您可以在介面中一鍵切換工作區：

* **圖片生成工作區：** 使用經過最佳化的 `stable-diffusion.cpp` 引擎。圖片模型存放在 `app/models/`。
* **文字聊天工作區：** 使用可攜式 `llama.cpp` 伺服器引擎。語言模型（`.gguf`）存放在 `app/llm-models/`。
* **語音辨識（Whisper / Duyu / Seda）：** Whisper 模型由 `whisper.cpp` 執行，Duyu 和 Seda 由 Python 處理程序（`scripts/workers/speech-*.py`）執行，存放在 `app/speech-models/`。
* **文字轉語音（TTS）：** 土耳其文引擎由 Python 處理程序（`scripts/workers/tts-*.py`）執行，Kokoro 由 `kokoro-js` 執行（`app/tts-models/`）。
* **音樂 / 音效與影片：** 使用 PyTorch + diffusers / transformers 處理程序（`scripts/workers/music-worker.py`、`stable-audio-worker.py`、`video-generator-worker.py`）；模型位於 `app/music-models/` 和 `app/video-models/`。

---

## <a id="modeller"></a> 🧠 支援的模型

本應用程式針對可由內建引擎直接載入的單一檔案本機模型進行了最佳化。

### 圖片生成模型

| 模型類型 | 支援情況 | 檔案位置 | 說明 |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ 完全支援 | `app/models/` | 速度最快、相容性最好。使用 `.safetensors` 或 `.ckpt` 檔案。 |
| **SDXL Checkpoint** | ✅ 完全支援 | `app/models/` | 高解析度、高品質。比 SD 1.5 需要更多顯示記憶體。 |
| **單一檔案 SD/SDXL GGUF** | ⚠️ 有限支援 | `app/models/` | 僅支援打包為獨立單一檔案的 GGUF checkpoint。 |
| **OpenVINO 圖片模型** | ⚡ Intel NPU | `app/openvino-models/` | 完成 Intel Core Ultra NPU 設定後，可在 Model Yöneticisi（模型管理器）中下載。 |
| **CoreML 圖片模型** | 🍎 Apple Silicon | `app/models/` | 在 macOS 上借助 Apple Silicon 和 CoreML 最佳化執行。 |
| **多檔案的 Flux、Hunyuan、Wan、Z-Image** | ❌ 不支援 | - | 需要單獨的擴散、VAE 和 text-encoder 檔案的複雜工作流程無法一鍵載入。 |
| **LoRA / ControlNet / 單獨的 VAE** | ❌ 不支援 | - | 輔助元件不能作為獨立模型啟動。 |

#### 模型管理器中推薦的部分圖片模型：

| 模型名稱 | 檔名 | 架構 | 大小 | 推薦用途 |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | 照片級寫實人像和風景（4-6 步，CFG 1.5，Euler + SGM Uniform）。 |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | 插畫、數位藝術、奇幻和 3D 渲染風格（4-6 步，Euler + SGM Uniform）。 |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | 照片級寫實人像和場景（30 步，CFG 4-6，DPM++ 2M + Karras）。 |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | 照片級寫實的 SD 1.5；AnimateDiff 影片也以此模型為基礎。 |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | 快速、低顯示記憶體佔用的通用生成，適合入門和中端 GPU。 |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | 輕量級 SD 1.5 模型，適合寫實的人物和環境細節。 |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | 動漫、風格化繪畫和 2.5D 風格（檔案為 fp32，因此較大）。 |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | 原版 SD 1.5 基礎模型。 |

---

### 文字、語音辨識與語音合成模型

| 工作區 | 支援的格式 | 檔案位置 | 說明 |
| :--- | :--- | :--- | :--- |
| **文字聊天（LLM）** | `.gguf` (llama.cpp) | `app/llm-models/` | 所有 GGUF 格式的開放語言模型：Qwen 2.5、Llama 3、Mistral、Gemma 等。如需圖片理解（Vision），可新增相符的 `mmproj` 檔案。 |
| **語音轉文字（STT）** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper（tiny、base、small、large-v3-turbo）；土耳其文可用 Duyu-small（Kaan Aydınlı，FLEURS-tr 7.87% WER）和 Seda-v0.2（Ahmet Atasoğlu，FLEURS-tr 6.38% WER；自動寫出標點、大寫和數字，CC BY-SA 4.0）。 |
| **文字轉語音（TTS）** | 模型資料夾 / `.json` 定義 | `app/tts-models/` | 土耳其文：Antalia-2 Mini、Ahenk Cep、EMA Lightning、Supertonic-3、OmniVoice。Kokoro 僅支援英文。XTTS、Chatterbox、CosyVoice 和 Piper 未整合在此版本中。 |
| **音樂 / 音效** | Stable Audio 3 / Diffusers / AudioCraft 資料夾 | `app/music-models/` | Stable Audio 3 Small Music、Small SFX（最長 120 秒）和 Medium（NVIDIA GPU，最長 300 秒），44.1 kHz 立體聲；需要在 Hugging Face 上接受授權條款並提供 HF token（Stability AI Community License）。MusicGen Small/Medium/Large（32 kHz）、AudioLDM-S、AudioLDM 2、AudioLDM 2 Large（16 kHz）。 |
| **Video** | Diffusers 資料夾 / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2、Wan 2.1 T2V 1.3B（480p）、SVD-XT 1.1（圖生影片）。未整合 LTX-Video。雲端：MiniMax Hailuo 02 / 2.3。 |

---

## <a id="yapi"></a> 📁 資料夾結構

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Windows 啟動器（按兩下開啟）
├── linux.sh                   # Linux 啟動器（在終端機中執行）
├── mac.sh                     # macOS 啟動器（在終端機中執行）
├── LICENSE                    # MIT 開放原始碼授權條款
├── README.md                  # 詳細的土耳其文文件
├── scripts/
│   ├── setup/                 # 各平台的自動安裝指令碼
│   ├── reset/                 # 全新安裝與環境重置工具
│   ├── server/                # Node.js 本機網頁伺服器與處理程序管理
│   ├── workers/               # TTS、語音辨識、音樂和影片的 Python / Node 處理程序
│   └── build/                 # 可選的原始碼編譯輔助工具
└── app/
    ├── frontend/              # 網頁介面原始碼（React + Vite）
    ├── models/                # 圖片模型（.safetensors, .ckpt）
    ├── llm-models/            # 語言模型（.gguf）
    ├── speech-models/         # Whisper（.bin）、Duyu 和 Seda 語音辨識模型
    ├── tts-models/            # 語音合成（TTS）模型
    ├── music-models/          # Stable Audio 3 / MusicGen / AudioLDM 模型
    ├── video-models/          # AnimateDiff / Wan 2.1 / SVD 模型
    ├── reference-voices/      # 用於聲音複製的參考錄音
    └── outputs/               # 生成的圖片及其參數
```

---

## <a id="baslarken"></a> 🚀 快速開始（安裝與執行）

> 📺 **影片教學：** 觀看[介紹與安裝影片](https://youtu.be/jqFI4pxobBY)（土耳其文），逐步了解安裝和使用方法。

請先確認已安裝現代瀏覽器（Chrome、Edge、Brave、Firefox 等），然後按照您的作業系統執行以下步驟：

### <a id="windows-kurulumu"></a> 🪟 Windows 安裝

1. **啟動：** 按兩下 `windows.bat`。
   > *首次執行時，指令碼會自動下載並配置可攜版 Node.js 環境、適合您系統的 GPU/CPU 引擎，以及土耳其文語音 / 音樂 / 影片所需的 Python 元件。總下載量約 7-9 GB（不含模型），視網路速度可能需要較長時間。*
2. **新增模型：** 把已下載的模型放入相應資料夾，或在 **Model Yöneticisi**（模型管理器）分頁中一鍵下載。
3. **開始使用：** 瀏覽器會自動開啟 `http://localhost:1420`。

---

### <a id="linux-kurulumu"></a> 🐧 Linux 安裝

#### 1. 標準終端機安裝與啟動
在 Ubuntu、Debian、Fedora、Arch、Linux Mint 等發行版上透過終端機安裝：

1. **複製儲存庫：**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **授予執行權限：**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **啟動應用程式：**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **首次執行：** 指令碼會把 Linux 可攜版 Node.js 環境和 GPU/CPU 引擎自動安裝到 `app/` 資料夾，並開啟瀏覽器。
   > - **NVIDIA 使用者：** 自動偵測或安裝 CUDA 加速。
   > - **AMD Radeon GPU：** 執行 `./linux.sh --max-perf` 可新增 ROCm 支援。
   > - **Intel Core Ultra NPU：** 使用 `./linux.sh --setup-openvino` 啟用 OpenVINO NPU 支援。

4. **載入模型：** 在 **Model Yöneticisi**（模型管理器）分頁中一鍵下載，或把自己的模型移動到 `app/models/` 或 `app/llm-models/`。

#### 2. 安裝到隨身碟 / 外接硬碟（可攜使用）
本專案 **100% 自成一體（self-contained）**，不會在作業系統中安裝任何全域套件。所有引擎、設定和下載的模型都儲存在專案自己的資料夾（`app/`）中，因此可以直接從隨身碟或外接 SSD 隨插即用。

* **⚠️ 隨身碟檔案系統格式（重要）：**
  * **不要使用 FAT32：** FAT32 不支援**大於 4 GB** 的單個檔案。AI 模型通常為 4-8 GB 或更大，下載會中途失敗。
  * **推薦格式：** 需要在 Windows 和 Linux 之間共用時選 **exFAT** 或 **NTFS**，只在 Linux 上使用時選 **ext4**（建議使用 USB 3.0+ 或外接 SSD）。

* **從隨身碟執行的步驟：**
  1. 插入隨身碟，並在終端機中進入其目錄：
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. 把專案直接複製到隨身碟：
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. 啟動：
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **如果出現權限錯誤：** 某些 Linux 發行版出於安全考慮，會以 `noexec` 選項掛載外接 USB 磁碟。如果 `./linux.sh` 被拒絕，請直接用 `bash linux.sh` 啟動。

---

### <a id="macos-kurulumu"></a> 🍏 macOS 安裝

1. **授予執行權限：** 開啟終端機，在專案資料夾中執行：
   ```bash
   chmod +x mac.sh
   ```
2. **啟動：**
   ```bash
   ./mac.sh
   ```
   > 預編譯的 macOS 引擎針對 **Apple Silicon（M1、M2、M3、M4 或更新）** 進行了最佳化，並使用 **Metal** GPU 加速。
3. **開始使用：** 在瀏覽器中開啟 `http://localhost:1420`。

---

## <a id="donanim"></a> 🖥️ 硬體相容性與加速

### Windows 硬體支援

| 顯示卡 / 硬體 | 使用的技術 | 加速狀態 | 說明 |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 原生硬體 | 借助 CUDA 12 最佳化獲得最高效能（`sd-cuda.exe`）。 |
| **AMD Radeon** | Vulkan | 🟢 原生硬體 | 借助 Vulkan API 加速獲得高效能（`sd-vulkan.exe`）。 |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 原生硬體 | Intel GPU 使用 Vulkan 加速。 |
| **內建顯示卡 / 僅 CPU** | CPU | 🟡 CPU 模式 | 在沒有硬體加速的情況下使用 CPU 核心執行（較慢）。 |

### Linux 硬體支援

| 顯示卡 / 硬體 | 主要引擎 | 備用引擎 | 說明 |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | 自動偵測 NVIDIA 顯示卡。安裝現成的 CUDA 二進位檔案，或從原始碼編譯。 |
| **AMD Radeon** | ROCm | Vulkan | 如果已安裝 ROCm 驅動程式，可獲得最佳 AMD 效能。 |
| **Intel Arc / 內建顯示卡** | Vulkan | CPU | 透過 Vulkan API 支援多家廠商。 |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | 需要 Intel Linux NPU 驅動程式、kernel 6.6+ 以及 `./linux.sh --setup-openvino`。 |
| **僅 CPU** | CPU | - | 可在所有系統的處理器上執行。 |

### macOS 硬體支援

| 硬體架構 | 主要加速方式 | 說明 |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | 官方 ARM64 引擎，記憶體和 GPU 效率出色。 |

---

## <a id="sss"></a> ❓ 故障排除與常見問題

* **重置和修復環境：**  
  如果某個元件下載不完整，或您想清理環境，請執行 `scripts/reset/reset.ps1`（Windows）或 `scripts/reset/reset.sh`（Linux/macOS）。此操作**不會**刪除您的模型或生成的圖片，只會更新引擎和快取。

* **Linux `GLIBC_2.38 not found` 錯誤：**  
  預編譯的 Linux 引擎需要較新的 `glibc 2.38+` 庫（Ubuntu 24.04、Fedora 40+、Mint 22 等）。如果發行版較舊，請升級作業系統或從原始碼編譯引擎。

* **連接埠衝突（連接埠被佔用）：**  
  網頁介面預設使用連接埠 `1420`。如果該連接埠已被佔用，系統會自動尋找下一個空閒連接埠。

* **雙 GPU / 內建顯示卡的選擇：**  
  Vulkan 引擎會在 Windows 和 Linux 上透過 `vulkaninfo` 自動選擇獨立顯示卡（例如 AMD Ryzen 內建顯示卡 + NVIDIA 顯示卡）。如需手動指定：`SD_VULKAN_DEVICE=vulkan1 ./linux.sh`（Windows 上為 `set SD_VULKAN_DEVICE=vulkan1`）。

* **土耳其文 TTS / 音樂 / 影片出現「找不到 Python 套件」錯誤：**  
  這些功能使用首次安裝時建立在 `app/tools/python-env` 中的專用 Python 環境。如果安裝中斷或失敗，請關閉應用程式，以滑鼠右鍵按一下 `scripts\setup\setup-python.ps1` >「使用 PowerShell 執行」重新執行。更新帶來新套件時，`windows.bat` 會在下次啟動時自動補齊。在 Linux / macOS 上，應用程式會掃描 conda / 系統 Python 環境，並選擇能夠匯入所需套件的環境；如需自行安裝，請在裝好 PyTorch 後執行 `pip install -r scripts/setup/requirements-ai.txt`，再執行 `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt`。如需指定環境，請在 `app/config/python-paths.json` 中寫入例如 `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}`。

* **下載 Stable Audio 3 時出現「gated」/ 401 錯誤：**  
  Stable Audio 3 模型要求在 Hugging Face 上接受授權條款。請在模型頁面（例如 `huggingface.co/stabilityai/stable-audio-3-small-music`）登入並接受授權條款，然後在 Model Merkezi（模型中心）> **HF Token Ekle**（新增 HF token）中儲存具有「Read」權限的 token，再重新開始下載。Small Music、Small SFX 和 Medium 需要分別接受。

* **從其他裝置存取（透過網路）：**  
  出於安全考慮，伺服器只監聽 `127.0.0.1`，並拒絕外來的 `Host` 標頭和來自其他網站的瀏覽器請求。如需在區域網路中存取，請使用環境變數 `LISTEN_HOST=0.0.0.0` 和 `ALLOWED_HOSTS=192.168.1.20`（您電腦的 IP）啟動。

* **載入模型時出現「llama」錯誤 / Windows `0xC0000135`（缺少 DLL）錯誤：**  
  最常見的原因是系統缺少 **Microsoft Visual C++ 2015-2022 x64** 執行階段元件或版本過舊。`windows.bat` 每次啟動都會檢查，如有缺失會從 Microsoft 下載並安裝（如果 Windows 請求管理員權限，請選擇「是」）。如果權限被拒絕或安裝失敗，請透過 [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe) 手動安裝，關閉已開啟的 PowerShell / 命令視窗，然後重新啟動 `windows.bat`。如果問題依舊，請更新顯示卡驅動程式（NVIDIA Game Ready / AMD Adrenalin / Intel），可能缺少 Vulkan/CUDA 執行階段元件。

---

## <a id="derleme"></a> 🛠️ 從原始碼編譯（進階）

如果您使用較舊的 Linux 發行版或特殊硬體，可以在自己的系統上從頭編譯後端引擎：

### 要求
* `git`、`cmake`、`make`（或 `ninja`）以及現代 C++17 編譯器（`g++` / `clang++`）。
* **CUDA：** NVIDIA CUDA Toolkit（`nvcc`）。
* **Vulkan：** Vulkan SDK 和 `glslc` 套件。

### 編譯步驟：
```bash
# 1. 複製原始碼儲存庫
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. 按您的硬體進行配置（選擇一項）：
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. 開始編譯
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. 把生成的二進位檔案複製到專案的相應資料夾
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 授權條款

本專案採用 **[MIT 授權條款](LICENSE)**。專案使用的 `stable-diffusion.cpp` 和 `llama.cpp` 擁有各自的開放原始碼授權條款（MIT）。您下載的 AI 模型受其各自使用條款約束。

---

## <a id="iletisim"></a> 📢 聯絡與社群

* 🎬 **介紹與安裝影片：** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **我們的 YouTube 頻道：** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **電子郵件：** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

如果您喜歡這個專案，歡迎在 GitHub 上點一顆 **⭐ 星**，並訂閱我們的 YouTube 頻道！
