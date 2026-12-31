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
            self.assertIsNotNone(
                re.search(r'<script src="/compat\.js(?:\?[^"]*)?"></script>', html),
                f"Missing compat.js in {html_path.name}",
            )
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

    def test_all_html_data_i18n_keys_exist_in_i18n_js(self) -> None:
        html = (PUBLIC_DIR / "index.html").read_text(encoding="utf-8")
        i18n_js = (PUBLIC_DIR / "i18n.js").read_text(encoding="utf-8")
        keys = sorted(set(re.findall(r'data-i18n(?:-[a-z]+)?="([^"]+)"', html)))
        missing = [k for k in keys if f"{k}:" not in i18n_js and f'"{k}":' not in i18n_js]
        self.assertEqual(missing, [], f"Missing data-i18n keys in public/i18n.js: {missing}")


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
            banner_fit = page.evaluate(
                """() => {
                    const f = document.querySelector('.hero-poster-frame');
                    const img = document.querySelector('.hero-poster-img');
                    if (!f || !img) return null;
                    const fr = f.getBoundingClientRect();
                    const ir = img.getBoundingClientRect();
                    return { frameH: Math.round(fr.height), imgH: Math.round(ir.height), gap: Math.round(Math.abs(fr.height - ir.height)) };
                }"""
            )
            self.assertIsNotNone(banner_fit)
            self.assertLessEqual(banner_fit["gap"], 4, f"Hero poster image must fill its frame with no black gap: {banner_fit}")

            # 2. Ahwa Mode Step 0 Setup & Phase Isolation on iPhone
            page.click("#btnDraftTeams")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            # All 8 league pools are visible in Step 0 before locking; future phases stay hidden
            self.assertEqual(page.locator("#ahwaSetupPoolGrid [data-setup-pool]").count(), 8)
            self.assertFalse(page.locator("#draftBar").is_visible())
            self.assertFalse(page.locator("#lockerRoomCard").is_visible())
            self.assertFalse(page.locator("#preKickoffSummaryBar").is_visible())
            # Step 0 defaults to solo 1P vs Ahwa AI + 1-Match Final with Customize Rules collapsed for 1-screen mobile fit
            self.assertTrue(page.locator('#ahwaOpponentBar [data-ahwa-mode="ai"]').evaluate("el => el.classList.contains('active')"))
            self.assertFalse(page.locator("#ahwaCustomizeDetails").evaluate("el => el.open"))
            page.click("#ahwaCustomizeDetails summary")
            self.assertGreaterEqual(
                page.locator("#setupTimerSelect").evaluate("el => parseFloat(getComputedStyle(el).fontSize)"),
                16.0,
            )
            self.assertGreaterEqual(
                page.locator("#ahwaTeamBInput").evaluate("el => parseFloat(getComputedStyle(el).fontSize)"),
                16.0,
            )
            self.assertTrue(page.locator('#ahwaSetupCard [data-setup-series="1"]').evaluate("el => el.classList.contains('active')"))
            self.assertTrue(page.locator('#ahwaSetupCard [data-setup-ban="0"]').evaluate("el => el.classList.contains('active')"))
            page.click('#ahwaSetupCard [data-setup-ban="1"]')
            page.fill("#ahwaTeamBInput", "Yoyo Tashkeela")
            page.click("#btnAhwaStartDraft")

            # Phase 1 (Ban): 1P mystery ban subtitle + Ban search input >= 16px
            page.wait_for_selector("#draftBanPanel:not(.hidden)", timeout=8_000)
            page.wait_for_function(
                "() => (document.getElementById('draftTurnTitle')?.textContent || '').includes('AI banned 1 mystery star')",
                timeout=8_000,
            )
            self.assertTrue(page.locator("#draftBanSearchInput").is_visible())
            self.assertGreaterEqual(
                page.locator("#draftBanSearchInput").evaluate("el => parseFloat(getComputedStyle(el).fontSize)"),
                16.0,
            )
            self.assertTrue(page.locator("#btnLocalSkipAllBans").is_visible())
            self.assertFalse(
                page.locator("#btnSkipBan").is_visible(),
                "Redundant #btnSkipBan must be hidden when #btnLocalSkipAllBans is shown in 1P Ban",
            )
            self.assertFalse(page.locator("#lockerRoomCard").is_visible())

            # 1-tap Skip Bans jumps straight into Pick #1 with #draftBar ABOVE #soccerPitch
            page.click("#btnLocalSkipAllBans")
            page.wait_for_selector("#draftPickerBody:not(.hidden)", timeout=8_000)
            # Locked pool strip stays hidden once Pick 1 begins so Search + Top 5 fit above the iPhone fold
            self.assertFalse(
                page.locator("#draftThemeRow").is_visible(),
                "Locked #draftThemeRow must be hidden during local Ahwa Pick 1+",
            )
            # War of Nerves starts collapsed behind compact drawer pill during drafting
            page.wait_for_selector("#btnToggleMindGamesDrawer", state="visible", timeout=5_000)
            self.assertFalse(page.locator("#draftMindGamesBar").is_visible())
            # Open War of Nerves drawer, draw 1 of 4, verify crystal-clear status + WHEN timing tag
            page.click("#btnToggleMindGamesDrawer")
            page.wait_for_selector("#draftMindGamesBar [data-mg-draw]", timeout=5_000)
            page.locator("#draftMindGamesBar [data-mg-draw]").first.click()
            page.wait_for_selector("#draftMindGamesBar .mg-status-tag", timeout=5_000)
            self.assertTrue(page.locator("#draftMindGamesBar .mg-when-tag").is_visible())
            # Chem View button stays visible on mobile pitch toolbar
            self.assertTrue(page.locator("#btnChemXray").is_visible())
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

            # 3. Quick Fill -> Guided Locker Room sits ABOVE #soccerPitch -> 1-Match Final runs 1 game + 45' Halftime!
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=12_000)
            self.assertIn("Open Locker Room", page.locator("#btnDraftKickoff").inner_text())
            page.wait_for_selector("#lockerRoomCard:not(.hidden)", timeout=8_000)
            locker_vs_pitch = page.evaluate(
                """() => ({
                    lockerTop: document.getElementById('lockerRoomCard').getBoundingClientRect().top,
                    pitchTop: document.getElementById('soccerPitch').getBoundingClientRect().top,
                })"""
            )
            self.assertLess(
                locker_vs_pitch["lockerTop"],
                locker_vs_pitch["pitchTop"],
                "In Phase 3, #lockerRoomCard must sit ABOVE #soccerPitch",
            )

            chem_legend = page.locator("#pitchChemLegend").inner_text()
            self.assertIn("+7", chem_legend, f"Expected +7 in chemistry legend, got: {chem_legend!r}")

            # Highest-OVR starter is auto-pre-selected as Captain (Required badge) and Steps 2-4 carry Optional badges
            self.assertTrue(page.locator('#lockerRoomCard [data-locker-step="1"]').evaluate("el => el.classList.contains('is-done')"))
            self.assertGreaterEqual(page.locator("#lockerRoomCard .locker-req-pill.is-req").count(), 1)
            self.assertGreaterEqual(page.locator("#lockerRoomCard .locker-req-pill.is-opt").count(), 2)

            # Tapping Red Captain confirms/changes armband -> opens Sub-step 2 automatically -> Next opens Sub-step 3 -> Kick Off
            page.wait_for_selector('#captainChoicePrompt [data-pick-captain-team="1"]', timeout=8_000)
            page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').first.click()
            page.wait_for_selector('#lockerRoomCard [data-locker-step="2"].is-open', timeout=5_000)
            page.click('#lockerRoomCard [data-locker-next="3"]')
            page.wait_for_selector('#lockerRoomCard [data-locker-step="3"].is-open', timeout=5_000)
            # Expand all coaches & stadiums and verify AI's chosen coach & stadium are disabled/taken
            if page.locator("#btnToggleAllManagers").is_visible():
                page.click("#btnToggleAllManagers")
            if page.locator("#btnToggleAllStadiums").is_visible():
                page.click("#btnToggleAllStadiums")
            self.assertGreaterEqual(
                page.locator("#managerPickerStrip .mgr-card.is-taken[disabled]").count(),
                1,
                "AI's chosen coach must be disabled & marked Taken for the other team",
            )
            self.assertGreaterEqual(
                page.locator("#stadiumPickerStrip .std-card.is-taken[disabled]").count(),
                1,
                "AI's chosen stadium must be disabled & marked Taken for the other team",
            )
            page.click("#btnLockerKickoff")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=8_000)
            # Unused War of Nerves card appears as inline banner inside Pre-Match Studio (no extra modal)
            self.assertTrue(page.locator("#trumpNudgeModal").evaluate("el => el.classList.contains('hidden')"))
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
            page.click("#btnHalftimeResume")
            page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
            page.click("#btnSkipSim")
            page.wait_for_selector("#resultsSection:not(.hidden)", timeout=10_000)
            # Stepper remains visible and highlights Step 4 (Kick Off)
            self.assertTrue(page.locator('#matchFlowStepper [data-flow-step="kickoff"]').evaluate("el => el.classList.contains('is-active')"))
            # Verify custom team name persisted and Victory Modal buttons NEVER show raw i18n keys
            if page.locator("#btnCloseOutcomeModal").is_visible():
                self.assertIn("Yoyo Tashkeela", page.locator("#resultOutcomeScore").inner_text())
                rematch_txt = page.locator("#btnOutcomeRematch").inner_text()
                self.assertIn("Rematch", rematch_txt)
                self.assertNotIn("btnPost", rematch_txt)
                page.click("#btnCloseOutcomeModal")
            self.assertIn("Rematch", page.locator("#btnResultsRematch").inner_text())
            self.assertNotIn("btnPost", page.locator("#btnResultsRematch").inner_text())
            self.assertTrue(page.locator("#btnResultsNewDraft").is_visible())
            self.assertTrue(page.locator("#btnResultsChangeMode").is_visible())
            total_played = page.evaluate("() => window.ElTashkeelaApp ? document.querySelector('#numGamesInput')?.value : ''")
            self.assertEqual(total_played, "1", "1-Match Final must simulate exactly 1 match, not 100")

            # 3b. New Draft -> Pass & Play (2P) after a 1P vs Ahwa AI match must cleanly launch 2P (not stuck in AI)
            page.click("#btnResultsNewDraft")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            page.click('#ahwaOpponentBar [data-ahwa-mode="pass_play"]')
            page.click("#btnAhwaStartDraft")
            page.wait_for_selector("#draftBanPanel:not(.hidden)", timeout=8_000)
            ban_badge_2p = page.locator("#draftStepBadge").inner_text().strip()
            ban_title_2p = page.locator("#draftTurnTitle").inner_text().strip()
            self.assertIn("1/2", ban_badge_2p, f"Expected 2P Ban 1/2 badge, got: {ban_badge_2p!r}")
            self.assertNotIn("AI banned", ban_title_2p, f"Should launch 2P Pass & Play, not AI: {ban_title_2p!r}")

            # Verify Arabic RTL cursive font on main-app draft pills + light 100% contrast on Khomasy ticker
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            rtl_and_ticker = page.evaluate(
                """() => {
                    const stepPill = document.getElementById('draftStepBadge');
                    const budgetPill = document.getElementById('btnToggleDraftBudget');
                    const tickerPct = document.getElementById('leagueTickerPct');
                    return {
                        stepFont: stepPill ? getComputedStyle(stepPill).fontFamily : '',
                        stepSpacing: stepPill ? getComputedStyle(stepPill).letterSpacing : '',
                        budgetSpacing: budgetPill ? getComputedStyle(budgetPill).letterSpacing : '',
                        tickerColor: tickerPct ? getComputedStyle(tickerPct).color : '',
                    };
                }"""
            )
            self.assertIn("IBM Plex Sans Arabic", rtl_and_ticker["stepFont"], f"RTL draft pill font mismatch: {rtl_and_ticker}")
            self.assertIn(rtl_and_ticker["stepSpacing"], ("0px", "normal"), f"RTL draft pill letterSpacing: {rtl_and_ticker}")
            self.assertIn(rtl_and_ticker["budgetSpacing"], ("0px", "normal"), f"RTL budget pill letterSpacing: {rtl_and_ticker}")
            self.assertEqual(rtl_and_ticker["tickerColor"], "rgb(252, 249, 242)", f"Khomasy ticker pct color: {rtl_and_ticker}")
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'ltr'", timeout=5_000)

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
