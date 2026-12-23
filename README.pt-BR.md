[Türkçe](README.md) · [English](README.en.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · **Português (Brasil)** · [Bahasa Indonesia](README.id.md) · [हिन्दी](README.hi.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>Estúdio de IA local e portátil para Windows, Linux e macOS: Stable Diffusion (geração de imagens), LLMs (chat com IA), Whisper / Duyu / Seda (fala para texto), TTS em turco (Antalia, Ahenk, EMA, Supertonic, OmniVoice), música e efeitos sonoros (Stable Audio 3, MusicGen, AudioLDM) e vídeo (AnimateDiff, Wan 2.1, SVD). Funciona com aceleração de GPU NVIDIA/AMD/Intel e Apple Silicon.</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 Assista ao vídeo que mostra o aplicativo e a instalação passo a passo (canal DD:YZ, em turco)</a>
</p>

> ℹ️ A interface do aplicativo está em turco. Os nomes dos menus aparecem abaixo em turco, com o significado entre parênteses.

---

## 📑 Conteúdo

* [O que é o Sansürsüz Lokal AI Stüdyosu?](#nedir)
* [Principais recursos](#ozellikler)
* [Áreas de trabalho e arquitetura dos motores](#mimari)
* [Modelos compatíveis](#modeller)
* [Estrutura de pastas](#yapi)
* [Primeiros passos (instalação e execução)](#baslarken)
  * [Instalação no Windows](#windows-kurulumu)
  * [Instalação no Linux](#linux-kurulumu)
  * [Instalação no macOS](#macos-kurulumu)
* [Compatibilidade de hardware e aceleração](#donanim)
* [Solução de problemas e perguntas frequentes](#sss)
* [Compilar do código-fonte (avançado)](#derleme)
* [Licença](#lisans)
* [Contato e comunidade](#iletisim)

---

## <a id="nedir"></a> 💡 O que é o Sansürsüz Lokal AI Stüdyosu?

**Sansürsüz Lokal AI Stüdyosu - DD:YZ** ("Estúdio de IA local sem censura" em turco) é uma central de IA local completa para Windows, Linux e macOS: totalmente offline, portátil e autônoma (*self-contained*). Diferente dos serviços em nuvem, roda inteiramente no seu próprio hardware, sem censura, filtro de conteúdo, rastreamento, assinatura ou login obrigatório.

Ele reúne estes recursos de IA local em uma única interface fácil de usar:

1. 🎨 **Geração de imagens (Stable Diffusion):** texto para imagem e imagem para imagem (img2img) com modelos SD 1.5 e SDXL `.safetensors` / `.ckpt`.
2. 💬 **Chat de texto (LLMs):** chat privado com modelos de linguagem abertos no formato GGUF, com base no `llama.cpp` (busca na web e modelos em nuvem opcionais).
3. 🎙️ **Fala para texto (Whisper / Duyu / Seda):** transcreva arquivos de áudio/vídeo e gravações do microfone com `whisper.cpp`, Duyu-small, otimizado para turco, e Seda-v0.2, que coloca a pontuação sozinho; pontuação em turco com Harfiyen, legendas SRT/VTT e exportação de vídeo com legendas estilo karaokê.
4. 🔊 **Texto para fala (TTS em turco):** Antalia-2 Mini (masculina), Ahenk Cep (feminina, 7 estilos), EMA Lightning, Supertonic-3 (10 vozes) e OmniVoice (clonagem de voz sem treinamento). O Kokoro só tem vozes em inglês.
5. 🎵 **Música e efeitos sonoros:** música com Stable Audio 3 (Small Music / Medium, estéreo em 44,1 kHz) e MusicGen (Small / Medium / Large); efeitos com Stable Audio 3 Small SFX e AudioLDM / AudioLDM 2.
6. 🎬 **Vídeo:** texto para vídeo com AnimateDiff e Wan 2.1 T2V 1.3B, imagem para vídeo com Stable Video Diffusion XT 1.1.

---

## <a id="ozellikler"></a> ✨ Principais recursos

* 🔒 **Local e privado:** toda a inferência com modelos locais acontece no seu hardware. Modelos em nuvem (OpenRouter, OpenAI, Gemini, Anthropic, ElevenLabs, MiniMax) só são usados se você inserir uma chave de API e selecioná-los; nesse caso, o conteúdo é enviado ao serviço e pode haver cobrança.
* 📦 **Instalação portátil (Windows):** Node.js, os motores de imagem / texto / reconhecimento de fala e o ambiente Python próprio (Python 3.12 + PyTorch + pacotes) para TTS em turco, Duyu / Seda, música e vídeo são instalados na pasta do projeto (`app/tools/`) na primeira execução; nada é instalado globalmente no sistema. Placas NVIDIA recebem a versão CUDA do PyTorch adequada ao driver; os demais sistemas, a versão para CPU.
* ⚡ **Aceleração automática por hardware:** detecta o seu sistema e ativa NVIDIA (CUDA), AMD (ROCm / Vulkan), Intel (Vulkan / OpenVINO NPU) ou Apple Silicon (Metal).
* 📥 **Gerenciador de modelos integrado:** baixe e gerencie com um clique, dentro do aplicativo, os modelos abertos do Hugging Face.
* 📊 **Monitor de desempenho ao vivo:** acompanhe o uso de CPU, RAM, GPU e VRAM em tempo real na interface web.
* 🖼️ **Galeria local de resultados:** guarda todas as imagens geradas, os parâmetros do prompt e os metadados JSON em uma galeria organizada.

---

## <a id="mimari"></a> 🏗️ Áreas de trabalho e arquitetura dos motores

Para não gastar RAM nem memória de vídeo (VRAM) à toa, os motores de texto e imagem se excluem por padrão. Na interface, você alterna entre as áreas de trabalho com um clique:

* **Geração de imagens:** usa o motor otimizado `stable-diffusion.cpp`. Os modelos de imagem ficam em `app/models/`.
* **Chat de texto:** usa o motor de servidor portátil `llama.cpp`. Os modelos de linguagem (`.gguf`) ficam em `app/llm-models/`.
* **Reconhecimento de fala (Whisper / Duyu / Seda):** os modelos Whisper rodam com `whisper.cpp`; Duyu e Seda, com processos Python (`scripts/workers/speech-*.py`), em `app/speech-models/`.
* **Texto para fala (TTS):** os motores em turco rodam com processos Python (`scripts/workers/tts-*.py`) e o Kokoro com `kokoro-js` (`app/tts-models/`).
* **Música / efeitos sonoros e vídeo:** processos com PyTorch + diffusers / transformers (`scripts/workers/music-worker.py`, `stable-audio-worker.py`, `video-generator-worker.py`); os modelos ficam em `app/music-models/` e `app/video-models/`.

---

## <a id="modeller"></a> 🧠 Modelos compatíveis

O aplicativo é otimizado para modelos locais de arquivo único, que os motores integrados carregam diretamente.

### Modelos de geração de imagens

| Tipo de modelo | Suporte | Local do arquivo | Observações |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ Suporte completo | `app/models/` | Máxima velocidade e compatibilidade. Usa arquivos `.safetensors` ou `.ckpt`. |
| **SDXL Checkpoint** | ✅ Suporte completo | `app/models/` | Alta resolução e qualidade. Exige mais VRAM que o SD 1.5. |
| **GGUF de SD/SDXL em arquivo único** | ⚠️ Limitado | `app/models/` | Só são aceitos checkpoints GGUF empacotados em um único arquivo independente. |
| **Modelos de imagem OpenVINO** | ⚡ Intel NPU | `app/openvino-models/` | Podem ser baixados no Model Yöneticisi (Gerenciador de modelos) após a instalação da NPU Intel Core Ultra. |
| **Modelos de imagem CoreML** | 🍎 Apple Silicon | `app/models/` | Roda no macOS com Apple Silicon e otimização CoreML. |
| **Flux, Hunyuan, Wan, Z-Image em vários arquivos** | ❌ Sem suporte | - | Fluxos complexos que exigem arquivos separados de difusão, VAE e text-encoder não podem ser carregados com um clique. |
| **LoRA / ControlNet / VAE avulso** | ❌ Sem suporte | - | Componentes auxiliares não podem ser iniciados como modelos independentes. |

#### Alguns modelos de imagem recomendados no gerenciador de modelos:

| Modelo | Arquivo | Arquitetura | Tamanho | Uso recomendado |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | Retratos e paisagens fotorrealistas (4-6 passos, CFG 1.5, Euler + SGM Uniform). |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | Ilustração, arte digital, fantasia e estilo render 3D (4-6 passos, Euler + SGM Uniform). |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | Retratos e cenas fotorrealistas (30 passos, CFG 4-6, DPM++ 2M + Karras). |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | SD 1.5 fotorrealista; os vídeos do AnimateDiff também usam este modelo como base. |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | Geração rápida de uso geral e com pouca memória para GPUs de entrada e intermediárias. |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | Modelo SD 1.5 leve para pessoas e ambientes realistas. |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | Anime, desenho estilizado e estilo 2.5D (o arquivo é grande porque está em fp32). |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | O modelo base original SD 1.5. |

---

### Modelos de texto, reconhecimento e síntese de fala

| Área de trabalho | Formatos aceitos | Local do arquivo | Observações |
| :--- | :--- | :--- | :--- |
| **Chat de texto (LLM)** | `.gguf` (llama.cpp) | `app/llm-models/` | Todos os modelos de linguagem abertos no formato GGUF: Qwen 2.5, Llama 3, Mistral, Gemma etc. Para visão, é possível adicionar um arquivo `mmproj` compatível. |
| **Fala para texto (STT)** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper (tiny, base, small, large-v3-turbo); para turco, Duyu-small (Kaan Aydınlı, FLEURS-tr 7,87% WER) e Seda-v0.2 (Ahmet Atasoğlu, FLEURS-tr 6,38% WER; escreve sozinho pontuação, maiúsculas e números, CC BY-SA 4.0). |
| **Texto para fala (TTS)** | Pastas de modelos / definições `.json` | `app/tts-models/` | Turco: Antalia-2 Mini, Ahenk Cep, EMA Lightning, Supertonic-3, OmniVoice. Kokoro só em inglês. XTTS, Chatterbox, CosyVoice e Piper não estão integrados nesta versão. |
| **Música / efeitos sonoros** | Pastas Stable Audio 3 / Diffusers / AudioCraft | `app/music-models/` | Stable Audio 3 Small Music, Small SFX (até 120 s) e Medium (GPU NVIDIA, até 300 s), estéreo em 44,1 kHz; é preciso aceitar a licença no Hugging Face e usar um token HF (Stability AI Community License). MusicGen Small/Medium/Large (32 kHz), AudioLDM-S, AudioLDM 2, AudioLDM 2 Large (16 kHz). |
| **Video** | Pastas Diffusers / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2, Wan 2.1 T2V 1.3B (480p), SVD-XT 1.1 (imagem para vídeo). O LTX-Video não está integrado. Na nuvem: MiniMax Hailuo 02 / 2.3. |

---

## <a id="yapi"></a> 📁 Estrutura de pastas

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Inicializador para Windows (abra com clique duplo)
├── linux.sh                   # Inicializador para Linux (execute no terminal)
├── mac.sh                     # Inicializador para macOS (execute no terminal)
├── LICENSE                    # Licença de código aberto MIT
├── README.md                  # Documentação detalhada em turco
├── scripts/
│   ├── setup/                 # Scripts de instalação automática por plataforma
│   ├── reset/                 # Ferramentas de instalação limpa e redefinição
│   ├── server/                # Servidor web local Node.js e gerenciador de processos
│   ├── workers/               # Processos Python / Node de TTS, fala, música e vídeo
│   └── build/                 # Auxiliares opcionais para compilar do código-fonte
└── app/
    ├── frontend/              # Código-fonte da interface web (React + Vite)
    ├── models/                # Modelos de imagem (.safetensors, .ckpt)
    ├── llm-models/            # Modelos de linguagem (.gguf)
    ├── speech-models/         # Modelos de reconhecimento de fala Whisper (.bin), Duyu e Seda
    ├── tts-models/            # Modelos de texto para fala (TTS)
    ├── music-models/          # Modelos Stable Audio 3 / MusicGen / AudioLDM
    ├── video-models/          # Modelos AnimateDiff / Wan 2.1 / SVD
    ├── reference-voices/      # Gravações de referência para clonagem de voz
    └── outputs/               # Imagens geradas e seus parâmetros
```

---

## <a id="baslarken"></a> 🚀 Primeiros passos (instalação e execução)

> 📺 **Guia em vídeo:** no [vídeo de apresentação e instalação](https://youtu.be/jqFI4pxobBY) (em turco) você vê a instalação e o uso passo a passo.

Verifique se há um navegador moderno instalado (Chrome, Edge, Brave, Firefox etc.) e siga as etapas do seu sistema operacional:

### <a id="windows-kurulumu"></a> 🪟 Instalação no Windows

1. **Inicie:** clique duas vezes em `windows.bat`.
   > *Na primeira execução, o script baixa e configura o ambiente Node.js portátil, os motores de GPU/CPU adequados e os componentes Python para fala / música / vídeo em turco. O download total é de cerca de 7-9 GB (sem os modelos) e pode demorar conforme a sua conexão.*
2. **Adicione modelos:** coloque os modelos baixados nas pastas correspondentes ou baixe-os com um clique na aba **Model Yöneticisi** (Gerenciador de modelos).
3. **Comece a usar:** `http://localhost:1420` abre automaticamente no navegador.

---

### <a id="linux-kurulumu"></a> 🐧 Instalação no Linux

#### 1. Instalação padrão e execução pelo terminal
Para instalar pelo terminal em Ubuntu, Debian, Fedora, Arch, Linux Mint e distribuições semelhantes:

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **Dê permissão de execução:**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **Inicie o aplicativo:**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **Primeira execução:** o script instala em `app/` o ambiente Node.js portátil para Linux e os motores de GPU/CPU, e abre o navegador.
   > - **Usuários NVIDIA:** a aceleração CUDA é detectada ou instalada automaticamente.
   > - **GPU AMD Radeon:** execute `./linux.sh --max-perf` para adicionar suporte a ROCm.
   > - **Intel Core Ultra NPU:** use `./linux.sh --setup-openvino` para suporte a OpenVINO NPU.

4. **Carregue modelos:** baixe-os com um clique na aba **Model Yöneticisi** (Gerenciador de modelos) ou mova os seus para `app/models/` ou `app/llm-models/`.

#### 2. Instalação em pendrive / disco externo (uso portátil)
O projeto é **100% autônomo (self-contained)**: não instala nenhum pacote global no sistema operacional. Motores, configurações e modelos ficam na própria pasta do projeto (`app/`). Assim, você pode usar o estúdio direto de um pendrive ou SSD externo.

* **⚠️ Formato do sistema de arquivos USB (importante):**
  * **Não use FAT32:** o FAT32 não aceita arquivos únicos com **mais de 4 GB**. Modelos de IA costumam ter 4-8 GB ou mais, então o download pararia no meio.
  * **Formatos recomendados:** **exFAT** ou **NTFS** para usar no Windows e no Linux, **ext4** se você usa apenas Linux (recomendamos USB 3.0+ ou SSD externo).

* **Execução pelo USB, passo a passo:**
  1. Conecte o pendrive e entre na pasta dele pelo terminal:
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. Clone o projeto diretamente no pendrive:
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. Inicie:
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **Se aparecer erro de permissão:** algumas distribuições Linux montam discos USB externos com a opção `noexec` por segurança. Se `./linux.sh` for recusado, inicie com `bash linux.sh`.

---

### <a id="macos-kurulumu"></a> 🍏 Instalação no macOS

1. **Dê permissão de execução:** abra o terminal e execute na pasta do projeto:
   ```bash
   chmod +x mac.sh
   ```
2. **Inicie:**
   ```bash
   ./mac.sh
   ```
   > O motor pré-compilado para macOS é otimizado para **Apple Silicon (M1, M2, M3, M4 ou mais recente)** e usa a aceleração de GPU **Metal**.
3. **Comece a usar:** abra `http://localhost:1420` no navegador.

---

## <a id="donanim"></a> 🖥️ Compatibilidade de hardware e aceleração

### Hardware compatível no Windows

| Placa de vídeo / hardware | Tecnologia | Aceleração | Observações |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 Hardware nativo | Máximo desempenho com otimizações CUDA 12 (`sd-cuda.exe`). |
| **AMD Radeon** | Vulkan | 🟢 Hardware nativo | Alto desempenho com aceleração pela API Vulkan (`sd-vulkan.exe`). |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 Hardware nativo | As GPUs Intel usam aceleração Vulkan. |
| **Vídeo integrado / somente CPU** | CPU | 🟡 Modo CPU | Roda nos núcleos da CPU sem aceleração por hardware (mais lento). |

### Hardware compatível no Linux

| Placa de vídeo / hardware | Motor principal | Motor alternativo | Observações |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | Placas NVIDIA são detectadas automaticamente. Instala o binário CUDA pronto ou compila do código-fonte. |
| **AMD Radeon** | ROCm | Vulkan | Oferece o melhor desempenho em AMD se os drivers ROCm estiverem instalados. |
| **Intel Arc / integrada** | Vulkan | CPU | Suporte a vários fabricantes pela API Vulkan. |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | Exige o driver Intel NPU para Linux, kernel 6.6+ e `./linux.sh --setup-openvino`. |
| **Somente CPU** | CPU | - | Roda no processador em todos os sistemas. |

### Hardware compatível no macOS

| Arquitetura | Aceleração principal | Observações |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | Excelente eficiência de memória e GPU com o motor oficial ARM64. |

---

## <a id="sss"></a> ❓ Solução de problemas e perguntas frequentes

* **Redefinir e reparar o ambiente:**  
  Se algum componente foi baixado incompleto ou se você quer limpar o ambiente, execute `scripts/reset/reset.ps1` (Windows) ou `scripts/reset/reset.sh` (Linux/macOS). Isso **não** apaga seus modelos nem as imagens geradas; apenas renova os motores e o cache.

* **Erro `GLIBC_2.38 not found` no Linux:**  
  Os motores pré-compilados para Linux precisam das bibliotecas modernas `glibc 2.38+` (Ubuntu 24.04, Fedora 40+, Mint 22 etc.). Em uma distribuição mais antiga, atualize o sistema operacional ou compile os motores do código-fonte.

* **Conflito de porta (porta ocupada):**  
  A interface web usa a porta `1420` por padrão. Se ela estiver ocupada, o sistema procura automaticamente a próxima porta livre.

* **Escolha entre duas GPUs / vídeo integrado:**  
  O motor Vulkan escolhe automaticamente a placa de vídeo dedicada com `vulkaninfo` no Windows e no Linux (ex.: vídeo integrado AMD Ryzen + placa NVIDIA). Para forçar manualmente: `SD_VULKAN_DEVICE=vulkan1 ./linux.sh` (no Windows, `set SD_VULKAN_DEVICE=vulkan1`).

* **Erro "Pacotes Python não encontrados" em TTS turco / música / vídeo:**  
  Esses recursos usam o ambiente Python próprio instalado em `app/tools/python-env` na primeira instalação. Se ela foi interrompida ou falhou, feche o aplicativo e execute `scripts\setup\setup-python.ps1` de novo com o botão direito > "Executar com o PowerShell". Quando uma atualização traz pacotes novos, o `windows.bat` instala os que faltam na próxima abertura. No Linux / macOS, o aplicativo procura ambientes conda / Python do sistema e escolhe um que consiga importar os pacotes necessários; para instalá-los você mesmo, execute depois do PyTorch `pip install -r scripts/setup/requirements-ai.txt` e então `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt`. Para usar um ambiente específico, escreva em `app/config/python-paths.json` algo como `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}`.

* **O download do Stable Audio 3 mostra erro "gated" / 401:**  
  Os modelos Stable Audio 3 exigem o aceite de uma licença no Hugging Face. Entre na sua conta na página do modelo (ex.: `huggingface.co/stabilityai/stable-audio-3-small-music`), aceite a licença, salve um token com permissão "Read" em Model Merkezi (Central de modelos) > **HF Token Ekle** (Adicionar token HF) e reinicie o download. Small Music, Small SFX e Medium exigem um aceite cada.

* **Acesso por outro dispositivo (pela rede):**  
  Por segurança, o servidor só escuta em `127.0.0.1` e recusa cabeçalhos `Host` estranhos e requisições de navegador vindas de outros sites. Para acessar pela rede local, inicie com as variáveis de ambiente `LISTEN_HOST=0.0.0.0` e `ALLOWED_HOSTS=192.168.1.20` (o IP do seu computador).

* **Erro "llama" ao carregar um modelo / erro `0xC0000135` (DLL ausente) no Windows:**  
  A causa mais comum é o runtime **Microsoft Visual C++ 2015-2022 x64** ausente ou desatualizado. O `windows.bat` verifica isso a cada abertura e, se faltar, baixa da Microsoft e instala (responda "Sim" se o Windows pedir permissão de administrador). Se a permissão foi negada ou a instalação falhou, instale o pacote manualmente por [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe), feche a janela do PowerShell / prompt de comando e inicie o `windows.bat` novamente. Se o problema continuar, atualize o driver de vídeo (NVIDIA Game Ready / AMD Adrenalin / Intel); pode estar faltando o runtime Vulkan/CUDA.

---

## <a id="derleme"></a> 🛠️ Compilar do código-fonte (avançado)

Se você usa uma distribuição Linux antiga ou um hardware especial, pode compilar os motores do zero no seu próprio sistema:

### Requisitos
* `git`, `cmake`, `make` (ou `ninja`) e um compilador C++17 moderno (`g++` / `clang++`).
* **Para CUDA:** NVIDIA CUDA Toolkit (`nvcc`).
* **Para Vulkan:** Vulkan SDK e o pacote `glslc`.

### Etapas de compilação:
```bash
# 1. Clone o repositório de origem
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. Configure de acordo com o seu hardware (escolha uma opção):
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. Inicie a compilação
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. Copie os binários gerados para a pasta correspondente do projeto
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 Licença

Este projeto é distribuído sob a **[licença MIT](LICENSE)**. Os projetos `stable-diffusion.cpp` e `llama.cpp` usados nele têm suas próprias licenças de código aberto (MIT). Os modelos de IA que você baixar seguem seus próprios termos de uso.

---

## <a id="iletisim"></a> 📢 Contato e comunidade

* 🎬 **Vídeo de apresentação e instalação:** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **Nosso canal no YouTube:** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **E-mail:** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

Se você gostou do projeto, apoie com uma **⭐ estrela** no GitHub e inscreva-se no nosso canal do YouTube!
