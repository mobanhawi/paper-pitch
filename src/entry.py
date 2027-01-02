"""Cloudflare Python Worker + SQLite Durable Object entrypoint for El Tashkeela.

Public, zero-AI architecture:
- Static frontend + Go-Wasm (`./public`) served directly by Cloudflare Static Assets.
- Canonical 301 redirects from legacy/www domains to https://eltashkeela.com.
- `/api/rooms` & `/api/rooms/:code/ws` coordinate Live 1v1 Draft Rooms via
  the `MatchRoom` SQLite-backed Durable Object with Hibernatable WebSockets
  and Durable Object Alarms for turn timeouts and 24h TTL cleanup.
- `/api/telemetry` accepts strict zero-PII funnel events (`room_created`,
  `room_joined`, `draft_completed`, `sim_shared`, `landing_view`, `first_pick`,
  `sim_viewed`, `daily_completed`, `daily_shared`).
- `/api/og/squad.svg` serves a zero-external-fetch SVG OG preview card.
- Match simulations run 100% client-side in Go-Wasm using a server-issued
  deterministic PRNG seed so both players see the exact same match results.
"""

from __future__ import annotations

import json
import re
import secrets
import time
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from js import Object, WebSocketPair
from pyodide.ffi import to_js as _to_js
from workers import DurableObject, Response, WorkerEntrypoint

from game_registry import GAME_CATALOG, get_game_engine
from league_logic import (
    apply_league_action,
    apply_league_timeout,
    assign_league_seat,
    build_league_public_info,
    build_league_snapshot,
    create_league_state,
)
from platform_core import (
    GASOOS_CANONICAL_HOST,
    get_canonical_redirect_url,
    normalize_referrer_source,
    normalize_telemetry_path,
    render_gasoos_og_svg,
    resolve_asset_rewrite,
)
from room_logic import (
    CANONICAL_HOST,
    apply_action,
    apply_shilla_submit,
    apply_timeout,
    assign_seat,
    build_analytics_datapoint,
    build_public_info,
    build_shilla_public_view,
    build_snapshot,
    classify_device_bucket,
    compute_daily_visitor_id,
    create_room_state,
    create_shilla_state,
    generate_report_code,
    generate_room_code,
    generate_shilla_code,
    inject_report_og_meta,
    normalize_report_code,
    normalize_room_code,
    normalize_shilla_code,
    render_squad_og_svg,
    sanitize_city,
    sanitize_telemetry_event,
    validate_report_token,
)

ROOM_TTL_MS = 24 * 60 * 60 * 1000
REPORT_TTL_MS = 90 * 24 * 60 * 60 * 1000
MAX_WS_MESSAGE_BYTES = 16_384
MAX_POST_BODY_BYTES = 8_192
MAX_REPORT_BODY_BYTES = 16_384
MAX_TELEMETRY_BODY_BYTES = 2_048
MAX_WS_PER_ROOM = 50
REACTION_COOLDOWN_MS = 1_500
ROOM_PATH_RE = re.compile(r"^/api/rooms/([^/]+)(/ws)?$")
LEAGUE_PATH_RE = re.compile(r"^/api/leagues/([^/]+)(/ws)?$")
CREATE_GAME_ROOM_PATH_RE = re.compile(r"^/api/games/([a-z0-9_-]+)/rooms$")
GAME_ROOM_PATH_RE = re.compile(r"^/api/games/([a-z0-9_-]+)/rooms/([^/]+)(/ws)?$")
REPORT_API_PATH_RE = re.compile(r"^/api/reports/([^/]+)$")
REPORT_PAGE_PATH_RE = re.compile(r"^/r/([^/]+)/?$")
SHILLA_PATH_RE = re.compile(r"^/api/shilla/([^/]+)(/submit)?$")
PAGE_VIEW_MODES = {
    "/": "home",
    "/about": "about",
    "/faq": "faq",
    "/privacy": "privacy",
    "/guide": "guide",
    "/room": "1v1",
    "/league": "league",
    "/games": "hub",
    "/gasoos": "gasoos",
    "/r": "report",
    "/shilla": "shilla",
}


def _json_response(body: dict[str, Any], status: int = 200) -> Response:
    return Response(
        json.dumps(body),
        status=status,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
        },
    )


def _extract_country(request: Any) -> str:
    try:
        hdr = request.headers.get("cf-ipcountry")
        if hdr:
            return str(hdr)
    except Exception:
        pass
    try:
        cf_obj = getattr(request, "cf", None)
        country = getattr(cf_obj, "country", "") if cf_obj is not None else ""
        return str(country or "")
    except Exception:
        return ""


def _extract_city(request: Any) -> str:
    try:
        cf_obj = getattr(request, "cf", None)
        city = getattr(cf_obj, "city", "") if cf_obj is not None else ""
        return sanitize_city(str(city or ""))
    except Exception:
        return ""


def _extract_visitor_meta(request: Any, env: Any) -> dict[str, str]:
    try:
        ip = str(request.headers.get("cf-connecting-ip") or "")
    except Exception:
        ip = ""
    try:
        ua = str(request.headers.get("user-agent") or "")
    except Exception:
        ua = ""
    try:
        referer = str(request.headers.get("referer") or "")
    except Exception:
        referer = ""
    salt = str(getattr(env, "TELEMETRY_SALT", "") or "") if env is not None else ""
    return {
        "country": _extract_country(request),
        "city": _extract_city(request),
        "visitor_id": compute_daily_visitor_id(ip, ua, salt=salt),
        "device": classify_device_bucket(ua),
        "referrer": normalize_referrer_source(referer),
    }


def _write_analytics_point(
    env: Any,
    record: dict[str, Any],
    *,
    country: str = "",
    path: str = "",
    detail: str = "",
    visitor_id: str = "",
    city: str = "",
    device: str = "",
    referrer: str = "",
) -> None:
    analytics = getattr(env, "ANALYTICS", None) if env is not None else None
    if analytics is None:
        return
    try:
        dp = build_analytics_datapoint(
            record,
            country=country,
            path=path,
            detail=detail,
            visitor_id=visitor_id,
            city=city,
            device=device,
            referrer=referrer,
        )
        analytics.writeDataPoint(_to_js(dp, dict_converter=Object.fromEntries))
    except Exception as exc:
        print(f"analytics_engine_write_error: {exc}")


def _log_telemetry(
    event: str,
    *,
    env: Any = None,
    mode: str = "1v1",
    lang: str = "en",
    country: str = "",
    path: str = "",
    detail: str = "",
    visitor_id: str = "",
    city: str = "",
    device: str = "",
    referrer: str = "",
    **extra: Any,
) -> None:
    record = sanitize_telemetry_event({"event": event, "mode": mode, "lang": lang, **extra})
    if not record:
        return
    print(json.dumps(record, separators=(",", ":")))
    _write_analytics_point(
        env,
        record,
        country=country,
        path=path,
        detail=detail,
        visitor_id=visitor_id,
        city=city,
        device=device,
        referrer=referrer,
    )


def _get_websockets(ctx: Any) -> list[Any]:
    getter = getattr(ctx, "getWebSockets", None) or getattr(ctx, "get_websockets", None)
    if getter is None:
        return []
    return list(getter())


def _read_attachment(ws: Any) -> dict[str, Any]:
    raw = ws.deserializeAttachment()
    if raw is None:
        return {}
    if isinstance(raw, str):
        try:
            return json.loads(raw)
        except Exception:
            return {}
    if hasattr(raw, "to_py"):
        py_val = raw.to_py()
        if isinstance(py_val, dict):
            return py_val
    if isinstance(raw, dict):
        return raw
    return {}


