[Türkçe](README.md) · [English](README.en.md) · [Deutsch](README.de.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português (Brasil)](README.pt-BR.md) · [Bahasa Indonesia](README.id.md) · **हिन्दी** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

# Sansürsüz Lokal AI Stüdyosu - DD:YZ

<p align="center">
  <img src="logo.png" alt="Sansürsüz Lokal AI Stüdyosu - DD:YZ logo" width="180" />
</p>

<p align="center">
  <strong>Windows, Linux और macOS के लिए पोर्टेबल, लोकल AI स्टूडियो: Stable Diffusion (इमेज बनाना), LLM (AI चैट), Whisper / Duyu / Seda (आवाज़ से टेक्स्ट), तुर्की TTS (Antalia, Ahenk, EMA, Supertonic, OmniVoice), संगीत और साउंड इफ़ेक्ट (Stable Audio 3, MusicGen, AudioLDM) और वीडियो (AnimateDiff, Wan 2.1, SVD)। NVIDIA/AMD/Intel GPU और Apple Silicon एक्सेलरेशन के साथ चलता है।</strong>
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
  <a href="https://youtu.be/jqFI4pxobBY">📺 ऐप का परिचय और इंस्टॉलेशन चरण-दर-चरण दिखाने वाला वीडियो देखें (DD:YZ चैनल, तुर्की में)</a>
</p>

> ℹ️ ऐप का इंटरफ़ेस तुर्की भाषा में है। नीचे मेनू के नाम तुर्की में दिए गए हैं और उनका अर्थ कोष्ठक में है।

---

## 📑 विषय-सूची

