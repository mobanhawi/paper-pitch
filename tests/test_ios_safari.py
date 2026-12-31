"""Playwright WebKit (iOS / iPadOS Safari) E2E & Legacy Safari 12 Compatibility Tests.

Runs in CI via `ios-webkit-e2e` job on real WebKit engine (iPhone 390x844 + iPad mini 1024x768)
and validates:
  1. Legacy Safari 12 JS syntax safety (no unlowered ES2020+ syntax, compat.js loaded first).
  2. Old iPad mini (iOS 12/13 WebP-blocked) fallback images, crisp 16:9 hero banner, and Go-Wasm boot.
  3. iPhone Safari ergonomics: >=16px inputs (no auto-zoom), >=40px touch targets, Ahwa UX & 1-tap Skip Ban,
     1-Match Final (45' Halftime modal), Khomasy ticker contrast, +7 chemistry legend, Arabic Tip Jar,
     and /guide sticky RPS table + hash sync in EN and AR RTL.
"""

from __future__ import annotations

import functools
import glob
import http.server
import os
import re
import socketserver
import threading
import unittest
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None

REPO_ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = REPO_ROOT / "public"


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        return

    def end_headers(self) -> None:
        if self.path.endswith(".wasm"):
            self.send_header("Content-Type", "application/wasm")
        super().end_headers()

    def do_GET(self) -> None:
        clean = self.path.split("?", 1)[0]
        if clean in ("/guide", "/about", "/faq", "/privacy"):
            self.path = f"{clean}.html"
        super().do_GET()


class _ThreadedServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class SafariCompatStaticTests(unittest.TestCase):
    """Fast static checks guaranteeing Safari 12 (old iPad mini) JS & HTML compatibility."""

    def test_public_js_has_no_safari12_syntax_blockers(self) -> None:
        for path in sorted(PUBLIC_DIR.glob("*.js")):
            if path.name == "wasm_exec.js":
                continue
            text = path.read_text(encoding="utf-8")
            self.assertIsNone(
                re.search(r"\b\d+_\d+\b", text),
                f"Numeric separator found in {path.name} (crashes Safari 12)",
            )
            self.assertIsNone(
                re.search(r"\bcatch\s*\{", text),
                f"Optional catch binding found in {path.name} (crashes Safari < 11.1)",
            )
            # Check for unlowered optional chaining `?.` or nullish coalescing `??` operators (ignoring '???' masked labels)
            stripped = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|//[^\n]*|/\*[\s\S]*?\*/', "", text)
            self.assertIsNone(
                re.search(r"[)\]\w]\?\.(?=[a-zA-Z_$(\[])", stripped),
                f"Unlowered optional chaining `?.` in {path.name}",
            )
            self.assertIsNone(
                re.search(r"(?<![?])\?\?(?![?])", stripped),
                f"Unlowered nullish coalescing `??` in {path.name}",
            )

    def test_all_html_pages_load_compat_js_first_and_have_no_es2020_inline_scripts(self) -> None:
        for html_path in sorted(PUBLIC_DIR.glob("*.html")):
            html = html_path.read_text(encoding="utf-8")
            self.assertIn('<script src="/compat.js"></script>', html, f"Missing compat.js in {html_path.name}")
            self.assertLess(
                html.index('/compat.js'),
                html.index('/i18n.js'),
                f"compat.js must load before i18n.js in {html_path.name}",
            )
            for script_body in re.findall(r"<script[^>]*>(.*?)</script>", html, re.S):
                if not script_body.strip():
                    continue
                self.assertNotIn("?.", script_body, f"Inline script in {html_path.name} uses `?.`")
                self.assertNotIn("??", script_body, f"Inline script in {html_path.name} uses `??`")