class MatchRoom(DurableObject):
    """SQLite-backed Durable Object coordinating a single Live 1v1 Draft Room."""

    def __init__(self, ctx: Any, env: Any) -> None:
        super().__init__(ctx, env)
        self.ctx = ctx
        self.env = env
        self._state_cache: dict[str, Any] | None = None
        self.ctx.storage.sql.exec(
            """
            CREATE TABLE IF NOT EXISTS room_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                state_json TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """
        )

    def _load_state(self) -> dict[str, Any] | None:
        if self._state_cache is not None:
            return self._state_cache
        rows = list(
            self.ctx.storage.sql.exec(
                "SELECT state_json FROM room_state WHERE id = 1"
            ).toArray()
        )
        if not rows:
            return None
        row = rows[0]
        state_json = row.state_json if hasattr(row, "state_json") else row["state_json"]
        self._state_cache = json.loads(str(state_json))
        return self._state_cache

    def _schedule_next_alarm(self, room: dict[str, Any], now_ms: int) -> None:
        is_long_lived = room.get("kind") in {"short_report", "shilla_group"}
        ttl_ms = REPORT_TTL_MS if is_long_lived else ROOM_TTL_MS
        ttl_at = int(room.get("updatedAt") or now_ms) + ttl_ms
        deadline = room.get("turnDeadline")
        next_at = ttl_at
        if (
            not is_long_lived
            and deadline is not None
            and room.get("phase") in {"banning", "drafting", "captain"}
            and int(deadline) < ttl_at
        ):
            next_at = max(now_ms + 250, int(deadline) + 150)
        self.ctx.storage.setAlarm(next_at)

    def _save_state(self, room: dict[str, Any], *, touch_updated: bool = True) -> None:
        now_ms = int(time.time() * 1000)
        if touch_updated:
            room["updatedAt"] = now_ms
        self.ctx.storage.sql.exec(
            """
            INSERT INTO room_state (id, state_json, updated_at)
            VALUES (1, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                state_json = excluded.state_json,
                updated_at = excluded.updated_at
            """,
            json.dumps(room),
            int(room.get("updatedAt") or now_ms),
        )
        self._state_cache = room
        self._schedule_next_alarm(room, now_ms)

    def _presence(self) -> dict[str, Any]:
        red_online = False
        blue_online = False
        spectators = 0
        for ws in _get_websockets(self.ctx):
            att = _read_attachment(ws)
            role = att.get("role")
            if role == "red":
                red_online = True
            elif role == "blue":
                blue_online = True
            else:
                spectators += 1
        return {
            "redOnline": red_online,
            "blueOnline": blue_online,
            "spectatorCount": spectators,
        }

    def _broadcast_state(self, room: dict[str, Any]) -> None:
        presence = self._presence()
        now_ms = int(time.time() * 1000)
        for ws in _get_websockets(self.ctx):
            att = _read_attachment(ws)
            role = str(att.get("role") or "spectator")
            msg = json.dumps(
                {"type": "state", "room": build_snapshot(room, role, presence, now_ms=now_ms)}
            )
            try:
                ws.send(msg)
            except Exception:
                pass

    def _send_error(self, ws: Any, message: str) -> None:
        try:
            ws.send(json.dumps({"type": "error", "message": message}))
        except Exception:
            pass

    async def fetch(self, request: Any) -> Response:
        parsed = urlparse(str(request.url))
        path = parsed.path
        method = str(request.method).upper()

        # Internal HTTP endpoints invoked from the Worker entrypoint
        if path == "/internal/report-save" and method == "POST":
            body_text = await request.text()
            body = json.loads(body_text) if body_text else {}
            existing = self._load_state()
            if existing is not None and existing.get("kind") == "short_report":
                if existing.get("token") == body.get("token"):
                    self._save_state(existing, touch_updated=True)
                    return _json_response(
                        {
                            "code": existing.get("code"),
                            "teamA": existing.get("teamA"),
                            "teamB": existing.get("teamB"),
                            "numGames": existing.get("numGames"),
                        },
                        status=200,
                    )
                return _json_response({"error": "Code collision"}, status=409)
            record = {
                "kind": "short_report",
                "code": str(body.get("code") or ""),
                "token": str(body.get("token") or ""),
                "teamA": str(body.get("teamA") or "Blue Squad"),
                "teamB": str(body.get("teamB") or "Red Squad"),
                "numGames": int(body.get("numGames") or 100),
                "createdAt": int(time.time() * 1000),
            }
            self._save_state(record, touch_updated=True)
            return _json_response(
                {
                    "code": record["code"],
                    "teamA": record["teamA"],
                    "teamB": record["teamB"],
                    "numGames": record["numGames"],
                },
                status=201,
            )

        if path == "/internal/report-get" and method == "GET":
            record = self._load_state()
            if record is None or record.get("kind") != "short_report" or not record.get("token"):
                return _json_response({"exists": False, "error": "Report not found"}, status=404)
            return _json_response(
                {
                    "exists": True,
                    "code": record.get("code"),
                    "token": record.get("token"),
                    "teamA": record.get("teamA"),
                    "teamB": record.get("teamB"),
                    "numGames": record.get("numGames"),
                },
                status=200,
            )

        if path == "/internal/shilla-create" and method == "POST":
            existing = self._load_state()
            if existing is not None:
                return _json_response({"error": "Shilla code collision"}, status=409)
            body_text = await request.text()
            body = json.loads(body_text) if body_text else {}
            shilla = create_shilla_state(
                str(body.get("code") or ""),
                body.get("name"),
                creator_name=body.get("memberName") or body.get("creatorName"),
                member_id=body.get("memberId"),
            )
            self._save_state(shilla, touch_updated=True)
            return _json_response(build_shilla_public_view(shilla), status=201)

        if path == "/internal/shilla-get" and method == "GET":
            shilla = self._load_state()
            if shilla is None or shilla.get("kind") != "shilla_group":
                return _json_response({"exists": False, "error": "Shilla group not found"}, status=404)
            return _json_response(build_shilla_public_view(shilla), status=200)

        if path == "/internal/shilla-submit" and method == "POST":
            shilla = self._load_state()
            if shilla is None or shilla.get("kind") != "shilla_group":
                return _json_response({"exists": False, "error": "Shilla group not found"}, status=404)
            body_text = await request.text()
            body = json.loads(body_text) if body_text else {}
            res = apply_shilla_submit(shilla, body)
            if "error" in res:
                return _json_response({"error": res["error"]}, status=400)
            self._save_state(shilla, touch_updated=True)
            return _json_response(res, status=200)

        if path == "/internal/init" and method == "POST":
            existing = self._load_state()
            if existing is not None:
                return _json_response(build_public_info(existing, self._presence()), status=409)
            body_text = await request.text()
            body = json.loads(body_text) if body_text else {}
            code = str(body.get("code") or "")
            room = create_room_state(
                code,
                host_team_name=body.get("hostTeamName"),
                num_games=body.get("numGames", 100),
                draft_pool=body.get("draftPool", "all"),
                budget_cap=body.get("budgetCap", 0),
                turn_duration_ms=body.get("turnDurationMs", 25000),
                war_of_nerves=body.get("warOfNerves", True),
            )
            self._save_state(room)
            return _json_response(build_public_info(room, self._presence()), status=201)

        if path == "/internal/info" and method == "GET":
            room = self._load_state()
            if room is not None and apply_timeout(room):
                self._save_state(room, touch_updated=False)
            qs_info = parse_qs(parsed.query)
            viewer_tok = (qs_info.get("token", [""])[0] or "").strip()
            info = build_public_info(room, self._presence(), viewer_token=viewer_tok)
            return _json_response(info, status=200 if info["exists"] else 404)

        # WebSocket upgrade
        upgrade = str(request.headers.get("Upgrade") or "").lower()
        if upgrade != "websocket":
            return _json_response({"error": "Expected WebSocket upgrade"}, status=426)

        if len(self.ctx.getWebSockets()) >= MAX_WS_PER_ROOM:
            return _json_response({"error": "Room is at spectator capacity"}, status=429)

        room = self._load_state()
        if room is None:
            return _json_response({"error": "Room not found or expired"}, status=404)

        qs = parse_qs(parsed.query)
        raw_token = (qs.get("token", [""])[0] or "").strip()
        token = raw_token if 8 <= len(raw_token) <= 64 else secrets.token_hex(16)
        team_name = (qs.get("team", [""])[0] or "").strip() or None
        raw_seat = (qs.get("seat", [""])[0] or "").strip().lower()
        raw_role = (qs.get("role", [""])[0] or "").strip().lower()
        as_spectator = (
            raw_role == "spectator"
            or raw_seat == "spectator"
            or (qs.get("watch", [""])[0] or "").strip().lower() in {"1", "true", "yes"}
            or (qs.get("view", [""])[0] or "").strip().lower() in {"1", "true", "yes"}
            or (qs.get("viewer", [""])[0] or "").strip().lower() in {"1", "true", "yes"}
        )
        preferred_seat = raw_seat if raw_seat in {"red", "blue"} else None
        lang = (qs.get("lang", ["en"])[0] or "en").strip().lower()
        country = _extract_country(request)

        had_blue = room["seats"]["blue"] is not None
        had_red = room["seats"]["red"] is not None
        vmeta = _extract_visitor_meta(request, self.env)
        role = assign_seat(
            room,
            token,
            requested_team_name=team_name,
            preferred_seat=preferred_seat,
            as_spectator=as_spectator,
        )
        apply_timeout(room)

        if (role == "red" and not had_red) or (role == "blue" and not had_blue):
            _log_telemetry(
                "room_joined",
                env=self.env,
                mode="1v1",
                lang=lang,
                path="/room",
                matchNumber=room.get("matchNumber", 1),
                role="player",
                phase=room.get("phase"),
                pool=room.get("draftPool"),
                budgetCap=room.get("budgetCap", 0),
                warOfNerves=room.get("warOfNerves", True),
                source="online",
                **vmeta,
            )
        elif role == "spectator":
            _log_telemetry(
                "spectator_joined",
                env=self.env,
                mode="1v1",
                lang=lang,
                path="/room",
                detail="spectator",
                matchNumber=room.get("matchNumber", 1),
                role="spectator",
                phase=room.get("phase"),
                pool=room.get("draftPool"),
                budgetCap=room.get("budgetCap", 0),
                source="online",
                **vmeta,
            )

        client, server = WebSocketPair.new().object_values()
        self.ctx.acceptWebSocket(server)
        server.serializeAttachment(json.dumps({"token": token, "role": role, "lang": lang, "country": country}))

        self._save_state(room)
        self._broadcast_state(room)

        return Response(None, status=101, web_socket=client)

    async def webSocketMessage(self, ws: Any, message: Any) -> None:
        if not isinstance(message, str):
            return
        if len(message.encode("utf-8")) > MAX_WS_MESSAGE_BYTES:
            self._send_error(ws, "Message payload too large")
            return
        try:
            payload = json.loads(message)
        except Exception:
            self._send_error(ws, "Invalid JSON payload")
            return

        if not isinstance(payload, dict):
            return

        if payload.get("type") == "ping":
            try:
                ws.send(json.dumps({"type": "pong"}))
            except Exception:
                pass
            return

        room = self._load_state()
        if room is None:
            self._send_error(ws, "Room no longer exists")
            return

        att = _read_attachment(ws)
        role = str(att.get("role") or "spectator")
        att_lang = str(att.get("lang") or "en")
        att_country = str(att.get("country") or "")
        voter_tok = str(att.get("token") or "")
        if payload.get("type") in {"reaction", "viewer_chant"}:
            now_ms = int(time.time() * 1000)
            last_ms = int(att.get("lastReactionAt") or 0)
            if now_ms - last_ms < REACTION_COOLDOWN_MS:
                return
            att["lastReactionAt"] = now_ms
            try:
                ws.serializeAttachment(json.dumps(att))
            except Exception:
                pass
        prev_phase = room.get("phase")
        outcome = apply_action(room, role, payload, voter_id=voter_tok)
        kind = outcome.get("kind")

        if kind == "error":
            self._send_error(ws, str(outcome.get("message") or "Action rejected"))
        elif kind == "reaction":
            event_json = json.dumps(outcome["event"])
            for client in _get_websockets(self.ctx):
                try:
                    client.send(event_json)
                except Exception:
                    pass
        elif kind == "broadcast":
            if prev_phase == "drafting" and room.get("phase") in {"captain", "ready", "finished"}:
                _log_telemetry(
                    "draft_completed",
                    env=self.env,
                    mode="1v1",
                    lang=att_lang,
                    country=att_country,
                    path="/room",
                    numGames=room.get("numGames", 100),
                    matchNumber=room.get("matchNumber", 1),
                )
            if prev_phase != "finished" and room.get("phase") == "finished":
                _log_telemetry(
                    "sim_run",
                    env=self.env,
                    mode="1v1",
                    lang=att_lang,
                    country=att_country,
                    path="/room",
                    numGames=room.get("numGames", 100),
                    matchNumber=room.get("matchNumber", 1),
                )
            if payload.get("type") == "rematch":
                _log_telemetry(
                    "rematch_clicked",
                    env=self.env,
                    mode="1v1",
                    lang=att_lang,
                    country=att_country,
                    path="/room",
                    matchNumber=room.get("matchNumber", 1),
                )
            self._save_state(room)
            self._broadcast_state(room)

    async def webSocketClose(self, ws: Any, code: int, reason: str, was_clean: bool) -> None:
        room = self._load_state()
        if room is not None:
            self._broadcast_state(room)

    async def webSocketError(self, ws: Any, error: Any) -> None:
        try:
            ws.close(1011, "WebSocket error")
        except Exception:
            pass
        room = self._load_state()
        if room is not None:
            self._broadcast_state(room)

    async def alarm(self) -> None:
        now_ms = int(time.time() * 1000)
        room = self._load_state()
        if room is None:
            return

        updated_at = int(room.get("updatedAt") or now_ms)
        is_long_lived = room.get("kind") in {"short_report", "shilla_group"}
        ttl_ms = REPORT_TTL_MS if is_long_lived else ROOM_TTL_MS
        if now_ms >= updated_at + ttl_ms:
            for ws in _get_websockets(self.ctx):
                try:
                    ws.close(1000, "Room expired")
                except Exception:
                    pass
            self._state_cache = None
            await self.ctx.storage.deleteAll()
            return

        if is_long_lived:
            self._schedule_next_alarm(room, now_ms)
            return

        prev_phase = room.get("phase")
        changed = apply_timeout(room, now_ms=now_ms)
        if changed:
            if prev_phase == "drafting" and room.get("phase") in {"captain", "ready", "finished"}:
                _log_telemetry(
                    "draft_completed",
                    env=self.env,
                    mode="1v1",
                    path="/room",
                    numGames=room.get("numGames", 100),
                    matchNumber=room.get("matchNumber", 1),
                )
            if prev_phase != "finished" and room.get("phase") == "finished":
                _log_telemetry(
                    "sim_run",
                    env=self.env,
                    mode="1v1",
                    path="/room",
                    numGames=room.get("numGames", 100),
                    matchNumber=room.get("matchNumber", 1),
                )
            self._save_state(room, touch_updated=False)
            self._broadcast_state(room)
        else:
            self._schedule_next_alarm(room, now_ms)


