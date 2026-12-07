# Third-Party Notices & Attributions

This project (`CLASS`) incorporates architectural ideas, UX patterns, and official API integration designs inspired by the open-source projects and documentation listed below. No upstream binaries or copyrighted third-party assets were copied verbatim; all integrations in `server/godmode_gateway.py`, `docs/godmode.js`, and `docs/godmode.css` were written cleanly for this repository.

## Inspired Projects & Licenses

1. **smol-ai/GodMode**
   - URL: https://github.com/smol-ai/godmode
   - License: MIT License
   - Adopted Concepts: Side-by-side multi-model AI workspace panes, simultaneous Superprompt dispatch (`Ctrl+Shift+G` / shared prompt bar), prompt quality evaluation (`PromptCritic`), and responsive multi-pane/tab switching.

2. **google-research/harness2**
   - URL: https://github.com/google-research/harness2
   - License: Apache License 2.0
   - Adopted Concepts: Configurable system-prompt harness strategies (`Standart`, `Kısa ve Net`, `Adım Adım`, `Eleştirel İnceleme`) for reproducible evaluation across models.

3. **JustVugg/colibri**
   - URL: https://github.com/JustVugg/colibri
   - License: Apache License 2.0
   - Adopted Concepts: Optional local hardware/inference gateway support (`COLIBRI_BASE_URL` / OpenAI-compatible local runtime preset) and offline/local-first workflow guidance.

4. **CodebuffAI/freebuff**
   - URL: https://github.com/CodebuffAI/freebuff
   - License: Apache License 2.0
   - Adopted Concepts: Structured coding assistant workflows (`Genel Sohbet`, `Kod Üret`, `Kodu Açıkla`, `Hata Ayıkla`, `Birim Test Yaz`) and project/file context attachment.

5. **ErgoAI**
   - URL: https://ergoai.dev/
   - License: Apache License 2.0 (`ErgoAI/ErgoEngine` ecosystem patterns)
   - Adopted Concepts: Task-oriented workspace ergonomics and modular workflow presets.

6. **Deepgram Voice API & Official Starter Patterns**
   - URL: https://deepgram.com/ and https://github.com/search?q=deepgram&type=repositories
   - License: MIT / ISC (official Deepgram SDK & starter templates)
   - Adopted Concepts: Official REST endpoints (`POST /v1/listen` STT and `POST /v1/speak` TTS) proxied safely through the backend (`/api/deepgram/stt`, `/api/deepgram/tts`) with automatic browser Speech API / mock fallback when `DEEPGRAM_API_KEY` is not set.

7. **yusiqo/m3u-kontrol**
   - URL: https://github.com/yusiqo/m3u-kontrol
   - License: MIT License (Copyright (c) 2024 yusiqo)
   - Adopted Concepts: Parallel M3U/M3U8 channel availability verification and clean working-channel playlist export, re-engineered for Class Chat (`docs/m3u-ui.js`, `/api/m3u/check`, `/api/m3u/fetch`) with full `#EXTINF` metadata preservation, deduplication, SSRF protection, latency measurement, and natural-language chat commands.
