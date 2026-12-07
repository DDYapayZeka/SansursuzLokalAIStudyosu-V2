#!/usr/bin/env python3
"""Unit & integration tests for Class Chat M3U channel checker endpoints."""

from __future__ import annotations

import io
import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "server"))

import godmode_gateway as gw  # noqa: E402


class FakeResponse:
    def __init__(self, body: bytes, status: int = 200, content_type: str = "application/vnd.apple.mpegurl"):
        self._body = body
        self.status = status
        self.headers = {"Content-Type": content_type}

    def read(self, n: int = -1) -> bytes:
        return self._body if n < 0 else self._body[:n]

    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, *args: object) -> bool:
        return False


class M3UCheckerUnitTests(unittest.TestCase):
    def test_ssrf_blocks_private_loopback_and_non_http(self) -> None:
        for bad in [
            "http://127.0.0.1/stream.m3u8",
            "http://localhost:8080/a.m3u",
            "http://169.254.169.254/latest/meta-data",
            "http://192.168.1.10/list.m3u",
            "http://10.0.0.5/tv.m3u8",
            "file:///etc/passwd",
            "javascript:alert(1)",
        ]:
            ok, reason = gw.validate_public_http_url(bad, resolve_dns=False)
            self.assertFalse(ok, f"Should block {bad}")
            self.assertTrue(reason)

        ok, _ = gw.validate_public_http_url("https://streams.example.com/live/ch1.m3u8", resolve_dns=False)
        self.assertTrue(ok)

    def test_handle_m3u_check_parallel_head_fallback_and_errors(self) -> None:
        def fake_urlopen(req: urllib.request.Request, timeout: float = 5.0) -> FakeResponse:
            url = req.full_url
            method = req.get_method()
            if "ok-head" in url:
                return FakeResponse(b"", status=200, content_type="application/vnd.apple.mpegurl")
            if "range-fallback" in url:
                if method == "HEAD":
                    raise urllib.error.HTTPError(url, 405, "Method Not Allowed", {}, io.BytesIO(b""))
                self.assertEqual(req.get_header("Range"), "bytes=0-1023")
                return FakeResponse(b"#EXTM3U\n#EXT-X-VERSION:3\n", status=206)
            if "not-found" in url:
                raise urllib.error.HTTPError(url, 404, "Not Found", {}, io.BytesIO(b""))
            if "timeout" in url:
                raise TimeoutError("timed out")
            raise RuntimeError("unexpected")

        svc = gw.GodModeGatewayService(env={}, urlopen_fn=fake_urlopen)
        status, data = svc.handle_m3u_check({
            "urls": [
                "https://cdn.example.com/ok-head.m3u8",
                "https://cdn.example.com/range-fallback.m3u8",
                "https://cdn.example.com/not-found.m3u8",
                "https://cdn.example.com/timeout.m3u8",
                "http://127.0.0.1/blocked.m3u8",
            ],
            "timeout": 3,
            "workers": 4,
        })
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["total"], 5)
        self.assertEqual(data["working"], 2)
        self.assertEqual(data["broken"], 3)

        by_url = {r["url"]: r for r in data["results"]}
        self.assertTrue(by_url["https://cdn.example.com/ok-head.m3u8"]["ok"])
        self.assertTrue(by_url["https://cdn.example.com/range-fallback.m3u8"]["ok"])
        self.assertTrue(by_url["https://cdn.example.com/range-fallback.m3u8"]["isHls"])
        self.assertEqual(by_url["https://cdn.example.com/not-found.m3u8"]["status"], 404)
        self.assertIn("Zaman aşımı", by_url["https://cdn.example.com/timeout.m3u8"]["error"])
        self.assertFalse(by_url["http://127.0.0.1/blocked.m3u8"]["ok"])

    def test_handle_m3u_fetch_success_and_size_limit(self) -> None:
        sample = b"#EXTM3U\n#EXTINF:-1,Kanal 1\nhttps://cdn.example.com/1.m3u8\n"

        def fake_urlopen(req: urllib.request.Request, timeout: float = 10.0) -> FakeResponse:
            if "huge" in req.full_url:
                return FakeResponse(b"A" * (gw.MAX_M3U_BYTES + 10), status=200)
            return FakeResponse(sample, status=200)

        svc = gw.GodModeGatewayService(env={}, urlopen_fn=fake_urlopen)
        status, data = svc.handle_m3u_fetch({"url": "https://cdn.example.com/playlist.m3u"})
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertIn("#EXTM3U", data["text"])

        status2, data2 = svc.handle_m3u_fetch({"url": "https://cdn.example.com/huge.m3u"})
        self.assertEqual(status2, 413)
        self.assertEqual(data2["code"], "PLAYLIST_TOO_LARGE")

        status3, data3 = svc.handle_m3u_fetch({"url": "http://192.168.1.1/local.m3u"})
        self.assertEqual(status3, 400)
        self.assertEqual(data3["code"], "INVALID_URL")

    def test_live_http_roundtrip_m3u_endpoints_and_static_module(self) -> None:
        def fake_urlopen(req: urllib.request.Request, timeout: float = 5.0) -> FakeResponse:
            return FakeResponse(b"#EXTM3U\n", status=200)

        server, _ = gw.create_server("127.0.0.1", 0, urlopen_fn=fake_urlopen)
        port = server.server_address[1]
        th = threading.Thread(target=server.serve_forever, daemon=True)
        th.start()
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/m3u-ui.js?v=1", timeout=5) as r:
                self.assertEqual(r.status, 200)
                self.assertIn(b"defterM3U", r.read())

            req = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/m3u/check",
                data=json.dumps({"urls": ["https://cdn.example.com/live.m3u8"]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5) as r:
                self.assertEqual(r.status, 200)
                body = json.loads(r.read().decode("utf-8"))
                self.assertTrue(body["ok"])
                self.assertEqual(body["working"], 1)
        finally:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    unittest.main()