class LeagueRoom(DurableObject):
    """SQLite-backed Durable Object coordinating a 5-Player Mini-League Room."""

    def __init__(self, ctx: Any, env: Any) -> None:
        super().__init__(ctx, env)
        self.ctx = ctx
        self.env = env
        self._state_cache: dict[str, Any] | None = None
        self.ctx.storage.sql.exec(
            """
            CREATE TABLE IF NOT EXISTS league_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                state_json TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """
        )

    def _load_state(self) -> dict[str, Any] | None:
        if self._state_cache is not None:
            return self._state_cache
        rows = list(
            self.ctx.storage.sql.exec(
                "SELECT state_json FROM league_state WHERE id = 1"
            ).toArray()
        )
        if not rows:
            return None
        row = rows[0]
        state_json = row.state_json if hasattr(row, "state_json") else row["state_json"]
        self._state_cache = json.loads(str(state_json))
        return self._state_cache

    def _schedule_next_alarm(self, league: dict[str, Any], now_ms: int) -> None:
        ttl_at = int(league.get("updatedAt") or now_ms) + ROOM_TTL_MS
        deadline = league.get("turnDeadline")
        next_at = ttl_at
        if deadline is not None and league.get("phase") == "drafting" and int(deadline) < ttl_at:
            next_at = max(now_ms + 250, int(deadline) + 150)
        self.ctx.storage.setAlarm(next_at)

    def _save_state(self, league: dict[str, Any], *, touch_updated: bool = True) -> None:
        now_ms = int(time.time() * 1000)
        if touch_updated:
            league["updatedAt"] = now_ms
        self.ctx.storage.sql.exec(
            """
            INSERT INTO league_state (id, state_json, updated_at)
            VALUES (1, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                state_json = excluded.state_json,
                updated_at = excluded.updated_at
            """,
            json.dumps(league),
            int(league.get("updatedAt") or now_ms),
        )
        self._state_cache = league
        self._schedule_next_alarm(league, now_ms)

    def _presence(self) -> tuple[set[int], int]:
        online: set[int] = set()
        spectators = 0
        for ws in _get_websockets(self.ctx):
            att = _read_attachment(ws)
            seat = att.get("seatIdx")
            if isinstance(seat, int):
                online.add(seat)
            else:
                spectators += 1
        return online, spectators

    def _broadcast_state(self, league: dict[str, Any]) -> None:
        online, spectators = self._presence()
        now_ms = int(time.time() * 1000)
        for ws in _get_websockets(self.ctx):
            att = _read_attachment(ws)
            seat = att.get("seatIdx")
            seat_idx = seat if isinstance(seat, int) else None
            msg = json.dumps(
                {
                    "type": "league_state",
                    "league": build_league_snapshot(
                        league, seat_idx, online, spectators, now_ms=now_ms
                    ),
                }
            )
            try:
                ws.send(msg)
            except Exception:
                pass

    def _send_error(self, ws: Any, message: str) -> None:
        try:
            ws.send(json.dumps({"type": "error", "message": message}))
        except Exception:
            pass

    async def fetch(self, request: Any) -> Response:
        parsed = urlparse(str(request.url))
        path = parsed.path
        method = str(request.method).upper()

        if path == "/internal/init" and method == "POST":
            existing = self._load_state()
            if existing is not None:
                online, _ = self._presence()
                return _json_response(build_league_public_info(existing, online), status=409)
            body_text = await request.text()
            body = json.loads(body_text) if body_text else {}
            code = str(body.get("code") or "")
            league = create_league_state(
                code,
                host_team_name=body.get("hostTeamName"),
                draft_format="5v5",
                draft_pool=str(body.get("draftPool") or "all"),
                budget_cap=body.get("budgetCap") or 0,
            )
            self._save_state(league)
            online, _ = self._presence()
            return _json_response(build_league_public_info(league, online), status=201)

        if path == "/internal/info" and method == "GET":
            league = self._load_state()
            if league is not None and apply_league_timeout(league):
                self._save_state(league, touch_updated=False)
            online, spectators = self._presence()
            qs_info = parse_qs(parsed.query)
            viewer_tok = (qs_info.get("token", [""])[0] or "").strip()
            info = build_league_public_info(league, online, spectators, viewer_token=viewer_tok)
            return _json_response(info, status=200 if info["exists"] else 404)

        upgrade = str(request.headers.get("Upgrade") or "").lower()
        if upgrade != "websocket":
            return _json_response({"error": "Expected WebSocket upgrade"}, status=426)

        if len(self.ctx.getWebSockets()) >= MAX_WS_PER_ROOM:
            return _json_response({"error": "League room is at spectator capacity"}, status=429)

        league = self._load_state()
        if league is None:
            return _json_response({"error": "League room not found or expired"}, status=404)

        qs = parse_qs(parsed.query)
        raw_token = (qs.get("token", [""])[0] or "").strip()
        token = raw_token if 8 <= len(raw_token) <= 64 else secrets.token_hex(16)
        team_name = (qs.get("team", [""])[0] or qs.get("teamName", [""])[0] or "").strip() or None
        raw_seat = (qs.get("seat", [""])[0] or "").strip().lower()
        raw_role = (qs.get("role", [""])[0] or "").strip().lower()
        as_spectator = (
            raw_role == "spectator"
            or raw_seat == "spectator"
            or (qs.get("watch", [""])[0] or "").strip().lower() in {"1", "true", "yes"}
            or (qs.get("view", [""])[0] or "").strip().lower() in {"1", "true", "yes"}
            or (qs.get("viewer", [""])[0] or "").strip().lower() in {"1", "true", "yes"}
        )
        preferred_seat: int | None = None
        if raw_seat.isdigit():
            cand = int(raw_seat)
            if 0 <= cand < 5:
                preferred_seat = cand
        lang = (qs.get("lang", ["en"])[0] or "en").strip().lower()
        country = _extract_country(request)

        before_claimed = sum(1 for s in league["seats"] if s is not None)
        vmeta = _extract_visitor_meta(request, self.env)
        seat_idx = assign_league_seat(
            league,
            token,
            requested_team_name=team_name,
            preferred_seat=preferred_seat,
            as_spectator=as_spectator,
        )
        apply_league_timeout(league)
        after_claimed = sum(1 for s in league["seats"] if s is not None)
        if after_claimed > before_claimed:
            _log_telemetry(
                "room_joined",
                env=self.env,
                mode="league",
                lang=lang,
                format=league.get("format"),
                path="/league",
                matchNumber=league.get("seasonNumber", 1),
                role="player",
                phase=league.get("phase"),
                pool=league.get("draftPool"),
                budgetCap=league.get("budgetCap", 0),
                source="online",
                **vmeta,
            )
        elif seat_idx is None:
            _log_telemetry(
                "spectator_joined",
                env=self.env,
                mode="league",
                lang=lang,
                format=league.get("format"),
                detail="spectator",
                path="/league",
                matchNumber=league.get("seasonNumber", 1),
                role="spectator",
                phase=league.get("phase"),
                pool=league.get("draftPool"),
                budgetCap=league.get("budgetCap", 0),
                source="online",
                **vmeta,
            )

        client, server = WebSocketPair.new().object_values()
        self.ctx.acceptWebSocket(server)
        server.serializeAttachment(json.dumps({"token": token, "seatIdx": seat_idx, "lang": lang, "country": country}))

        self._save_state(league)
        self._broadcast_state(league)

        return Response(None, status=101, web_socket=client)

    async def webSocketMessage(self, ws: Any, message: Any) -> None:
        if not isinstance(message, str):
            return
        if len(message.encode("utf-8")) > MAX_WS_MESSAGE_BYTES:
            self._send_error(ws, "Message payload too large")
            return
        try:
            payload = json.loads(message)
        except Exception:
            self._send_error(ws, "Invalid JSON payload")
            return
        if not isinstance(payload, dict):
            return
        if payload.get("type") == "ping":
            try:
                ws.send(json.dumps({"type": "pong"}))
            except Exception:
                pass
            return

        league = self._load_state()
        if league is None:
            self._send_error(ws, "League room no longer exists")
            return

        att = _read_attachment(ws)
        seat = att.get("seatIdx")
        seat_idx = seat if isinstance(seat, int) else None
        att_lang = str(att.get("lang") or "en")
        att_country = str(att.get("country") or "")
        voter_tok = str(att.get("token") or "")
        if payload.get("type") in {"reaction", "viewer_chant"}:
            now_ms = int(time.time() * 1000)
            last_ms = int(att.get("lastReactionAt") or 0)
            if now_ms - last_ms < REACTION_COOLDOWN_MS:
                return
            att["lastReactionAt"] = now_ms
            try:
                ws.serializeAttachment(json.dumps(att))
            except Exception:
                pass
        prev_phase = league.get("phase")
        outcome = apply_league_action(league, seat_idx, payload, voter_id=voter_tok)
        kind = outcome.get("kind")
        if kind == "error":
            self._send_error(ws, str(outcome.get("message") or "Action rejected"))
        elif kind == "reaction":
            event_json = json.dumps(outcome["event"])
            for client in _get_websockets(self.ctx):
                try:
                    client.send(event_json)
                except Exception:
                    pass
        elif kind == "broadcast":
            if prev_phase == "drafting" and league.get("phase") == "finished":
                _log_telemetry(
                    "draft_completed",
                    env=self.env,
                    mode="league",
                    lang=att_lang,
                    country=att_country,
                    format=league.get("format"),
                    path="/league",
                    matchNumber=league.get("seasonNumber", 1),
                )
            if prev_phase != "finished" and league.get("phase") == "finished":
                _log_telemetry(
                    "sim_run",
                    env=self.env,
                    mode="league",
                    lang=att_lang,
                    country=att_country,
                    format=league.get("format"),
                    path="/league",
                    matchNumber=league.get("seasonNumber", 1),
                )
            if payload.get("type") == "run_it_back":
                _log_telemetry(
                    "rematch_clicked",
                    env=self.env,
                    mode="league",
                    lang=att_lang,
                    country=att_country,
                    format=league.get("format"),
                    path="/league",
                    matchNumber=league.get("seasonNumber", 1),
                )
            self._save_state(league)
            self._broadcast_state(league)

    async def webSocketClose(self, ws: Any, code: int, reason: str, was_clean: bool) -> None:
        league = self._load_state()
        if league is not None:
            self._broadcast_state(league)

    async def webSocketError(self, ws: Any, error: Any) -> None:
        try:
            ws.close(1011, "WebSocket error")
        except Exception:
            pass
        league = self._load_state()
        if league is not None:
            self._broadcast_state(league)

    async def alarm(self) -> None:
        now_ms = int(time.time() * 1000)
        league = self._load_state()
        if league is None:
            return
        updated_at = int(league.get("updatedAt") or now_ms)
        if now_ms >= updated_at + ROOM_TTL_MS:
            for ws in _get_websockets(self.ctx):
                try:
                    ws.close(1000, "League expired")
                except Exception:
                    pass
            self._state_cache = None
            await self.ctx.storage.deleteAll()
            return
        prev_phase = league.get("phase")
        if apply_league_timeout(league, now_ms=now_ms):
            if prev_phase == "drafting" and league.get("phase") == "finished":
                _log_telemetry(
                    "draft_completed",
                    env=self.env,
                    mode="league",
                    format=league.get("format"),
                    path="/league",
                    matchNumber=league.get("seasonNumber", 1),
                )
            if prev_phase != "finished" and league.get("phase") == "finished":
                _log_telemetry(
                    "sim_run",
                    env=self.env,
                    mode="league",
                    format=league.get("format"),
                    path="/league",
                    matchNumber=league.get("seasonNumber", 1),
                )
            self._save_state(league, touch_updated=False)
            self._broadcast_state(league)
        else:
            self._schedule_next_alarm(league, now_ms)


