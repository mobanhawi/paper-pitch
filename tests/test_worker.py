"""Unit tests for the Python Worker's Vision parser and Cloudflare Access JWT validator."""

from __future__ import annotations

import asyncio
import base64
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from access import AccessAuthError, verify_access_jwt  # noqa: E402
from scanner import extract_json_object, normalize_scan_result  # noqa: E402


def _make_fake_jwt(header: dict, payload: dict, sig: bytes = b"fakesig") -> str:
    def b64(data: bytes) -> str:
        return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

    return ".".join(
        [
            b64(json.dumps(header).encode("utf-8")),
            b64(json.dumps(payload).encode("utf-8")),
            b64(sig),
        ]
    )


class ScannerTests(unittest.TestCase):
    def test_extracts_fenced_json_and_normalizes(self) -> None:
        llm_reply = """Here are the teams I read:
```json
{
  "teams": [
    {
      "name": "Blue Lightning",
      "players": [
        {"rawName": "Mesi", "pos": "rw", "x": 80, "y": 42},
        {"rawName": "Alisson", "pos": "GK", "x": 50, "y": 8}
      ]
    },
    {
      "name": "Red Sharks",
      "players": [
        {"rawName": "Halnd", "pos": "ST", "x": 50, "y": 58},
        {"rawName": "Super Leo", "pos": "invalid_pos", "x": 150, "y": -10}
      ]
    }
  ]
}
```"""
        parsed = extract_json_object(llm_reply)
        normalized = normalize_scan_result(parsed)

        self.assertEqual(len(normalized["teams"]), 2)
        self.assertEqual(normalized["teams"][0]["name"], "Blue Lightning")
        self.assertEqual(normalized["teams"][0]["players"][0]["pos"], "RW")
        # Invalid pos becomes "" (Go-Wasm infers from pitch coordinates); coords clamped to 4..96
        leo = normalized["teams"][1]["players"][1]
        self.assertEqual(leo["pos"], "")
        self.assertEqual(leo["x"], 96.0)
        self.assertEqual(leo["y"], 4.0)

    def test_rejects_empty_scan(self) -> None:
        with self.assertRaises(ValueError):
            normalize_scan_result({"teams": [{"name": "A", "players": []}]})


class AccessJwtTests(unittest.TestCase):
    def test_valid_jwt_passes(self) -> None:
        token = _make_fake_jwt(
            {"alg": "RS256", "kid": "key-1"},
            {
                "iss": "https://myfamily.cloudflareaccess.com",
                "aud": ["aud-123"],
                "email": "dad@example.com",
                "exp": 2000,
                "nbf": 900,
            },
        )

        async def fake_fetch(_url: str) -> list[dict]:
            return [{"kid": "key-1", "kty": "RSA"}]

        async def fake_verify(_jwk: dict, _data: bytes, _sig: bytes) -> bool:
            return True

        claims = asyncio.run(
            verify_access_jwt(
                token,
                "https://myfamily.cloudflareaccess.com",
                "aud-123",
                fetch_jwks=fake_fetch,
                verify_sig=fake_verify,
                now=1000,
            )
        )
        self.assertEqual(claims["email"], "dad@example.com")

    def test_expired_jwt_rejected(self) -> None:
        token = _make_fake_jwt(
            {"alg": "RS256", "kid": "key-1"},
            {
                "iss": "https://myfamily.cloudflareaccess.com",
                "aud": ["aud-123"],
                "exp": 999,
            },
        )
        with self.assertRaises(AccessAuthError):
            asyncio.run(
                verify_access_jwt(
                    token,
                    "https://myfamily.cloudflareaccess.com",
                    "aud-123",
                    now=1000,
                )
            )

    def test_wrong_aud_rejected(self) -> None:
        token = _make_fake_jwt(
            {"alg": "RS256", "kid": "key-1"},
            {
                "iss": "https://myfamily.cloudflareaccess.com",
                "aud": ["wrong-aud"],
                "exp": 2000,
            },
        )
        with self.assertRaises(AccessAuthError):
            asyncio.run(
                verify_access_jwt(
                    token,
                    "https://myfamily.cloudflareaccess.com",
                    "aud-123",
                    now=1000,
                )
            )


if __name__ == "__main__":
    unittest.main()
