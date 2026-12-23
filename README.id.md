[Türkçe](README.md) · [English](README.en.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md) · **Bahasa Indonesia** · [हिन्दी](README.hi.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>Studio AI lokal dan portabel untuk Windows, Linux, dan macOS: Stable Diffusion (pembuatan gambar), LLM (chat AI), Whisper / Duyu / Seda (suara ke teks), TTS bahasa Turki (Antalia, Ahenk, EMA, Supertonic, OmniVoice), musik dan efek suara (Stable Audio 3, MusicGen, AudioLDM), serta video (AnimateDiff, Wan 2.1, SVD). Berjalan dengan akselerasi GPU NVIDIA/AMD/Intel dan Apple Silicon.</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 Tonton video pengenalan dan pemasangan langkah demi langkah (kanal DD:YZ, bahasa Turki)</a>
</p>

> ℹ️ Antarmuka aplikasi ini berbahasa Turki. Nama menu di bawah ditulis dalam bahasa Turki, dengan artinya di dalam kurung.

---

## 📑 Daftar isi

* [Apa itu Sansürsüz Lokal AI Stüdyosu?](#nedir)
* [Fitur utama](#ozellikler)
* [Ruang kerja dan arsitektur mesin](#mimari)
* [Model yang didukung](#modeller)
* [Struktur folder](#yapi)
* [Memulai (pemasangan dan menjalankan)](#baslarken)
  * [Pemasangan di Windows](#windows-kurulumu)
  * [Pemasangan di Linux](#linux-kurulumu)
  * [Pemasangan di macOS](#macos-kurulumu)
* [Kompatibilitas perangkat keras dan akselerasi](#donanim)
* [Pemecahan masalah dan tanya jawab](#sss)
* [Kompilasi dari kode sumber (lanjutan)](#derleme)
* [Lisensi](#lisans)
* [Kontak dan komunitas](#iletisim)

---

## <a id="nedir"></a> 💡 Apa itu Sansürsüz Lokal AI Stüdyosu?

**Sansürsüz Lokal AI Stüdyosu - DD:YZ** (bahasa Turki untuk "Studio AI Lokal Tanpa Sensor") adalah pusat AI lokal serbaguna untuk Windows, Linux, dan macOS yang sepenuhnya offline, portabel, dan mandiri (*self-contained*). Berbeda dengan layanan cloud, studio ini berjalan sepenuhnya di perangkat Anda sendiri, tanpa sensor, penyaringan konten, pelacakan, biaya langganan, atau kewajiban login.

Semua kemampuan AI lokal berikut ada dalam satu antarmuka yang mudah dipakai:

1. 🎨 **Pembuatan gambar (Stable Diffusion):** teks ke gambar dan gambar ke gambar (img2img) dengan model SD 1.5 dan SDXL `.safetensors` / `.ckpt`.
2. 💬 **Chat teks (LLM):** chat pribadi dengan model bahasa terbuka berformat GGUF berbasis `llama.cpp` (pencarian web dan model cloud bersifat opsional).
3. 🎙️ **Suara ke teks (Whisper / Duyu / Seda):** transkripsikan file audio/video dan rekaman mikrofon dengan `whisper.cpp`, Duyu-small yang dioptimalkan untuk bahasa Turki, dan Seda-v0.2 yang menambahkan tanda baca sendiri; tanda baca bahasa Turki dengan Harfiyen, subtitle SRT/VTT, dan ekspor video dengan subtitle karaoke.
4. 🔊 **Teks ke suara (TTS bahasa Turki):** Antalia-2 Mini (pria), Ahenk Cep (wanita, 7 gaya), EMA Lightning, Supertonic-3 (10 suara), dan OmniVoice (kloning suara zero-shot). Kokoro hanya punya suara bahasa Inggris.
5. 🎵 **Musik dan efek suara:** musik dengan Stable Audio 3 (Small Music / Medium, stereo 44,1 kHz) dan MusicGen (Small / Medium / Large); efek suara dengan Stable Audio 3 Small SFX dan AudioLDM / AudioLDM 2.
6. 🎬 **Video:** teks ke video dengan AnimateDiff dan Wan 2.1 T2V 1.3B, gambar ke video dengan Stable Video Diffusion XT 1.1.

---

## <a id="ozellikler"></a> ✨ Fitur utama

* 🔒 **Lokal dan pribadi:** semua inferensi dengan model lokal terjadi di perangkat Anda sendiri. Model cloud (OpenRouter, OpenAI, Gemini, Anthropic, ElevenLabs, MiniMax) hanya dipakai jika Anda memasukkan kunci API dan memilihnya; dalam hal itu konten dikirim ke layanan terkait dan bisa dikenai biaya.
* 📦 **Pemasangan portabel (Windows):** Node.js, mesin gambar / teks / pengenalan suara, dan lingkungan Python khusus (Python 3.12 + PyTorch + paket) untuk TTS Turki, Duyu / Seda, musik, dan video dipasang ke folder proyek (`app/tools/`) saat pertama kali dijalankan; tidak ada yang dipasang secara global di sistem. Kartu NVIDIA mendapat PyTorch versi CUDA yang sesuai dengan drivernya, sistem lain mendapat versi CPU.
* ⚡ **Akselerasi perangkat keras otomatis:** mendeteksi sistem Anda dan mengaktifkan NVIDIA (CUDA), AMD (ROCm / Vulkan), Intel (Vulkan / OpenVINO NPU), atau Apple Silicon (Metal).
* 📥 **Pengelola model bawaan:** unduh dan kelola model terbuka dari Hugging Face dengan satu klik langsung di aplikasi.
* 📊 **Pemantau performa langsung:** lihat pemakaian CPU, RAM, GPU, dan VRAM secara langsung di antarmuka web.
* 🖼️ **Galeri hasil lokal:** menyimpan semua gambar, parameter prompt, dan metadata JSON dalam galeri yang rapi.

---

## <a id="mimari"></a> 🏗️ Ruang kerja dan arsitektur mesin

Agar RAM dan memori grafis (VRAM) tidak terpakai sia-sia, mesin teks dan gambar secara bawaan tidak berjalan bersamaan. Anda bisa berpindah ruang kerja dengan satu klik di antarmuka:

* **Ruang kerja pembuatan gambar:** memakai mesin `stable-diffusion.cpp` yang dioptimalkan. Model gambar disimpan di `app/models/`.
* **Ruang kerja chat teks:** memakai mesin server portabel `llama.cpp`. Model bahasa (`.gguf`) disimpan di `app/llm-models/`.
* **Pengenalan suara (Whisper / Duyu / Seda):** model Whisper berjalan dengan `whisper.cpp`, Duyu dan Seda dengan proses Python (`scripts/workers/speech-*.py`), di `app/speech-models/`.
* **Teks ke suara (TTS):** mesin bahasa Turki berjalan dengan proses Python (`scripts/workers/tts-*.py`), Kokoro dengan `kokoro-js` (`app/tts-models/`).
* **Musik / efek suara dan video:** proses PyTorch + diffusers / transformers (`scripts/workers/music-worker.py`, `stable-audio-worker.py`, `video-generator-worker.py`); modelnya ada di `app/music-models/` dan `app/video-models/`.

---

## <a id="modeller"></a> 🧠 Model yang didukung

Aplikasi ini dioptimalkan untuk model lokal satu file yang bisa langsung dimuat oleh mesin bawaan.

### Model pembuatan gambar

| Jenis model | Dukungan | Lokasi file | Catatan |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ Didukung penuh | `app/models/` | Kecepatan dan kompatibilitas tertinggi. Memakai file `.safetensors` atau `.ckpt`. |
| **SDXL Checkpoint** | ✅ Didukung penuh | `app/models/` | Resolusi dan kualitas tinggi. Butuh VRAM lebih besar daripada SD 1.5. |
| **GGUF SD/SDXL satu file** | ⚠️ Terbatas | `app/models/` | Hanya checkpoint GGUF yang dikemas sebagai satu file mandiri yang didukung. |
| **Model gambar OpenVINO** | ⚡ Intel NPU | `app/openvino-models/` | Bisa diunduh dari Model Yöneticisi (Pengelola model) setelah NPU Intel Core Ultra dipasang. |
| **Model gambar CoreML** | 🍎 Apple Silicon | `app/models/` | Berjalan di macOS dengan Apple Silicon dan optimasi CoreML. |
| **Flux, Hunyuan, Wan, Z-Image multi-file** | ❌ Tidak didukung | - | Alur kerja rumit yang butuh file difusi, VAE, dan text-encoder terpisah tidak bisa dimuat dengan satu klik. |
| **LoRA / ControlNet / VAE tersendiri** | ❌ Tidak didukung | - | Komponen pendukung tidak bisa dijalankan sebagai model mandiri. |

#### Beberapa model gambar yang disarankan di pengelola model:

| Nama model | Nama file | Arsitektur | Ukuran | Penggunaan yang disarankan |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | Potret dan pemandangan fotorealistis (4-6 langkah, CFG 1.5, Euler + SGM Uniform). |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | Ilustrasi, seni digital, fantasi, dan gaya render 3D (4-6 langkah, Euler + SGM Uniform). |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | Potret dan adegan fotorealistis (30 langkah, CFG 4-6, DPM++ 2M + Karras). |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | SD 1.5 fotorealistis; video AnimateDiff juga memakai model ini sebagai dasar. |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | Pembuatan serbaguna yang cepat dan hemat memori untuk GPU kelas pemula dan menengah. |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | Model SD 1.5 ringan untuk detail manusia dan lingkungan yang realistis. |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | Anime, gambar bergaya, dan gaya 2.5D (file besar karena berformat fp32). |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | Model dasar SD 1.5 yang asli. |

---

### Model teks, pengenalan suara, dan sintesis suara

| Ruang kerja | Format yang didukung | Lokasi file | Catatan |
| :--- | :--- | :--- | :--- |
| **Chat teks (LLM)** | `.gguf` (llama.cpp) | `app/llm-models/` | Semua model bahasa terbuka berformat GGUF: Qwen 2.5, Llama 3, Mistral, Gemma, dan lainnya. Untuk kemampuan melihat gambar (vision), file `mmproj` yang cocok bisa ditambahkan. |
| **Suara ke teks (STT)** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper (tiny, base, small, large-v3-turbo); untuk bahasa Turki Duyu-small (Kaan Aydınlı, FLEURS-tr 7,87% WER) dan Seda-v0.2 (Ahmet Atasoğlu, FLEURS-tr 6,38% WER; menulis tanda baca, huruf besar, dan angka sendiri, CC BY-SA 4.0). |
| **Teks ke suara (TTS)** | Folder model / definisi `.json` | `app/tts-models/` | Bahasa Turki: Antalia-2 Mini, Ahenk Cep, EMA Lightning, Supertonic-3, OmniVoice. Kokoro hanya bahasa Inggris. XTTS, Chatterbox, CosyVoice, dan Piper tidak terintegrasi di versi ini. |
| **Musik / efek suara** | Folder Stable Audio 3 / Diffusers / AudioCraft | `app/music-models/` | Stable Audio 3 Small Music, Small SFX (maksimal 120 detik), dan Medium (GPU NVIDIA, maksimal 300 detik), stereo 44,1 kHz; perlu menyetujui lisensi di Hugging Face dan token HF (Stability AI Community License). MusicGen Small/Medium/Large (32 kHz), AudioLDM-S, AudioLDM 2, AudioLDM 2 Large (16 kHz). |
| **Video** | Folder Diffusers / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2, Wan 2.1 T2V 1.3B (480p), SVD-XT 1.1 (gambar ke video). LTX-Video tidak terintegrasi. Di cloud: MiniMax Hailuo 02 / 2.3. |

---

## <a id="yapi"></a> 📁 Struktur folder

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Peluncur Windows (klik dua kali untuk membuka)
├── linux.sh                   # Peluncur Linux (jalankan lewat terminal)
├── mac.sh                     # Peluncur macOS (jalankan lewat terminal)
├── LICENSE                    # Lisensi open source MIT
├── README.md                  # Dokumentasi lengkap berbahasa Turki
├── scripts/
│   ├── setup/                 # Skrip pemasangan otomatis untuk tiap platform
│   ├── reset/                 # Alat pemasangan bersih dan reset lingkungan
│   ├── server/                # Server web lokal Node.js dan pengelola proses
│   ├── workers/               # Proses Python / Node untuk TTS, pengenalan suara, musik, dan video
│   └── build/                 # Alat bantu opsional untuk kompilasi dari kode sumber
└── app/
    ├── frontend/              # Kode sumber antarmuka web (React + Vite)
    ├── models/                # Model gambar (.safetensors, .ckpt)
    ├── llm-models/            # Model bahasa (.gguf)
    ├── speech-models/         # Model pengenalan suara Whisper (.bin), Duyu, dan Seda
    ├── tts-models/            # Model teks ke suara (TTS)
    ├── music-models/          # Model Stable Audio 3 / MusicGen / AudioLDM
    ├── video-models/          # Model AnimateDiff / Wan 2.1 / SVD
    ├── reference-voices/      # Rekaman referensi untuk kloning suara
    └── outputs/               # Gambar yang dihasilkan dan parameternya
```

---

## <a id="baslarken"></a> 🚀 Memulai (pemasangan dan menjalankan)

> 📺 **Panduan video:** tonton [video pengenalan dan pemasangan](https://youtu.be/jqFI4pxobBY) (bahasa Turki) untuk melihat pemasangan dan pemakaian langkah demi langkah.

Pastikan browser modern (Chrome, Edge, Brave, Firefox, dll.) sudah terpasang, lalu ikuti langkah untuk sistem operasi Anda:

### <a id="windows-kurulumu"></a> 🪟 Pemasangan di Windows

1. **Jalankan:** klik dua kali `windows.bat`.
   > *Saat pertama kali dijalankan, skrip mengunduh dan menyiapkan lingkungan Node.js portabel, mesin GPU/CPU yang sesuai, dan komponen Python untuk suara / musik / video bahasa Turki. Total unduhan sekitar 7-9 GB (tanpa model) dan bisa lama, tergantung koneksi Anda.*
2. **Tambahkan model:** taruh model yang sudah diunduh ke folder yang sesuai, atau unduh dengan satu klik dari tab **Model Yöneticisi** (Pengelola model).
3. **Mulai gunakan:** `http://localhost:1420` akan terbuka otomatis di browser.

---

### <a id="linux-kurulumu"></a> 🐧 Pemasangan di Linux

#### 1. Pemasangan standar dan menjalankan lewat terminal
Untuk memasang lewat terminal di Ubuntu, Debian, Fedora, Arch, Linux Mint, dan distribusi serupa:

1. **Klon repositori:**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **Beri izin eksekusi:**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **Jalankan aplikasi:**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **Pertama kali dijalankan:** skrip memasang lingkungan Node.js portabel untuk Linux dan mesin GPU/CPU di dalam `app/`, lalu membuka browser.
   > - **Pengguna NVIDIA:** akselerasi CUDA dideteksi atau dipasang otomatis.
   > - **GPU AMD Radeon:** jalankan `./linux.sh --max-perf` untuk menambahkan dukungan ROCm.
   > - **Intel Core Ultra NPU:** gunakan `./linux.sh --setup-openvino` untuk dukungan OpenVINO NPU.

4. **Muat model:** unduh dengan satu klik dari tab **Model Yöneticisi** (Pengelola model), atau pindahkan model Anda ke `app/models/` atau `app/llm-models/`.

#### 2. Pemasangan di USB / disk eksternal (pemakaian portabel)
Proyek ini **100% mandiri (self-contained)** dan tidak memasang paket global apa pun di sistem operasi. Semua mesin, pengaturan, dan model tersimpan di folder proyek sendiri (`app/`), sehingga studio bisa langsung dipakai dari USB atau SSD eksternal.

* **⚠️ Format sistem file USB (penting):**
  * **Jangan pakai FAT32:** FAT32 tidak mendukung satu file yang **lebih besar dari 4 GB**. Model AI umumnya berukuran 4-8 GB atau lebih, sehingga unduhan akan berhenti di tengah jalan.
  * **Format yang disarankan:** **exFAT** atau **NTFS** untuk dipakai bersama di Windows dan Linux, **ext4** jika hanya di Linux (disarankan USB 3.0+ atau SSD eksternal).

* **Menjalankan dari USB, langkah demi langkah:**
  1. Colokkan USB dan masuk ke foldernya lewat terminal:
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. Klon proyek langsung ke USB:
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. Jalankan:
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **Jika muncul galat izin:** beberapa distribusi Linux memasang disk USB eksternal dengan opsi `noexec` demi keamanan. Jika `./linux.sh` ditolak, jalankan dengan `bash linux.sh`.

---

### <a id="macos-kurulumu"></a> 🍏 Pemasangan di macOS

1. **Beri izin eksekusi:** buka terminal dan jalankan di folder proyek:
   ```bash
   chmod +x mac.sh
   ```
2. **Jalankan:**
   ```bash
   ./mac.sh
   ```
   > Mesin macOS siap pakai dioptimalkan untuk **Apple Silicon (M1, M2, M3, M4, atau lebih baru)** dan memakai akselerasi GPU **Metal**.
3. **Mulai gunakan:** buka `http://localhost:1420` di browser.

---

## <a id="donanim"></a> 🖥️ Kompatibilitas perangkat keras dan akselerasi

### Dukungan perangkat keras Windows

| Kartu grafis / perangkat keras | Teknologi | Akselerasi | Catatan |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 Perangkat keras native | Performa tertinggi dengan optimasi CUDA 12 (`sd-cuda.exe`). |
| **AMD Radeon** | Vulkan | 🟢 Perangkat keras native | Performa tinggi dengan akselerasi API Vulkan (`sd-vulkan.exe`). |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 Perangkat keras native | GPU Intel memakai akselerasi Vulkan. |
| **Grafis terintegrasi / hanya CPU** | CPU | 🟡 Mode CPU | Berjalan di inti CPU tanpa akselerasi perangkat keras (lebih lambat). |

### Dukungan perangkat keras Linux

| Kartu grafis / perangkat keras | Mesin utama | Mesin cadangan | Catatan |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | Kartu NVIDIA dideteksi otomatis. Memasang biner CUDA siap pakai atau mengompilasinya dari kode sumber. |
| **AMD Radeon** | ROCm | Vulkan | Memberi performa AMD tertinggi jika driver ROCm terpasang. |
| **Intel Arc / terintegrasi** | Vulkan | CPU | Dukungan berbagai produsen lewat API Vulkan. |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | Butuh driver Intel NPU untuk Linux, kernel 6.6+, dan `./linux.sh --setup-openvino`. |
| **Hanya CPU** | CPU | - | Berjalan di prosesor pada semua sistem. |

### Dukungan perangkat keras macOS

| Arsitektur perangkat keras | Akselerasi utama | Catatan |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | Efisiensi memori dan GPU yang sangat baik dengan mesin ARM64 resmi. |

---

## <a id="sss"></a> ❓ Pemecahan masalah dan tanya jawab

* **Mereset dan memperbaiki lingkungan:**  
  Jika ada komponen yang terunduh tidak lengkap atau Anda ingin membersihkan lingkungan, jalankan `scripts/reset/reset.ps1` (Windows) atau `scripts/reset/reset.sh` (Linux/macOS). Ini **tidak** menghapus model atau gambar Anda; hanya mesin dan cache yang diperbarui.

* **Galat Linux `GLIBC_2.38 not found`:**  
  Mesin Linux siap pakai membutuhkan pustaka modern `glibc 2.38+` (Ubuntu 24.04, Fedora 40+, Mint 22, dll.). Jika distribusi Anda lebih lama, perbarui sistem operasi atau kompilasi mesin dari kode sumber.

* **Konflik port (port sedang dipakai):**  
  Antarmuka web secara bawaan memakai port `1420`. Jika sudah terpakai, sistem otomatis mencari port kosong berikutnya.

* **Memilih di antara dua GPU / grafis terintegrasi:**  
  Mesin Vulkan memakai `vulkaninfo` untuk memilih kartu grafis khusus (discrete) secara otomatis di Windows dan Linux (mis. grafis terintegrasi AMD Ryzen + kartu NVIDIA). Untuk memaksanya secara manual: `SD_VULKAN_DEVICE=vulkan1 ./linux.sh` (di Windows `set SD_VULKAN_DEVICE=vulkan1`).

* **Galat "Paket Python tidak ditemukan" pada TTS Turki / musik / video:**  
  Fitur ini memakai lingkungan Python khusus yang dipasang ke `app/tools/python-env` saat pemasangan pertama. Jika pemasangan terputus atau gagal, tutup aplikasi dan jalankan lagi `scripts\setup\setup-python.ps1` lewat klik kanan > "Run with PowerShell". Saat pembaruan menambahkan paket baru, `windows.bat` melengkapi yang kurang pada pembukaan berikutnya. Di Linux / macOS aplikasi memindai lingkungan conda / Python sistem dan memilih yang bisa mengimpor paket yang dibutuhkan; untuk memasangnya sendiri, setelah PyTorch jalankan `pip install -r scripts/setup/requirements-ai.txt` lalu `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt`. Untuk memakai lingkungan tertentu, tulis misalnya `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}` di `app/config/python-paths.json`.

* **Unduhan Stable Audio 3 menampilkan galat "gated" / 401:**  
  Model Stable Audio 3 mewajibkan persetujuan lisensi di Hugging Face. Masuk di halaman model (mis. `huggingface.co/stabilityai/stable-audio-3-small-music`), setujui lisensinya, simpan token berizin "Read" di Model Merkezi (Pusat model) > **HF Token Ekle** (Tambahkan token HF), lalu mulai ulang unduhan. Small Music, Small SFX, dan Medium masing-masing butuh persetujuan sendiri.

* **Akses dari perangkat lain (lewat jaringan):**  
  Demi keamanan, server hanya mendengarkan di `127.0.0.1` dan menolak header `Host` asing serta permintaan browser dari situs lain. Untuk akses dari jaringan lokal, jalankan dengan variabel lingkungan `LISTEN_HOST=0.0.0.0` dan `ALLOWED_HOSTS=192.168.1.20` (IP komputer Anda).

* **Galat "llama" saat memuat model / galat Windows `0xC0000135` (DLL tidak ada):**  
  Penyebab paling umum adalah runtime **Microsoft Visual C++ 2015-2022 x64** yang belum ada atau sudah usang. `windows.bat` memeriksanya setiap kali dibuka dan, bila perlu, mengunduhnya dari Microsoft lalu memasangnya (pilih "Yes" jika Windows meminta izin administrator). Jika izin ditolak atau pemasangan gagal, pasang paketnya sendiri dari [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe), tutup jendela PowerShell / command prompt, lalu jalankan lagi `windows.bat`. Jika masalah berlanjut, perbarui driver grafis (NVIDIA Game Ready / AMD Adrenalin / Intel); runtime Vulkan/CUDA mungkin belum ada.

---

## <a id="derleme"></a> 🛠️ Kompilasi dari kode sumber (lanjutan)

Jika Anda memakai distribusi Linux lama atau perangkat keras khusus, Anda bisa mengompilasi mesin dari nol di sistem sendiri:

### Kebutuhan
* `git`, `cmake`, `make` (atau `ninja`), dan kompiler C++17 modern (`g++` / `clang++`).
* **Untuk CUDA:** NVIDIA CUDA Toolkit (`nvcc`).
* **Untuk Vulkan:** Vulkan SDK dan paket `glslc`.

### Langkah kompilasi:
```bash
# 1. Klon repositori sumber
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. Konfigurasikan sesuai perangkat keras (pilih salah satu):
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. Mulai kompilasi
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. Salin biner hasilnya ke folder proyek yang sesuai
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 Lisensi

Proyek ini dirilis di bawah **[Lisensi MIT](LICENSE)**. Proyek `stable-diffusion.cpp` dan `llama.cpp` yang dipakai memiliki lisensi open source sendiri (MIT). Model AI yang Anda unduh tunduk pada ketentuan penggunaannya masing-masing.

---

## <a id="iletisim"></a> 📢 Kontak dan komunitas

* 🎬 **Video pengenalan dan pemasangan:** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **Kanal YouTube kami:** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **Email:** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

Jika Anda suka proyek ini, dukung kami dengan **⭐ bintang** di GitHub dan berlangganan kanal YouTube kami!