class GameRoom(DurableObject):
    """Generic SQLite-backed Durable Object for registry-driven multiplayer games."""

    _TIMED_PHASES = frozenset({"reveal", "clues", "voting", "spy_guess"})

    def __init__(self, ctx: Any, env: Any) -> None:
        super().__init__(ctx, env)
        self.ctx = ctx
        self.env = env
        self._game_id: str | None = None
        self._state_cache: dict[str, Any] | None = None
        self.ctx.storage.sql.exec(
            """
            CREATE TABLE IF NOT EXISTS game_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                game_id TEXT NOT NULL,
                state_json TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """
        )

    def _load_state(self) -> tuple[str | None, dict[str, Any] | None]:
        if self._state_cache is not None and self._game_id is not None:
            return self._game_id, self._state_cache
        rows = list(
            self.ctx.storage.sql.exec(
                "SELECT game_id, state_json FROM game_state WHERE id = 1"
            ).toArray()
        )
        if not rows:
            return None, None
        row = rows[0]
        game_id = str(row.game_id if hasattr(row, "game_id") else row["game_id"])
        state_json = row.state_json if hasattr(row, "state_json") else row["state_json"]
        self._game_id = game_id
        self._state_cache = json.loads(str(state_json))
        return self._game_id, self._state_cache

    async def _schedule_next_alarm(self, state: dict[str, Any], now_ms: int) -> None:
        ttl_at = int(state.get("updatedAt") or now_ms) + ROOM_TTL_MS
        deadline = state.get("phaseDeadline")
        next_at = ttl_at
        if (
            deadline is not None
            and state.get("phase") in self._TIMED_PHASES
            and int(deadline) < ttl_at
        ):
            next_at = max(now_ms + 250, int(deadline) + 150)
        res = self.ctx.storage.setAlarm(next_at)
        if hasattr(res, "__await__"):
            await res

    async def _save_state(
        self, game_id: str, state: dict[str, Any], *, touch_updated: bool = True
    ) -> None:
        now_ms = int(time.time() * 1000)
        if touch_updated:
            state["updatedAt"] = now_ms
        self.ctx.storage.sql.exec(
            """
            INSERT INTO game_state (id, game_id, state_json, updated_at)
            VALUES (1, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                game_id = excluded.game_id,
                state_json = excluded.state_json,
                updated_at = excluded.updated_at
            """,
            game_id,
            json.dumps(state),
            int(state.get("updatedAt") or now_ms),
        )
        self._game_id = game_id
        self._state_cache = state
        await self._schedule_next_alarm(state, now_ms)

    def _resolve_seat_idx(
        self, engine: dict[str, Any], state: dict[str, Any], token: str
    ) -> int | None:
        finder = engine.get("find_seat_by_token")
        if callable(finder):
            return finder(state, token)
        return None

    def _presence(
        self,
        engine: dict[str, Any],
        state: dict[str, Any],
        *,
        exclude_tokens: set[str] | None = None,
    ) -> tuple[set[int], int]:
        online: set[int] = set()
        spectators = 0
        excluded = exclude_tokens or set()
        for ws in _get_websockets(self.ctx):
            att = _read_attachment(ws)
            token = str(att.get("token") or "")
            if token in excluded:
                continue
            seat_idx = self._resolve_seat_idx(engine, state, token)
            if isinstance(seat_idx, int):
                online.add(seat_idx)
            else:
                spectators += 1
        return online, spectators

    def _broadcast_state(
        self,
        game_id: str,
        engine: dict[str, Any],
        state: dict[str, Any],
        *,
        exclude_tokens: set[str] | None = None,
    ) -> None:
        excluded = exclude_tokens or set()
        online, spectators = self._presence(engine, state, exclude_tokens=excluded)
        now_ms = int(time.time() * 1000)
        for ws in _get_websockets(self.ctx):
            att = _read_attachment(ws)
            token = str(att.get("token") or "")
            if token in excluded:
                continue
            seat_idx = self._resolve_seat_idx(engine, state, token)
            msg = json.dumps(
                {
                    "type": "game_state",
                    "gameId": game_id,
                    "state": engine["build_snapshot"](
                        state, seat_idx, online, spectators, now_ms=now_ms
                    ),
                }
            )
            try:
                ws.send(msg)
            except Exception:
                pass

    def _log_phase_transitions(
        self,
        game_id: str,
        prev_phase: str | None,
        state: dict[str, Any],
        *,
        lang: str = "en",
        country: str = "",
    ) -> None:
        if game_id != "gasoos":
            return
        cur_phase = state.get("phase")
        round_num = int(state.get("roundNumber") or 1)
        if prev_phase != "reveal" and cur_phase == "reveal":
            _log_telemetry(
                "gasoos_round_started",
                env=self.env,
                mode="gasoos",
                lang=lang,
                country=country,
                path="/gasoos",
                matchNumber=round_num,
            )
        if prev_phase != "round_over" and cur_phase == "round_over":
            _log_telemetry(
                "gasoos_round_completed",
                env=self.env,
                mode="gasoos",
                lang=lang,
                country=country,
                path="/gasoos",
                matchNumber=round_num,
            )
            res = state.get("lastRoundResult") or {}
            outcome = str(res.get("outcome") or "")
            outcome_event = {
                "spies_escaped": "gasoos_spy_escaped",
                "shilla_caught_spy": "gasoos_spy_caught",
                "spy_stole_win": "gasoos_spy_stole_win",
            }.get(outcome)
            if outcome_event:
                _log_telemetry(
                    outcome_event,
                    env=self.env,
                    mode="gasoos",
                    lang=lang,
                    country=country,
                    path="/gasoos",
                    matchNumber=round_num,
                )

    def _send_error(self, ws: Any, message: str) -> None:
        try:
            ws.send(json.dumps({"type": "error", "message": message}))
        except Exception:
            pass

    async def fetch(self, request: Any) -> Response:
        parsed = urlparse(str(request.url))
        path = parsed.path
        method = str(request.method).upper()

        if path == "/internal/init" and method == "POST":
            existing_game_id, existing_state = self._load_state()
            if existing_state is not None and existing_game_id is not None:
                eng = get_game_engine(existing_game_id)
                if eng is not None:
                    online, _ = self._presence(eng, existing_state)
                    return _json_response(
                        eng["build_public_info"](existing_state, online), status=409
                    )
                return _json_response({"exists": True}, status=409)
            body_text = await request.text()
            body = json.loads(body_text) if body_text else {}
            game_id = str(body.get("gameId") or "").strip().lower()
            engine = get_game_engine(game_id)
            if engine is None:
                return _json_response({"error": "Unknown game"}, status=404)
            code = str(body.get("code") or "")
            state = engine["create_state"](
                code,
                host_name=body.get("hostName") or body.get("hostTeamName"),
                settings=body.get("settings"),
            )
            await self._save_state(game_id, state)
            online, _ = self._presence(engine, state)
            return _json_response(engine["build_public_info"](state, online), status=201)

        if path == "/internal/info" and method == "GET":
            game_id, state = self._load_state()
            if state is None or game_id is None:
                return _json_response({"exists": False}, status=404)
            engine = get_game_engine(game_id)
            if engine is None:
                return _json_response({"exists": False}, status=404)
            prev_phase = state.get("phase")
            if engine["apply_timeout"](state):
                self._log_phase_transitions(game_id, prev_phase, state)
                await self._save_state(game_id, state, touch_updated=False)
            online, _ = self._presence(engine, state)
            info = engine["build_public_info"](state, online)
            return _json_response(info, status=200 if info.get("exists") else 404)

        upgrade = str(request.headers.get("Upgrade") or "").lower()
        if upgrade != "websocket":
            return _json_response({"error": "Expected WebSocket upgrade"}, status=426)

        game_id, state = self._load_state()
        if state is None or game_id is None:
            return _json_response({"error": "Room not found or expired"}, status=404)
        engine = get_game_engine(game_id)
        if engine is None:
            return _json_response({"error": "Unsupported game engine"}, status=404)

        qs = parse_qs(parsed.query)
        raw_token = (qs.get("token", [""])[0] or "").strip()
        token = raw_token if 8 <= len(raw_token) <= 64 else secrets.token_hex(16)
        player_name = (
            qs.get("name", [""])[0]
            or qs.get("playerName", [""])[0]
            or qs.get("team", [""])[0]
            or ""
        ).strip() or None
        lang = (qs.get("lang", ["en"])[0] or "en").strip().lower()
        country = _extract_country(request)

        before_count = len(state.get("seats") or [])
        engine["assign_seat"](state, token, requested_name=player_name)
        prev_phase = state.get("phase")
        if engine["apply_timeout"](state):
            self._log_phase_transitions(game_id, prev_phase, state, lang=lang, country=country)
        after_count = len(state.get("seats") or [])
        if after_count > before_count:
            _log_telemetry(
                "room_joined",
                env=self.env,
                mode=game_id,
                lang=lang,
                country=country,
                path=f"/{game_id}",
                matchNumber=max(1, int(state.get("roundNumber") or 1)),
            )

        # Store token (never a mutable seatIdx) so kicks/renumbering stay bug-free.
        client, server = WebSocketPair.new().object_values()
        self.ctx.acceptWebSocket(server)
        server.serializeAttachment(
            json.dumps({"token": token, "lang": lang, "country": country})
        )

        await self._save_state(game_id, state)
        self._broadcast_state(game_id, engine, state)

        return Response(None, status=101, web_socket=client)

    async def webSocketMessage(self, ws: Any, message: Any) -> None:
        if not isinstance(message, str):
            return
        try:
            payload = json.loads(message)
        except Exception:
            self._send_error(ws, "Invalid JSON payload")
            return
        if not isinstance(payload, dict):
            return
        if payload.get("type") == "ping":
            try:
                ws.send(json.dumps({"type": "pong"}))
            except Exception:
                pass
            return

        game_id, state = self._load_state()
        if state is None or game_id is None:
            self._send_error(ws, "Room no longer exists")
            return
        engine = get_game_engine(game_id)
        if engine is None:
            self._send_error(ws, "Unsupported game engine")
            return

        att = _read_attachment(ws)
        token = str(att.get("token") or "")
        seat_idx = self._resolve_seat_idx(engine, state, token)
        att_lang = str(att.get("lang") or "en")
        att_country = str(att.get("country") or "")

        prev_phase = state.get("phase")
        outcome = engine["apply_action"](state, seat_idx, payload)
        kind = outcome.get("kind")

        if kind == "error":
            self._send_error(ws, str(outcome.get("message") or "Action rejected"))
        elif kind == "reaction":
            reaction_payload = outcome.get("reaction") or outcome.get("event")
            event_json = json.dumps(reaction_payload)
            for client in _get_websockets(self.ctx):
                try:
                    client.send(event_json)
                except Exception:
                    pass
        elif kind == "broadcast":
            kicked_tokens = set(outcome.get("kickedTokens") or [])
            if kicked_tokens:
                for client in _get_websockets(self.ctx):
                    c_att = _read_attachment(client)
                    if str(c_att.get("token") or "") in kicked_tokens:
                        try:
                            client.close(4000, "Removed by host")
                        except Exception:
                            pass
            self._log_phase_transitions(
                game_id, prev_phase, state, lang=att_lang, country=att_country
            )
            await self._save_state(game_id, state)
            self._broadcast_state(game_id, engine, state, exclude_tokens=kicked_tokens)

    async def webSocketClose(self, ws: Any, code: int, reason: str, was_clean: bool) -> None:
        game_id, state = self._load_state()
        if state is not None and game_id is not None:
            engine = get_game_engine(game_id)
            if engine is not None:
                self._broadcast_state(game_id, engine, state)

    async def webSocketError(self, ws: Any, error: Any) -> None:
        try:
            ws.close(1011, "WebSocket error")
        except Exception:
            pass
        game_id, state = self._load_state()
        if state is not None and game_id is not None:
            engine = get_game_engine(game_id)
            if engine is not None:
                self._broadcast_state(game_id, engine, state)

    async def alarm(self) -> None:
        now_ms = int(time.time() * 1000)
        game_id, state = self._load_state()
        if state is None or game_id is None:
            return
        updated_at = int(state.get("updatedAt") or now_ms)
        if now_ms >= updated_at + ROOM_TTL_MS:
            for ws in _get_websockets(self.ctx):
                try:
                    ws.close(1000, "Room expired")
                except Exception:
                    pass
            self._game_id = None
            self._state_cache = None
            await self.ctx.storage.deleteAll()
            return
        engine = get_game_engine(game_id)
        if engine is None:
            return
        prev_phase = state.get("phase")
        if engine["apply_timeout"](state, now_ms=now_ms):
            self._log_phase_transitions(game_id, prev_phase, state)
            await self._save_state(game_id, state, touch_updated=False)
            self._broadcast_state(game_id, engine, state)
        else:
            await self._schedule_next_alarm(state, now_ms)


