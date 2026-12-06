"""Unit and live HTTP integration tests for `server/godmode_gateway.py`."""

from __future__ import annotations

import io
import json
import re
import socket
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from server.godmode_gateway import (
    MAX_CONTEXT_BYTES,
    ROOT_DIR,
    GodModeGatewayService,
    create_server,
    load_dotenv,
    sanitize_context_files,
    scrub_secrets,
)


class _FakeResponse:
    def __init__(self, body: bytes) -> None:
        self._body = body

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> _FakeResponse:
        return self

    def __exit__(self, *args: object) -> None:
        return None


class GodModeServiceUnitTests(unittest.TestCase):
    def test_load_dotenv_does_not_overwrite_existing_env(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            env_file = Path(td) / ".env"
            env_file.write_text(
                "# comment\nGEMINI_API_KEY=from_file\nGROQ_API_KEY='quoted_val'\n",
                encoding="utf-8",
            )
            env = {"GEMINI_API_KEY": "already_set"}
            load_dotenv(env_file, env)
            self.assertEqual(env["GEMINI_API_KEY"], "already_set")
            self.assertEqual(env["GROQ_API_KEY"], "quoted_val")

    def test_get_providers_never_leaks_secrets(self) -> None:
        secret = "AIzaSyFakeSecretValueForTesting12345"
        groq_secret = "gsk_FakeSecretValueForTesting123456"
        dg_secret = "dg_FakeDeepgramSecretToken12345678"
        svc = GodModeGatewayService(
            env={
                "GEMINI_API_KEY": secret,
                "GROQ_API_KEY": groq_secret,
                "DEEPGRAM_API_KEY": dg_secret,
            }
        )
        status, body = svc.get_providers()
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        serialized = json.dumps(body)
        self.assertNotIn(secret, serialized)
        self.assertNotIn(groq_secret, serialized)
        self.assertNotIn(dg_secret, serialized)
        by_id = {p["id"]: p for p in body["providers"]}
        self.assertTrue(by_id["gemini"]["configured"])
        self.assertTrue(by_id["groq"]["configured"])
        self.assertFalse(by_id["openai"]["configured"])
        self.assertTrue(body["deepgram"]["configured"])

    def test_sanitize_context_files_truncates_over_limit(self) -> None:
        big = "A" * (MAX_CONTEXT_BYTES + 500)
        res = sanitize_context_files([{"name": "large.py", "content": big}])
        self.assertEqual(len(res), 1)
        self.assertLessEqual(len(res[0]["content"].encode("utf-8")), MAX_CONTEXT_BYTES + 100)
        self.assertIn("[kısaltıldı]", res[0]["content"])

    def test_chat_mock_workflows_and_context(self) -> None:
        svc = GodModeGatewayService(env={"GODMODE_ENABLE_MOCK": "true"})
        for wf, expected_marker in (
            ("code_gen", "```javascript"),
            ("code_explain", "Kod Açıklaması"),
            ("bug_fix", "Hata Analizi"),
            ("unit_test", "unittest.TestCase"),
        ):
            status, body = svc.handle_chat(
                {
                    "provider": "mock",
                    "workflow": wf,
                    "messages": [{"role": "user", "content": "Örnek istem"}],
                    "contextFiles": [{"name": "app.py", "content": "def f():\n    return 1"}],
                }
            )
            self.assertEqual(status, 200)
            self.assertTrue(body["ok"])
            self.assertIn(expected_marker, body["text"])

    def test_chat_quota_simulated_and_upstream_429_scrubbed(self) -> None:
        # 1) Offline quota test model
        svc_mock = GodModeGatewayService(env={})
        status, body = svc_mock.handle_chat(
            {
                "provider": "mock",
                "model": "mock-quota",
                "messages": [{"role": "user", "content": "Merhaba"}],
            }
        )
        self.assertEqual(status, 429)
        self.assertEqual(body["code"], "QUOTA_EXCEEDED")
        self.assertIn("mock", body["alternatives"])

        # 2) Mocked upstream 429 containing leaked secret in upstream response body
        secret = "gsk_SecretShouldBeRedacted123456"

        def failing_urlopen(_req: urllib.request.Request, timeout: int = 30) -> object:
            raise urllib.error.HTTPError(
                url="https://api.groq.com/openai/v1/chat/completions",
                code=429,
                msg="Too Many Requests",
                hdrs={},
                fp=io.BytesIO(f"Rate limit exceeded for {secret}".encode("utf-8")),
            )

        svc_upstream = GodModeGatewayService(
            env={"GROQ_API_KEY": secret},
            urlopen_fn=failing_urlopen,
        )
        status2, body2 = svc_upstream.handle_chat(
            {
                "provider": "groq",
                "messages": [{"role": "user", "content": "Test"}],
            }
        )
        self.assertEqual(status2, 429)
        self.assertEqual(body2["code"], "QUOTA_EXCEEDED")
        self.assertNotIn(secret, json.dumps(body2))

    def test_chat_upstream_error_scrubs_secrets_and_handles_timeout_and_missing_key(self) -> None:
        svc_no_key = GodModeGatewayService(env={})
        st_missing, b_missing = svc_no_key.handle_chat(
            {"provider": "gemini", "messages": [{"role": "user", "content": "Test"}]}
        )
        self.assertEqual(st_missing, 400)
        self.assertEqual(b_missing["code"], "MISSING_API_KEY")

        secret = "sk-SuperSecretOpenAIKey987654"

        def err_urlopen(_req: urllib.request.Request, timeout: int = 30) -> object:
            raise urllib.error.HTTPError(
                url="https://api.openai.com/v1/chat/completions",
                code=500,
                msg="Server Error",
                hdrs={},
                fp=io.BytesIO(f"Failure with key {secret}".encode("utf-8")),
            )

        svc_err = GodModeGatewayService(env={"OPENAI_API_KEY": secret}, urlopen_fn=err_urlopen)
        st_err, b_err = svc_err.handle_chat(
            {"provider": "openai", "messages": [{"role": "user", "content": "Test"}]}
        )
        self.assertEqual(st_err, 502)
        self.assertNotIn(secret, b_err["message"])
        self.assertIn("[GİZLİ_ANAHTAR]", b_err["message"])

        def timeout_urlopen(_req: urllib.request.Request, timeout: int = 30) -> object:
            raise socket.timeout("timed out")

        svc_to = GodModeGatewayService(env={"OPENAI_API_KEY": secret}, urlopen_fn=timeout_urlopen)
        st_to, b_to = svc_to.handle_chat(
            {"provider": "openai", "messages": [{"role": "user", "content": "Test"}]}
        )
        self.assertEqual(st_to, 504)
        self.assertEqual(b_to["code"], "TIMEOUT")

    def test_critic_endpoint(self) -> None:
        svc = GodModeGatewayService(env={})
        st_bad, _ = svc.handle_critic({"prompt": "   "})
        self.assertEqual(st_bad, 400)

        st_ok, body = svc.handle_critic(
            {"prompt": "Kod yaz", "workflow": "code_gen", "contextNames": ["index.html"]}
        )
        self.assertEqual(st_ok, 200)
        self.assertTrue(body["ok"])
        self.assertIn("index.html", body["improvedPrompt"])

    def test_deepgram_stt_and_tts_mock_and_mocked_upstream(self) -> None:
        svc_mock = GodModeGatewayService(env={})
        st_stt, b_stt = svc_mock.handle_deepgram_stt(
            json.dumps({"mockText": "Merhaba dünya"}).encode("utf-8"),
            "application/json",
        )
        self.assertEqual(st_stt, 200)
        self.assertEqual(b_stt["mode"], "mock")
        self.assertEqual(b_stt["transcript"], "Merhaba dünya")

        st_tts, ctype_tts, b_tts = svc_mock.handle_deepgram_tts({"text": "Selam"})
        self.assertEqual(st_tts, 200)
        self.assertEqual(ctype_tts, "application/json")
        self.assertEqual(b_tts["mode"], "browser-speech-fallback")

        # Mocked upstream Deepgram calls
        def dg_urlopen(req: urllib.request.Request, timeout: int = 30) -> _FakeResponse:
            if "/v1/listen" in req.full_url:
                return _FakeResponse(
                    json.dumps(
                        {"results": {"channels": [{"alternatives": [{"transcript": "ses metni"}]}]}}
                    ).encode("utf-8")
                )
            return _FakeResponse(b"ID3_FAKE_MP3")

        svc_live = GodModeGatewayService(env={"DEEPGRAM_API_KEY": "dg_live_fake_123456"}, urlopen_fn=dg_urlopen)
        st2, b2 = svc_live.handle_deepgram_stt(b"WEBM_BYTES", "audio/webm")
        self.assertEqual(st2, 200)
        self.assertEqual(b2["mode"], "deepgram")
        self.assertEqual(b2["transcript"], "ses metni")

        st3, ctype3, b3 = svc_live.handle_deepgram_tts({"text": "Merhaba"})
        self.assertEqual(st3, 200)
        self.assertEqual(ctype3, "audio/mpeg")
        self.assertEqual(b3, b"ID3_FAKE_MP3")


class GodModeHttpIntegrationTests(unittest.TestCase):
    def test_live_http_roundtrip_static_headers_and_api(self) -> None:
        server, _ = create_server(host="127.0.0.1", port=0, env={"GODMODE_ENABLE_MOCK": "true"})
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{port}"
        try:
            # Static index & COOP/COEP headers
            with urllib.request.urlopen(f"{base}/index.html", timeout=5) as r:
                self.assertEqual(r.status, 200)
                self.assertEqual(r.headers.get("Cross-Origin-Opener-Policy"), "same-origin")
                self.assertEqual(r.headers.get("Cross-Origin-Embedder-Policy"), "credentialless")
                html = r.read().decode("utf-8")
                self.assertIn("godmode.js", html)
                self.assertIn("godmode.css", html)

            with urllib.request.urlopen(f"{base}/godmode.js", timeout=5) as r_js:
                self.assertEqual(r_js.status, 200)
                self.assertIn("defterGodmode", r_js.read().decode("utf-8"))

            with urllib.request.urlopen(f"{base}/api/godmode/providers", timeout=5) as r_prov:
                prov = json.loads(r_prov.read().decode("utf-8"))
                self.assertTrue(prov["ok"])

            chat_req = urllib.request.Request(
                f"{base}/api/godmode/chat",
                data=json.dumps(
                    {
                        "provider": "mock",
                        "workflow": "chat",
                        "messages": [{"role": "user", "content": "HTTP test"}],
                    }
                ).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(chat_req, timeout=5) as r_chat:
                chat_data = json.loads(r_chat.read().decode("utf-8"))
                self.assertTrue(chat_data["ok"])
                self.assertEqual(chat_data["provider"], "mock")

            critic_req = urllib.request.Request(
                f"{base}/api/godmode/critic",
                data=json.dumps({"prompt": "Kodu incele", "workflow": "code_explain"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(critic_req, timeout=5) as r_crit:
                crit_data = json.loads(r_crit.read().decode("utf-8"))
                self.assertTrue(crit_data["ok"])
        finally:
            server.shutdown()
            server.server_close()

    def test_no_hardcoded_api_keys_in_source(self) -> None:
        patterns = (
            re.compile(r"AIza[0-9A-Za-z\-_]{20,}"),
            re.compile(r"gsk_[0-9A-Za-z\-_]{20,}"),
            re.compile(r"sk-[0-9A-Za-z\-_]{20,}"),
            re.compile(r"hf_[0-9A-Za-z\-_]{20,}"),
        )
        for folder in (ROOT_DIR / "docs", ROOT_DIR / "server"):
            for path in folder.rglob("*"):
                if not path.is_file() or path.suffix not in (".html", ".js", ".css", ".py", ".md"):
                    continue
                content = path.read_text(encoding="utf-8", errors="ignore")
                for pat in patterns:
                    self.assertIsNone(
                        pat.search(content),
                        msg=f"Potential hardcoded API key pattern found in {path}",
                    )


if __name__ == "__main__":
    unittest.main()
