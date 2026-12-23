[Türkçe](README.md) · [English](README.en.md) · [Deutsch](README.de.md) · [Español](README.es.md) · **Français** · [Português (Brasil)](README.pt-BR.md) · [Bahasa Indonesia](README.id.md) · [हिन्दी](README.hi.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>Studio d'IA local et portable pour Windows, Linux et macOS : Stable Diffusion (génération d'images), LLM (chat IA), Whisper / Duyu / Seda (parole vers texte), TTS turc (Antalia, Ahenk, EMA, Supertonic, OmniVoice), musique et effets sonores (Stable Audio 3, MusicGen, AudioLDM) et vidéo (AnimateDiff, Wan 2.1, SVD). Fonctionne avec l'accélération GPU NVIDIA/AMD/Intel et Apple Silicon.</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 Voir la vidéo qui présente l'application et son installation pas à pas (chaîne DD:YZ, en turc)</a>
</p>

> ℹ️ L'interface de l'application est en turc. Les noms de menus ci-dessous sont en turc, avec leur sens entre parenthèses.

---

## 📑 Sommaire

* [Qu'est-ce que Sansürsüz Lokal AI Stüdyosu ?](#nedir)
* [Points forts](#ozellikler)
* [Espaces de travail et architecture des moteurs](#mimari)
* [Modèles pris en charge](#modeller)
* [Structure des dossiers](#yapi)
* [Démarrage (installation et lancement)](#baslarken)
  * [Installation sous Windows](#windows-kurulumu)
  * [Installation sous Linux](#linux-kurulumu)
  * [Installation sous macOS](#macos-kurulumu)
* [Compatibilité matérielle et accélération](#donanim)
* [Dépannage et questions fréquentes](#sss)
* [Compiler depuis les sources (avancé)](#derleme)
* [Licence](#lisans)
* [Contact et communauté](#iletisim)

---

## <a id="nedir"></a> 💡 Qu'est-ce que Sansürsüz Lokal AI Stüdyosu ?

**Sansürsüz Lokal AI Stüdyosu - DD:YZ** (« Studio d'IA local sans censure » en turc) est un centre d'IA local tout-en-un pour Windows, Linux et macOS : entièrement hors ligne, portable et autonome (*self-contained*). Contrairement aux services cloud, il fonctionne entièrement sur votre propre matériel, sans censure, filtrage de contenu, pistage, abonnement ni connexion obligatoire.

Il réunit ces fonctions d'IA locales dans une seule interface facile à utiliser :

1. 🎨 **Génération d'images (Stable Diffusion) :** texte vers image et image vers image (img2img) avec les modèles SD 1.5 et SDXL `.safetensors` / `.ckpt`.
2. 💬 **Chat texte (LLM) :** chat privé avec des modèles de langage ouverts au format GGUF grâce à `llama.cpp` (recherche web et modèles cloud en option).
3. 🎙️ **Parole vers texte (Whisper / Duyu / Seda) :** transcription de fichiers audio/vidéo et d'enregistrements au micro avec `whisper.cpp`, Duyu-small, optimisé pour le turc, et Seda-v0.2, qui ajoute lui-même la ponctuation ; ponctuation turque avec Harfiyen, sous-titres SRT/VTT et export vidéo avec sous-titres karaoké.
4. 🔊 **Texte vers parole (TTS turc) :** Antalia-2 Mini (homme), Ahenk Cep (femme, 7 styles), EMA Lightning, Supertonic-3 (10 voix) et OmniVoice (clonage de voix sans entraînement). Kokoro n'a que des voix anglaises.
5. 🎵 **Musique et effets sonores :** musique avec Stable Audio 3 (Small Music / Medium, stéréo 44,1 kHz) et MusicGen (Small / Medium / Large) ; effets sonores avec Stable Audio 3 Small SFX et AudioLDM / AudioLDM 2.
6. 🎬 **Vidéo :** texte vers vidéo avec AnimateDiff et Wan 2.1 T2V 1.3B, image vers vidéo avec Stable Video Diffusion XT 1.1.

---

## <a id="ozellikler"></a> ✨ Points forts

* 🔒 **Local et privé :** toute l'inférence avec les modèles locaux se fait sur votre matériel. Les modèles cloud (OpenRouter, OpenAI, Gemini, Anthropic, ElevenLabs, MiniMax) ne sont utilisés que si vous saisissez une clé API et les sélectionnez ; le contenu est alors envoyé au service concerné et peut être facturé.
* 📦 **Installation portable (Windows) :** Node.js, les moteurs image / texte / reconnaissance vocale et l'environnement Python dédié (Python 3.12 + PyTorch + paquets) pour le TTS turc, Duyu / Seda, la musique et la vidéo sont installés dans le dossier du projet (`app/tools/`) au premier lancement ; rien n'est installé dans tout le système. Les cartes NVIDIA reçoivent la version CUDA de PyTorch adaptée au pilote, les autres systèmes la version CPU.
* ⚡ **Accélération matérielle automatique :** détecte votre système et active NVIDIA (CUDA), AMD (ROCm / Vulkan), Intel (Vulkan / OpenVINO NPU) ou Apple Silicon (Metal).
* 📥 **Gestionnaire de modèles intégré :** téléchargez et gérez en un clic, dans l'application, les modèles ouverts de Hugging Face.
* 📊 **Suivi des performances en direct :** suivez l'utilisation du CPU, de la RAM, du GPU et de la VRAM dans l'interface web.
* 🖼️ **Galerie locale des résultats :** conserve toutes les images générées, les paramètres du prompt et les métadonnées JSON dans une galerie bien rangée.

---

## <a id="mimari"></a> 🏗️ Espaces de travail et architecture des moteurs

Pour ne pas gaspiller la RAM ni la mémoire graphique (VRAM), les moteurs texte et image s'excluent mutuellement par défaut. L'interface permet de passer d'un espace de travail à l'autre en un clic :

* **Génération d'images :** utilise le moteur optimisé `stable-diffusion.cpp`. Les modèles d'image sont stockés dans `app/models/`.
* **Chat texte :** utilise le moteur serveur portable `llama.cpp`. Les modèles de langage (`.gguf`) sont stockés dans `app/llm-models/`.
* **Reconnaissance vocale (Whisper / Duyu / Seda) :** les modèles Whisper fonctionnent avec `whisper.cpp`, Duyu et Seda avec des processus Python (`scripts/workers/speech-*.py`), dans `app/speech-models/`.
* **Texte vers parole (TTS) :** les moteurs turcs fonctionnent avec des processus Python (`scripts/workers/tts-*.py`), Kokoro avec `kokoro-js` (`app/tts-models/`).
* **Musique / effets sonores et vidéo :** processus PyTorch + diffusers / transformers (`scripts/workers/music-worker.py`, `stable-audio-worker.py`, `video-generator-worker.py`) ; les modèles se trouvent dans `app/music-models/` et `app/video-models/`.

---

## <a id="modeller"></a> 🧠 Modèles pris en charge

L'application est optimisée pour les modèles locaux en un seul fichier, que les moteurs intégrés chargent directement.

### Modèles de génération d'images

| Type de modèle | Prise en charge | Emplacement | Remarques |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ Complète | `app/models/` | Vitesse et compatibilité maximales. Utilise des fichiers `.safetensors` ou `.ckpt`. |
| **SDXL Checkpoint** | ✅ Complète | `app/models/` | Haute résolution et haute qualité. Demande plus de VRAM que SD 1.5. |
| **GGUF SD/SDXL en un seul fichier** | ⚠️ Limitée | `app/models/` | Seuls les checkpoints GGUF regroupés dans un fichier unique et autonome sont pris en charge. |
| **Modèles d'image OpenVINO** | ⚡ Intel NPU | `app/openvino-models/` | Téléchargeables depuis Model Yöneticisi (Gestionnaire de modèles) après l'installation du NPU Intel Core Ultra. |
| **Modèles d'image CoreML** | 🍎 Apple Silicon | `app/models/` | Fonctionne sous macOS avec Apple Silicon et l'optimisation CoreML. |
| **Flux, Hunyuan, Wan, Z-Image en plusieurs fichiers** | ❌ Non pris en charge | - | Les workflows complexes qui demandent des fichiers séparés (diffusion, VAE, text-encoder) ne peuvent pas être chargés en un clic. |
| **LoRA / ControlNet / VAE seul** | ❌ Non pris en charge | - | Les composants auxiliaires ne peuvent pas être lancés comme des modèles indépendants. |

#### Quelques modèles d'image recommandés dans le gestionnaire de modèles :

| Modèle | Fichier | Architecture | Taille | Usage conseillé |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | Portraits et paysages photoréalistes (4-6 étapes, CFG 1.5, Euler + SGM Uniform). |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | Illustration, art numérique, fantasy et style rendu 3D (4-6 étapes, Euler + SGM Uniform). |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | Portraits et scènes photoréalistes (30 étapes, CFG 4-6, DPM++ 2M + Karras). |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | SD 1.5 photoréaliste ; les vidéos AnimateDiff reposent aussi sur ce modèle. |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | Génération polyvalente, rapide et peu gourmande en mémoire pour les GPU d'entrée et de milieu de gamme. |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | Modèle SD 1.5 léger pour des personnes et des décors réalistes. |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | Anime, dessin stylisé et style 2.5D (fichier volumineux car en fp32). |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | Le modèle de base SD 1.5 d'origine. |

---

### Modèles de texte, de reconnaissance et de synthèse vocales

| Espace de travail | Formats pris en charge | Emplacement | Remarques |
| :--- | :--- | :--- | :--- |
| **Chat texte (LLM)** | `.gguf` (llama.cpp) | `app/llm-models/` | Tous les modèles de langage ouverts au format GGUF : Qwen 2.5, Llama 3, Mistral, Gemma, etc. Un fichier `mmproj` compatible peut être ajouté pour la vision. |
| **Parole vers texte (STT)** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper (tiny, base, small, large-v3-turbo) ; pour le turc, Duyu-small (Kaan Aydınlı, FLEURS-tr 7,87 % WER) et Seda-v0.2 (Ahmet Atasoğlu, FLEURS-tr 6,38 % WER ; écrit lui-même la ponctuation, les majuscules et les chiffres, CC BY-SA 4.0). |
| **Texte vers parole (TTS)** | Dossiers de modèles / définitions `.json` | `app/tts-models/` | Turc : Antalia-2 Mini, Ahenk Cep, EMA Lightning, Supertonic-3, OmniVoice. Kokoro : anglais uniquement. XTTS, Chatterbox, CosyVoice et Piper ne sont pas intégrés dans cette version. |
| **Musique / effets sonores** | Dossiers Stable Audio 3 / Diffusers / AudioCraft | `app/music-models/` | Stable Audio 3 Small Music, Small SFX (120 s maximum) et Medium (GPU NVIDIA, 300 s maximum), stéréo 44,1 kHz ; il faut accepter la licence sur Hugging Face et fournir un token HF (Stability AI Community License). MusicGen Small/Medium/Large (32 kHz), AudioLDM-S, AudioLDM 2, AudioLDM 2 Large (16 kHz). |
| **Video** | Dossiers Diffusers / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2, Wan 2.1 T2V 1.3B (480p), SVD-XT 1.1 (image vers vidéo). LTX-Video n'est pas intégré. Dans le cloud : MiniMax Hailuo 02 / 2.3. |

---

## <a id="yapi"></a> 📁 Structure des dossiers

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Lanceur Windows (double-cliquez pour l'ouvrir)
├── linux.sh                   # Lanceur Linux (à exécuter dans le terminal)
├── mac.sh                     # Lanceur macOS (à exécuter dans le terminal)
├── LICENSE                    # Licence open source MIT
├── README.md                  # Documentation détaillée en turc
├── scripts/
│   ├── setup/                 # Scripts d'installation automatique par plateforme
│   ├── reset/                 # Outils de réinstallation propre et de réinitialisation
│   ├── server/                # Serveur web local Node.js et gestion des processus
│   ├── workers/               # Processus Python / Node : TTS, voix, musique et vidéo
│   └── build/                 # Aides facultatives à la compilation
└── app/
    ├── frontend/              # Code source de l'interface web (React + Vite)
    ├── models/                # Modèles d'image (.safetensors, .ckpt)
    ├── llm-models/            # Modèles de langage (.gguf)
    ├── speech-models/         # Modèles de reconnaissance vocale Whisper (.bin), Duyu et Seda
    ├── tts-models/            # Modèles de synthèse vocale (TTS)
    ├── music-models/          # Modèles Stable Audio 3 / MusicGen / AudioLDM
    ├── video-models/          # Modèles AnimateDiff / Wan 2.1 / SVD
    ├── reference-voices/      # Enregistrements de référence pour le clonage de voix
    └── outputs/               # Images générées et leurs paramètres
```

---

## <a id="baslarken"></a> 🚀 Démarrage (installation et lancement)

> 📺 **Guide vidéo :** la [vidéo de présentation et d'installation](https://youtu.be/jqFI4pxobBY) (en turc) montre l'installation et l'utilisation pas à pas.

Vérifiez qu'un navigateur récent (Chrome, Edge, Brave, Firefox, etc.) est installé, puis suivez les étapes de votre système d'exploitation :

### <a id="windows-kurulumu"></a> 🪟 Installation sous Windows

1. **Lancez :** double-cliquez sur `windows.bat`.
   > *Au premier lancement, le script télécharge et configure l'environnement Node.js portable, les moteurs GPU/CPU adaptés et les composants Python pour la voix / musique / vidéo en turc. Le téléchargement total représente environ 7-9 Go (hors modèles) et peut être long selon votre connexion.*
2. **Ajoutez des modèles :** déposez vos modèles dans les dossiers correspondants ou téléchargez-les en un clic dans l'onglet **Model Yöneticisi** (Gestionnaire de modèles).
3. **Commencez :** `http://localhost:1420` s'ouvre automatiquement dans le navigateur.

---

### <a id="linux-kurulumu"></a> 🐧 Installation sous Linux

#### 1. Installation standard et lancement dans le terminal
Pour installer depuis le terminal sous Ubuntu, Debian, Fedora, Arch, Linux Mint et distributions similaires :

1. **Clonez le dépôt :**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **Donnez les droits d'exécution :**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **Lancez l'application :**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **Premier lancement :** le script installe l'environnement Node.js portable pour Linux et les moteurs GPU/CPU dans `app/`, puis ouvre le navigateur.
   > - **Utilisateurs NVIDIA :** l'accélération CUDA est détectée ou installée automatiquement.
   > - **GPU AMD Radeon :** lancez `./linux.sh --max-perf` pour ajouter la prise en charge de ROCm.
   > - **Intel Core Ultra NPU :** utilisez `./linux.sh --setup-openvino` pour la prise en charge d'OpenVINO NPU.

4. **Chargez des modèles :** téléchargez-les en un clic dans l'onglet **Model Yöneticisi** (Gestionnaire de modèles) ou placez les vôtres dans `app/models/` ou `app/llm-models/`.

#### 2. Installation sur clé USB / disque externe (usage portable)
Le projet est **100 % autonome (self-contained)** : il n'installe aucun paquet global dans le système. Moteurs, réglages et modèles restent dans le dossier du projet (`app/`). Le studio peut donc fonctionner directement depuis une clé USB ou un SSD externe.

* **⚠️ Système de fichiers de la clé USB (important) :**
  * **N'utilisez pas FAT32 :** FAT32 n'accepte pas les fichiers de **plus de 4 Go**. Les modèles d'IA font souvent 4-8 Go ou plus, le téléchargement s'arrêterait donc en cours de route.
  * **Formats conseillés :** **exFAT** ou **NTFS** pour un usage commun Windows et Linux, **ext4** pour Linux uniquement (USB 3.0+ ou SSD externe recommandé).

* **Lancement depuis la clé USB, pas à pas :**
  1. Branchez la clé USB et ouvrez son dossier dans le terminal :
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. Clonez le projet directement sur la clé USB :
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. Lancez-le :
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **En cas d'erreur de droits :** certaines distributions Linux montent les disques USB externes avec l'option `noexec` par sécurité. Si `./linux.sh` est refusé, lancez `bash linux.sh`.

---

### <a id="macos-kurulumu"></a> 🍏 Installation sous macOS

1. **Donnez les droits d'exécution :** ouvrez le terminal et exécutez dans le dossier du projet :
   ```bash
   chmod +x mac.sh
   ```
2. **Lancez :**
   ```bash
   ./mac.sh
   ```
   > Le moteur macOS précompilé est optimisé pour **Apple Silicon (M1, M2, M3, M4 ou plus récent)** et utilise l'accélération GPU **Metal**.
3. **Commencez :** ouvrez `http://localhost:1420` dans le navigateur.

---

## <a id="donanim"></a> 🖥️ Compatibilité matérielle et accélération

### Matériel pris en charge sous Windows

| Carte graphique / matériel | Technologie | Accélération | Remarques |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 Matérielle native | Performances maximales avec les optimisations CUDA 12 (`sd-cuda.exe`). |
| **AMD Radeon** | Vulkan | 🟢 Matérielle native | Hautes performances grâce à l'API Vulkan (`sd-vulkan.exe`). |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 Matérielle native | L'accélération Vulkan est utilisée pour les GPU Intel. |
| **Graphique intégré / CPU seul** | CPU | 🟡 Mode CPU | Fonctionne sur les cœurs du CPU sans accélération matérielle (plus lent). |

### Matériel pris en charge sous Linux

| Carte graphique / matériel | Moteur principal | Moteur de secours | Remarques |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | Les cartes NVIDIA sont détectées automatiquement. Installe le binaire CUDA prêt à l'emploi ou le compile depuis les sources. |
| **AMD Radeon** | ROCm | Vulkan | Offre les meilleures performances AMD si les pilotes ROCm sont installés. |
| **Intel Arc / intégré** | Vulkan | CPU | Prise en charge multi-constructeurs par l'API Vulkan. |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | Nécessite le pilote Intel NPU pour Linux, le noyau 6.6+ et `./linux.sh --setup-openvino`. |
| **CPU seul** | CPU | - | Fonctionne sur le processeur de tous les systèmes. |

### Matériel pris en charge sous macOS

| Architecture matérielle | Accélération principale | Remarques |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | Excellente efficacité mémoire et GPU avec le moteur ARM64 officiel. |

---

## <a id="sss"></a> ❓ Dépannage et questions fréquentes

* **Réinitialiser et réparer l'environnement :**  
  Si un composant est incomplet ou si vous voulez repartir d'un environnement propre, exécutez `scripts/reset/reset.ps1` (Windows) ou `scripts/reset/reset.sh` (Linux/macOS). Vos modèles et images générées ne sont **pas** supprimés ; seuls les moteurs et le cache sont renouvelés.

* **Erreur Linux `GLIBC_2.38 not found` :**  
  Les moteurs Linux précompilés ont besoin des bibliothèques récentes `glibc 2.38+` (Ubuntu 24.04, Fedora 40+, Mint 22, etc.). Avec une distribution plus ancienne, mettez le système à jour ou compilez les moteurs depuis les sources.

* **Conflit de port (port déjà utilisé) :**  
  L'interface web utilise par défaut le port `1420`. S'il est occupé, l'application cherche automatiquement le port libre suivant.

* **Choix entre deux GPU / graphique intégré :**  
  Le moteur Vulkan choisit automatiquement la carte graphique dédiée avec `vulkaninfo` sous Windows et Linux (par exemple graphique intégré AMD Ryzen + carte NVIDIA). Pour la forcer : `SD_VULKAN_DEVICE=vulkan1 ./linux.sh` (sous Windows, `set SD_VULKAN_DEVICE=vulkan1`).

* **Erreur « Paquets Python introuvables » en TTS turc / musique / vidéo :**  
  Ces fonctions utilisent l'environnement Python dédié installé dans `app/tools/python-env` lors de la première installation. Si celle-ci a été interrompue ou a échoué, fermez l'application et relancez `scripts\setup\setup-python.ps1` par clic droit > « Exécuter avec PowerShell ». Quand une mise à jour ajoute des paquets, `windows.bat` installe ceux qui manquent au lancement suivant. Sous Linux / macOS, l'application parcourt les environnements conda / Python du système et choisit celui qui peut importer les paquets requis ; pour les installer vous-même, exécutez après PyTorch `pip install -r scripts/setup/requirements-ai.txt`, puis `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt`. Pour utiliser un environnement précis, écrivez par exemple `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}` dans `app/config/python-paths.json`.

* **Le téléchargement de Stable Audio 3 affiche « gated » / 401 :**  
  Les modèles Stable Audio 3 exigent l'acceptation d'une licence sur Hugging Face. Connectez-vous sur la page du modèle (par exemple `huggingface.co/stabilityai/stable-audio-3-small-music`), acceptez la licence, enregistrez un token avec le droit « Read » dans Model Merkezi (Centre des modèles) > **HF Token Ekle** (Ajouter un token HF), puis relancez le téléchargement. Small Music, Small SFX et Medium demandent chacun leur propre accord.

* **Accès depuis un autre appareil (par le réseau) :**  
  Par sécurité, le serveur n'écoute que sur `127.0.0.1` et refuse les en-têtes `Host` étrangers et les requêtes de navigateur venant d'autres sites. Pour y accéder depuis le réseau local, lancez-le avec les variables d'environnement `LISTEN_HOST=0.0.0.0` et `ALLOWED_HOSTS=192.168.1.20` (l'IP de votre ordinateur).

* **Erreur « llama » au chargement d'un modèle / erreur Windows `0xC0000135` (DLL manquante) :**  
  La cause la plus fréquente est un environnement **Microsoft Visual C++ 2015-2022 x64** absent ou trop ancien. `windows.bat` le vérifie à chaque lancement et, si besoin, le télécharge chez Microsoft et l'installe (répondez « Oui » si Windows demande les droits d'administrateur). Si l'autorisation a été refusée ou si l'installation a échoué, installez le paquet à la main depuis [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe), fermez la fenêtre PowerShell / de commande et relancez `windows.bat`. Si le problème persiste, mettez à jour le pilote graphique (NVIDIA Game Ready / AMD Adrenalin / Intel) ; l'environnement Vulkan/CUDA manque peut-être.

---

## <a id="derleme"></a> 🛠️ Compiler depuis les sources (avancé)

Avec une ancienne distribution Linux ou un matériel particulier, vous pouvez compiler vous-même les moteurs sur votre système :

### Prérequis
* `git`, `cmake`, `make` (ou `ninja`) et un compilateur C++17 récent (`g++` / `clang++`).
* **Pour CUDA :** NVIDIA CUDA Toolkit (`nvcc`).
* **Pour Vulkan :** le Vulkan SDK et le paquet `glslc`.

### Étapes de compilation :
```bash
# 1. Clonez le dépôt source
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. Configurez selon votre matériel (choisissez une option) :
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. Lancez la compilation
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. Copiez les binaires obtenus dans le dossier correspondant du projet
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 Licence

Ce projet est publié sous **[licence MIT](LICENSE)**. Les projets `stable-diffusion.cpp` et `llama.cpp` qu'il utilise ont leurs propres licences open source (MIT). Les modèles d'IA que vous téléchargez sont soumis à leurs propres conditions d'utilisation.

---

## <a id="iletisim"></a> 📢 Contact et communauté

* 🎬 **Vidéo de présentation et d'installation :** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **Notre chaîne YouTube :** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **E-mail :** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

Si le projet vous plaît, soutenez-nous avec une **⭐ étoile** sur GitHub et en vous abonnant à notre chaîne YouTube !
