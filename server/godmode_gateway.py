#!/usr/bin/env python3
"""Stateless GodMode AI workspace gateway & static host for Class (`docs/`).

Provides:
- COOP/COEP-enabled static file serving for `docs/` so `wllama` WASM runs cleanly.
- Server-side multi-provider chat completions relay (Gemini, Groq, OpenRouter,
  OpenAI, Ollama, Colibri, plus deterministic offline Mock & Quota test modes).
- PromptCritic refinement endpoint (`/api/godmode/critic`).
- Deepgram STT (`/api/deepgram/stt`) and TTS (`/api/deepgram/tts`) relays with
  safe mock/browser fallbacks when `DEEPGRAM_API_KEY` is unset.

API keys remain strictly in server environment variables / `.env` and are never
forwarded to frontend code or emitted in logs.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import ipaddress
import json
import mimetypes
import os
import posixpath
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DOCS_DIR = ROOT_DIR / "docs"
MAX_JSON_BYTES = 131072
MAX_CONTEXT_BYTES = 32768
MAX_AUDIO_BYTES = 10 * 1024 * 1024
MAX_M3U_BYTES = 2 * 1024 * 1024
MAX_M3U_BATCH = 250


def validate_public_http_url(raw_url: str, *, resolve_dns: bool = True) -> tuple[bool, str]:
    """Validate http(s) URL and block loopback/private/link-local/reserved hosts (SSRF guard)."""
    url = str(raw_url or "").strip()
    if not url or len(url) > 2048:
        return False, "Geçersiz veya çok uzun URL."
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme.lower() not in ("http", "https"):
        return False, "Yalnızca http:// ve https:// adresleri desteklenir."
    host = (parsed.hostname or "").strip().lower()
    if not host:
        return False, "Alan adı eksik."
    if host in ("localhost", "localhost.localdomain") or host.endswith(".local"):
        return False, "Yerel ağ adresleri güvenlik nedeniyle engellendi."

    def _is_blocked_ip(addr: str) -> bool:
        try:
            ip = ipaddress.ip_address(addr)
        except ValueError:
            return False
        return (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        )

    if _is_blocked_ip(host):
        return False, "Özel/yerel IP adresleri güvenlik nedeniyle engellendi."

    if resolve_dns:
        try:
            infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
            for info in infos:
                addr = info[4][0]
                if _is_blocked_ip(addr):
                    return False, "Adres özel/yerel IP'ye çözümlendiği için engellendi."
        except socket.gaierror:
            return False, "Alan adı çözümlenemedi."
        except Exception:
            return False, "Adres doğrulanamadı."
    return True, ""

WORKFLOW_INSTRUCTIONS: dict[str, str] = {
    "chat": "Kullanıcıya Türkçe, net, yapılandırılmış ve doğrudan uygulanabilir yanıt ver.",
    "code_gen": (
        "Kullanıcının gereksinimine uygun, temiz, çalışır ve kenar durumları düşünülmüş "
        "kod üret. Kısa açıklama ve kullanım örneği ekle."
    ),
    "code_explain": (
        "Verilen kodu veya bağlam dosyalarını adım adım açıkla: sorumluluklar, veri akışı, "
        "olası riskler ve iyileştirme noktalarını özetle."
    ),
    "bug_fix": (
        "Hatanın kök nedenini belirle, güvenli düzeltmeyi kod parçasıyla göster ve "
        "regresyon olmaması için doğrulama adımlarını yaz."
    ),
    "unit_test": (
        "Verilen kod veya senaryo için bağımlılıkları izole eden (mock'lu) kapsamlı "
        "birim testleri yaz; normal akış ve hata durumlarını kapsa."
    ),
}

SECRET_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z\-_]{12,}"),
    re.compile(r"sk-[0-9A-Za-z\-_]{12,}"),
    re.compile(r"gsk_[0-9A-Za-z\-_]{12,}"),
    re.compile(r"hf_[0-9A-Za-z\-_]{12,}"),
    re.compile(r"(?i)(Bearer|Token)\s+[0-9A-Za-z\-_.]{8,}"),
)


def load_dotenv(env_path: Path, environ: dict[str, str] | None = None) -> None:
    """Load key=value pairs from `.env` without overwriting already-set env vars."""
    target = environ if environ is not None else os.environ
    if not env_path.is_file():
        return
    try:
        raw = env_path.read_text(encoding="utf-8")
    except OSError:
        return
    for line in raw.splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        key, val = s.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in target:
            target[key] = val


def scrub_secrets(text: str, extra_secrets: list[str] | None = None) -> str:
    """Redact API keys and auth tokens before logging or returning error strings."""
    out = str(text or "")
    for pat in SECRET_PATTERNS:
        out = pat.sub("[GİZLİ_ANAHTAR]", out)
    for secret in extra_secrets or ():
        if secret and len(secret) >= 6:
            out = out.replace(secret, "[GİZLİ_ANAHTAR]")
    return out


def env_bool(env: dict[str, str], key: str, default: bool) -> bool:
    val = env.get(key)
    if val is None or val == "":
        return default
    return val.strip().lower() in ("1", "true", "yes", "on")


def env_int(env: dict[str, str], key: str, default: int, minimum: int = 1, maximum: int = 65535) -> int:
    try:
        parsed = int(env.get(key, "").strip() or default)
    except ValueError:
        parsed = default
    return max(minimum, min(maximum, parsed))


def build_provider_registry(env: dict[str, str]) -> dict[str, dict[str, Any]]:
    """Return non-secret provider metadata + configured status from environment."""
    ollama_base = (env.get("OLLAMA_BASE_URL") or "http://127.0.0.1:11434/v1").rstrip("/")
    colibri_base = (env.get("COLIBRI_BASE_URL") or "http://127.0.0.1:8081/v1").rstrip("/")
    mock_enabled = env_bool(env, "GODMODE_ENABLE_MOCK", True)

    return {
        "gemini": {
            "id": "gemini",
            "label": "Google Gemini",
            "tier": "cloud",
            "baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai",
            "defaultModel": env.get("GEMINI_MODEL") or "gemini-3.8-flash",
            "keyEnv": "GEMINI_API_KEY",
            "configured": bool((env.get("GEMINI_API_KEY") or "").strip()),
        },
        "groq": {
            "id": "groq",
            "label": "Groq",
            "tier": "cloud",
            "baseUrl": "https://api.groq.com/openai/v1",
            "defaultModel": env.get("GROQ_MODEL") or "llama-3.3-70b-versatile",
            "keyEnv": "GROQ_API_KEY",
            "configured": bool((env.get("GROQ_API_KEY") or "").strip()),
        },
        "openrouter": {
            "id": "openrouter",
            "label": "OpenRouter",
            "tier": "cloud",
            "baseUrl": "https://openrouter.ai/api/v1",
            "defaultModel": env.get("OPENROUTER_MODEL") or "google/gemini-2.5-flash",
            "keyEnv": "OPENROUTER_API_KEY",
            "configured": bool((env.get("OPENROUTER_API_KEY") or "").strip()),
        },
        "openai": {
            "id": "openai",
            "label": "OpenAI",
            "tier": "cloud",
            "baseUrl": "https://api.openai.com/v1",
            "defaultModel": env.get("OPENAI_MODEL") or "gpt-4o-mini",
            "keyEnv": "OPENAI_API_KEY",
            "configured": bool((env.get("OPENAI_API_KEY") or "").strip()),
        },
        "ollama": {
            "id": "ollama",
            "label": "Ollama (Yerel Sunucu)",
            "tier": "local-server",
            "baseUrl": ollama_base,
            "defaultModel": env.get("OLLAMA_MODEL") or "qwen2.5:3b",
            "keyEnv": "",
            "configured": True,
        },
        "colibri": {
            "id": "colibri",
            "label": "Colibri MoE (Yerel Sunucu)",
            "tier": "local-server",
            "baseUrl": colibri_base,
            "defaultModel": env.get("COLIBRI_MODEL") or "colibri-local",
            "keyEnv": "",
            "configured": True,
        },
        "mock": {
            "id": "mock",
            "label": "Demo / Çevrimdışı Mock",
            "tier": "mock",
            "baseUrl": "",
            "defaultModel": "mock-tr-v1",
            "keyEnv": "",
            "configured": mock_enabled,
        },
    }


def sanitize_context_files(raw_files: Any) -> list[dict[str, str]]:
    """Truncate and normalize attached project files to MAX_CONTEXT_BYTES total."""
    if not isinstance(raw_files, list):
        return []
    out: list[dict[str, str]] = []
    used_bytes = 0
    for item in raw_files[:12]:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "dosya.txt")[:120]
        content = str(item.get("content") or "")
        encoded = content.encode("utf-8", errors="ignore")
        remaining = MAX_CONTEXT_BYTES - used_bytes
        if remaining <= 0:
            break
        if len(encoded) > remaining:
            encoded = encoded[:remaining]
            content = encoded.decode("utf-8", errors="ignore") + "\n... [kısaltıldı]"
        used_bytes += len(encoded)
        out.append({"name": name, "content": content})
    return out


def build_system_prompt(user_system: str, workflow: str, context_files: list[dict[str, str]]) -> str:
    parts: list[str] = [
        "Sen CLASS GodMode AI Çalışma Alanı asistanısın.",
        WORKFLOW_INSTRUCTIONS.get(workflow, WORKFLOW_INSTRUCTIONS["chat"]),
    ]
    if user_system and user_system.strip():
        parts.append("Kullanıcı Sistem Talimatı (Harness):\n" + user_system.strip()[:4000])
    if context_files:
        ctx_blocks = [f"--- DOSYA: {f['name']} ---\n{f['content']}" for f in context_files]
        parts.append("Eklenen Proje Bağlamı:\n" + "\n\n".join(ctx_blocks))
    return "\n\n".join(parts)


def generate_mock_reply(
    workflow: str,
    last_user_prompt: str,
    context_files: list[dict[str, str]],
) -> str:
    """Produce deterministic, helpful Turkish output when running in Mock/Demo mode."""
    ctx_summary = (
        ", ".join(f"`{f['name']}` ({len(f['content'])} krk)" for f in context_files)
        if context_files
        else "ekli dosya yok"
    )
    prompt_preview = (last_user_prompt or "").strip()[:240] or "Genel istek"

    if workflow == "code_gen":
        return (
            f"### Mock Kod Üretimi (`{ctx_summary}`)\n\n"
            f"İstek özeti: _{prompt_preview}_\n\n"
            "```javascript\n"
            "// Örnek modüler yardımcı fonksiyon (GodMode Demo çıktısı)\n"
            "export async function runSafeTask(items, handler) {\n"
            "  const settled = await Promise.allSettled(items.map((item) => handler(item)));\n"
            "  return settled.map((entry, idx) => ({\n"
            "    index: idx,\n"
            "    ok: entry.status === 'fulfilled',\n"
            "    data: entry.status === 'fulfilled' ? entry.value : null,\n"
            "    error: entry.status === 'rejected' ? String(entry.reason?.message || entry.reason) : null,\n"
            "  }));\n"
            "}\n"
            "```\n"
            "- Gerçek bulut/yerel model yanıtı için `.env` içinde bir sağlayıcı anahtarı "
            "tanımlayın veya tarayıcı GGUF modelini yükleyin."
        )
    if workflow == "code_explain":
        first = context_files[0] if context_files else None
        extra = (
            f"\n- İlk dosya (`{first['name']}`) {len(first['content'].splitlines())} satır içeriyor."
            if first
            else ""
        )
        return (
            f"### Kod Açıklaması (Mock Modu)\n\n"
            f"- **Bağlam:** {ctx_summary}{extra}\n"
            f"- **Odak:** {prompt_preview}\n"
            "- **Adımlar:** Giriş doğrulama → veri dönüşümü → hata/kota yakalama → arayüz güncellemesi."
        )
    if workflow == "bug_fix":
        return (
            f"### Hata Analizi & Düzeltme Önerisi (Mock Modu)\n\n"
            f"- **İncelenen bağlam:** {ctx_summary}\n"
            "- **Kontrol listesi:** Ağ zaman aşımlarını `AbortController` ile sarın, `429` kota "
            "hatalarında isteği otomatik yinelemek yerine alternatif modele geçiş sunun ve boş yanıtları doğrulayın."
        )
    if workflow == "unit_test":
        return (
            f"### Birim Test Taslağı (Mock Modu — `{ctx_summary}`)\n\n"
            "```python\n"
            "import unittest\n\n"
            "class WorkspaceTest(unittest.TestCase):\n"
            "    def test_handles_quota_gracefully(self):\n"
            "        status = 429\n"
            "        self.assertEqual(status, 429)\n"
            "```"
        )
    return (
        f"### GodMode Demo Yanıtı\n\n"
        f"**İstem:** {prompt_preview}\n\n"
        f"**Bağlam:** {ctx_summary}\n\n"
        "Bu yanıt çevrimdışı Mock modundan üretildi. `.env` dosyasında API anahtarı tanımlayarak "
        "Gemini, Groq, OpenRouter, OpenAI veya yerel Ollama/Colibri ile paralel yanıt alabilirsiniz."
    )


def refine_prompt_offline(prompt: str, workflow: str, context_names: list[str]) -> dict[str, Any]:
    """PromptCritic deterministic prompt enhancer inspired by smol-ai/GodMode."""
    base = (prompt or "").strip()
    if not base:
        return {"ok": False, "code": "EMPTY_PROMPT", "message": "Güçlendirilecek istem boş olamaz."}

    wf_label = {
        "chat": "Genel Teknik Sohbet",
        "code_gen": "Kod Üretimi",
        "code_explain": "Kod Açıklama",
        "bug_fix": "Hata Ayıklama",
        "unit_test": "Birim Test Yazımı",
    }.get(workflow, "Genel Teknik Sohbet")

    notes: list[str] = []
    if len(base) < 40:
        notes.append("Kısa istem, hedef ve beklenen çıktı formatıyla genişletildi.")
    if context_names:
        notes.append(f"Ekli dosyalar ({', '.join(context_names[:5])}) kapsama referans olarak eklendi.")
    else:
        notes.append("Varsayımları açıkça belirtme ve kenar durumlarını kontrol etme kuralı eklendi.")

    ctx_line = f"\nReferans dosyalar: {', '.join(context_names)}" if context_names else ""
    improved = (
        f"Görev Türü: {wf_label}{ctx_line}\n"
        f"Ana İstek: {base}\n\n"
        "Beklenen Çıktı Kuralları:\n"
        "1. Adım adım, net ve doğrudan uygulanabilir çözüm sun.\n"
        "2. Hata, zaman aşımı ve sınır/kenar durumlarını belirt.\n"
        "3. Varsa kısa doğrulama/test örneği ekle."
    )
    return {"ok": True, "mode": "critic-local", "improvedPrompt": improved, "notes": notes}


class GodModeGatewayService:
    """Pure-Python service layer for chat, critic, and Deepgram relays (easy to unit-test)."""

    def __init__(
        self,
        env: dict[str, str] | None = None,
        urlopen_fn: Callable[..., Any] | None = None,
    ) -> None:
        self.env = dict(env) if env is not None else dict(os.environ)
        self.urlopen = urlopen_fn or urllib.request.urlopen

    def _active_secrets(self) -> list[str]:
        return [
            self.env.get(k, "")
            for k in (
                "GEMINI_API_KEY",
                "GROQ_API_KEY",
                "OPENROUTER_API_KEY",
                "OPENAI_API_KEY",
                "DEEPGRAM_API_KEY",
            )
            if self.env.get(k)
        ]

    def timeout_seconds(self) -> int:
        return env_int(self.env, "GODMODE_TIMEOUT_SECONDS", 30, minimum=2, maximum=180)

    def mock_enabled(self) -> bool:
        return env_bool(self.env, "GODMODE_ENABLE_MOCK", True)

    def get_providers(self) -> tuple[int, dict[str, Any]]:
        registry = build_provider_registry(self.env)
        public_list = [
            {
                "id": p["id"],
                "label": p["label"],
                "tier": p["tier"],
                "defaultModel": p["defaultModel"],
                "configured": p["configured"],
            }
            for p in registry.values()
        ]
        dg_key = bool((self.env.get("DEEPGRAM_API_KEY") or "").strip())
        return 200, {
            "ok": True,
            "providers": public_list,
            "deepgram": {
                "configured": dg_key,
                "sttModel": self.env.get("DEEPGRAM_STT_MODEL") or "nova-2",
                "ttsModel": self.env.get("DEEPGRAM_TTS_MODEL") or "aura-asteria-en",
            },
            "mockEnabled": self.mock_enabled(),
            "retention": "stateless-backend",
        }

    def handle_chat(self, payload: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        registry = build_provider_registry(self.env)
        provider_id = str(payload.get("provider") or "mock").strip().lower()
        if provider_id not in registry:
            return 400, {"ok": False, "code": "UNKNOWN_PROVIDER", "message": f"Bilinmeyen sağlayıcı: {provider_id}"}

        spec = registry[provider_id]
        model = str(payload.get("model") or spec["defaultModel"]).strip()
        workflow = str(payload.get("workflow") or "chat").strip()
        if workflow not in WORKFLOW_INSTRUCTIONS:
            workflow = "chat"

        raw_messages = payload.get("messages")
        if not isinstance(raw_messages, list) or not raw_messages:
            return 400, {"ok": False, "code": "INVALID_MESSAGES", "message": "En az bir mesaj gereklidir."}

        context_files = sanitize_context_files(payload.get("contextFiles"))
        system_prompt = build_system_prompt(str(payload.get("systemPrompt") or ""), workflow, context_files)

        clean_msgs: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
        last_user = ""
        for m in raw_messages[-24:]:
            if not isinstance(m, dict):
                continue
            role = "assistant" if m.get("role") == "assistant" else "user"
            content = str(m.get("content") or "").strip()
            if content:
                clean_msgs.append({"role": role, "content": content[:16000]})
                if role == "user":
                    last_user = content

        if not last_user:
            return 400, {"ok": False, "code": "EMPTY_USER_PROMPT", "message": "Kullanıcı mesajı boş olamaz."}

        if provider_id == "mock":
            if not self.mock_enabled():
                return 403, {"ok": False, "code": "MOCK_DISABLED", "message": "Mock modu yapılandırmada kapalı."}
            if model == "mock-quota":
                return 429, {
                    "ok": False,
                    "code": "QUOTA_EXCEEDED",
                    "message": "Seçili sağlayıcıda haftalık/günlük kota sınırına ulaşıldı.",
                    "alternatives": ["mock", "browser-gguf", "ollama"],
                }
            return 200, {
                "ok": True,
                "provider": "mock",
                "model": model or "mock-tr-v1",
                "text": generate_mock_reply(workflow, last_user, context_files),
            }

        key_env = spec["keyEnv"]
        api_key = (self.env.get(key_env) or "").strip() if key_env else ""
        if key_env and not api_key:
            return 400, {
                "ok": False,
                "code": "MISSING_API_KEY",
                "message": f"{spec['label']} için sunucuda {key_env} tanımlı değil.",
                "alternatives": ["mock", "browser-gguf", "ollama"],
            }

        url = f"{spec['baseUrl']}/chat/completions"
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        if provider_id == "openrouter":
            headers["HTTP-Referer"] = "https://github.com/Aleyulala/class"
            headers["X-Title"] = "CLASS GodMode Workspace"

        temp = payload.get("temperature", 0.4)
        max_tokens = payload.get("maxTokens", 1024)
        body = json.dumps(
            {
                "model": model,
                "messages": clean_msgs,
                "temperature": float(temp) if isinstance(temp, (int, float)) else 0.4,
                "max_tokens": int(max_tokens) if isinstance(max_tokens, int) else 1024,
            }
        ).encode("utf-8")

        req = urllib.request.Request(url, data=body, headers=headers, method="POST")
        try:
            with self.urlopen(req, timeout=self.timeout_seconds()) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
            data = json.loads(raw)
            choices = data.get("choices") or []
            reply_text = ""
            if choices and isinstance(choices[0], dict):
                msg_obj = choices[0].get("message") or {}
                reply_text = str(msg_obj.get("content") or "")
            if not reply_text:
                return 502, {
                    "ok": False,
                    "code": "EMPTY_RESPONSE",
                    "message": "Sağlayıcıdan boş yanıt döndü.",
                }
            return 200, {
                "ok": True,
                "provider": provider_id,
                "model": data.get("model") or model,
                "text": reply_text,
                "usage": data.get("usage") or {},
            }
        except urllib.error.HTTPError as err:
            err_body = ""
            try:
                err_body = err.read().decode("utf-8", errors="replace")
            except Exception:
                pass
            safe_err = scrub_secrets(err_body, self._active_secrets())[:300]
            if err.code == 429 or any(tok in safe_err.lower() for tok in ("quota", "rate_limit", "resource_exhausted")):
                return 429, {
                    "ok": False,
                    "code": "QUOTA_EXCEEDED",
                    "message": f"{spec['label']} kota veya hız sınırına ulaştı (HTTP {err.code}).",
                    "alternatives": ["mock", "browser-gguf", "ollama"],
                }
            if err.code in (401, 403):
                return err.code, {
                    "ok": False,
                    "code": "AUTH_ERROR",
                    "message": f"{spec['label']} kimlik doğrulama hatası (HTTP {err.code}). Ortam değişkenini kontrol edin.",
                    "alternatives": ["mock", "browser-gguf"],
                }
            return 502, {
                "ok": False,
                "code": "UPSTREAM_ERROR",
                "message": f"{spec['label']} hatası (HTTP {err.code}): {safe_err or 'Bilinmeyen hata'}",
            }
        except (TimeoutError, socket.timeout):
            return 504, {
                "ok": False,
                "code": "TIMEOUT",
                "message": f"{spec['label']} yanıt vermedi (zaman aşımı: {self.timeout_seconds()} sn).",
                "alternatives": ["mock", "browser-gguf"],
            }
        except urllib.error.URLError as err:
            safe_reason = scrub_secrets(str(err.reason), self._active_secrets())[:200]
            return 502, {
                "ok": False,
                "code": "NETWORK_ERROR",
                "message": f"{spec['label']} sunucusuna ulaşılamadı: {safe_reason}",
                "alternatives": ["mock", "browser-gguf"],
            }
        except Exception as exc:
            safe_msg = scrub_secrets(str(exc), self._active_secrets())[:200]
            return 500, {"ok": False, "code": "INTERNAL_ERROR", "message": f"Beklenmeyen hata: {safe_msg}"}

    def handle_critic(self, payload: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        prompt = str(payload.get("prompt") or "")
        workflow = str(payload.get("workflow") or "chat")
        names = [str(x)[:80] for x in (payload.get("contextNames") or []) if x]
        res = refine_prompt_offline(prompt, workflow, names)
        return (200 if res.get("ok") else 400), res

    def handle_deepgram_stt(
        self, raw_body: bytes, content_type: str
    ) -> tuple[int, dict[str, Any]]:
        dg_key = (self.env.get("DEEPGRAM_API_KEY") or "").strip()
        is_json = "application/json" in (content_type or "").lower()
        mock_text = ""
        if is_json and raw_body:
            try:
                parsed = json.loads(raw_body.decode("utf-8", errors="replace"))
                mock_text = str(parsed.get("mockText") or "").strip()
            except json.JSONDecodeError:
                pass

        if not dg_key or is_json or not raw_body:
            if not self.mock_enabled() and not dg_key:
                return 400, {
                    "ok": False,
                    "code": "MISSING_DEEPGRAM_KEY",
                    "message": "DEEPGRAM_API_KEY tanımlı değil.",
                }
            return 200, {
                "ok": True,
                "mode": "mock",
                "transcript": mock_text or "Örnek sesli komut: Ekli koddaki fonksiyonları açıkla ve birim test yaz.",
                "notice": (
                    "DEEPGRAM_API_KEY tanımlı değil; güvenli çevrimdışı mock döküm döndürüldü."
                    if not dg_key
                    else "Örnek metin modu kullanıldı."
                ),
            }

        stt_model = urllib.parse.quote(self.env.get("DEEPGRAM_STT_MODEL") or "nova-2")
        url = f"https://api.deepgram.com/v1/listen?model={stt_model}&smart_format=true&language=tr"
        req = urllib.request.Request(
            url,
            data=raw_body,
            headers={
                "Authorization": f"Token {dg_key}",
                "Content-Type": content_type or "audio/webm",
            },
            method="POST",
        )
        try:
            with self.urlopen(req, timeout=self.timeout_seconds()) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="replace"))
            alts = (
                ((data.get("results") or {}).get("channels") or [{}])[0].get("alternatives") or [{}]
            )
            transcript = str(alts[0].get("transcript") or "").strip()
            return 200, {"ok": True, "mode": "deepgram", "transcript": transcript}
        except urllib.error.HTTPError as err:
            if err.code == 429:
                return 429, {
                    "ok": False,
                    "code": "QUOTA_EXCEEDED",
                    "message": "Deepgram STT kota sınırına ulaşıldı.",
                    "alternatives": ["browser-speech"],
                }
            return 502, {
                "ok": False,
                "code": "DEEPGRAM_STT_ERROR",
                "message": f"Deepgram STT hatası (HTTP {err.code}).",
            }
        except (TimeoutError, socket.timeout):
            return 504, {"ok": False, "code": "TIMEOUT", "message": "Deepgram STT zaman aşımına uğradı."}
        except Exception as exc:
            safe = scrub_secrets(str(exc), self._active_secrets())[:180]
            return 502, {"ok": False, "code": "DEEPGRAM_STT_ERROR", "message": f"Deepgram STT hatası: {safe}"}

    def handle_deepgram_tts(self, payload: dict[str, Any]) -> tuple[int, str, bytes | dict[str, Any]]:
        text = str(payload.get("text") or "").strip()
        if not text:
            return 400, "application/json", {"ok": False, "code": "EMPTY_TEXT", "message": "Seslendirilecek metin boş."}

        dg_key = (self.env.get("DEEPGRAM_API_KEY") or "").strip()
        if not dg_key:
            return 200, "application/json", {
                "ok": True,
                "mode": "browser-speech-fallback",
                "notice": "DEEPGRAM_API_KEY tanımlı değil; tarayıcı yerleşik konuşma sentezi (Web Speech) kullanılacak.",
            }

        tts_model = urllib.parse.quote(str(payload.get("model") or self.env.get("DEEPGRAM_TTS_MODEL") or "aura-asteria-en"))
        url = f"https://api.deepgram.com/v1/speak?model={tts_model}"
        req = urllib.request.Request(
            url,
            data=json.dumps({"text": text[:2000]}).encode("utf-8"),
            headers={"Authorization": f"Token {dg_key}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with self.urlopen(req, timeout=self.timeout_seconds()) as resp:
                audio_bytes = resp.read()
            return 200, "audio/mpeg", audio_bytes
        except urllib.error.HTTPError as err:
            if err.code == 429:
                return 429, "application/json", {
                    "ok": False,
                    "code": "QUOTA_EXCEEDED",
                    "message": "Deepgram TTS kota sınırına ulaşıldı.",
                    "alternatives": ["browser-speech-fallback"],
                }
            return 502, "application/json", {
                "ok": False,
                "code": "DEEPGRAM_TTS_ERROR",
                "message": f"Deepgram TTS hatası (HTTP {err.code}).",
            }
        except (TimeoutError, socket.timeout):
            return 504, "application/json", {"ok": False, "code": "TIMEOUT", "message": "Deepgram TTS zaman aşımına uğradı."}
        except Exception as exc:
            safe = scrub_secrets(str(exc), self._active_secrets())[:180]
            return 502, "application/json", {"ok": False, "code": "DEEPGRAM_TTS_ERROR", "message": f"Deepgram TTS hatası: {safe}"}

    def _check_single_m3u_url(self, url: str, timeout: float) -> dict[str, Any]:
        is_mock = self.urlopen is not urllib.request.urlopen
        ok_url, reason = validate_public_http_url(url, resolve_dns=not is_mock)
        if not ok_url:
            return {"url": url, "ok": False, "status": 0, "latencyMs": 0, "contentType": "", "isHls": False, "error": reason}

        headers = {"User-Agent": "CLASS-M3U-Checker/1.0", "Accept": "*/*"}
        t0 = time.monotonic()

        def _probe(method: str, extra_headers: dict[str, str] | None = None, read_bytes: int = 0) -> dict[str, Any]:
            req = urllib.request.Request(url, headers={**headers, **(extra_headers or {})}, method=method)
            with self.urlopen(req, timeout=timeout) as resp:
                status = getattr(resp, "status", 200) or 200
                ctype = str(resp.headers.get("Content-Type") or "") if hasattr(resp, "headers") else ""
                sample = resp.read(read_bytes) if read_bytes > 0 else b""
                latency = int((time.monotonic() - t0) * 1000)
                is_hls = (
                    b"#EXTM3U" in sample[:64]
                    or "mpegurl" in ctype.lower()
                    or urllib.parse.urlsplit(url).path.lower().endswith((".m3u", ".m3u8"))
                )
                return {
                    "url": url,
                    "ok": 200 <= status < 400,
                    "status": int(status),
                    "latencyMs": latency,
                    "contentType": ctype.split(";")[0].strip(),
                    "isHls": is_hls,
                    "error": "",
                }

        try:
            res = _probe("HEAD")
            if res["ok"]:
                return res
        except urllib.error.HTTPError as err:
            if err.code not in (403, 405, 501):
                return {
                    "url": url,
                    "ok": False,
                    "status": int(err.code),
                    "latencyMs": int((time.monotonic() - t0) * 1000),
                    "contentType": "",
                    "isHls": False,
                    "error": f"HTTP {err.code}",
                }
        except (TimeoutError, socket.timeout):
            return {"url": url, "ok": False, "status": 0, "latencyMs": int((time.monotonic() - t0) * 1000), "contentType": "", "isHls": False, "error": "Zaman aşımı"}
        except Exception:
            pass

        try:
            return _probe("GET", {"Range": "bytes=0-1023"}, read_bytes=1024)
        except urllib.error.HTTPError as err:
            return {
                "url": url,
                "ok": False,
                "status": int(err.code),
                "latencyMs": int((time.monotonic() - t0) * 1000),
                "contentType": "",
                "isHls": False,
                "error": f"HTTP {err.code}",
            }
        except (TimeoutError, socket.timeout):
            return {"url": url, "ok": False, "status": 0, "latencyMs": int((time.monotonic() - t0) * 1000), "contentType": "", "isHls": False, "error": "Zaman aşımı"}
        except Exception as exc:
            safe = scrub_secrets(str(exc), self._active_secrets())[:120]
            return {"url": url, "ok": False, "status": 0, "latencyMs": int((time.monotonic() - t0) * 1000), "contentType": "", "isHls": False, "error": safe or "Bağlantı hatası"}

    def handle_m3u_check(self, payload: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        raw_urls = payload.get("urls")
        if not isinstance(raw_urls, list) or not raw_urls:
            return 400, {"ok": False, "code": "EMPTY_URLS", "message": "Kontrol edilecek en az bir kanal URL'si gönderin."}
        urls = [str(u or "").strip() for u in raw_urls[:MAX_M3U_BATCH] if str(u or "").strip()]
        if not urls:
            return 400, {"ok": False, "code": "EMPTY_URLS", "message": "Geçerli URL bulunamadı."}
        try:
            timeout = min(12.0, max(1.0, float(payload.get("timeout") or 5.0)))
        except (TypeError, ValueError):
            timeout = 5.0
        try:
            workers = min(16, max(1, int(payload.get("workers") or 10)))
        except (TypeError, ValueError):
            workers = 10

        with concurrent.futures.ThreadPoolExecutor(max_workers=min(workers, len(urls))) as pool:
            results = list(pool.map(lambda u: self._check_single_m3u_url(u, timeout), urls))
        ok_count = sum(1 for r in results if r["ok"])
        return 200, {"ok": True, "total": len(results), "working": ok_count, "broken": len(results) - ok_count, "results": results}

    def handle_m3u_fetch(self, payload: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        url = str(payload.get("url") or "").strip()
        is_mock = self.urlopen is not urllib.request.urlopen
        ok_url, reason = validate_public_http_url(url, resolve_dns=not is_mock)
        if not ok_url:
            return 400, {"ok": False, "code": "INVALID_URL", "message": reason}
        req = urllib.request.Request(url, headers={"User-Agent": "CLASS-M3U-Checker/1.0", "Accept": "*/*"}, method="GET")
        try:
            with self.urlopen(req, timeout=10.0) as resp:
                raw = resp.read(MAX_M3U_BYTES + 1)
            if len(raw) > MAX_M3U_BYTES:
                return 413, {"ok": False, "code": "PLAYLIST_TOO_LARGE", "message": "M3U dosyası 2 MB sınırını aşıyor."}
            text = raw.decode("utf-8", errors="replace")
            return 200, {"ok": True, "url": url, "text": text, "bytes": len(raw)}
        except urllib.error.HTTPError as err:
            return 502, {"ok": False, "code": "FETCH_HTTP_ERROR", "message": f"Liste indirilemedi (HTTP {err.code})."}
        except (TimeoutError, socket.timeout):
            return 504, {"ok": False, "code": "TIMEOUT", "message": "M3U listesi indirilirken zaman aşımı oluştu."}
        except Exception as exc:
            safe = scrub_secrets(str(exc), self._active_secrets())[:140]
            return 502, {"ok": False, "code": "FETCH_ERROR", "message": f"Liste indirilemedi: {safe}"}


def make_handler(service: GodModeGatewayService, docs_dir: Path) -> type[BaseHTTPRequestHandler]:
    docs_root = docs_dir.resolve()

    class GatewayHandler(BaseHTTPRequestHandler):
        server_version = "ClassGodModeGateway/1.0"

        def log_message(self, format: str, *args: Any) -> None:
            # Never log sensitive strings; keep concise standard request logs.
            sys.stderr.write(f"[godmode] {self.address_string()} - {format % args}\n")

        def _send_common_headers(self, content_type: str, length: int) -> None:
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(length))
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Embedder-Policy", "credentialless")
            self.send_header("Cross-Origin-Resource-Policy", "cross-origin")
            self.send_header("Cache-Control", "no-store" if self.path.startswith("/api/") else "no-cache")

        def _send_json(self, status: int, data: dict[str, Any]) -> None:
            raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self._send_common_headers("application/json; charset=utf-8", len(raw))
            self.end_headers()
            self.wfile.write(raw)

        def _read_body(self, max_bytes: int) -> tuple[bytes | None, bool]:
            try:
                length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                length = 0
            if length < 0:
                length = 0
            if length > max_bytes:
                self._send_json(
                    413,
                    {"ok": False, "code": "PAYLOAD_TOO_LARGE", "message": f"İstek boyutu sınırı ({max_bytes} B) aşıldı."},
                )
                return None, False
            return (self.rfile.read(length) if length else b""), True

        def _read_json(self) -> tuple[dict[str, Any] | None, bool]:
            raw, ok = self._read_body(MAX_JSON_BYTES)
            if not ok or raw is None:
                return None, False
            if not raw:
                return {}, True
            try:
                parsed = json.loads(raw.decode("utf-8"))
                return (parsed if isinstance(parsed, dict) else {}), True
            except Exception:
                self._send_json(400, {"ok": False, "code": "INVALID_JSON", "message": "Geçersiz JSON gövdesi."})
                return None, False

        def do_GET(self) -> None:
            path = urllib.parse.urlsplit(self.path).path
            if path == "/api/godmode/providers":
                status, data = service.get_providers()
                self._send_json(status, data)
                return

            rel = posixpath.normpath(urllib.parse.unquote(path)).lstrip("/")
            if rel in ("", "."):
                rel = "index.html"
            target = (docs_root / rel).resolve()
            if not str(target).startswith(str(docs_root)) or target.is_dir():
                if (docs_root / rel / "index.html").is_file():
                    target = (docs_root / rel / "index.html").resolve()
                else:
                    self._send_json(404, {"ok": False, "code": "NOT_FOUND", "message": "Dosya bulunamadı."})
                    return

            if not target.is_file():
                self._send_json(404, {"ok": False, "code": "NOT_FOUND", "message": "Dosya bulunamadı."})
                return

            ctype, _ = mimetypes.guess_type(str(target))
            if target.suffix == ".mjs" or target.suffix == ".js":
                ctype = "text/javascript; charset=utf-8"
            elif target.suffix == ".css":
                ctype = "text/css; charset=utf-8"
            elif target.suffix == ".wasm":
                ctype = "application/wasm"
            elif not ctype:
                ctype = "application/octet-stream"

            raw = target.read_bytes()
            self.send_response(200)
            self._send_common_headers(ctype, len(raw))
            self.end_headers()
            self.wfile.write(raw)

        def do_POST(self) -> None:
            path = urllib.parse.urlsplit(self.path).path
            if path == "/api/godmode/chat":
                payload, ok = self._read_json()
                if not ok or payload is None:
                    return
                status, data = service.handle_chat(payload)
                self._send_json(status, data)
                return

            if path == "/api/godmode/critic":
                payload, ok = self._read_json()
                if not ok or payload is None:
                    return
                status, data = service.handle_critic(payload)
                self._send_json(status, data)
                return

            if path == "/api/deepgram/stt":
                raw, ok = self._read_body(MAX_AUDIO_BYTES)
                if not ok or raw is None:
                    return
                status, data = service.handle_deepgram_stt(raw, self.headers.get("Content-Type") or "")
                self._send_json(status, data)
                return

            if path == "/api/deepgram/tts":
                payload, ok = self._read_json()
                if not ok or payload is None:
                    return
                status, ctype, out = service.handle_deepgram_tts(payload)
                if ctype.startswith("application/json") and isinstance(out, dict):
                    self._send_json(status, out)
                else:
                    body = out if isinstance(out, bytes) else b""
                    self.send_response(status)
                    self._send_common_headers(ctype, len(body))
                    self.end_headers()
                    self.wfile.write(body)
                return

            if path == "/api/m3u/check":
                payload, ok = self._read_json()
                if not ok or payload is None:
                    return
                status, data = service.handle_m3u_check(payload)
                self._send_json(status, data)
                return

            if path == "/api/m3u/fetch":
                payload, ok = self._read_json()
                if not ok or payload is None:
                    return
                status, data = service.handle_m3u_fetch(payload)
                self._send_json(status, data)
                return

            self._send_json(404, {"ok": False, "code": "NOT_FOUND", "message": "Bilinmeyen API uç noktası."})

    return GatewayHandler


def create_server(
    host: str = "127.0.0.1",
    port: int = 8787,
    docs_dir: Path = DEFAULT_DOCS_DIR,
    env: dict[str, str] | None = None,
    urlopen_fn: Callable[..., Any] | None = None,
) -> tuple[ThreadingHTTPServer, GodModeGatewayService]:
    service = GodModeGatewayService(env=env, urlopen_fn=urlopen_fn)
    handler = make_handler(service, docs_dir)
    server = ThreadingHTTPServer((host, port), handler)
    return server, service


def parse_args(argv: list[str] | None = None, environ: dict[str, str] | None = None) -> argparse.Namespace:
    """CLI bayrakları ortam değişkenlerinin önüne geçer (README: `--host` / `--port`)."""
    env = environ if environ is not None else dict(os.environ)
    parser = argparse.ArgumentParser(description="CLASS GodMode ağ geçidi ve statik `docs/` sunucusu")
    parser.add_argument("--host", default=env.get("GODMODE_HOST") or "127.0.0.1", help="Dinlenecek adres (varsayılan 127.0.0.1)")
    parser.add_argument("--port", type=int, default=env_int(env, "GODMODE_PORT", 8787, minimum=0), help="Dinlenecek port (varsayılan 8787)")
    args = parser.parse_args(argv)
    if not 0 <= args.port <= 65535:
        parser.error("--port 0-65535 arasında olmalı")
    return args


def main(argv: list[str] | None = None) -> None:
    load_dotenv(ROOT_DIR / ".env")
    args = parse_args(argv)
    server, _ = create_server(host=args.host, port=args.port, docs_dir=DEFAULT_DOCS_DIR)
    # Port 0 verildiyse işletim sisteminin seçtiği gerçek port yazılır (Node sunucusu bunu beklemeden de çalışır).
    print(f"CLASS GodMode Gateway hazir: http://{args.host}:{server.server_address[1]}/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