* [Sansürsüz Lokal AI Stüdyosu क्या है?](#nedir)
* [मुख्य विशेषताएँ](#ozellikler)
* [वर्कस्पेस और इंजन की संरचना](#mimari)
* [समर्थित मॉडल](#modeller)
* [फ़ोल्डर की संरचना](#yapi)
* [शुरुआत (इंस्टॉल करना और चलाना)](#baslarken)
  * [Windows पर इंस्टॉलेशन](#windows-kurulumu)
  * [Linux पर इंस्टॉलेशन](#linux-kurulumu)
  * [macOS पर इंस्टॉलेशन](#macos-kurulumu)
* [हार्डवेयर अनुकूलता और एक्सेलरेशन](#donanim)
* [समस्या समाधान और आम सवाल](#sss)
* [सोर्स से बिल्ड करना (एडवांस्ड)](#derleme)
* [लाइसेंस](#lisans)
* [संपर्क और कम्युनिटी](#iletisim)

---

## <a id="nedir"></a> 💡 Sansürsüz Lokal AI Stüdyosu क्या है?

**Sansürsüz Lokal AI Stüdyosu - DD:YZ** (तुर्की में अर्थ: "बिना सेंसर वाला लोकल AI स्टूडियो") Windows, Linux और macOS के लिए पूरी तरह ऑफ़लाइन, पोर्टेबल और आत्मनिर्भर (*self-contained*) ऑल-इन-वन लोकल AI केंद्र है। क्लाउड सेवाओं के उलट, यह पूरी तरह आपके अपने हार्डवेयर पर चलता है: न सेंसर, न कंटेंट फ़िल्टर, न ट्रैकिंग, न सब्सक्रिप्शन शुल्क, न अनिवार्य लॉगिन।

यह इन लोकल AI सुविधाओं को एक ही आसान इंटरफ़ेस में लाता है:

1. 🎨 **इमेज बनाना (Stable Diffusion):** SD 1.5 और SDXL के `.safetensors` / `.ckpt` मॉडल से टेक्स्ट से इमेज और इमेज से इमेज (img2img)।
2. 💬 **टेक्स्ट चैट (LLM):** `llama.cpp` पर आधारित, GGUF फ़ॉर्मैट के ओपन लैंग्वेज मॉडल के साथ निजी चैट (वेब सर्च और क्लाउड मॉडल वैकल्पिक)।
3. 🎙️ **आवाज़ से टेक्स्ट (Whisper / Duyu / Seda):** `whisper.cpp`, तुर्की के लिए अनुकूलित Duyu-small और ख़ुद विराम चिह्न लगाने वाले Seda-v0.2 से ऑडियो/वीडियो फ़ाइलों और माइक्रोफ़ोन रिकॉर्डिंग को टेक्स्ट में बदलें; Harfiyen से तुर्की विराम चिह्न, SRT/VTT सबटाइटल और कराओके सबटाइटल वाला वीडियो एक्सपोर्ट।
4. 🔊 **टेक्स्ट से आवाज़ (तुर्की TTS):** Antalia-2 Mini (पुरुष), Ahenk Cep (महिला, 7 शैलियाँ), EMA Lightning, Supertonic-3 (10 आवाज़ें) और OmniVoice (zero-shot वॉइस क्लोनिंग)। Kokoro में केवल अंग्रेज़ी आवाज़ें हैं।
5. 🎵 **संगीत और साउंड इफ़ेक्ट:** Stable Audio 3 (Small Music / Medium, 44.1 kHz स्टीरियो) और MusicGen (Small / Medium / Large) से संगीत; Stable Audio 3 Small SFX और AudioLDM / AudioLDM 2 से साउंड इफ़ेक्ट।
6. 🎬 **वीडियो:** AnimateDiff और Wan 2.1 T2V 1.3B से टेक्स्ट से वीडियो, Stable Video Diffusion XT 1.1 से इमेज से वीडियो।

---

## <a id="ozellikler"></a> ✨ मुख्य विशेषताएँ

* 🔒 **लोकल और निजी:** लोकल मॉडल की सारी प्रोसेसिंग (inference) आपके अपने हार्डवेयर पर होती है। क्लाउड मॉडल (OpenRouter, OpenAI, Gemini, Anthropic, ElevenLabs, MiniMax) तभी इस्तेमाल होते हैं जब आप API key डालकर उन्हें चुनते हैं; तब सामग्री उस सेवा को भेजी जाती है और शुल्क लग सकता है।
* 📦 **पोर्टेबल इंस्टॉलेशन (Windows):** Node.js, इमेज / टेक्स्ट / आवाज़ पहचान के इंजन और तुर्की TTS, Duyu / Seda, संगीत व वीडियो के लिए ज़रूरी अलग Python एनवायरनमेंट (Python 3.12 + PyTorch + पैकेज) पहली बार चलाने पर प्रोजेक्ट फ़ोल्डर (`app/tools/`) में इंस्टॉल होते हैं; पूरे सिस्टम में कुछ भी इंस्टॉल नहीं होता। NVIDIA कार्ड पर ड्राइवर के अनुसार CUDA वाला PyTorch और बाकी सिस्टम पर CPU वर्शन चुना जाता है।
* ⚡ **अपने-आप हार्डवेयर एक्सेलरेशन:** आपके सिस्टम को पहचानकर NVIDIA (CUDA), AMD (ROCm / Vulkan), Intel (Vulkan / OpenVINO NPU) या Apple Silicon (Metal) एक्सेलरेशन चालू करता है।
* 📥 **बिल्ट-इन मॉडल मैनेजर:** Hugging Face के ओपन मॉडल सीधे ऐप के अंदर एक क्लिक में डाउनलोड और मैनेज करें।
* 📊 **लाइव परफ़ॉर्मेंस मॉनिटर:** वेब इंटरफ़ेस में CPU, RAM, GPU और VRAM का इस्तेमाल लाइव देखें।
* 🖼️ **लोकल आउटपुट गैलरी:** बनी हुई सभी इमेज, प्रॉम्प्ट पैरामीटर और JSON मेटाडेटा को एक व्यवस्थित गैलरी में रखता है।

---

## <a id="mimari"></a> 🏗️ वर्कस्पेस और इंजन की संरचना

RAM या ग्राफ़िक्स मेमोरी (VRAM) बेकार ख़र्च न हो, इसलिए टेक्स्ट और इमेज इंजन डिफ़ॉल्ट रूप से एक साथ नहीं चलते। इंटरफ़ेस में एक क्लिक से वर्कस्पेस बदल सकते हैं:

* **इमेज बनाने का वर्कस्पेस:** अनुकूलित `stable-diffusion.cpp` इंजन इस्तेमाल करता है। इमेज मॉडल `app/models/` में रहते हैं।
* **टेक्स्ट चैट वर्कस्पेस:** पोर्टेबल `llama.cpp` सर्वर इंजन इस्तेमाल करता है। लैंग्वेज मॉडल (`.gguf`) `app/llm-models/` में रहते हैं।
* **आवाज़ पहचान (Whisper / Duyu / Seda):** Whisper मॉडल `whisper.cpp` से, Duyu और Seda Python प्रोसेस (`scripts/workers/speech-*.py`) से चलते हैं, और `app/speech-models/` में रहते हैं।
* **टेक्स्ट से आवाज़ (TTS):** तुर्की इंजन Python प्रोसेस (`scripts/workers/tts-*.py`) से और Kokoro `kokoro-js` से चलता है (`app/tts-models/`)।
* **संगीत / साउंड इफ़ेक्ट और वीडियो:** PyTorch + diffusers / transformers प्रोसेस (`scripts/workers/music-worker.py`, `stable-audio-worker.py`, `video-generator-worker.py`); मॉडल `app/music-models/` और `app/video-models/` में हैं।

---

## <a id="modeller"></a> 🧠 समर्थित मॉडल

ऐप उन सिंगल-फ़ाइल लोकल मॉडल के लिए अनुकूलित है जिन्हें बिल्ट-इन इंजन सीधे लोड कर सकते हैं।

### इमेज बनाने वाले मॉडल

| मॉडल का प्रकार | समर्थन | फ़ाइल की जगह | टिप्पणी |
| :--- | :--- | :--- | :--- |
| **Stable Diffusion 1.5 Checkpoint** | ✅ पूरा समर्थन | `app/models/` | सबसे ज़्यादा गति और अनुकूलता। `.safetensors` या `.ckpt` फ़ाइलें इस्तेमाल होती हैं। |
| **SDXL Checkpoint** | ✅ पूरा समर्थन | `app/models/` | ऊँचा रिज़ॉल्यूशन और गुणवत्ता। SD 1.5 से ज़्यादा VRAM चाहिए। |
| **सिंगल-फ़ाइल SD/SDXL GGUF** | ⚠️ सीमित | `app/models/` | केवल एक ही स्वतंत्र फ़ाइल में पैक किए गए GGUF checkpoint समर्थित हैं। |
| **OpenVINO इमेज मॉडल** | ⚡ Intel NPU | `app/openvino-models/` | Intel Core Ultra NPU सेटअप के बाद Model Yöneticisi (मॉडल मैनेजर) से डाउनलोड किए जा सकते हैं। |
| **CoreML इमेज मॉडल** | 🍎 Apple Silicon | `app/models/` | macOS पर Apple Silicon और CoreML ऑप्टिमाइज़ेशन के साथ चलता है। |
| **कई फ़ाइलों वाले Flux, Hunyuan, Wan, Z-Image** | ❌ समर्थित नहीं | - | अलग-अलग diffusion, VAE और text-encoder फ़ाइलें माँगने वाले जटिल workflow एक क्लिक में लोड नहीं हो सकते। |
| **LoRA / ControlNet / अकेला VAE** | ❌ समर्थित नहीं | - | सहायक हिस्से स्वतंत्र मॉडल के रूप में शुरू नहीं किए जा सकते। |

#### मॉडल मैनेजर में सुझाए गए कुछ इमेज मॉडल:

| मॉडल का नाम | फ़ाइल का नाम | आर्किटेक्चर | आकार | सुझाया गया इस्तेमाल |
| :--- | :--- | :--- | :--- | :--- |
| **Juggernaut XL v9 Lightning** | `Juggernaut_RunDiffusionPhoto2_Lightning_4Steps.safetensors` | SDXL | 7.1 GB | फ़ोटो जैसे पोर्ट्रेट और प्राकृतिक दृश्य (4-6 स्टेप, CFG 1.5, Euler + SGM Uniform)। |
| **DreamShaper XL Lightning** | `DreamShaperXL_Lightning.safetensors` | SDXL | 6.9 GB | इलस्ट्रेशन, डिजिटल आर्ट, फ़ैंटेसी और 3D रेंडर शैली (4-6 स्टेप, Euler + SGM Uniform)। |
| **RealVisXL V5.0 (fp16)** | `RealVisXL_V5.0_fp16.safetensors` | SDXL | 6.9 GB | फ़ोटो जैसे पोर्ट्रेट और दृश्य (30 स्टेप, CFG 4-6, DPM++ 2M + Karras)। |
| **Realistic Vision V5.1** | `Realistic_Vision_V5.1_fp16-no-ema.safetensors` | SD 1.5 | 2.1 GB | फ़ोटो जैसा SD 1.5; AnimateDiff वीडियो भी इसी मॉडल पर आधारित हैं। |
| **DreamShaper 8** | `DreamShaper_8_pruned.safetensors` | SD 1.5 | 2.1 GB | शुरुआती और मध्यम स्तर के GPU के लिए तेज़ और कम मेमोरी वाला सामान्य मॉडल। |
| **CyberRealistic V8** | `CyberRealistic_V8_FP16.safetensors` | SD 1.5 | 2.1 GB | असली जैसे इंसानों और माहौल के लिए हल्का SD 1.5 मॉडल। |
| **Rev Animated v1.2.2** | `rev-animated-v1-2-2.safetensors` | SD 1.5 | 5.5 GB | एनीमे, स्टाइल वाली ड्रॉइंग और 2.5D शैली (fp32 होने से फ़ाइल बड़ी है)। |
| **Stable Diffusion 1.5** | `v1-5-pruned-emaonly.safetensors` | SD 1.5 | 4.3 GB | मूल SD 1.5 बेस मॉडल। |

---

### टेक्स्ट, आवाज़ पहचान और आवाज़ बनाने के मॉडल

| वर्कस्पेस | समर्थित फ़ॉर्मैट | फ़ाइल की जगह | टिप्पणी |
| :--- | :--- | :--- | :--- |
| **टेक्स्ट चैट (LLM)** | `.gguf` (llama.cpp) | `app/llm-models/` | GGUF फ़ॉर्मैट के सभी ओपन लैंग्वेज मॉडल: Qwen 2.5, Llama 3, Mistral, Gemma आदि। इमेज समझने (Vision) के लिए मेल खाती `mmproj` फ़ाइल भी जोड़ी जा सकती है। |
| **आवाज़ से टेक्स्ट (STT)** | whisper.cpp `.bin`, Duyu ONNX, Seda (sherpa-onnx) | `app/speech-models/` | Whisper (tiny, base, small, large-v3-turbo); तुर्की के लिए Duyu-small (Kaan Aydınlı, FLEURS-tr 7.87% WER) और Seda-v0.2 (Ahmet Atasoğlu, FLEURS-tr 6.38% WER; विराम चिह्न, बड़े अक्षर और अंक ख़ुद लिखता है, CC BY-SA 4.0)। |
| **टेक्स्ट से आवाज़ (TTS)** | मॉडल फ़ोल्डर / `.json` परिभाषाएँ | `app/tts-models/` | तुर्की: Antalia-2 Mini, Ahenk Cep, EMA Lightning, Supertonic-3, OmniVoice। Kokoro केवल अंग्रेज़ी। XTTS, Chatterbox, CosyVoice और Piper इस वर्शन में शामिल नहीं हैं। |
| **संगीत / साउंड इफ़ेक्ट** | Stable Audio 3 / Diffusers / AudioCraft फ़ोल्डर | `app/music-models/` | Stable Audio 3 Small Music, Small SFX (अधिकतम 120 सेकंड) और Medium (NVIDIA GPU, अधिकतम 300 सेकंड), 44.1 kHz स्टीरियो; Hugging Face पर लाइसेंस की मंज़ूरी और HF token ज़रूरी (Stability AI Community License)। MusicGen Small/Medium/Large (32 kHz), AudioLDM-S, AudioLDM 2, AudioLDM 2 Large (16 kHz)। |
| **Video** | Diffusers फ़ोल्डर / `.ckpt` | `app/video-models/` | AnimateDiff v1.5 v2, Wan 2.1 T2V 1.3B (480p), SVD-XT 1.1 (इमेज से वीडियो)। LTX-Video शामिल नहीं है। क्लाउड पर: MiniMax Hailuo 02 / 2.3। |

---

## <a id="yapi"></a> 📁 फ़ोल्डर की संरचना

```text
SansursuzLokalAIStudyosu-V2/
├── windows.bat                # Windows लॉन्चर (डबल-क्लिक करके खोलें)
├── linux.sh                   # Linux लॉन्चर (टर्मिनल से चलाएँ)
├── mac.sh                     # macOS लॉन्चर (टर्मिनल से चलाएँ)
├── LICENSE                    # MIT ओपन सोर्स लाइसेंस
├── README.md                  # तुर्की में विस्तृत दस्तावेज़
├── scripts/
│   ├── setup/                 # हर प्लेटफ़ॉर्म के लिए ऑटोमैटिक इंस्टॉल स्क्रिप्ट
│   ├── reset/                 # नए सिरे से इंस्टॉल और रीसेट करने के टूल
│   ├── server/                # Node.js लोकल वेब सर्वर और प्रोसेस मैनेजर
│   ├── workers/               # TTS, आवाज़ पहचान, संगीत और वीडियो के Python / Node प्रोसेस
│   └── build/                 # सोर्स से बिल्ड करने के वैकल्पिक टूल
└── app/
    ├── frontend/              # वेब इंटरफ़ेस का सोर्स कोड (React + Vite)
    ├── models/                # इमेज मॉडल (.safetensors, .ckpt)
    ├── llm-models/            # लैंग्वेज मॉडल (.gguf)
    ├── speech-models/         # Whisper (.bin), Duyu और Seda आवाज़ पहचान मॉडल
    ├── tts-models/            # टेक्स्ट से आवाज़ (TTS) मॉडल
    ├── music-models/          # Stable Audio 3 / MusicGen / AudioLDM मॉडल
    ├── video-models/          # AnimateDiff / Wan 2.1 / SVD मॉडल
    ├── reference-voices/      # वॉइस क्लोनिंग की रेफ़रेंस रिकॉर्डिंग
    └── outputs/               # बनी हुई इमेज और उनके पैरामीटर
```

---

## <a id="baslarken"></a> 🚀 शुरुआत (इंस्टॉल करना और चलाना)

> 📺 **वीडियो गाइड:** इंस्टॉलेशन और इस्तेमाल चरण-दर-चरण देखने के लिए [परिचय और इंस्टॉलेशन वीडियो](https://youtu.be/jqFI4pxobBY) (तुर्की में) देखें।

पक्का करें कि कंप्यूटर पर आधुनिक ब्राउज़र (Chrome, Edge, Brave, Firefox आदि) इंस्टॉल है, फिर अपने ऑपरेटिंग सिस्टम के चरण अपनाएँ:

### <a id="windows-kurulumu"></a> 🪟 Windows पर इंस्टॉलेशन

1. **शुरू करें:** `windows.bat` पर डबल-क्लिक करें।
   > *पहली बार चलाने पर स्क्रिप्ट पोर्टेबल Node.js एनवायरनमेंट, आपके सिस्टम के अनुसार GPU/CPU इंजन और तुर्की आवाज़ / संगीत / वीडियो के Python हिस्से अपने-आप डाउनलोड करके सेट करती है। कुल डाउनलोड लगभग 7-9 GB है (मॉडल छोड़कर) और कनेक्शन की गति के अनुसार ज़्यादा समय लग सकता है।*
2. **मॉडल जोड़ें:** डाउनलोड किए गए मॉडल सही फ़ोल्डर में रखें या इंटरफ़ेस के **Model Yöneticisi** (मॉडल मैनेजर) टैब से एक क्लिक में डाउनलोड करें।
3. **इस्तेमाल शुरू करें:** ब्राउज़र में `http://localhost:1420` अपने-आप खुल जाएगा।

---

### <a id="linux-kurulumu"></a> 🐧 Linux पर इंस्टॉलेशन

#### 1. टर्मिनल से सामान्य इंस्टॉलेशन और शुरुआत
Ubuntu, Debian, Fedora, Arch, Linux Mint जैसे डिस्ट्रीब्यूशन पर टर्मिनल से इंस्टॉल करने के लिए:

1. **रिपॉज़िटरी क्लोन करें:**
   ```bash
   git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
   cd SansursuzLokalAIStudyosu-V2
   ```

2. **चलाने की अनुमति दें:**
   ```bash
   chmod +x linux.sh scripts/setup/*.sh
   ```

3. **ऐप शुरू करें:**
   ```bash
   ./linux.sh
   ```
   > [!NOTE]
   > **पहली बार चलाना:** स्क्रिप्ट Linux का पोर्टेबल Node.js एनवायरनमेंट और GPU/CPU इंजन `app/` फ़ोल्डर में अपने-आप इंस्टॉल करके ब्राउज़र खोलती है।
   > - **NVIDIA उपयोगकर्ता:** CUDA एक्सेलरेशन अपने-आप पहचाना या इंस्टॉल किया जाता है।
   > - **AMD Radeon GPU:** ROCm समर्थन जोड़ने के लिए `./linux.sh --max-perf` चलाएँ।
   > - **Intel Core Ultra NPU:** OpenVINO NPU समर्थन के लिए `./linux.sh --setup-openvino` इस्तेमाल करें।

4. **मॉडल लोड करें:** **Model Yöneticisi** (मॉडल मैनेजर) टैब से एक क्लिक में मॉडल डाउनलोड करें या अपने मॉडल `app/models/` या `app/llm-models/` में ले जाएँ।

#### 2. USB / एक्सटर्नल ड्राइव पर इंस्टॉलेशन (पोर्टेबल इस्तेमाल)
यह प्रोजेक्ट **100% आत्मनिर्भर (self-contained)** है और ऑपरेटिंग सिस्टम में कोई ग्लोबल पैकेज इंस्टॉल नहीं करता। सभी इंजन, सेटिंग्स और मॉडल प्रोजेक्ट के अपने फ़ोल्डर (`app/`) में रहते हैं, इसलिए स्टूडियो को सीधे USB या एक्सटर्नल SSD से चलाया जा सकता है।

* **⚠️ USB फ़ाइल सिस्टम फ़ॉर्मैट (ज़रूरी):**
  * **FAT32 इस्तेमाल न करें:** FAT32 एक ही फ़ाइल में **4 GB से बड़ी** फ़ाइलें नहीं रख सकता। AI मॉडल आमतौर पर 4-8 GB या उससे बड़े होते हैं, इसलिए डाउनलोड बीच में रुक जाएगा।
  * **सुझाए गए फ़ॉर्मैट:** Windows और Linux दोनों पर इस्तेमाल के लिए **exFAT** या **NTFS**, केवल Linux के लिए **ext4** (USB 3.0+ या एक्सटर्नल SSD बेहतर है)।

* **USB से चलाने के चरण:**
  1. USB लगाएँ और टर्मिनल में उसके फ़ोल्डर पर जाएँ:
     ```bash
     cd /media/$USER/USB_DISKINIZIN_ADI/
     ```
  2. प्रोजेक्ट को सीधे USB में क्लोन करें:
     ```bash
     git clone https://github.com/DDYapayZeka/SansursuzLokalAIStudyosu-V2.git
     cd SansursuzLokalAIStudyosu-V2
     ```
  3. शुरू करें:
     ```bash
     bash linux.sh
     ```
     > [!TIP]
     > **अनुमति की त्रुटि आए तो:** कुछ Linux डिस्ट्रीब्यूशन सुरक्षा के लिए एक्सटर्नल USB ड्राइव को `noexec` विकल्प के साथ जोड़ते हैं। अगर `./linux.sh` की अनुमति न मिले, तो सीधे `bash linux.sh` से शुरू करें।

---

### <a id="macos-kurulumu"></a> 🍏 macOS पर इंस्टॉलेशन

1. **चलाने की अनुमति दें:** टर्मिनल खोलें और प्रोजेक्ट फ़ोल्डर में चलाएँ:
   ```bash
   chmod +x mac.sh
   ```
2. **शुरू करें:**
   ```bash
   ./mac.sh
   ```
   > पहले से बना macOS इंजन **Apple Silicon (M1, M2, M3, M4 या नए)** प्रोसेसर के लिए अनुकूलित है और **Metal** GPU एक्सेलरेशन इस्तेमाल करता है।
3. **इस्तेमाल शुरू करें:** ब्राउज़र में `http://localhost:1420` खोलें।

---

## <a id="donanim"></a> 🖥️ हार्डवेयर अनुकूलता और एक्सेलरेशन

### Windows हार्डवेयर समर्थन

| ग्राफ़िक्स कार्ड / हार्डवेयर | तकनीक | एक्सेलरेशन | टिप्पणी |
| :--- | :--- | :--- | :--- |
| **NVIDIA RTX / GTX** | CUDA | 🟢 नेटिव हार्डवेयर | CUDA 12 ऑप्टिमाइज़ेशन के साथ सबसे ऊँचा परफ़ॉर्मेंस (`sd-cuda.exe`)। |
| **AMD Radeon** | Vulkan | 🟢 नेटिव हार्डवेयर | Vulkan API एक्सेलरेशन के साथ ऊँचा परफ़ॉर्मेंस (`sd-vulkan.exe`)। |
| **Intel Arc / Iris Xe** | Vulkan | 🟢 नेटिव हार्डवेयर | Intel GPU के लिए Vulkan एक्सेलरेशन इस्तेमाल होता है। |
| **इंटीग्रेटेड ग्राफ़िक्स / केवल CPU** | CPU | 🟡 CPU मोड | हार्डवेयर एक्सेलरेशन के बिना CPU कोर पर चलता है (धीमा)। |

### Linux हार्डवेयर समर्थन

| ग्राफ़िक्स कार्ड / हार्डवेयर | मुख्य इंजन | बैकअप इंजन | टिप्पणी |
| :--- | :--- | :--- | :--- |
| **NVIDIA** | CUDA / Vulkan | Vulkan / CPU | NVIDIA कार्ड अपने-आप पहचाने जाते हैं। तैयार CUDA बाइनरी इंस्टॉल करता है या सोर्स से बिल्ड करता है। |
| **AMD Radeon** | ROCm | Vulkan | ROCm ड्राइवर इंस्टॉल हों तो AMD पर सबसे ऊँचा परफ़ॉर्मेंस देता है। |
| **Intel Arc / इंटीग्रेटेड** | Vulkan | CPU | Vulkan API के ज़रिए कई निर्माताओं का समर्थन। |
| **Intel Core Ultra NPU** | OpenVINO NPU | CPU | Intel Linux NPU ड्राइवर, kernel 6.6+ और `./linux.sh --setup-openvino` ज़रूरी। |
| **केवल CPU** | CPU | - | हर सिस्टम पर प्रोसेसर से चलता है। |

### macOS हार्डवेयर समर्थन

| हार्डवेयर आर्किटेक्चर | मुख्य एक्सेलरेशन | टिप्पणी |
| :--- | :--- | :--- |
| **Apple Silicon (M1 - M4)** | Metal GPU / Neural Engine | आधिकारिक ARM64 इंजन के साथ मेमोरी और GPU का बेहतरीन इस्तेमाल। |

---

## <a id="sss"></a> ❓ समस्या समाधान और आम सवाल

* **एनवायरनमेंट रीसेट और ठीक करना:**  
  अगर कोई हिस्सा अधूरा डाउनलोड हुआ हो या आप एनवायरनमेंट साफ़ करना चाहें, तो `scripts/reset/reset.ps1` (Windows) या `scripts/reset/reset.sh` (Linux/macOS) चलाएँ। इससे आपके मॉडल या बनी हुई इमेज **नहीं** मिटतीं, केवल इंजन और कैश नए होते हैं।

* **Linux `GLIBC_2.38 not found` त्रुटि:**  
  पहले से बने Linux इंजन को आधुनिक `glibc 2.38+` लाइब्रेरी (Ubuntu 24.04, Fedora 40+, Mint 22 आदि) चाहिए। पुराने डिस्ट्रीब्यूशन पर ऑपरेटिंग सिस्टम अपडेट करें या इंजन सोर्स से बिल्ड करें।

* **पोर्ट टकराव (पोर्ट व्यस्त होने की चेतावनी):**  
  वेब इंटरफ़ेस डिफ़ॉल्ट रूप से पोर्ट `1420` पर चलता है। अगर वह व्यस्त हो, तो सिस्टम अपने-आप अगला ख़ाली पोर्ट ढूँढ लेता है।

* **दो GPU / इंटीग्रेटेड ग्राफ़िक्स में से चुनना:**  
  Vulkan इंजन Windows और Linux पर `vulkaninfo` से अलग (discrete) ग्राफ़िक्स कार्ड अपने-आप चुनता है (जैसे AMD Ryzen इंटीग्रेटेड ग्राफ़िक्स + NVIDIA कार्ड)। ख़ुद तय करने के लिए: `SD_VULKAN_DEVICE=vulkan1 ./linux.sh` (Windows पर `set SD_VULKAN_DEVICE=vulkan1`)।

* **तुर्की TTS / संगीत / वीडियो में "Python पैकेज नहीं मिले" त्रुटि:**  
  ये सुविधाएँ पहले इंस्टॉलेशन में `app/tools/python-env` में बनाए गए अलग Python एनवायरनमेंट का इस्तेमाल करती हैं। अगर इंस्टॉलेशन बीच में रुका या विफल हुआ हो, तो ऐप बंद करके `scripts\setup\setup-python.ps1` पर राइट-क्लिक > "Run with PowerShell" से दोबारा चलाएँ। किसी अपडेट में नए पैकेज आएँ, तो `windows.bat` अगली शुरुआत पर बाकी पैकेज ख़ुद इंस्टॉल कर देता है। Linux / macOS पर ऐप conda / सिस्टम के Python एनवायरनमेंट खोजकर वह चुनता है जो ज़रूरी पैकेज इंपोर्ट कर सके; ख़ुद इंस्टॉल करने के लिए PyTorch के बाद `pip install -r scripts/setup/requirements-ai.txt` और फिर `pip install --no-deps -r scripts/setup/requirements-ai-nodeps.txt` चलाएँ। कोई ख़ास एनवायरनमेंट इस्तेमाल करने के लिए `app/config/python-paths.json` में उदाहरण के लिए `{"video": "C:\\yol\\python.exe", "tts-omnivoice": "C:\\yol\\python.exe"}` लिखें।

* **Stable Audio 3 के डाउनलोड में "gated" / 401 त्रुटि:**  
  Stable Audio 3 मॉडल के लिए Hugging Face पर लाइसेंस की मंज़ूरी ज़रूरी है। मॉडल पेज (जैसे `huggingface.co/stabilityai/stable-audio-3-small-music`) पर साइन इन करके लाइसेंस स्वीकार करें, फिर Model Merkezi (मॉडल सेंटर) > **HF Token Ekle** (HF token जोड़ें) में "Read" अनुमति वाला token सहेजें और डाउनलोड दोबारा शुरू करें। Small Music, Small SFX और Medium के लिए अलग-अलग मंज़ूरी चाहिए।

* **दूसरे डिवाइस से पहुँच (नेटवर्क के ज़रिए):**  
  सुरक्षा के लिए सर्वर केवल `127.0.0.1` पर सुनता है और बाहरी `Host` हेडर तथा दूसरी साइटों से आने वाली ब्राउज़र रिक्वेस्ट को अस्वीकार करता है। लोकल नेटवर्क से पहुँच के लिए इसे `LISTEN_HOST=0.0.0.0` और `ALLOWED_HOSTS=192.168.1.20` (आपके कंप्यूटर का IP) एनवायरनमेंट वेरिएबल के साथ शुरू करें।

* **मॉडल लोड करते समय "llama" त्रुटि / Windows `0xC0000135` (DLL नहीं मिली) त्रुटि:**  
  सबसे आम कारण है **Microsoft Visual C++ 2015-2022 x64** रनटाइम का न होना या पुराना होना। `windows.bat` हर शुरुआत पर इसकी जाँच करता है और ज़रूरत हो तो Microsoft से डाउनलोड करके इंस्टॉल करता है (Windows एडमिन अनुमति माँगे तो "Yes" चुनें)। अनुमति न मिली हो या इंस्टॉलेशन विफल हुआ हो, तो पैकेज [vc_redist.x64.exe](https://aka.ms/vs/17/release/vc_redist.x64.exe) से ख़ुद इंस्टॉल करें, खुली PowerShell / कमांड विंडो बंद करें और `windows.bat` दोबारा शुरू करें। समस्या बनी रहे तो ग्राफ़िक्स ड्राइवर (NVIDIA Game Ready / AMD Adrenalin / Intel) अपडेट करें; हो सकता है Vulkan/CUDA रनटाइम मौजूद न हो।

---

## <a id="derleme"></a> 🛠️ सोर्स से बिल्ड करना (एडवांस्ड)

अगर आप पुराना Linux डिस्ट्रीब्यूशन या ख़ास हार्डवेयर इस्तेमाल करते हैं, तो बैकएंड इंजन अपने सिस्टम पर शुरू से बिल्ड कर सकते हैं:

### ज़रूरी चीज़ें
* `git`, `cmake`, `make` (या `ninja`) और आधुनिक C++17 कंपाइलर (`g++` / `clang++`)।
* **CUDA के लिए:** NVIDIA CUDA Toolkit (`nvcc`)।
* **Vulkan के लिए:** Vulkan SDK और `glslc` पैकेज।

### बिल्ड के चरण:
```bash
# 1. सोर्स रिपॉज़िटरी क्लोन करें
git clone https://github.com/leejet/stable-diffusion.cpp.git
cd stable-diffusion.cpp
mkdir build && cd build

# 2. अपने हार्डवेयर के अनुसार कॉन्फ़िगर करें (कोई एक चुनें):
# CUDA (NVIDIA):
cmake .. -DSD_CUDA=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# Vulkan (AMD / Intel):
cmake .. -DSD_VULKAN=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# macOS Metal:
cmake .. -DSD_METAL=ON -DSD_BUILD_SHARED_LIBS=ON -DCMAKE_BUILD_TYPE=Release

# 3. बिल्ड शुरू करें
cmake --build . --config Release -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

# 4. बनी हुई बाइनरी को प्रोजेक्ट के सही फ़ोल्डर में कॉपी करें
cp bin/sd* /yol/SansursuzLokalAIStudyosu-V2/app/backend/linux/vulkan/sd-vulkan
```

---

## <a id="lisans"></a> 📜 लाइसेंस

यह प्रोजेक्ट **[MIT लाइसेंस](LICENSE)** के तहत जारी किया गया है। इसमें इस्तेमाल हुए `stable-diffusion.cpp` और `llama.cpp` प्रोजेक्ट के अपने ओपन सोर्स लाइसेंस (MIT) हैं। आपके डाउनलोड किए गए AI मॉडल पर उनकी अपनी शर्तें लागू होती हैं।

---

## <a id="iletisim"></a> 📢 संपर्क और कम्युनिटी

* 🎬 **परिचय और इंस्टॉलेशन वीडियो:** [youtu.be/jqFI4pxobBY](https://youtu.be/jqFI4pxobBY)
* 📺 **हमारा YouTube चैनल:** [Derine Dalıyoruz: Yapay Zeka (DD:YZ)](https://www.youtube.com/@derinedaliyoruzyapayzeka)
* 📧 **ईमेल:** [divingdeep.ai.tr@gmail.com](mailto:divingdeep.ai.tr@gmail.com)

प्रोजेक्ट पसंद आया हो तो GitHub पर **⭐ स्टार** देकर और हमारे YouTube चैनल को सब्सक्राइब करके साथ दें!