class Default(WorkerEntrypoint):
    async def fetch(self, request: Any) -> Response:
        url_str = str(request.url)
        parsed = urlparse(url_str)
        path = parsed.path
        method = str(request.method).upper()

        # Canonical 301 redirect for www/legacy hosts across El Tashkeela & El Gasoos
        if not path.startswith("/api/") and method in {"GET", "HEAD"}:
            redirect_to = get_canonical_redirect_url(url_str)
            if redirect_to:
                return Response(
                    None,
                    status=301,
                    headers={
                        "Location": redirect_to,
                        "Cache-Control": "public, max-age=3600",
                    },
                )

        if path == "/api/health" and method == "GET":
            return _json_response(
                {
                    "status": "ok",
                    "app": "eltashkeela",
                    "domain": "eltashkeela.com",
                    "mode": "public-live-1v1-and-league",
                    "games": ["tashkeela", "gasoos"],
                }
            )

        if path == "/api/games" and method == "GET":
            return _json_response({"games": GAME_CATALOG})

        if path == "/api/og/squad.svg" and method == "GET":
            qs = parse_qs(parsed.query)
            svg_params = {k: (v[0] if v else "") for k, v in qs.items()}
            svg = render_squad_og_svg(svg_params)
            return Response(
                svg,
                status=200,
                headers={
                    "Content-Type": "image/svg+xml; charset=utf-8",
                    "Cache-Control": "public, max-age=86400",
                    "X-Content-Type-Options": "nosniff",
                    "Content-Security-Policy": "default-src 'none'; sandbox",
                },
            )

        if path == "/api/og/gasoos.svg" and method in {"GET", "HEAD"}:
            headers = {
                "Content-Type": "image/svg+xml; charset=utf-8",
                "Cache-Control": "public, max-age=86400",
                "X-Content-Type-Options": "nosniff",
            }
            if method == "HEAD":
                return Response(None, status=200, headers=headers)
            qs = parse_qs(parsed.query)
            svg_params = {k: (v[0] if v else "") for k, v in qs.items()}
            svg = render_gasoos_og_svg(svg_params)
            return Response(svg, status=200, headers=headers)

        if path == "/api/telemetry" and method == "POST":
            return await self._handle_telemetry(request)

        if path == "/api/rooms" and method == "POST":
            return await self._create_room(request)

        if path == "/api/leagues" and method == "POST":
            return await self._create_league(request)

        cg_match = CREATE_GAME_ROOM_PATH_RE.match(path)
        if cg_match:
            if method == "POST":
                return await self._create_game_room(request, cg_match.group(1).lower())
            return _json_response({"error": "Method not allowed"}, status=405)

        gmatch = GAME_ROOM_PATH_RE.match(path)
        if gmatch:
            game_id = gmatch.group(1).lower()
            if get_game_engine(game_id) is None:
                return _json_response({"error": "Game not found"}, status=404)
            code = normalize_room_code(unquote(gmatch.group(2)))
            if not code:
                return _json_response({"error": "Invalid room code format"}, status=400)
            is_ws = bool(gmatch.group(3))
            stub = self.env.GAME_ROOM.get(self.env.GAME_ROOM.idFromName(f"{game_id}:{code}"))

            if is_ws:
                return await stub.fetch(request)

            if method == "GET":
                return await stub.fetch("https://game-room/internal/info")

            return _json_response({"error": "Method not allowed"}, status=405)

        if path == "/api/reports" and method == "POST":
            return await self._create_short_report(request)

        if path == "/api/shilla" and method == "POST":
            return await self._create_shilla(request)

        smatch = SHILLA_PATH_RE.match(path)
        if smatch:
            code = normalize_shilla_code(unquote(smatch.group(1)))
            if not code:
                return _json_response({"error": "Invalid Shilla code format (use 6 letters/numbers)"}, status=400)
            is_submit = bool(smatch.group(2))
            stub = self.env.MATCH_ROOM.get(self.env.MATCH_ROOM.idFromName(f"shilla:{code}"))
            if is_submit:
                if method != "POST":
                    return _json_response({"error": "Method not allowed"}, status=405)
                try:
                    raw = await request.text()
                    if len(raw.encode("utf-8")) > MAX_POST_BODY_BYTES:
                        return _json_response({"error": "Payload too large"}, status=413)
                    body = json.loads(raw) if raw else {}
                    if not isinstance(body, dict):
                        return _json_response({"error": "Invalid JSON body"}, status=400)
                except Exception:
                    return _json_response({"error": "Invalid JSON body"}, status=400)
                do_resp = await stub.fetch(
                    "https://match-room/internal/shilla-submit",
                    method="POST",
                    headers={"Content-Type": "application/json"},
                    body=json.dumps(body),
                )
                return Response(
                    await do_resp.text(),
                    status=do_resp.status,
                    headers={
                        "Content-Type": "application/json; charset=utf-8",
                        "Cache-Control": "no-store",
                    },
                )
            if method != "GET":
                return _json_response({"error": "Method not allowed"}, status=405)
            do_resp = await stub.fetch("https://match-room/internal/shilla-get")
            return Response(
                await do_resp.text(),
                status=do_resp.status,
                headers={
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "no-store",
                },
            )

        rmatch = REPORT_API_PATH_RE.match(path)
        if rmatch:
            if method != "GET":
                return _json_response({"error": "Method not allowed"}, status=405)
            code = normalize_report_code(unquote(rmatch.group(1)))
            if not code:
                return _json_response({"error": "Invalid report code format"}, status=400)
            stub = self.env.MATCH_ROOM.get(self.env.MATCH_ROOM.idFromName(f"report:{code}"))
            do_resp = await stub.fetch("https://match-room/internal/report-get")
            if do_resp.status != 200:
                return _json_response({"error": "Report not found or expired"}, status=404)
            payload_text = await do_resp.text()
            return Response(
                payload_text,
                status=200,
                headers={
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "public, max-age=86400",
                },
            )

        match = ROOM_PATH_RE.match(path)
        if match:
            code = normalize_room_code(unquote(match.group(1)))
            if not code:
                return _json_response({"error": "Invalid room code format"}, status=400)
            is_ws = bool(match.group(2))
            stub = self.env.MATCH_ROOM.get(self.env.MATCH_ROOM.idFromName(code))

            if is_ws:
                return await stub.fetch(request)

            if method == "GET":
                info_url = f"https://match-room/internal/info?{parsed.query}" if parsed.query else "https://match-room/internal/info"
                return await stub.fetch(info_url)

            return _json_response({"error": "Method not allowed"}, status=405)

        lmatch = LEAGUE_PATH_RE.match(path)
        if lmatch:
            code = normalize_room_code(unquote(lmatch.group(1)))
            if not code:
                return _json_response({"error": "Invalid league code format"}, status=400)
            is_ws = bool(lmatch.group(2))
            stub = self.env.LEAGUE_ROOM.get(self.env.LEAGUE_ROOM.idFromName(code))

            if is_ws:
                return await stub.fetch(request)

            if method == "GET":
                info_url = f"https://league-room/internal/info?{parsed.query}" if parsed.query else "https://league-room/internal/info"
                return await stub.fetch(info_url)

            return _json_response({"error": "Method not allowed"}, status=405)

        if path.startswith("/api/"):
            return _json_response({"error": "Not found"}, status=404)

        rewrite_path = resolve_asset_rewrite(parsed.hostname or "", path)

        if method == "GET":
            if rewrite_path == "/gasoos.html":
                bucket = "/gasoos"
            elif rewrite_path == "/games.html":
                bucket = "/games"
            else:
                bucket = normalize_telemetry_path(path)
            if bucket in PAGE_VIEW_MODES:
                accept = str(request.headers.get("accept") or "").lower()
                if "text/html" in accept:
                    req_lang = (
                        "ar"
                        if str(request.headers.get("accept-language") or "").strip().lower().startswith("ar")
                        else "en"
                    )
                    vmeta = _extract_visitor_meta(request, self.env)
                    _write_analytics_point(
                        self.env,
                        {"event": "page_view", "mode": PAGE_VIEW_MODES[bucket], "lang": req_lang},
                        path=bucket,
                        detail=vmeta["referrer"],
                        **vmeta,
                    )

            if rewrite_path is None:
                rpage = REPORT_PAGE_PATH_RE.match(path)
                if rpage:
                    code = normalize_report_code(unquote(rpage.group(1)))
                    asset_resp = await self.env.ASSETS.fetch(request)
                    if code and asset_resp.status == 200:
                        try:
                            stub = self.env.MATCH_ROOM.get(self.env.MATCH_ROOM.idFromName(f"report:{code}"))
                            do_resp = await stub.fetch("https://match-room/internal/report-get")
                            if do_resp.status == 200:
                                meta = json.loads(await do_resp.text())
                                html_body = inject_report_og_meta(await asset_resp.text(), meta, code)
                                return Response(
                                    html_body,
                                    status=200,
                                    headers={
                                        "Content-Type": "text/html; charset=utf-8",
                                        "Cache-Control": "public, max-age=300",
                                        "Strict-Transport-Security": "max-age=15552000; includeSubDomains",
                                        "X-Content-Type-Options": "nosniff",
                                    },
                                )
                        except Exception:
                            pass
                    return asset_resp

        if rewrite_path is not None:
            asset_resp = await self.env.ASSETS.fetch(
                f"{parsed.scheme}://{parsed.netloc}{rewrite_path}"
            )
            # Follow one internal html_handling redirect (e.g. /gasoos.html -> /gasoos)
            # so the browser URL stays at /room/<CODE> or /gasoos/<CODE> with HTTP 200.
            if asset_resp.status in {301, 302, 307, 308}:
                loc = str(
                    asset_resp.headers.get("location")
                    or asset_resp.headers.get("Location")
                    or ""
                )
                if loc:
                    loc_parsed = urlparse(loc)
                    if not loc_parsed.netloc or loc_parsed.netloc.lower() == (parsed.netloc or "").lower():
                        loc_path = loc_parsed.path or "/"
                        if loc_path != rewrite_path:
                            asset_resp = await self.env.ASSETS.fetch(
                                f"{parsed.scheme}://{parsed.netloc}{loc_path}"
                            )
            if method == "HEAD":
                return Response(None, status=asset_resp.status, headers=asset_resp.headers)
            return asset_resp

        return await self.env.ASSETS.fetch(request)

    async def _handle_telemetry(self, request: Any) -> Response:
        try:
            raw = await request.text()
            if len(raw.encode("utf-8")) > MAX_TELEMETRY_BODY_BYTES:
                return _json_response({"error": "Payload too large"}, status=413)
            body = json.loads(raw) if raw else {}
        except Exception:
            return _json_response({"error": "Invalid JSON body"}, status=400)

        record = sanitize_telemetry_event(body)
        if record is None:
            return _json_response({"error": "Unsupported telemetry event"}, status=400)

        print(json.dumps(record, separators=(",", ":")))
        ref_path = urlparse(str(request.headers.get("referer") or "")).path
        vmeta = _extract_visitor_meta(request, self.env)
        _write_analytics_point(
            self.env,
            record,
            path=ref_path,
            **vmeta,
        )
        return Response(None, status=204, headers={"Cache-Control": "no-store"})

    async def _create_room(self, request: Any) -> Response:
        body: dict[str, Any] = {}
        try:
            raw = await request.text()
            if len(raw.encode("utf-8")) > MAX_POST_BODY_BYTES:
                return _json_response({"error": "Payload too large"}, status=413)
            if raw:
                body = json.loads(raw)
                if not isinstance(body, dict):
                    return _json_response({"error": "Invalid JSON body"}, status=400)
        except Exception:
            return _json_response({"error": "Invalid JSON body"}, status=400)

        lang = str(body.get("lang") or "en").strip().lower()
        vmeta = _extract_visitor_meta(request, self.env)
        for _ in range(5):
            code = generate_room_code()
            stub = self.env.MATCH_ROOM.get(self.env.MATCH_ROOM.idFromName(code))
            init_resp = await stub.fetch(
                "https://match-room/internal/init",
                method="POST",
                headers={"Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "code": code,
                        "hostTeamName": body.get("hostTeamName"),
                        "numGames": body.get("numGames", 100),
                        "draftPool": body.get("draftPool", "all"),
                        "budgetCap": body.get("budgetCap", 0),
                        "turnDurationMs": body.get("turnDurationMs", 25000),
                        "warOfNerves": body.get("warOfNerves", True),
                    }
                ),
            )
            if init_resp.status == 201:
                info = json.loads(await init_resp.text())
                _log_telemetry(
                    "room_created",
                    env=self.env,
                    mode="1v1",
                    lang=lang,
                    path="/room",
                    numGames=body.get("numGames", 100),
                    source="online",
                    phase="lobby",
                    pool=info.get("draftPool"),
                    budgetCap=info.get("budgetCap", 0),
                    warOfNerves=info.get("warOfNerves", True),
                    **vmeta,
                )
                return _json_response(
                    {
                        "code": code,
                        "path": f"/room/{code}",
                        "room": info,
                    },
                    status=201,
                )

        return _json_response(
            {"error": "Could not allocate room code, please retry."}, status=503
        )

    async def _create_league(self, request: Any) -> Response:
        body: dict[str, Any] = {}
        try:
            raw = await request.text()
            if len(raw.encode("utf-8")) > MAX_POST_BODY_BYTES:
                return _json_response({"error": "Payload too large"}, status=413)
            if raw:
                body = json.loads(raw)
                if not isinstance(body, dict):
                    return _json_response({"error": "Invalid JSON body"}, status=400)
        except Exception:
            return _json_response({"error": "Invalid JSON body"}, status=400)

        lang = str(body.get("lang") or "en").strip().lower()
        vmeta = _extract_visitor_meta(request, self.env)
        fmt = "5v5"
        draft_pool = str(body.get("draftPool") or "all").strip().lower()
        budget_cap = body.get("budgetCap") or 0
        for _ in range(5):
            code = generate_room_code()
            stub = self.env.LEAGUE_ROOM.get(self.env.LEAGUE_ROOM.idFromName(code))
            init_resp = await stub.fetch(
                "https://league-room/internal/init",
                method="POST",
                headers={"Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "code": code,
                        "hostTeamName": body.get("hostTeamName") or body.get("teamName"),
                        "format": fmt,
                        "draftPool": draft_pool,
                        "budgetCap": budget_cap,
                    }
                ),
            )
            if init_resp.status == 201:
                info = json.loads(await init_resp.text())
                _log_telemetry(
                    "room_created",
                    env=self.env,
                    mode="league",
                    lang=lang,
                    format=fmt,
                    path="/league",
                    source="online",
                    phase="lobby",
                    pool=draft_pool,
                    budgetCap=int(budget_cap or 0),
                    **vmeta,
                )
                return _json_response(
                    {
                        "code": code,
                        "path": f"/league/{code}",
                        "league": info,
                    },
                    status=201,
                )

        return _json_response(
            {"error": "Could not allocate league code, please retry."}, status=503
        )

    async def _create_short_report(self, request: Any) -> Response:
        try:
            raw = await request.text()
            if len(raw.encode("utf-8")) > MAX_REPORT_BODY_BYTES:
                return _json_response({"error": "Report payload too large"}, status=413)
            body = json.loads(raw) if raw else {}
            if not isinstance(body, dict):
                return _json_response({"error": "Invalid JSON body"}, status=400)
        except Exception:
            return _json_response({"error": "Invalid JSON body"}, status=400)

        meta = validate_report_token(body.get("token"))
        if meta is None:
            return _json_response({"error": "Invalid match report token"}, status=400)

        token = meta["token"]
        for attempt in range(4):
            seed_input = token if attempt == 0 else f"{token}:{attempt}"
            code = generate_report_code(seed_input)
            stub = self.env.MATCH_ROOM.get(self.env.MATCH_ROOM.idFromName(f"report:{code}"))
            save_resp = await stub.fetch(
                "https://match-room/internal/report-save",
                method="POST",
                headers={"Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "code": code,
                        "token": token,
                        "teamA": meta["teamA"],
                        "teamB": meta["teamB"],
                        "numGames": meta["numGames"],
                    }
                ),
            )
            if save_resp.status in {200, 201}:
                return _json_response(
                    {
                        "code": code,
                        "path": f"/r/{code}",
                        "url": f"https://{CANONICAL_HOST}/r/{code}",
                        "teamA": meta["teamA"],
                        "teamB": meta["teamB"],
                        "numGames": meta["numGames"],
                    },
                    status=save_resp.status,
                )

        return _json_response(
            {"error": "Could not allocate short report link, please retry."}, status=503
        )

    async def _create_shilla(self, request: Any) -> Response:
        body: dict[str, Any] = {}
        try:
            raw = await request.text()
            if len(raw.encode("utf-8")) > MAX_POST_BODY_BYTES:
                return _json_response({"error": "Payload too large"}, status=413)
            if raw:
                body = json.loads(raw)
                if not isinstance(body, dict):
                    return _json_response({"error": "Invalid JSON body"}, status=400)
        except Exception:
            return _json_response({"error": "Invalid JSON body"}, status=400)

        lang = str(body.get("lang") or "en").strip().lower()
        vmeta = _extract_visitor_meta(request, self.env)
        for _ in range(5):
            code = generate_shilla_code()
            stub = self.env.MATCH_ROOM.get(self.env.MATCH_ROOM.idFromName(f"shilla:{code}"))
            create_resp = await stub.fetch(
                "https://match-room/internal/shilla-create",
                method="POST",
                headers={"Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "code": code,
                        "name": body.get("name"),
                        "memberName": body.get("memberName") or body.get("creatorName"),
                        "memberId": body.get("memberId"),
                    }
                ),
            )
            if create_resp.status == 201:
                view = json.loads(await create_resp.text())
                _log_telemetry(
                    "shilla_created",
                    env=self.env,
                    mode="shilla",
                    lang=lang,
                    path="/shilla",
                    **vmeta,
                )
                return _json_response(
                    {
                        "code": code,
                        "path": f"/shilla/{code}",
                        "url": f"https://{CANONICAL_HOST}/shilla/{code}",
                        "shilla": view,
                    },
                    status=201,
                )

        return _json_response(
            {"error": "Could not allocate Shilla code, please retry."}, status=503
        )

    async def _create_game_room(self, request: Any, game_id: str) -> Response:
        if get_game_engine(game_id) is None:
            return _json_response({"error": "Game not found"}, status=404)

        body: dict[str, Any] = {}
        try:
            raw = await request.text()
            if len(raw.encode("utf-8")) > MAX_POST_BODY_BYTES:
                return _json_response({"error": "Payload too large"}, status=413)
            if raw:
                body = json.loads(raw)
                if not isinstance(body, dict):
                    return _json_response({"error": "Invalid JSON body"}, status=400)
        except Exception:
            return _json_response({"error": "Invalid JSON body"}, status=400)

        lang = str(body.get("lang") or "en").strip().lower()
        vmeta = _extract_visitor_meta(request, self.env)
        host = (urlparse(str(request.url)).hostname or "").lower()
        for _ in range(5):
            code = generate_room_code()
            stub = self.env.GAME_ROOM.get(self.env.GAME_ROOM.idFromName(f"{game_id}:{code}"))
            init_resp = await stub.fetch(
                "https://game-room/internal/init",
                method="POST",
                headers={"Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "gameId": game_id,
                        "code": code,
                        "hostName": body.get("hostName") or body.get("hostTeamName") or body.get("name"),
                        "settings": body.get("settings"),
                    }
                ),
            )
            if init_resp.status == 201:
                info = json.loads(await init_resp.text())
                _log_telemetry(
                    "room_created",
                    env=self.env,
                    mode=game_id,
                    lang=lang,
                    path=f"/{game_id}",
                    **vmeta,
                )
                room_path = f"/room/{code}" if host == GASOOS_CANONICAL_HOST else f"/{game_id}/{code}"
                return _json_response(
                    {
                        "code": code,
                        "gameId": game_id,
                        "path": room_path,
                        "room": info,
                    },
                    status=201,
                )

        return _json_response(
            {"error": "Could not allocate room code, please retry."}, status=503
        )
