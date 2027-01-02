"""Unit tests for multi-game platform routing, normalization, OG SVG, and registry."""

from __future__ import annotations

import json
import py_compile
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from game_registry import GAME_CATALOG, get_game_engine, get_game_entry  # noqa: E402
from platform_core import (  # noqa: E402
    CANONICAL_HOST,
    GASOOS_CANONICAL_HOST,
    build_analytics_datapoint,
    get_canonical_redirect_url,
    normalize_arabic_franco,
    normalize_referrer_source,
    normalize_search_key,
    normalize_telemetry_path,
    phonetic_search_skeleton,
    render_gasoos_og_svg,
    resolve_asset_rewrite,
    sanitize_telemetry_event,
)
import room_logic  # noqa: E402


class PlatformRoutingTests(unittest.TestCase):
    def test_canonical_redirects(self) -> None:
        self.assertEqual(
            get_canonical_redirect_url("https://www.eltashkeela.com/room/KORA72?lang=ar"),
            f"https://{CANONICAL_HOST}/room/KORA72?lang=ar",
        )
        self.assertEqual(
            get_canonical_redirect_url("https://paper-pitch.mobanhawi.com/about"),
            f"https://{CANONICAL_HOST}/about",
        )
        self.assertEqual(
            get_canonical_redirect_url("https://www.gasoos.mobanhawi.com/room/AB12CD?x=1"),
            f"https://{GASOOS_CANONICAL_HOST}/room/AB12CD?x=1",
        )
        self.assertIsNone(get_canonical_redirect_url("https://eltashkeela.com/"))
        self.assertIsNone(get_canonical_redirect_url("https://gasoos.mobanhawi.com/"))
        self.assertIsNone(get_canonical_redirect_url("http://localhost:8787/gasoos"))

    def test_resolve_asset_rewrite_multi_host(self) -> None:
        # gasoos.mobanhawi.com host
        for p in ("/", "/gasoos", "/gasoos/", "/gasoos/AB12CD", "/room", "/room/", "/room/AB12CD"):
            self.assertEqual(resolve_asset_rewrite("gasoos.mobanhawi.com", p), "/gasoos.html", msg=p)
        for p in ("/games", "/games/"):
            self.assertEqual(resolve_asset_rewrite("gasoos.mobanhawi.com", p), "/games.html", msg=p)
        for p in ("/gasoos.js", "/assets/logo.png", "/room/style.css", "/gasoos/chunk.js", "/about"):
            self.assertIsNone(resolve_asset_rewrite("gasoos.mobanhawi.com", p), msg=p)

        # eltashkeela.com / localhost / previews
        for host in ("eltashkeela.com", "localhost:8787", "127.0.0.1", "preview.workers.dev"):
            self.assertEqual(resolve_asset_rewrite(host, "/games"), "/games.html")
            self.assertEqual(resolve_asset_rewrite(host, "/games/"), "/games.html")
            self.assertEqual(resolve_asset_rewrite(host, "/gasoos"), "/gasoos.html")
            self.assertEqual(resolve_asset_rewrite(host, "/gasoos/"), "/gasoos.html")
            self.assertEqual(resolve_asset_rewrite(host, "/gasoos/AB12CD"), "/gasoos.html")
            self.assertIsNone(resolve_asset_rewrite(host, "/"))
            self.assertIsNone(resolve_asset_rewrite(host, "/room/KORA72"))
            self.assertIsNone(resolve_asset_rewrite(host, "/league/ABC123"))
            self.assertIsNone(resolve_asset_rewrite(host, "/about"))
            self.assertIsNone(resolve_asset_rewrite(host, "/gasoos/app.js"))

    def test_arabic_and_franco_normalization(self) -> None:
        self.assertEqual(
            normalize_arabic_franco("أَحْمَدُ حِلْمِي"),
            normalize_arabic_franco("احمد حلمي"),
        )
        self.assertEqual(
            normalize_arabic_franco("عادل إمام"),
            normalize_arabic_franco("عادل امام"),
        )
        self.assertEqual(
            normalize_arabic_franco("مصطفى"),
            normalize_arabic_franco("مصطفي"),
        )
        self.assertEqual(
            normalize_arabic_franco("منة"),
            normalize_arabic_franco("منه"),
        )
        self.assertEqual(normalize_arabic_franco("mo7amed sala7"), "mohamed salah")
        self.assertEqual(normalize_arabic_franco("5aled 8ada 9ala7"), "khaled ghada salah")
        self.assertEqual(normalize_search_key("3adel emam"), "aadel emam")
        self.assertEqual(
            phonetic_search_skeleton("3adel emam"),
            phonetic_search_skeleton("Adel Imam"),
        )

    def test_telemetry_extensions_and_room_logic_compat(self) -> None:
        self.assertEqual(normalize_telemetry_path("/games"), "/games")
        self.assertEqual(normalize_telemetry_path("/games/"), "/games")
        self.assertEqual(normalize_telemetry_path("/gasoos"), "/gasoos")
        self.assertEqual(normalize_telemetry_path("/gasoos/KORA72?foo=1"), "/gasoos")
        self.assertEqual(room_logic.normalize_telemetry_path("/gasoos/XYZ999"), "/gasoos")
        self.assertEqual(normalize_referrer_source("https://gasoos.mobanhawi.com/room/AB12"), "direct")
        self.assertEqual(normalize_referrer_source("https://www.gasoos.mobanhawi.com/"), "direct")

        for ev in (
            "game_opened",
            "gasoos_round_started",
            "gasoos_round_completed",
            "gasoos_spy_escaped",
            "gasoos_spy_caught",
            "gasoos_spy_stole_win",
            "gasoos_passplay_completed",
        ):
            rec = sanitize_telemetry_event({"event": ev, "mode": "gasoos", "lang": "ar", "token": "secret"})
            assert rec is not None
            self.assertEqual(rec["event"], ev)
            self.assertEqual(rec["mode"], "gasoos")
            self.assertNotIn("token", rec)
            # Also accepted via room_logic compatibility re-export
            self.assertIsNotNone(room_logic.sanitize_telemetry_event({"event": ev, "mode": "gasoos"}))

        for mode in ("gasoos", "gasoos_pass", "hub"):
            rec = sanitize_telemetry_event({"event": "game_opened", "mode": mode})
            assert rec is not None
            self.assertEqual(rec["mode"], mode)

        dp = build_analytics_datapoint(
            {"event": "gasoos_round_completed", "mode": "gasoos", "lang": "ar", "matchNumber": 2},
            country="EG",
            path="/gasoos/AB12CD",
        )
        self.assertEqual(dp["blobs"][4], "/gasoos")
        self.assertEqual(dp["indexes"], ["gasoos_round_completed:gasoos"])

    def test_render_gasoos_og_svg_and_xss_escaping(self) -> None:
        svg = render_gasoos_og_svg({
            "lang": "ar",
            "pack": "cinema",
            "players": "7",
            "title": "ليلة الجاسوس",
        })
        self.assertTrue(svg.startswith('<svg xmlns="http://www.w3.org/2000/svg"'))
        self.assertIn('width="1200" height="630"', svg)
        self.assertIn("EL GASOOS", svg)
        self.assertIn("ليلة الجاسوس", svg)
        self.assertIn("سينما ودراما", svg)
        self.assertIn("7 لعيبة", svg)
        self.assertIn("الفئة", svg)
        self.assertIn("أونلاين / ع القهوة", svg)
        self.assertEqual(svg.count("http://"), 1)
        self.assertNotIn("https://", svg)

        default_ar = render_gasoos_og_svg({"lang": "ar"})
        self.assertIn("٣–٨ لعيبة", default_ar)
        self.assertIn("الفئة", default_ar)
        self.assertIn("أونلاين / ع القهوة", default_ar)

        xss = render_gasoos_og_svg({
            "title": '<script>alert("x")</script>',
            "pack": '<img src=x onerror=alert(1)>',
            "players": "99",
        })
        self.assertNotIn("<script>", xss)
        self.assertNotIn("<img ", xss)
        self.assertIn("&lt;script&gt;", xss)
        self.assertIn("&lt;img", xss)
        self.assertIn("8 PLAYERS", xss)

    def test_og_gasoos_svg_head_and_get_in_entry(self) -> None:
        import asyncio
        import importlib
        import types
        from unittest.mock import patch

        class _FakeResponse:
            def __init__(self, body=None, status=200, headers=None, web_socket=None):
                self.body = body
                self.status = status
                self.headers = dict(headers or {})
                self.web_socket = web_socket

        fake_js = types.SimpleNamespace(Object=object, WebSocketPair=object)
        fake_pyodide = types.ModuleType("pyodide")
        fake_pyodide_ffi = types.SimpleNamespace(to_js=lambda v, **kw: v)
        fake_workers = types.SimpleNamespace(
            DurableObject=object,
            Response=_FakeResponse,
            WorkerEntrypoint=object,
        )

        class _FakeReq:
            def __init__(self, url: str, method: str = "GET"):
                self.url = url
                self.method = method
                self.headers = {}

        with patch.dict(
            sys.modules,
            {
                "js": fake_js,
                "pyodide": fake_pyodide,
                "pyodide.ffi": fake_pyodide_ffi,
                "workers": fake_workers,
            },
        ):
            sys.modules.pop("entry", None)
            entry_mod = importlib.import_module("entry")
            worker = entry_mod.Default()
            head_resp = asyncio.run(
                worker.fetch(_FakeReq("https://gasoos.mobanhawi.com/api/og/gasoos.svg?lang=ar", method="HEAD"))
            )
            self.assertEqual(head_resp.status, 200)
            self.assertIsNone(head_resp.body)
            self.assertEqual(head_resp.headers.get("Content-Type"), "image/svg+xml; charset=utf-8")
            self.assertEqual(head_resp.headers.get("Cache-Control"), "public, max-age=86400")
            self.assertEqual(head_resp.headers.get("X-Content-Type-Options"), "nosniff")

            get_resp = asyncio.run(
                worker.fetch(_FakeReq("https://gasoos.mobanhawi.com/api/og/gasoos.svg?lang=ar", method="GET"))
            )
            self.assertEqual(get_resp.status, 200)
            self.assertIn("٣–٨ لعيبة", get_resp.body)
            self.assertEqual(get_resp.headers.get("Content-Type"), "image/svg+xml; charset=utf-8")
            sys.modules.pop("entry", None)

    def test_game_registry(self) -> None:
        ids = [g["id"] for g in GAME_CATALOG]
        self.assertEqual(ids, ["tashkeela", "gasoos"])
        for entry in GAME_CATALOG:
            self.assertEqual(entry["status"], "live")
            for key in (
                "id", "titleEn", "titleAr", "taglineEn", "taglineAr",
                "url", "localPath", "minPlayers", "maxPlayers", "modes",
                "accent", "banner", "logo",
            ):
                self.assertIn(key, entry)
        self.assertEqual(get_game_entry("gasoos")["url"], "https://gasoos.mobanhawi.com")  # type: ignore[index]
        self.assertIsNone(get_game_entry("nonexistent"))

        eng = get_game_engine("gasoos")
        assert eng is not None
        for fn_name in (
            "create_state",
            "assign_seat",
            "find_seat_by_token",
            "apply_action",
            "apply_timeout",
            "build_public_info",
            "build_snapshot",
        ):
            self.assertTrue(callable(eng[fn_name]), msg=fn_name)
        self.assertIsNone(get_game_engine("tashkeela"))

    def test_entry_compiles_and_wrangler_config_valid(self) -> None:
        py_compile.compile(str(ROOT / "src" / "entry.py"), doraise=True)
        cfg = json.loads((ROOT / "wrangler.jsonc").read_text(encoding="utf-8"))
        do_names = {b["name"]: b["class_name"] for b in cfg["durable_objects"]["bindings"]}
        self.assertEqual(do_names["MATCH_ROOM"], "MatchRoom")
        self.assertEqual(do_names["LEAGUE_ROOM"], "LeagueRoom")
        self.assertEqual(do_names["GAME_ROOM"], "GameRoom")
        tags = {m["tag"]: m["new_sqlite_classes"] for m in cfg["migrations"]}
        self.assertEqual(tags["v1"], ["MatchRoom"])
        self.assertEqual(tags["v2"], ["LeagueRoom"])
        self.assertEqual(tags["v3"], ["GameRoom"])
        patterns = {r["pattern"] for r in cfg["routes"]}
        self.assertIn("eltashkeela.com", patterns)
        self.assertIn("gasoos.mobanhawi.com", patterns)
        rwf = cfg["assets"]["run_worker_first"]
        for p in ("/games", "/gasoos", "/gasoos/*", "/room", "/room/*", "/api/*"):
            self.assertIn(p, rwf)


if __name__ == "__main__":
    unittest.main()
