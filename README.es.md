[Türkçe](README.md) · [English](README.en.md) · [Deutsch](README.de.md) · **Español** · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md) · [Bahasa Indonesia](README.id.md) · [हिन्दी](README.hi.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>Estudio de IA local y portátil para Windows, Linux y macOS: Stable Diffusion (generación de imágenes), LLM (chat con IA), Whisper / Duyu / Seda (voz a texto), TTS en turco (Antalia, Ahenk, EMA, Supertonic, OmniVoice), música y efectos de sonido (Stable Audio 3, MusicGen, AudioLDM) y vídeo (AnimateDiff, Wan 2.1, SVD). Funciona con aceleración de GPU NVIDIA/AMD/Intel y Apple Silicon.</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 Mira el vídeo que explica paso a paso la aplicación y su instalación (canal DD:YZ, en turco)</a>
</p>

> ℹ️ La interfaz de la aplicación está en turco. Los nombres de los menús aparecen abajo en turco, con su significado entre paréntesis.

---

## 📑 Contenido

* [¿Qué es Sansürsüz Lokal AI Stüdyosu?](#nedir)
* [Características principales](#ozellikler)
* [Espacios de trabajo y arquitectura de motores](#mimari)
* [Modelos compatibles](#modeller)
* [Estructura de carpetas](#yapi)
* [Primeros pasos (instalación y arranque)](#baslarken)
  * [Instalación en Windows](#windows-kurulumu)
  * [Instalación en Linux](#linux-kurulumu)
  * [Instalación en macOS](#macos-kurulumu)
* [Compatibilidad de hardware y aceleración](#donanim)
* [Solución de problemas y preguntas frecuentes](#sss)
* [Compilar desde el código fuente (avanzado)](#derleme)
* [Licencia](#lisans)
* [Contacto y comunidad](#iletisim)

---

## <a id="nedir"></a> 💡 ¿Qué es Sansürsüz Lokal AI Stüdyosu?

**Sansürsüz Lokal AI Stüdyosu - DD:YZ** («Estudio de IA local sin censura» en turco) es un centro de IA local todo en uno para Windows, Linux y macOS: totalmente sin conexión, portátil y autónomo (*self-contained*). A diferencia de los sistemas en la nube, funciona por completo en tu propio equipo, sin censura, filtros de contenido, seguimiento, cuotas de suscripción ni inicio de sesión obligatorio.

Reúne estas funciones de IA local en una sola interfaz fácil de usar:

1. 🎨 **Generación de imágenes (Stable Diffusion):** texto a imagen e imagen a imagen (img2img) con modelos SD 1.5 y SDXL `.safetensors` / `.ckpt`.
2. 💬 **Chat de texto (LLM):** chat privado con modelos de lenguaje abiertos en formato GGUF gracias a `llama.cpp` (con búsqueda web y modelos en la nube opcionales).
3. 🎙️ **Voz a texto (Whisper / Duyu / Seda):** transcribe archivos de audio/vídeo y grabaciones de micrófono con `whisper.cpp`, Duyu-small, optimizado para turco, y Seda-v0.2, que pone la puntuación por sí solo; puntuación turca con Harfiyen, subtítulos SRT/VTT y exportación de vídeo con subtítulos tipo karaoke.
4. 🔊 **Texto a voz (TTS en turco):** Antalia-2 Mini (hombre), Ahenk Cep (mujer, 7 estilos), EMA Lightning, Supertonic-3 (10 voces) y OmniVoice (clonación de voz sin entrenamiento previo). Kokoro solo tiene voces en inglés.
5. 🎵 **Música y efectos de sonido:** música con Stable Audio 3 (Small Music / Medium, estéreo a 44,1 kHz) y MusicGen (Small / Medium / Large); efectos con Stable Audio 3 Small SFX y AudioLDM / AudioLDM 2.
6. 🎬 **Vídeo:** texto a vídeo con AnimateDiff y Wan 2.1 T2V 1.3B, imagen a vídeo con Stable Video Diffusion XT 1.1.

---

## <a id="ozellikler"></a> ✨ Características principales

* 🔒 **Local y privado:** toda la inferencia con modelos locales se hace en tu propio equipo. Los modelos en la nube (OpenRouter, OpenAI, Gemini, Anthropic, ElevenLabs, MiniMax) solo se usan si introduces una clave API y los eliges; en ese caso el contenido se envía al servicio y puede tener coste.
* 📦 **Instalación portátil (Windows):** Node.js, los motores de imagen / texto / reconocimiento de voz y el entorno propio de Python (Python 3.12 + PyTorch + paquetes) para el TTS turco, Duyu / Seda, música y vídeo se instalan en la carpeta del proyecto (`app/tools/`) en el primer arranque; no se instala nada en todo el sistema. En tarjetas NVIDIA se elige la versión CUDA de PyTorch adecuada al controlador; en los demás sistemas, la versión para CPU.
* ⚡ **Aceleración automática por hardware:** detecta tu sistema y activa NVIDIA (CUDA), AMD (ROCm / Vulkan), Intel (Vulkan / OpenVINO NPU) o Apple Silicon (Metal).
* 📥 **Gestor de modelos integrado:** descarga y gestiona con un clic, dentro de la aplicación, los modelos abiertos de Hugging Face.
* 📊 **Monitor de rendimiento en vivo:** consulta en la interfaz web el uso de CPU, RAM, GPU y VRAM en tiempo real.
* 🖼️ **Galería local de resultados:** guarda todas las imágenes generadas, los parámetros del prompt y los metadatos JSON en una galería ordenada.

---

## <a id="mimari"></a> 🏗️ Espacios de trabajo y arquitectura de motores

Para no gastar RAM ni memoria gráfica (VRAM) sin necesidad, los motores de texto e imagen se excluyen entre sí de forma predeterminada. En la interfaz puedes cambiar de espacio de trabajo con un clic:

* **Generación de imágenes:** usa el motor optimizado `stable-diffusion.cpp`. Los modelos de imagen se guardan en `app/models/`.
* **Chat de texto:** usa el motor de servidor portátil `llama.cpp`. Los modelos de lenguaje (`.gguf`) se guardan en `app/llm-models/`.
* **Reconocimiento de voz (Whisper / Duyu / Seda):** los modelos Whisper funcionan con `whisper.cpp`; Duyu y Seda, con procesos de Python (`scripts/workers/speech-*.py`), en `app/speech-models/`.
* **Texto a voz (TTS):** los motores en turco funcionan con procesos de Python (`scripts/workers/tts-*.py`) y Kokoro con `kokoro-js` (`app/tts-models/`).
* **Música / efectos de sonido y vídeo:** procesos con PyTorch + diffusers / transformers (`scripts/workers/music-worker.py`, `stable-audio-worker.py`, `video-generator-worker.py`); los modelos están en `app/music-models/` y `app/video-models/`.

---

## <a id="modeller"></a> 🧠 Modelos compatibles

La aplicación está optimizada para modelos locales de un solo archivo que los motores integrados pueden cargar directamente.

### Modelos de generación de imágenes

| Tipo de modelo | Compatibilidad | Ubicación | Notas |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ Compatible | `app/models/` | Máxima velocidad y compatibilidad. Usa archivos `.safetensors` o `.ckpt`. |
| **SDXL Checkpoint** | ✅ Compatible | `app/models/` | Alta resolución y calidad. Necesita más VRAM que SD 1.5. |
| **GGUF de SD/SDXL en un solo archivo** | ⚠️ Limitado | `app/models/` | Solo se admiten checkpoints GGUF empaquetados en un único archivo independiente. |
| **Modelos de imagen OpenVINO** | ⚡ Intel NPU | `app/openvino-models/` | Se pueden descargar desde Model Yöneticisi (Gestor de modelos) tras instalar la NPU Intel Core Ultra. |
| **Modelos de imagen CoreML** | 🍎 Apple Silicon | `app/models/` | Funciona en macOS con Apple Silicon y optimización CoreML. |
| **Flux, Hunyuan, Wan y Z-Image en varios archivos** | ❌ No compatible | - | Los flujos complejos que necesitan archivos separados de difusión, VAE y text-encoder no se pueden cargar con un clic. |
| **LoRA / ControlNet / VAE suelto** | ❌ No compatible | - | Los componentes auxiliares no pueden iniciarse como modelos independientes. |

#### Algunos modelos de imagen recomendados en el gestor de modelos:

| Modelo | Archivo | Arquitectura | Tamaño | Uso recomendado |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | Retratos y paisajes fotorrealistas (4-6 pasos, CFG 1.5, Euler + SGM Uniform). |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | Ilustración, arte digital, fantasía y estilo render 3D (4-6 pasos, Euler + SGM Uniform). |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | Retratos y escenas fotorrealistas (30 pasos, CFG 4-6, DPM++ 2M + Karras). |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | SD 1.5 fotorrealista; los vídeos de AnimateDiff también se basan en este modelo. |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | Generación rápida de uso general y con poca memoria para GPU de gama media y de entrada. |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | Modelo SD 1.5 ligero para personas y entornos realistas. |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | Anime, dibujo estilizado y estilo 2.5D (el archivo es grande porque está en fp32). |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | El modelo base original SD 1.5. |

---

### Modelos de texto, reconocimiento y síntesis de voz

| Espacio de trabajo | Formatos compatibles | Ubicación | Notas |
| :--- | :--- | :--- | :--- |
| **Chat de texto (LLM)** | `.gguf` (llama.cpp) | `app/llm-models/` | Todos los modelos de lenguaje abiertos en formato GGUF: Qwen 2.5, Llama 3, Mistral, Gemma, etc. Para visión se puede añadir un archivo `mmproj` compatible. |
| **Voz a texto (STT)** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper (tiny, base, small, large-v3-turbo); para turco, Duyu-small (Kaan Aydınlı, FLEURS-tr 7,87 % WER) y Seda-v0.2 (Ahmet Atasoğlu, FLEURS-tr 6,38 % WER; escribe por sí solo la puntuación, las mayúsculas y las cifras, CC BY-SA 4.0). |
| **Texto a voz (TTS)** | Carpetas de modelos / definiciones `.json` | `app/tts-models/` | Turco: Antalia-2 Mini, Ahenk Cep, EMA Lightning, Supertonic-3, OmniVoice. Kokoro, solo inglés. XTTS, Chatterbox, CosyVoice y Piper no están integrados en esta versión. |
| **Música / efectos de sonido** | Carpetas Stable Audio 3 / Diffusers / AudioCraft | `app/music-models/` | Stable Audio 3 Small Music, Small SFX (hasta 120 s) y Medium (GPU NVIDIA, hasta 300 s), estéreo a 44,1 kHz; hay que aceptar la licencia en Hugging Face y usar un token HF (Stability AI Community License). MusicGen Small/Medium/Large (32 kHz), AudioLDM-S, AudioLDM 2, AudioLDM 2 Large (16 kHz). |
| **Video** | Carpetas Diffusers / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2, Wan 2.1 T2V 1.3B (480p), SVD-XT 1.1 (imagen a vídeo). LTX-Video no está integrado. En la nube: MiniMax Hailuo 02 / 2.3. |

---

## <a id="yapi"></a> 📁 Estructura de carpetas

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Lanzador para Windows (ábrelo con doble clic)
├── linux.sh                   # Lanzador para Linux (ejecútalo en la terminal)
├── mac.sh                     # Lanzador para macOS (ejecútalo en la terminal)
├── LICENSE                    # Licencia de código abierto MIT
├── README.md                  # Documentación detallada en turco
├── scripts/
│   ├── setup/                 # Scripts de instalación automática por plataforma
│   ├── reset/                 # Herramientas de instalación limpia y restablecimiento
│   ├── server/                # Servidor web local Node.js y gestor de procesos
│   ├── workers/               # Procesos Python / Node de TTS, voz, música y vídeo
│   └── build/                 # Ayudas opcionales para compilar desde el código fuente
└── app/
    ├── frontend/              # Código fuente de la interfaz web (React + Vite)
    ├── models/                # Modelos de imagen (.safetensors, .ckpt)
    ├── llm-models/            # Modelos de lenguaje (.gguf)
    ├── speech-models/         # Modelos de reconocimiento de voz Whisper (.bin), Duyu y Seda
    ├── tts-models/            # Modelos de texto a voz (TTS)
    ├── music-models/          # Modelos Stable Audio 3 / MusicGen / AudioLDM
    ├── video-models/          # Modelos AnimateDiff / Wan 2.1 / SVD
    ├── reference-voices/      # Grabaciones de referencia para clonar voces
    └── outputs/               # Imágenes generadas y sus parámetros
```

---

## <a id="baslarken"></a> 🚀 Primeros pasos (instalación y arranque)

> 📺 **Guía en vídeo:** en el [vídeo de presentación e instalación](https://youtu.be/jqFI4pxobBY) (en turco) puedes ver paso a paso la instalación y el uso.

Comprueba que tienes un navegador moderno (Chrome, Edge, Brave, Firefox, etc.) y sigue los pasos de tu sistema operativo:

### <a id="windows-kurulumu"></a> 🪟 Instalación en Windows

1. **Inicia:** haz doble clic en `windows.bat`.
   > *En el primer arranque, el script descarga y configura el entorno portátil de Node.js, los motores de GPU/CPU adecuados y los componentes de Python para voz / música / vídeo en turco. La descarga total es de unos 7-9 GB (sin modelos) y puede tardar bastante según tu conexión.*
2. **Añade modelos:** copia los modelos descargados en las carpetas correspondientes o descárgalos con un clic en la pestaña **Model Yöneticisi** (Gestor de modelos).
3. **Empieza a usarlo:** `http://localhost:1420` se abrirá automáticamente en el navegador.

---

### <a id="linux-kurulumu"></a> 🐧 Instalación en Linux

#### 1. Instalación estándar y arranque desde la terminal
Para instalarlo desde la terminal en Ubuntu, Debian, Fedora, Arch, Linux Mint y distribuciones similares:

1. **Clona el repositorio:**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **Da permiso de ejecución:**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **Inicia la aplicación:**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **Primer arranque:** el script instala en `app/` el entorno portátil de Node.js para Linux y los motores de GPU/CPU, y abre el navegador.
   > - **Usuarios de NVIDIA:** la aceleración CUDA se detecta o se instala automáticamente.
   > - **GPU AMD Radeon:** ejecuta `./linux.sh --max-perf` para añadir compatibilidad con ROCm.
   > - **Intel Core Ultra NPU:** usa `./linux.sh --setup-openvino` para la compatibilidad con OpenVINO NPU.

4. **Carga modelos:** descárgalos con un clic en la pestaña **Model Yöneticisi** (Gestor de modelos) o mueve los tuyos a `app/models/` o `app/llm-models/`.

#### 2. Instalación en memoria USB / disco externo (uso portátil)
El proyecto es **100 % autónomo (self-contained)**: no instala paquetes globales en el sistema operativo. Todos los motores, ajustes y modelos se guardan en la carpeta del propio proyecto (`app/`), así que puedes usar el estudio directamente desde una memoria USB o un SSD externo.

* **⚠️ Formato del sistema de archivos USB (importante):**
  * **No uses FAT32:** FAT32 no admite archivos individuales de **más de 4 GB**. Los modelos de IA suelen ocupar 4-8 GB o más, por lo que la descarga quedaría a medias.
  * **Formatos recomendados:** **exFAT** o **NTFS** para compartir entre Windows y Linux, **ext4** si solo usas Linux (se recomienda USB 3.0+ o un SSD externo).

* **Ejecución desde USB paso a paso:**
  1. Conecta la memoria USB y entra en su carpeta desde la terminal:
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. Clona el proyecto directamente en la memoria USB:
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. Inícialo:
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **Si aparece un error de permisos:** algunas distribuciones de Linux montan los discos USB externos con la opción `noexec` por seguridad. Si se rechaza `./linux.sh`, inícialo con `bash linux.sh`.

---

### <a id="macos-kurulumu"></a> 🍏 Instalación en macOS

1. **Da permiso de ejecución:** abre la terminal y ejecuta en la carpeta del proyecto:
   ```bash
   chmod +x mac.sh
   ```
2. **Inicia:**
   ```bash
   ./mac.sh
   ```
   > El motor precompilado para macOS está optimizado para **Apple Silicon (M1, M2, M3, M4 o posterior)** y usa la aceleración de GPU **Metal**.
3. **Empieza a usarlo:** abre `http://localhost:1420` en el navegador.

---

## <a id="donanim"></a> 🖥️ Compatibilidad de hardware y aceleración

### Hardware compatible en Windows

| Tarjeta gráfica / hardware | Tecnología | Aceleración | Notas |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 Hardware nativo | Máximo rendimiento con optimizaciones CUDA 12 (`sd-cuda.exe`). |
| **AMD Radeon** | Vulkan | 🟢 Hardware nativo | Alto rendimiento con aceleración por la API Vulkan (`sd-vulkan.exe`). |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 Hardware nativo | En las GPU Intel se usa la aceleración Vulkan. |
| **Gráficos integrados / solo CPU** | CPU | 🟡 Modo CPU | Funciona en los núcleos de la CPU sin aceleración por hardware (más lento). |

### Hardware compatible en Linux

| Tarjeta gráfica / hardware | Motor principal | Motor alternativo | Notas |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | Las tarjetas NVIDIA se detectan automáticamente. Instala el binario CUDA ya preparado o lo compila desde el código fuente. |
| **AMD Radeon** | ROCm | Vulkan | Ofrece el máximo rendimiento en AMD si los controladores ROCm están instalados. |
| **Intel Arc / integrada** | Vulkan | CPU | Compatibilidad con varios fabricantes mediante la API Vulkan. |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | Requiere el controlador Intel NPU para Linux, kernel 6.6+ y `./linux.sh --setup-openvino`. |
| **Solo CPU** | CPU | - | Funciona en el procesador en todos los sistemas. |

### Hardware compatible en macOS

| Arquitectura | Aceleración principal | Notas |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | Excelente eficiencia de memoria y GPU con el motor oficial ARM64. |

---

## <a id="sss"></a> ❓ Solución de problemas y preguntas frecuentes

* **Restablecer y reparar el entorno:**  
  Si algún componente se descargó incompleto o quieres limpiar el entorno, ejecuta `scripts/reset/reset.ps1` (Windows) o `scripts/reset/reset.sh` (Linux/macOS). Esto **no** borra tus modelos ni las imágenes generadas; solo renueva los motores y la caché.

* **Error `GLIBC_2.38 not found` en Linux:**  
  Los motores precompilados para Linux necesitan las bibliotecas modernas `glibc 2.38+` (Ubuntu 24.04, Fedora 40+, Mint 22, etc.). Si usas una distribución más antigua, actualiza el sistema operativo o compila los motores desde el código fuente.

* **Conflicto de puerto (puerto ocupado):**  
  La interfaz web usa el puerto `1420` de forma predeterminada. Si está ocupado, el sistema busca automáticamente el siguiente puerto libre.

* **Elegir entre dos GPU / gráficos integrados:**  
  El motor Vulkan elige automáticamente con `vulkaninfo` la tarjeta gráfica dedicada en Windows y Linux (p. ej., gráficos integrados AMD Ryzen + tarjeta NVIDIA). Para forzarla a mano: `SD_VULKAN_DEVICE=vulkan1 ./linux.sh` (en Windows, `set SD_VULKAN_DEVICE=vulkan1`).

* **Error «No se encontraron los paquetes de Python» en TTS turco / música / vídeo:**  
  Estas funciones usan el entorno propio de Python que se instala en `app/tools/python-env` la primera vez. Si la instalación se interrumpió o falló, cierra la aplicación y vuelve a ejecutar `scripts\setup\setup-python.ps1` con clic derecho > «Ejecutar con PowerShell». Cuando una actualización añade paquetes nuevos, `windows.bat` instala los que faltan en el siguiente arranque. En Linux / macOS la aplicación busca entornos de conda / Python del sistema y elige uno que pueda importar los paquetes necesarios; para instalarlos tú, ejecuta después de PyTorch `pip install -r scripts/setup/requirements-ai.txt` y luego `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt`. Para usar un entorno concreto, escribe en `app/config/python-paths.json` algo como `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}`.

* **La descarga de Stable Audio 3 da error «gated» / 401:**  
  Los modelos Stable Audio 3 exigen aceptar una licencia en Hugging Face. Inicia sesión en la página del modelo (p. ej., `huggingface.co/stabilityai/stable-audio-3-small-music`), acepta la licencia, guarda un token con permiso «Read» en Model Merkezi (Centro de modelos) > **HF Token Ekle** (Añadir token HF) y reinicia la descarga. Small Music, Small SFX y Medium requieren una aprobación cada uno.

* **Acceso desde otro dispositivo (por la red):**  
  Por seguridad, el servidor solo escucha en `127.0.0.1` y rechaza las cabeceras `Host` ajenas y las peticiones del navegador procedentes de otros sitios. Para acceder desde la red local, inícialo con las variables de entorno `LISTEN_HOST=0.0.0.0` y `ALLOWED_HOSTS=192.168.1.20` (la IP de tu equipo).

* **Error «llama» al cargar un modelo / error `0xC0000135` (falta una DLL) en Windows:**  
  La causa más habitual es que falte o esté desactualizado el entorno de ejecución **Microsoft Visual C++ 2015-2022 x64**. `windows.bat` lo comprueba en cada arranque y, si falta, lo descarga de Microsoft y lo instala (responde «Sí» si Windows pide permiso de administrador). Si se denegó el permiso o falló la instalación, instala el paquete a mano desde [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe), cierra la ventana de PowerShell / comandos y vuelve a iniciar `windows.bat`. Si el problema continúa, actualiza el controlador gráfico (NVIDIA Game Ready / AMD Adrenalin / Intel); puede faltar el entorno de Vulkan/CUDA.

---

## <a id="derleme"></a> 🛠️ Compilar desde el código fuente (avanzado)

Si usas una distribución de Linux antigua o un hardware especial, puedes compilar los motores desde cero en tu propio sistema:

### Requisitos
* `git`, `cmake`, `make` (o `ninja`) y un compilador moderno de C++17 (`g++` / `clang++`).
* **Para CUDA:** NVIDIA CUDA Toolkit (`nvcc`).
* **Para Vulkan:** Vulkan SDK y el paquete `glslc`.

### Pasos de compilación:
```bash
# 1. Clona el repositorio de origen
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. Configura según tu hardware (elige una opción):
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. Inicia la compilación
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. Copia los binarios resultantes en la carpeta correspondiente del proyecto
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 Licencia

Este proyecto se publica bajo la **[licencia MIT](LICENSE)**. Los proyectos `stable-diffusion.cpp` y `llama.cpp` que utiliza tienen sus propias licencias de código abierto (MIT). Los modelos de IA que descargues están sujetos a sus propias condiciones de uso.

---

## <a id="iletisim"></a> 📢 Contacto y comunidad

* 🎬 **Vídeo de presentación e instalación:** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **Nuestro canal de YouTube:** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **Correo electrónico:** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

Si te gusta el proyecto, puedes apoyarnos con una **⭐ estrella** en GitHub y suscribiéndote a nuestro canal de YouTube.