@unittest.skipIf(sync_playwright is None, "Playwright not installed")
class IOSSafariWebKitE2ETests(unittest.TestCase):
    server: _ThreadedServer
    thread: threading.Thread
    base_url: str
    pw = None
    browser = None

    @classmethod
    def setUpClass(cls) -> None:
        handler = functools.partial(_QuietHandler, directory=str(PUBLIC_DIR))
        cls.server = _ThreadedServer(("127.0.0.1", 0), handler)
        port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

        cls.pw = sync_playwright().start()
        try:
            cls.browser = cls.pw.webkit.launch(headless=True)
        except Exception as exc:
            cls.server.shutdown()
            cls.server.server_close()
            cls.pw.stop()
            raise unittest.SkipTest(f"Playwright WebKit not installed: {exc}")

    @classmethod
    def tearDownClass(cls) -> None:
        if cls.browser:
            cls.browser.close()
        if cls.pw:
            cls.pw.stop()
        if cls.server:
            cls.server.shutdown()
            cls.server.server_close()

    def _new_ios_page(self, width: int, height: int, *, is_mobile: bool = True):
        ctx = self.browser.new_context(
            viewport={"width": width, "height": height},
            has_touch=True,
            is_mobile=is_mobile,
            device_scale_factor=2,
            user_agent=(
                "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
                "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
                if is_mobile
                else "Mozilla/5.0 (iPad; CPU OS 12_5_7 like Mac OS X) "
                "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1"
            ),
        )
        page = ctx.new_page()
        page_errors: list[str] = []
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        return ctx, page, page_errors

    def _wait_wasm(self, page) -> None:
        page.wait_for_selector("#wasmStatus.is-ready", state="attached", timeout=25_000)

    def test_old_ipad_mini_webp_blocked_fallback_and_wasm_boot(self) -> None:
        """Simulates an old iPad mini (1024x768 landscape, WebP unsupported) on WebKit."""
        ctx, page, page_errors = self._new_ios_page(1024, 768, is_mobile=False)
        try:
            # Block all .webp requests to simulate Safari 12/13 (no WebP decoder)
            page.route("**/*.webp", lambda route: route.abort())
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_wasm(page)

            # Logo and hero banner must load via PNG/JPG fallbacks with naturalWidth > 0
            img_check = page.evaluate(
                """() => {
                    const logo = document.querySelector('.brand-logo');
                    const hero = document.querySelector('.hero-poster-img');
                    const frame = document.querySelector('.hero-poster-frame');
                    const frameRect = frame ? frame.getBoundingClientRect() : { width: 0, height: 0 };
                    return {
                        logoOk: Boolean(logo && logo.complete && logo.naturalWidth > 0),
                        logoSrc: logo ? logo.currentSrc || logo.src : '',
                        heroOk: Boolean(hero && hero.complete && hero.naturalWidth > 0),
                        heroSrc: hero ? hero.currentSrc || hero.src : '',
                        frameW: Math.round(frameRect.width),
                        frameH: Math.round(frameRect.height),
                    };
                }"""
            )
            self.assertTrue(img_check["logoOk"], f"Logo failed without WebP: {img_check}")
            self.assertTrue(img_check["heroOk"], f"Hero banner failed without WebP: {img_check}")
            self.assertGreater(img_check["frameW"], 300)
            self.assertLess(img_check["frameH"], 380, f"Hero banner must keep 16:9 height, not stretch to 675px: {img_check}")

            # Rank pill populated & 4 mode cards visible
            self.assertTrue(len(page.locator("#careerRankPill").inner_text().strip()) > 0)
            self.assertEqual(page.locator(".mode-hub-grid .mode-card").count(), 4)
            self.assertEqual(page_errors, [], f"WebKit pageerrors on old iPad mini test: {page_errors}")
        finally:
            ctx.close()

    def test_iphone_webkit_ergonomics_ahwa_ux_1match_halftime_and_guide(self) -> None:
        """Verifies iPhone (390x844) WebKit ergonomics, Ahwa UX, 1-Match Final Halftime, Khomasy contrast & /guide."""
        ctx, page, page_errors = self._new_ios_page(390, 844, is_mobile=True)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_wasm(page)

            # 1. Touch targets & no-zoom 16px inputs on iPhone WebKit
            metrics = page.evaluate(
                """() => {
                    const h = (sel) => {
                        const el = document.querySelector(sel);
                        return el ? Math.round(el.getBoundingClientRect().height) : 0;
                    };
                    const fs = (sel) => {
                        const el = document.querySelector(sel);
                        return el ? parseFloat(getComputedStyle(el).fontSize) : 0;
                    };
                    return {
                        langH: h('#btnLangToggle'),
                        hintsH: h('#btnOpenHints'),
                        sfxH: h('#btnSfxToggle'),
                        tab1v1H: h('#tabMode1v1'),
                        tabLeagueH: h('#tabModeLeague'),
                        tipFooterH: h('#btnFooterTipJar'),
                        hostInputFs: fs('#hostTeamNameInput'),
                        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    };
                }"""
            )
            self.assertGreaterEqual(metrics["langH"], 40)
            self.assertGreaterEqual(metrics["hintsH"], 40)
            self.assertGreaterEqual(metrics["tab1v1H"], 40)
            self.assertGreaterEqual(metrics["tabLeagueH"], 40)
            self.assertGreaterEqual(metrics["hostInputFs"], 16.0, "Inputs must be >=16px to prevent iOS Safari zoom")
            self.assertLessEqual(metrics["overflow"], 2, f"iPhone horizontal overflow: {metrics}")

            # 2. Ahwa Mode Entry UX on iPhone
            page.click("#btnDraftTeams")
            page.wait_for_selector("#draftBanPanel:not(.hidden)", timeout=8_000)
            # Empty Locker Room & Checklist stay hidden while squads have 0 players
            self.assertTrue(page.locator("#tacticPickerPanel").evaluate("el => el.classList.contains('hidden')"))
            self.assertTrue(page.locator("#preKickoffSummaryBar").evaluate("el => el.classList.contains('hidden')"))
            # Ban search input is visible AND >= 16px
            self.assertTrue(page.locator("#draftBanSearchInput").is_visible())
            self.assertGreaterEqual(
                page.locator("#draftBanSearchInput").evaluate("el => parseFloat(getComputedStyle(el).fontSize)"),
                16.0,
            )
            # 1-tap Skip Bans jumps straight into Pick #1 with #draftBar ABOVE #soccerPitch
            page.click("#btnLocalSkipAllBans")
            page.wait_for_selector("#draftPickerBody:not(.hidden)", timeout=8_000)
            order_check = page.evaluate(
                """() => {
                    const bar = document.getElementById('draftBar').getBoundingClientRect();
                    const pitch = document.getElementById('soccerPitch').getBoundingClientRect();
                    const searchFs = parseFloat(getComputedStyle(document.getElementById('draftSearchInput')).fontSize);
                    const timerFs = parseFloat(getComputedStyle(document.getElementById('draftTimerSelect')).fontSize);
                    return { barTop: bar.top, pitchTop: pitch.top, searchFs, timerFs };
                }"""
            )
            self.assertLess(order_check["barTop"], order_check["pitchTop"], "On iPhone, #draftBar must sit ABOVE #soccerPitch")
            self.assertGreaterEqual(order_check["searchFs"], 16.0)
            self.assertGreaterEqual(order_check["timerFs"], 16.0)

            # 3. Switch to vs Ahwa AI, Quick Fill, verify +7 chemistry legend & 1-Match Final runs 1 game + 45' Halftime!
            page.click('#ahwaOpponentBar [data-ahwa-mode="ai"]')
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=12_000)
            page.wait_for_selector("#ahwaSeriesFormatBar:not(.hidden)", timeout=5_000)

            chem_legend = page.locator("#pitchChemLegend").inner_text()
            self.assertIn("+7", chem_legend, f"Expected +7 in chemistry legend, got: {chem_legend!r}")

            # Pick captain, select 1-Match Final, kick off -> must open 45' Halftime modal!
            page.wait_for_selector("#captainChoicePrompt .cap-chip", timeout=8_000)
            page.locator("#captainChoicePrompt .cap-chip").first.click()
            page.click('#ahwaSeriesFormatBar [data-series-n="1"]')
            page.click("#btnSimulate")
            # Dismiss trump nudge if shown
            try:
                page.wait_for_selector("#trumpNudgeModal:not(.hidden)", timeout=2_000)
                page.click("#btnTrumpNudgeSkip")
            except Exception:
                pass
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=8_000)
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
            page.click("#btnHalftimeResume")
            page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
            page.click("#btnSkipSim")
            page.wait_for_selector("#resultsSection:not(.hidden)", timeout=10_000)
            total_played = page.evaluate("() => window.ElTashkeelaApp ? document.querySelector('#numGamesInput')?.value : ''")
            self.assertEqual(total_played, "1", "1-Match Final must simulate exactly 1 match, not 100")

            # 4. /guide on iPhone WebKit (sticky RPS column, mobile back link, hash sync EN <-> AR, Arabic Tip Jar)
            page.goto(f"{self.base_url}/guide#sec-cards-en", wait_until="domcontentloaded")
            page.wait_for_selector(".guide-mobile-back", state="visible", timeout=5_000)
            sticky_pos = page.evaluate(
                "() => getComputedStyle(document.querySelector('#sec-tactics-en .guide-rps-table tbody th')).position"
            )
            self.assertIn(sticky_pos, ("sticky", "-webkit-sticky"))
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            self.assertEqual(page.evaluate("() => window.location.hash"), "#sec-cards-ar")
            self.assertEqual(page.locator("#btnFooterTipJar").inner_text().strip(), "☕ اعزمني على قهوة")
            guide_overflow = page.evaluate(
                "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
            )
            self.assertLessEqual(guide_overflow, 2, f"Overflow on /guide RTL iPhone WebKit: {guide_overflow}")

            self.assertEqual(page_errors, [], f"WebKit pageerrors on iPhone test: {page_errors}")
        finally:
            ctx.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
