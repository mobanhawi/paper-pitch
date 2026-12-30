"""Cloudflare Python Worker entrypoint for Paper Soccer Simulator.

Stateless architecture:
- Static frontend + Go-Wasm (`./public`) are served directly by Cloudflare Static Assets.
- Only `/api/*` hits this Worker.
- `POST /api/scan` verifies Cloudflare Access JWT (when configured), sends the compressed
  paper image in memory to Cloudflare Workers AI, returns normalized team JSON, and
  immediately discards the image (zero storage).
"""

from __future__ import annotations

import json
from typing import Any
from urllib.parse import urlparse

from workers import Response, WorkerEntrypoint

from access import AccessAuthError, verify_access_jwt
from scanner import build_vision_messages, extract_json_object, normalize_scan_result

DEFAULT_VISION_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct"
MAX_IMAGE_DATA_URL_BYTES = 4 * 1024 * 1024  # 4 MB safety ceiling


def _json_response(body: dict[str, Any], status: int = 200) -> Response:
    return Response(
        json.dumps(body),
        status=status,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
        },
    )


def _extract_model_text(ai_result: Any) -> str:
    """Handle both OpenAI-style `choices` and Workers AI `response` payloads."""
    if hasattr(ai_result, "to_py"):
        ai_result = ai_result.to_py()

    if isinstance(ai_result, str):
        return ai_result

    if isinstance(ai_result, dict):
        if isinstance(ai_result.get("response"), str):
            return ai_result["response"]
        if isinstance(ai_result.get("response"), dict):
            return json.dumps(ai_result["response"])
        choices = ai_result.get("choices")
        if isinstance(choices, list) and choices:
            msg = choices[0].get("message", {})
            content = msg.get("content")
            if isinstance(content, str):
                return content
    return json.dumps(ai_result)


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        path = urlparse(str(request.url)).path
        method = str(request.method).upper()

        if path == "/api/health" and method == "GET":
            team_domain = str(getattr(self.env, "ACCESS_TEAM_DOMAIN", "") or "").strip()
            aud = str(getattr(self.env, "ACCESS_AUD", "") or "").strip()
            model = str(getattr(self.env, "VISION_MODEL", DEFAULT_VISION_MODEL) or DEFAULT_VISION_MODEL)
            return _json_response(
                {
                    "status": "ok",
                    "stateless": True,
                    "visionModel": model,
                    "accessEnforced": bool(team_domain and aud),
                }
            )

        if path == "/api/scan":
            if method != "POST":
                return _json_response({"error": "Method not allowed"}, status=405)
            return await self._handle_scan(request)

        # Fallback to static assets (index.html, sim.wasm, players.min.json, etc.)
        return await self.env.ASSETS.fetch(request)

    async def _handle_scan(self, request) -> Response:
        # 1. Defense-in-depth Cloudflare Access JWT verification (when configured)
        team_domain = str(getattr(self.env, "ACCESS_TEAM_DOMAIN", "") or "").strip()
        aud = str(getattr(self.env, "ACCESS_AUD", "") or "").strip()
        if team_domain and aud:
            token = request.headers.get("Cf-Access-Jwt-Assertion")
            try:
                await verify_access_jwt(token, team_domain, aud)
            except AccessAuthError as exc:
                return _json_response({"error": f"Unauthorized: {exc}"}, status=401)

        # 2. Parse compressed image data URL from request JSON
        try:
            raw_body = await request.text()
            if len(raw_body.encode("utf-8")) > MAX_IMAGE_DATA_URL_BYTES:
                return _json_response(
                    {"error": "Image too large (max 4 MB after compression)."},
                    status=413,
                )
            body = json.loads(raw_body)
        except Exception:
            return _json_response({"error": "Invalid JSON body."}, status=400)

        image_data_url = str(body.get("imageDataUrl") or "").strip()
        if not image_data_url.startswith("data:image/"):
            return _json_response(
                {"error": "Expected imageDataUrl starting with 'data:image/'."},
                status=400,
            )

        # 3. Call Cloudflare Workers AI (vision model) in memory — zero storage
        model = str(getattr(self.env, "VISION_MODEL", DEFAULT_VISION_MODEL) or DEFAULT_VISION_MODEL)
        messages = build_vision_messages(image_data_url)

        try:
            from pyodide.ffi import to_js  # type: ignore[import-not-found]

            ai_input = to_js(
                {
                    "messages": messages,
                    "max_tokens": 1200,
                    "temperature": 0.1,
                }
            )
            ai_result = await self.env.AI.run(model, ai_input)
        except Exception as exc:
            err_msg = str(exc)
            if "429" in err_msg or "limit" in err_msg.lower() or "neuron" in err_msg.lower():
                return _json_response(
                    {
                        "error": (
                            "Daily Cloudflare Workers AI free limit (10,000 Neurons) reached. "
                            "Resets at 00:00 UTC — you can still edit or build teams manually!"
                        ),
                        "code": "QUOTA_EXCEEDED",
                    },
                    status=429,
                )
            return _json_response({"error": f"Vision scan failed: {err_msg}"}, status=502)

        # 4. Parse & validate structured JSON response
        try:
            raw_text = _extract_model_text(ai_result)
            parsed = extract_json_object(raw_text)
            normalized = normalize_scan_result(parsed)
        except Exception as exc:
            return _json_response(
                {"error": f"Could not read teams from paper: {exc}"},
                status=422,
            )

        return _json_response(normalized, status=200)
