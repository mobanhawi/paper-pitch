"""Stateless Cloudflare Access JWT verification (RS256 via WebCrypto in Workers)."""

from __future__ import annotations

import base64
import json
import time
from typing import Any, Awaitable, Callable

# In-isolate ephemeral cache of public JWKs (resets naturally when isolate recycles; no external storage).
_JWKS_CACHE: dict[str, tuple[float, list[dict[str, Any]]]] = {}
_JWKS_TTL_SECONDS = 300.0


class AccessAuthError(Exception):
    """Raised when a Cloudflare Access JWT is missing, expired, or invalid."""


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def parse_jwt(token: str) -> tuple[dict[str, Any], dict[str, Any], bytes, bytes]:
    """Parse a compact JWS into (header, payload, signing_input, signature_bytes)."""
    parts = token.strip().split(".")
    if len(parts) != 3:
        raise AccessAuthError("Malformed Cf-Access-Jwt-Assertion token")
    try:
        header = json.loads(_b64url_decode(parts[0]).decode("utf-8"))
        payload = json.loads(_b64url_decode(parts[1]).decode("utf-8"))
        signature = _b64url_decode(parts[2])
    except Exception as exc:
        raise AccessAuthError(f"Unable to decode Access JWT: {exc}") from exc

    if header.get("alg") != "RS256":
        raise AccessAuthError(f"Unsupported Access JWT algorithm: {header.get('alg')}")

    signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
    return header, payload, signing_input, signature


def validate_claims(
    payload: dict[str, Any],
    team_domain: str,
    expected_aud: str,
    now: float | None = None,
) -> dict[str, Any]:
    """Validate iss, aud, exp, and nbf claims on a Cloudflare Access JWT."""
    ts = time.time() if now is None else now
    expected_iss = team_domain.rstrip("/")

    iss = str(payload.get("iss") or "").rstrip("/")
    if iss != expected_iss:
        raise AccessAuthError("Access JWT issuer mismatch")

    aud = payload.get("aud")
    aud_list = aud if isinstance(aud, list) else [aud]
    if expected_aud not in aud_list:
        raise AccessAuthError("Access JWT audience (AUD) mismatch")

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or ts >= float(exp):
        raise AccessAuthError("Access JWT has expired")

    nbf = payload.get("nbf")
    if isinstance(nbf, (int, float)) and ts + 30 < float(nbf):
        raise AccessAuthError("Access JWT is not yet valid")

    return payload


async def _fetch_jwks_workers(certs_url: str) -> list[dict[str, Any]]:
    """Fetch public JWKs from Cloudflare Access using the Workers runtime fetch API."""
    from js import fetch as js_fetch  # type: ignore[import-not-found]

    resp = await js_fetch(certs_url)
    if not resp.ok:
        raise AccessAuthError(f"Failed to fetch Access certs ({resp.status})")
    raw = await resp.text()
    data = json.loads(raw)
    keys = data.get("keys")
    if not isinstance(keys, list) or not keys:
        raise AccessAuthError("No public signing keys returned by Cloudflare Access")
    return keys


async def _verify_rs256_webcrypto(
    jwk: dict[str, Any], signing_input: bytes, signature: bytes
) -> bool:
    """Verify an RS256 JWS signature using the Workers runtime WebCrypto API."""
    from js import Uint8Array, crypto  # type: ignore[import-not-found]
    from pyodide.ffi import to_js  # type: ignore[import-not-found]

    algo = to_js({"name": "RSASSA-PKCS1-v1_5", "hash": "SHA-256"})
    js_jwk = to_js(jwk)
    key = await crypto.subtle.importKey("jwk", js_jwk, algo, False, to_js(["verify"]))

    sig_arr = Uint8Array.new(len(signature))
    sig_arr.assign(signature)
    data_arr = Uint8Array.new(len(signing_input))
    data_arr.assign(signing_input)

    ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sig_arr, data_arr)
    return bool(ok)


async def verify_access_jwt(
    token: str | None,
    team_domain: str,
    expected_aud: str,
    *,
    fetch_jwks: Callable[[str], Awaitable[list[dict[str, Any]]]] | None = None,
    verify_sig: Callable[[dict[str, Any], bytes, bytes], Awaitable[bool]] | None = None,
    now: float | None = None,
) -> dict[str, Any]:
    """Verify Cloudflare Access JWT claims + RS256 signature against team JWKs."""
    if not token:
        raise AccessAuthError("Missing Cf-Access-Jwt-Assertion header")

    header, payload, signing_input, signature = parse_jwt(token)
    validate_claims(payload, team_domain, expected_aud, now=now)

    kid = header.get("kid")
    certs_url = f"{team_domain.rstrip('/')}/cdn-cgi/access/certs"

    ts = time.time() if now is None else now
    cached = _JWKS_CACHE.get(certs_url)
    keys: list[dict[str, Any]] | None = None
    if cached and (ts - cached[0]) < _JWKS_TTL_SECONDS:
        keys = cached[1]

    fetcher = fetch_jwks or _fetch_jwks_workers
    verifier = verify_sig or _verify_rs256_webcrypto

    if keys is None:
        keys = await fetcher(certs_url)
        _JWKS_CACHE[certs_url] = (ts, keys)

    matching = [k for k in keys if not kid or k.get("kid") == kid]
    # Handle key rotation: refresh once if kid not found in cached JWKs
    if not matching and cached is not None:
        keys = await fetcher(certs_url)
        _JWKS_CACHE[certs_url] = (ts, keys)
        matching = [k for k in keys if not kid or k.get("kid") == kid]

    if not matching:
        raise AccessAuthError("Signing key (kid) not found in Cloudflare Access JWKs")

    for jwk in matching:
        if await verifier(jwk, signing_input, signature):
            return payload

    raise AccessAuthError("Invalid Cloudflare Access JWT signature")
