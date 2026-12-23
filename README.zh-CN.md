[Türkçe](README.md) · [English](README.en.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md) · [Bahasa Indonesia](README.id.md) · [हिन्दी](README.hi.md) · **简体中文** · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>适用于 Windows、Linux 和 macOS 的便携式本地 AI 工作室：Stable Diffusion（图像生成）、LLM（AI 聊天）、Whisper / Duyu / Seda（语音转文字）、土耳其语 TTS（Antalia、Ahenk、EMA、Supertonic、OmniVoice）、音乐与音效（Stable Audio 3、MusicGen、AudioLDM）以及视频（AnimateDiff、Wan 2.1、SVD）。支持 NVIDIA/AMD/Intel GPU 和 Apple Silicon 加速。</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 观看应用介绍与安装的分步视频（DD:YZ 频道，土耳其语）</a>
</p>

> ℹ️ 应用界面为土耳其语。下文中的菜单名称保留土耳其语原文，括号内为中文含义。

---

## 📑 目录

* [Sansürsüz Lokal AI Stüdyosu 是什么？](#nedir)
* [主要特点](#ozellikler)
* [工作区与引擎架构](#mimari)
* [支持的模型](#modeller)
* [文件夹结构](#yapi)
* [快速开始（安装与运行）](#baslarken)
  * [Windows 安装](#windows-kurulumu)
  * [Linux 安装](#linux-kurulumu)
  * [macOS 安装](#macos-kurulumu)
* [硬件兼容性与加速](#donanim)
* [故障排除与常见问题](#sss)
* [从源码编译（高级）](#derleme)
* [许可证](#lisans)
* [联系与社区](#iletisim)

---

## <a id="nedir"></a> 💡 Sansürsüz Lokal AI Stüdyosu 是什么？

**Sansürsüz Lokal AI Stüdyosu - DD:YZ**（土耳其语，意为“无审查本地 AI 工作室”）是面向 Windows、Linux 和 macOS 的一体化本地 AI 中心，完全离线、便携、自成一体（*self-contained*）。与云端服务不同，它完全在您自己的硬件上运行，没有审查、内容过滤、数据追踪、订阅费用，也不强制登录。

它把以下本地 AI 功能集中在一个简单易用的界面中：

1. 🎨 **图像生成（Stable Diffusion）：** 使用 SD 1.5 和 SDXL 的 `.safetensors` / `.ckpt` 模型进行文生图和图生图（img2img）。
2. 💬 **文字聊天（LLM）：** 基于 `llama.cpp`，用 GGUF 格式的开放语言模型私密聊天（可选网页搜索和云端模型）。
3. 🎙️ **语音转文字（Whisper / Duyu / Seda）：** 使用 `whisper.cpp`、针对土耳其语优化的 Duyu-small，以及能自动添加标点的 Seda-v0.2 转写音视频文件和麦克风录音；支持 Harfiyen 土耳其语标点、SRT/VTT 字幕和卡拉 OK 式字幕视频导出。
4. 🔊 **文字转语音（土耳其语 TTS）：** Antalia-2 Mini（男声）、Ahenk Cep（女声，7 种风格）、EMA Lightning、Supertonic-3（10 种声音）和 OmniVoice（零样本声音克隆）。Kokoro 只有英语声音。
5. 🎵 **音乐与音效：** 用 Stable Audio 3（Small Music / Medium，44.1 kHz 立体声）和 MusicGen（Small / Medium / Large）生成音乐；用 Stable Audio 3 Small SFX 和 AudioLDM / AudioLDM 2 生成音效。
6. 🎬 **视频：** 用 AnimateDiff 和 Wan 2.1 T2V 1.3B 文生视频，用 Stable Video Diffusion XT 1.1 图生视频。

---

## <a id="ozellikler"></a> ✨ 主要特点

* 🔒 **本地且私密：** 本地模型的所有推理都在您自己的硬件上完成。云端模型（OpenRouter、OpenAI、Gemini、Anthropic、ElevenLabs、MiniMax）只有在您输入 API 密钥并选中时才会使用；此时内容会发送给相应服务，并可能产生费用。
* 📦 **便携式安装（Windows）：** Node.js、图像 / 文字 / 语音识别引擎，以及土耳其语 TTS、Duyu / Seda、音乐和视频所需的专用 Python 环境（Python 3.12 + PyTorch + 软件包）会在首次运行时安装到项目文件夹（`app/tools/`），不会在系统中全局安装任何东西。NVIDIA 显卡会安装与驱动匹配的 CUDA 版 PyTorch，其他系统安装 CPU 版。
* ⚡ **自动硬件加速：** 自动检测系统，并启用 NVIDIA（CUDA）、AMD（ROCm / Vulkan）、Intel（Vulkan / OpenVINO NPU）或 Apple Silicon（Metal）加速。
* 📥 **内置模型管理器：** 在应用内一键下载并管理 Hugging Face 上的开放模型。
* 📊 **实时性能监控：** 在网页界面中实时查看 CPU、RAM、GPU 和 VRAM 的使用情况。
* 🖼️ **本地作品库：** 自动整理并保存所有生成的图像、提示词参数和 JSON 元数据。

---

## <a id="mimari"></a> 🏗️ 工作区与引擎架构

为避免浪费内存（RAM）和显存（VRAM），文字引擎与图像引擎默认互斥运行。您可以在界面中一键切换工作区：

* **图像生成工作区：** 使用经过优化的 `stable-diffusion.cpp` 引擎。图像模型存放在 `app/models/`。
* **文字聊天工作区：** 使用便携式 `llama.cpp` 服务器引擎。语言模型（`.gguf`）存放在 `app/llm-models/`。
* **语音识别（Whisper / Duyu / Seda）：** Whisper 模型由 `whisper.cpp` 运行，Duyu 和 Seda 由 Python 进程（`scripts/workers/speech-*.py`）运行，存放在 `app/speech-models/`。
* **文字转语音（TTS）：** 土耳其语引擎由 Python 进程（`scripts/workers/tts-*.py`）运行，Kokoro 由 `kokoro-js` 运行（`app/tts-models/`）。
* **音乐 / 音效与视频：** 使用 PyTorch + diffusers / transformers 进程（`scripts/workers/music-worker.py`、`stable-audio-worker.py`、`video-generator-worker.py`）；模型位于 `app/music-models/` 和 `app/video-models/`。

---

## <a id="modeller"></a> 🧠 支持的模型

本应用针对可由内置引擎直接加载的单文件本地模型进行了优化。

### 图像生成模型

| 模型类型 | 支持情况 | 文件位置 | 说明 |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ 完全支持 | `app/models/` | 速度最快、兼容性最好。使用 `.safetensors` 或 `.ckpt` 文件。 |
| **SDXL Checkpoint** | ✅ 完全支持 | `app/models/` | 高分辨率、高质量。比 SD 1.5 需要更多显存。 |
| **单文件 SD/SDXL GGUF** | ⚠️ 有限支持 | `app/models/` | 仅支持打包为独立单文件的 GGUF checkpoint。 |
| **OpenVINO 图像模型** | ⚡ Intel NPU | `app/openvino-models/` | 完成 Intel Core Ultra NPU 设置后，可在 Model Yöneticisi（模型管理器）中下载。 |
| **CoreML 图像模型** | 🍎 Apple Silicon | `app/models/` | 在 macOS 上借助 Apple Silicon 和 CoreML 优化运行。 |
| **多文件的 Flux、Hunyuan、Wan、Z-Image** | ❌ 不支持 | - | 需要单独的扩散、VAE 和 text-encoder 文件的复杂工作流无法一键加载。 |
| **LoRA / ControlNet / 单独的 VAE** | ❌ 不支持 | - | 辅助组件不能作为独立模型启动。 |

#### 模型管理器中推荐的部分图像模型：

| 模型名称 | 文件名 | 架构 | 大小 | 推荐用途 |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | 照片级写实人像和风景（4-6 步，CFG 1.5，Euler + SGM Uniform）。 |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | 插画、数字艺术、奇幻和 3D 渲染风格（4-6 步，Euler + SGM Uniform）。 |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | 照片级写实人像和场景（30 步，CFG 4-6，DPM++ 2M + Karras）。 |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | 照片级写实的 SD 1.5；AnimateDiff 视频也以此模型为基础。 |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | 快速、低显存占用的通用生成，适合入门和中端 GPU。 |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | 轻量级 SD 1.5 模型，适合写实的人物和环境细节。 |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | 动漫、风格化绘画和 2.5D 风格（文件为 fp32，因此较大）。 |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | 原版 SD 1.5 基础模型。 |

---

### 文字、语音识别与语音合成模型

| 工作区 | 支持的格式 | 文件位置 | 说明 |
| :--- | :--- | :--- | :--- |
| **文字聊天（LLM）** | `.gguf` (llama.cpp) | `app/llm-models/` | 所有 GGUF 格式的开放语言模型：Qwen 2.5、Llama 3、Mistral、Gemma 等。如需图像理解（Vision），可添加匹配的 `mmproj` 文件。 |
| **语音转文字（STT）** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper（tiny、base、small、large-v3-turbo）；土耳其语可用 Duyu-small（Kaan Aydınlı，FLEURS-tr 7.87% WER）和 Seda-v0.2（Ahmet Atasoğlu，FLEURS-tr 6.38% WER；自动写出标点、大写和数字，CC BY-SA 4.0）。 |
| **文字转语音（TTS）** | 模型文件夹 / `.json` 定义 | `app/tts-models/` | 土耳其语：Antalia-2 Mini、Ahenk Cep、EMA Lightning、Supertonic-3、OmniVoice。Kokoro 仅支持英语。XTTS、Chatterbox、CosyVoice 和 Piper 未集成在此版本中。 |
| **音乐 / 音效** | Stable Audio 3 / Diffusers / AudioCraft 文件夹 | `app/music-models/` | Stable Audio 3 Small Music、Small SFX（最长 120 秒）和 Medium（NVIDIA GPU，最长 300 秒），44.1 kHz 立体声；需要在 Hugging Face 上接受许可证并提供 HF token（Stability AI Community License）。MusicGen Small/Medium/Large（32 kHz）、AudioLDM-S、AudioLDM 2、AudioLDM 2 Large（16 kHz）。 |
| **Video** | Diffusers 文件夹 / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2、Wan 2.1 T2V 1.3B（480p）、SVD-XT 1.1（图生视频）。未集成 LTX-Video。云端：MiniMax Hailuo 02 / 2.3。 |

---

## <a id="yapi"></a> 📁 文件夹结构

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Windows 启动器（双击打开）
├── linux.sh                   # Linux 启动器（在终端中运行）
├── mac.sh                     # macOS 启动器（在终端中运行）
├── LICENSE                    # MIT 开源许可证
├── README.md                  # 详细的土耳其语文档
├── scripts/
│   ├── setup/                 # 各平台的自动安装脚本
│   ├── reset/                 # 全新安装与环境重置工具
│   ├── server/                # Node.js 本地网页服务器与进程管理
│   ├── workers/               # TTS、语音识别、音乐和视频的 Python / Node 进程
│   └── build/                 # 可选的源码编译辅助工具
└── app/
    ├── frontend/              # 网页界面源代码（React + Vite）
    ├── models/                # 图像模型（.safetensors, .ckpt）
    ├── llm-models/            # 语言模型（.gguf）
    ├── speech-models/         # Whisper（.bin）、Duyu 和 Seda 语音识别模型
    ├── tts-models/            # 语音合成（TTS）模型
    ├── music-models/          # Stable Audio 3 / MusicGen / AudioLDM 模型
    ├── video-models/          # AnimateDiff / Wan 2.1 / SVD 模型
    ├── reference-voices/      # 用于声音克隆的参考录音
    └── outputs/               # 生成的图像及其参数
```

---

## <a id="baslarken"></a> 🚀 快速开始（安装与运行）

> 📺 **视频教程：** 观看[介绍与安装视频](https://youtu.be/jqFI4pxobBY)（土耳其语），逐步了解安装和使用方法。

请先确认已安装现代浏览器（Chrome、Edge、Brave、Firefox 等），然后按照您的操作系统执行以下步骤：

### <a id="windows-kurulumu"></a> 🪟 Windows 安装

1. **启动：** 双击 `windows.bat`。
   > *首次运行时，脚本会自动下载并配置便携版 Node.js 环境、适合您系统的 GPU/CPU 引擎，以及土耳其语语音 / 音乐 / 视频所需的 Python 组件。总下载量约 7-9 GB（不含模型），视网速可能需要较长时间。*
2. **添加模型：** 把已下载的模型放入相应文件夹，或在 **Model Yöneticisi**（模型管理器）标签页中一键下载。
3. **开始使用：** 浏览器会自动打开 `http://localhost:1420`。

---

### <a id="linux-kurulumu"></a> 🐧 Linux 安装

#### 1. 标准终端安装与启动
在 Ubuntu、Debian、Fedora、Arch、Linux Mint 等发行版上通过终端安装：

1. **克隆仓库：**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **授予执行权限：**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **启动应用：**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **首次运行：** 脚本会把 Linux 便携版 Node.js 环境和 GPU/CPU 引擎自动安装到 `app/` 文件夹，并打开浏览器。
   > - **NVIDIA 用户：** 自动检测或安装 CUDA 加速。
   > - **AMD Radeon GPU：** 运行 `./linux.sh --max-perf` 可添加 ROCm 支持。
   > - **Intel Core Ultra NPU：** 使用 `./linux.sh --setup-openvino` 启用 OpenVINO NPU 支持。

4. **加载模型：** 在 **Model Yöneticisi**（模型管理器）标签页中一键下载，或把自己的模型移动到 `app/models/` 或 `app/llm-models/`。

#### 2. 安装到 U 盘 / 移动硬盘（便携使用）
本项目 **100% 自成一体（self-contained）**，不会在操作系统中安装任何全局软件包。所有引擎、设置和下载的模型都保存在项目自己的文件夹（`app/`）中，因此可以直接从 U 盘或移动 SSD 即插即用。

* **⚠️ U 盘文件系统格式（重要）：**
  * **不要使用 FAT32：** FAT32 不支持**大于 4 GB** 的单个文件。AI 模型通常为 4-8 GB 或更大，下载会中途失败。
  * **推荐格式：** 需要在 Windows 和 Linux 之间共用时选 **exFAT** 或 **NTFS**，只在 Linux 上使用时选 **ext4**（建议使用 USB 3.0+ 或移动 SSD）。

* **从 U 盘运行的步骤：**
  1. 插入 U 盘，并在终端中进入其目录：
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. 把项目直接克隆到 U 盘：
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. 启动：
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **如果出现权限错误：** 某些 Linux 发行版出于安全考虑，会以 `noexec` 选项挂载外接 USB 磁盘。如果 `./linux.sh` 被拒绝，请直接用 `bash linux.sh` 启动。

---

### <a id="macos-kurulumu"></a> 🍏 macOS 安装

1. **授予执行权限：** 打开终端，在项目文件夹中运行：
   ```bash
   chmod +x mac.sh
   ```
2. **启动：**
   ```bash
   ./mac.sh
   ```
   > 预编译的 macOS 引擎针对 **Apple Silicon（M1、M2、M3、M4 或更新）** 进行了优化，并使用 **Metal** GPU 加速。
3. **开始使用：** 在浏览器中打开 `http://localhost:1420`。

---

## <a id="donanim"></a> 🖥️ 硬件兼容性与加速

### Windows 硬件支持

| 显卡 / 硬件 | 使用的技术 | 加速状态 | 说明 |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 原生硬件 | 借助 CUDA 12 优化获得最高性能（`sd-cuda.exe`）。 |
| **AMD Radeon** | Vulkan | 🟢 原生硬件 | 借助 Vulkan API 加速获得高性能（`sd-vulkan.exe`）。 |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 原生硬件 | Intel GPU 使用 Vulkan 加速。 |
| **集成显卡 / 仅 CPU** | CPU | 🟡 CPU 模式 | 在没有硬件加速的情况下使用 CPU 核心运行（较慢）。 |

### Linux 硬件支持

| 显卡 / 硬件 | 主要引擎 | 备用引擎 | 说明 |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | 自动检测 NVIDIA 显卡。安装现成的 CUDA 二进制文件，或从源码编译。 |
| **AMD Radeon** | ROCm | Vulkan | 如果已安装 ROCm 驱动，可获得最佳 AMD 性能。 |
| **Intel Arc / 集成显卡** | Vulkan | CPU | 通过 Vulkan API 支持多家厂商。 |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | 需要 Intel Linux NPU 驱动、kernel 6.6+ 以及 `./linux.sh --setup-openvino`。 |
| **仅 CPU** | CPU | - | 可在所有系统的处理器上运行。 |

### macOS 硬件支持

| 硬件架构 | 主要加速方式 | 说明 |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | 官方 ARM64 引擎，内存和 GPU 效率出色。 |

---

## <a id="sss"></a> ❓ 故障排除与常见问题

* **重置和修复环境：**  
  如果某个组件下载不完整，或您想清理环境，请运行 `scripts/reset/reset.ps1`（Windows）或 `scripts/reset/reset.sh`（Linux/macOS）。此操作**不会**删除您的模型或生成的图像，只会更新引擎和缓存。

* **Linux `GLIBC_2.38 not found` 错误：**  
  预编译的 Linux 引擎需要较新的 `glibc 2.38+` 库（Ubuntu 24.04、Fedora 40+、Mint 22 等）。如果发行版较旧，请升级操作系统或从源码编译引擎。

* **端口冲突（端口被占用）：**  
  网页界面默认使用端口 `1420`。如果该端口已被占用，系统会自动寻找下一个空闲端口。

* **双 GPU / 集成显卡的选择：**  
  Vulkan 引擎会在 Windows 和 Linux 上通过 `vulkaninfo` 自动选择独立显卡（例如 AMD Ryzen 集成显卡 + NVIDIA 显卡）。如需手动指定：`SD_VULKAN_DEVICE=vulkan1 ./linux.sh`（Windows 上为 `set SD_VULKAN_DEVICE=vulkan1`）。

* **土耳其语 TTS / 音乐 / 视频出现“找不到 Python 软件包”错误：**  
  这些功能使用首次安装时创建在 `app/tools/python-env` 中的专用 Python 环境。如果安装中断或失败，请关闭应用，右键单击 `scripts\setup\setup-python.ps1` >“使用 PowerShell 运行”重新执行。更新带来新软件包时，`windows.bat` 会在下次启动时自动补齐。在 Linux / macOS 上，应用会扫描 conda / 系统 Python 环境，并选择能够导入所需软件包的环境；如需自行安装，请在装好 PyTorch 后运行 `pip install -r scripts/setup/requirements-ai.txt`，再运行 `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt`。如需指定环境，请在 `app/config/python-paths.json` 中写入例如 `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}`。

* **下载 Stable Audio 3 时出现“gated”/ 401 错误：**  
  Stable Audio 3 模型要求在 Hugging Face 上接受许可证。请在模型页面（例如 `huggingface.co/stabilityai/stable-audio-3-small-music`）登录并接受许可证，然后在 Model Merkezi（模型中心）> **HF Token Ekle**（添加 HF token）中保存具有“Read”权限的 token，再重新开始下载。Small Music、Small SFX 和 Medium 需要分别接受。

* **从其他设备访问（通过网络）：**  
  出于安全考虑，服务器只监听 `127.0.0.1`，并拒绝外来的 `Host` 请求头和来自其他网站的浏览器请求。如需在局域网中访问，请使用环境变量 `LISTEN_HOST=0.0.0.0` 和 `ALLOWED_HOSTS=192.168.1.20`（您电脑的 IP）启动。

* **加载模型时出现“llama”错误 / Windows `0xC0000135`（缺少 DLL）错误：**  
  最常见的原因是系统缺少 **Microsoft Visual C++ 2015-2022 x64** 运行库或版本过旧。`windows.bat` 每次启动都会检查，如有缺失会从微软下载并安装（如果 Windows 请求管理员权限，请选择“是”）。如果权限被拒绝或安装失败，请通过 [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe) 手动安装，关闭已打开的 PowerShell / 命令窗口，然后重新启动 `windows.bat`。如果问题依旧，请更新显卡驱动（NVIDIA Game Ready / AMD Adrenalin / Intel），可能缺少 Vulkan/CUDA 运行库。

---

## <a id="derleme"></a> 🛠️ 从源码编译（高级）

如果您使用较旧的 Linux 发行版或特殊硬件，可以在自己的系统上从头编译后端引擎：

### 要求
* `git`、`cmake`、`make`（或 `ninja`）以及现代 C++17 编译器（`g++` / `clang++`）。
* **CUDA：** NVIDIA CUDA Toolkit（`nvcc`）。
* **Vulkan：** Vulkan SDK 和 `glslc` 软件包。

### 编译步骤：
```bash
# 1. 克隆源码仓库
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. 按您的硬件进行配置（选择一项）：
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. 开始编译
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. 把生成的二进制文件复制到项目的相应文件夹
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 许可证

本项目采用 **[MIT 许可证](LICENSE)**。项目使用的 `stable-diffusion.cpp` 和 `llama.cpp` 拥有各自的开源许可证（MIT）。您下载的 AI 模型受其各自使用条款约束。

---

## <a id="iletisim"></a> 📢 联系与社区

* 🎬 **介绍与安装视频：** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **我们的 YouTube 频道：** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **电子邮件：** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

如果您喜欢这个项目，欢迎在 GitHub 上点一颗 **⭐ 星**，并订阅我们的 YouTube 频道！
