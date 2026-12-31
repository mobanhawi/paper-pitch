"""End-to-end Playwright test suite for El Tashkeela (Desktop + Mobile + Arabic RTL).

Serves `public/` via a local HTTP server on an ephemeral port and verifies:
- Desktop (1280x800) and Mobile (390x844) viewports
- English (dir="ltr") and Arabic RTL (dir="rtl") toggle with zero horizontal overflow
- Zero broken images (naturalWidth > 0) and zero uncaught JS pageerrors
- Ahwa Pass & Play draft flow + War of Nerves shuffled card draw + Quick Fill
  + 100-game simulation theater + Results with El3alamy title stamp
- Daily Tashkeela opens and renders leaderboard
- How to Play 15s video strip renders 4 cards and opens #videoPlayerModal
"""

from __future__ import annotations

import functools
import http.server
import socketserver
import threading
import unittest
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None  # type: ignore[assignment]

PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"


class _QuietPublicHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
        ".js": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
    }

    def do_GET(self) -> None:
        clean = self.path.split("?", 1)[0].rstrip("/")
        if clean in {"/guide", "/about", "/faq", "/privacy"}:
            self.path = f"{clean}.html"
        super().do_GET()

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return


class _ReusableTCPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


@unittest.skipIf(sync_playwright is None, "playwright is not installed in this environment")
class ElTashkeelaE2ETests(unittest.TestCase):
    server: _ReusableTCPServer
    server_thread: threading.Thread
    base_url: str
    pw: object
    browser: object

    @classmethod
    def setUpClass(cls) -> None:
        handler = functools.partial(_QuietPublicHandler, directory=str(PUBLIC_DIR))
        cls.server = _ReusableTCPServer(("127.0.0.1", 0), handler)
        port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{port}"
        cls.server_thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.server_thread.start()

        assert sync_playwright is not None
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(headless=True)

    @classmethod
    def tearDownClass(cls) -> None:
        try:
            cls.browser.close()
        finally:
            cls.pw.stop()
            cls.server.shutdown()
            cls.server.server_close()

    def _new_page(self, width: int, height: int):
        context = self.browser.new_context(viewport={"width": width, "height": height})
        page = context.new_page()
        page_errors: list[str] = []
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        return context, page, page_errors

    def _wait_for_wasm_ready(self, page) -> None:
        page.wait_for_function(
            "() => typeof window.PaperSoccerSim !== 'undefined' && "
            "!document.getElementById('wasmStatus')?.classList.contains('is-loading')",
            timeout=20_000,
        )

    def _assert_no_horizontal_overflow(self, page, label: str) -> None:
        metrics = page.evaluate(
            "() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth })"
        )
        self.assertLessEqual(
            metrics["scrollWidth"],
            metrics["clientWidth"] + 2,
            f"Horizontal overflow detected ({label}): {metrics}",
        )

    def _assert_no_broken_images(self, page, label: str) -> None:
        # Scroll lazy-loaded images into view before verifying naturalWidth > 0
        page.evaluate(
            """async () => {
                const imgs = Array.from(document.querySelectorAll('img'));
                for (const img of imgs) {
                    const style = window.getComputedStyle(img);
                    if (style.display === 'none' || style.visibility === 'hidden') continue;
                    if (img.closest('.hidden')) continue;
                    img.scrollIntoView({ behavior: 'instant', block: 'center' });
                    if (!img.complete) {
                        await new Promise((resolve) => {
                            const done = () => resolve();
                            img.addEventListener('load', done, { once: true });
                            img.addEventListener('error', done, { once: true });
                            setTimeout(done, 4000);
                        });
                    }
                }
                window.scrollTo(0, 0);
            }"""
        )
        broken = page.evaluate(
            """() => {
                const bad = [];
                for (const img of document.querySelectorAll('img')) {
                    const style = window.getComputedStyle(img);
                    if (style.display === 'none' || style.visibility === 'hidden') continue;
                    if (img.closest('.hidden')) continue;
                    if (!img.complete || img.naturalWidth <= 0) {
                        bad.append ? null : bad.push({ src: img.getAttribute('src'), alt: img.alt, w: img.naturalWidth });
                    }
                }
                return bad;
            }"""
        )
        self.assertEqual(broken, [], f"Broken images found ({label}): {broken}")

    def test_hero_ltr_rtl_and_responsive_no_overflow_desktop_and_mobile(self) -> None:
        for label, (w, h) in [("desktop", (1280, 800)), ("mobile", (390, 844))]:
            with self.subTest(viewport=label):
                ctx, page, page_errors = self._new_page(w, h)
                try:
                    page.goto(self.base_url, wait_until="domcontentloaded")
                    self._wait_for_wasm_ready(page)

                    # Verify initial LTR English state
                    self.assertEqual(page.evaluate("() => document.documentElement.dir"), "ltr")
                    self._assert_no_horizontal_overflow(page, f"{label}-ltr")
                    self._assert_no_broken_images(page, f"{label}-ltr")

                    # Toggle to Arabic RTL
                    page.click("#btnLangToggle")
                    page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
                    self.assertEqual(page.evaluate("() => document.documentElement.lang"), "ar")
                    self._assert_no_horizontal_overflow(page, f"{label}-rtl")

                    # Toggle back to English LTR
                    page.click("#btnLangToggle")
                    page.wait_for_function("() => document.documentElement.dir === 'ltr'", timeout=5_000)
                    self._assert_no_horizontal_overflow(page, f"{label}-ltr-return")

                    self.assertEqual(page_errors, [], f"Uncaught JS pageerrors ({label}): {page_errors}")
                finally:
                    ctx.close()

    def test_ahwa_draft_war_of_nerves_quick_fill_100_sim_and_el3alamy_stamp(self) -> None:
        ctx, page, page_errors = self._new_page(1280, 800)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # 1. Start Ahwa Mode -> Step 0 defaults to solo 1P vs Ahwa AI + 1-Match Final with Customize Rules collapsed
            page.click("#btnDraftTeams")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            self.assertEqual(page.locator("#ahwaSetupPoolGrid [data-setup-pool]").count(), 8)
            self.assertFalse(page.locator("#draftBar").is_visible())
            self.assertFalse(page.locator("#lockerRoomCard").is_visible())
            self.assertFalse(page.locator("#preKickoffSummaryBar").is_visible())
            self.assertTrue(page.locator('#ahwaOpponentBar [data-ahwa-mode="ai"]').evaluate("el => el.classList.contains('active')"))
            self.assertFalse(page.locator("#ahwaCustomizeDetails").evaluate("el => el.open"), "Customize Rules should start collapsed")
            # Switch to Pass & Play (2P), expand Customize Rules, set 100-Match Series & custom team names
            page.click('#ahwaOpponentBar [data-ahwa-mode="pass_play"]')
            page.click("#ahwaCustomizeDetails summary")
            page.click('#ahwaSetupCard [data-setup-series="100"]')
            page.fill("#ahwaTeamAInput", "Bibo Tashkeela")
            page.fill("#ahwaTeamBInput", "Yoyo Tashkeela")
            page.click("#btnAhwaStartDraft")

            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            page.wait_for_selector("#draftBanPanel:not(.hidden) .ban-pick-chip", timeout=8_000)
            first_ban_chip = page.locator("#draftBanPanel .ban-pick-chip").first
            banned_label = first_ban_chip.inner_text().replace("🚫", "").strip()
            banned_name = banned_label.split("\n")[0].strip()
            first_ban_chip.click()
            # 2P privacy curtain between Blue Ban (1/2) and Red Ban (2/2)
            page.wait_for_selector("#passHandoffOverlay:not(.hidden)", timeout=5_000)
            page.click("#btnPassHandoffReady")
            # Turn 2 (Red): Blue's already-banned star must be excluded from Red's ban choices
            red_ban_chips = page.locator("#draftBanPanel .ban-pick-chip").all_inner_texts()
            self.assertFalse(any(banned_name in txt for txt in red_ban_chips), f"Blue's banned star {banned_name!r} should be excluded from Red's ban chips")
            page.wait_for_selector("#btnLocalSkipAllBans", timeout=5_000)
            page.click("#btnLocalSkipAllBans")
            page.wait_for_selector("#draftBannedStrip:not(.hidden)", timeout=5_000)
            self.assertIn(banned_name, page.locator("#draftBannedStrip").inner_text())

            # 2. War of Nerves (حرب الأعصاب) starts collapsed behind compact pill during drafting -> open drawer -> draw & Hide/Peek
            page.wait_for_selector("#btnToggleMindGamesDrawer", state="visible", timeout=8_000)
            self.assertFalse(page.locator("#draftMindGamesBar").is_visible())
            page.click("#btnToggleMindGamesDrawer")
            page.wait_for_selector("#draftMindGamesBar:not(.hidden) [data-mg-draw]", timeout=8_000)
            self.assertTrue(page.locator("#draftMindGamesBar .mg-owner-pill").is_visible())
            self.assertTrue(page.locator("#draftMindGamesBar .mg-opp-status").is_visible())
            mystery_cards = page.locator("#draftMindGamesBar [data-mg-draw]")
            self.assertEqual(mystery_cards.count(), 4, "Expected 4 face-down War of Nerves cards")
            mystery_cards.first.click()

            # Drawn card should replace the face-down grid with the revealed card & action pills
            page.wait_for_selector("#draftMindGamesBar .mindgames-pills", timeout=5_000)
            self.assertEqual(page.locator("#draftMindGamesBar [data-mg-draw]").count(), 0)
            self.assertTrue(page.locator("#draftMindGamesBar .mg-opp-status").is_visible())

            # Ahwa privacy Hide -> Peek roundtrip
            hide_btn = page.locator("#draftMindGamesBar [data-mg-hide]")
            if hide_btn.count() > 0:
                hide_btn.click()
                page.wait_for_selector("#draftMindGamesBar .mg-privacy-mask", timeout=5_000)
                page.click("#draftMindGamesBar [data-mg-peek]")
                page.wait_for_selector("#draftMindGamesBar .mindgames-pills", timeout=5_000)

            # 3. Smart Auto-Fill XI rest of the 22 picks (and verify banned star was NEVER drafted!)
            self.assertIn("Smart Auto-Fill", page.locator("#btnDraftAutoFill").inner_text())
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)
            self.assertIn("Open Locker Room", page.locator("#btnDraftKickoff").inner_text())
            roster_text = page.locator("#rosterListA").inner_text() + " " + page.locator("#rosterListB").inner_text()
            self.assertNotIn(banned_name, roster_text, f"Banned player {banned_name!r} must be excluded from Quick Fill")

            # 3b. Unified Guided 4-Step Locker Room (Blue isolated first -> Lock & Hand to Red -> Red isolated -> Kick Off)
            self.assertEqual(page.locator("#btnAddTeamA, #btnAddTeamB").count(), 0, "Custom player buttons must be removed")
            page.wait_for_selector("#lockerRoomCard:not(.hidden)", timeout=5_000)
            # Duplicate captain dropdowns must NOT exist in checklist
            self.assertEqual(page.locator("#captainSelectA, #captainSelectB").count(), 0)
            # Highest-OVR starter is auto-pre-selected as Captain so casual players aren't blocked
            self.assertTrue(page.locator('#lockerRoomCard [data-locker-step="1"]').evaluate("el => el.classList.contains('is-done')"))
            self.assertEqual(page.locator("#captainChoicePrompt .cap-chip.is-selected").count(), 1)

            # Sub-step 1: Blue Captain only (Red chips hidden in 2P privacy) -> tapping starter confirms & auto-opens Sub-step 2
            self.assertEqual(page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').count(), 0)
            page.locator('#captainChoicePrompt [data-pick-captain-team="0"]').first.click()
            page.wait_for_selector('#lockerRoomCard [data-locker-step="2"].is-open', timeout=5_000)

            # Sub-step 2: Formation & Tactics
            self.assertTrue(page.locator("#lockerFormationSwitcher").is_visible())
            self.assertEqual(page.locator("#tacticCardGrid .tactic-drain-badge").count(), 6)
            self.assertEqual(page.locator("#tacticCardGrid .tactic-fit-badge").count(), 6)
            page.locator('#tacticCardGrid [data-tactic-value="counter_attack"]').click()
            page.wait_for_selector('#tacticCardGrid [data-tactic-value="counter_attack"].is-selected', timeout=5_000)

            # Sub-step 3: Coach & Stadium default to Top 5 Best-Fit + expandable to all 38/21
            page.click('#lockerRoomCard [data-locker-toggle="3"]')
            page.wait_for_selector('#lockerRoomCard [data-locker-step="3"].is-open', timeout=5_000)
            self.assertEqual(page.locator("#managerPickerWrap [data-manager-cat]").count(), 6)
            self.assertEqual(page.locator("#stadiumPickerWrap [data-stadium-cat]").count(), 6)
            self.assertLessEqual(page.locator("#managerPickerStrip [data-manager-id]").count(), 5)
            self.assertLessEqual(page.locator("#stadiumPickerStrip [data-stadium-id]").count(), 5)
            page.click("#btnToggleAllManagers")
            page.click("#btnToggleAllStadiums")
            self.assertGreaterEqual(page.locator("#managerPickerStrip [data-manager-id]").count(), 35)
            self.assertGreaterEqual(page.locator("#stadiumPickerStrip [data-stadium-id]").count(), 20)
            page.locator('#managerPickerStrip [data-manager-id="hassan_shehata"]').click()
            page.locator('#stadiumPickerStrip [data-stadium-id="borg_el_arab"]').click()

            # Lock Blue Setup -> Pass Phone curtain -> Red isolated Locker Room
            self.assertIn("Bibo Tashkeela", page.locator("#btnLockBlueHandToRed").inner_text())
            self.assertIn("Yoyo Tashkeela", page.locator("#btnLockBlueHandToRed").inner_text())
            page.click("#btnLockBlueHandToRed")
            page.wait_for_selector("#passHandoffOverlay:not(.hidden)", timeout=5_000)
            page.click("#btnPassHandoffReady")
            page.wait_for_selector('#captainChoicePrompt [data-pick-captain-team="1"]', timeout=5_000)
            self.assertEqual(page.locator('#captainChoicePrompt [data-pick-captain-team="0"]').count(), 0)
            page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').first.click()

            # 4. 100-game series -> Pre-Match Studio opens directly (embedded Trump callout, no #trumpNudgeModal!) -> Kick Off
            self.assertEqual(page.locator("#numGamesInput").input_value(), "100")
            self.assertEqual(page.locator("#numGamesInput").get_attribute("type"), "hidden")
            page.click("#btnLockerKickoff")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=8_000)
            self.assertTrue(page.locator("#trumpNudgeModal").evaluate("el => el.classList.contains('hidden')"))
            self.assertTrue(page.locator("#studioTrumpCallout").is_visible(), "Expected optional War of Nerves banner inside Pre-Match Studio")
            self.assertEqual(page.locator("#expertAnalysisModal .ea-duel-card").count(), 3)
            odds_sum = page.evaluate(
                """() => {
                    const m = document.getElementById('expertAnalysisModal');
                    const nums = Array.from(m.querySelectorAll('.ea-odds-labels b')).map(b => parseInt(b.textContent, 10) || 0);
                    return nums.reduce((a, b) => a + b, 0);
                }"""
            )
            self.assertEqual(odds_sum, 100, f"Expected Expert Analysis odds to sum to 100, got {odds_sum}")
            self._assert_no_horizontal_overflow(page, "desktop-expert-modal")

            # Click Kick Off inside Expert Analysis modal -> launches live simulation theater
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#simTheater:not(.hidden)", timeout=8_000)
            self.assertTrue(page.locator('#matchFlowStepper [data-flow-step="kickoff"]').evaluate("el => el.classList.contains('is-active')"))

            # Skip animation to settle results quickly and verify Outcome Modal + Results + El3alamy stamp + Post-Match CTAs
            page.click("#btnSkipSim")
            page.wait_for_selector("#resultsSection:not(.hidden)", timeout=15_000)
            page.wait_for_selector("#resultTitleStamp:not(.hidden)", timeout=8_000)
            page.wait_for_selector("#resultOutcomeModal:not(.hidden)", timeout=8_000)
            self.assertIn("Bibo Tashkeela", page.locator("#resultOutcomeScore").inner_text())
            self.assertIn("Yoyo Tashkeela", page.locator("#resultOutcomeScore").inner_text())
            self.assertIn("Rematch", page.locator("#btnOutcomeRematch").inner_text())
            self.assertNotIn("btnPost", page.locator("#btnOutcomeRematch").inner_text())
            self.assertTrue(page.locator("#btnOutcomeNewDraft").is_visible())
            self.assertTrue(page.locator("#btnOutcomeChangeMode").is_visible())

            # Verify illustrated winner/loser card loaded with naturalWidth > 0
            page.wait_for_function(
                "() => { const img = document.getElementById('resultOutcomeImg'); return img && img.complete && img.naturalWidth > 0; }",
                timeout=8_000,
            )
            first_src = page.locator("#resultOutcomeImg").get_attribute("src") or ""
            self.assertRegex(first_src, r"^/assets/cards/result-(win|lose)-(blue|red)-[12]\.webp$")

            # Toggle to Loser Reaction (Ahwa Pass & Play) and confirm image updates & loads
            toggle_btn = page.locator("#btnToggleOutcomeSide")
            self.assertTrue(toggle_btn.is_visible(), "Expected Loser Reaction toggle button in Ahwa mode")
            toggle_btn.click()
            page.wait_for_function(
                "(prev) => { const img = document.getElementById('resultOutcomeImg'); return img && img.getAttribute('src') !== prev && img.complete && img.naturalWidth > 0; }",
                arg=first_src,
                timeout=8_000,
            )
            second_src = page.locator("#resultOutcomeImg").get_attribute("src") or ""
            self.assertRegex(second_src, r"^/assets/cards/result-(win|lose)-(blue|red)-[12]\.webp$")
            self.assertNotEqual(first_src, second_src)

            # Close outcome modal cleanly & verify Full Report next-step CTAs
            page.click("#btnCloseOutcomeModal")
            page.wait_for_selector("#resultOutcomeModal.hidden", state="attached", timeout=5_000)
            self.assertTrue(page.locator("#btnResultsRematch").is_visible())
            self.assertTrue(page.locator("#btnResultsNewDraft").is_visible())
            self.assertTrue(page.locator("#btnResultsChangeMode").is_visible())

            stamp_main = page.locator("#resultTitleStamp .rts-main").inner_text().strip()
            self.assertTrue(len(stamp_main) > 0, "Expected non-empty El3alamy title stamp in #resultTitleStamp")
            # Verify title comes from ElTashkeelaTitles registry (which defines El3alamy & match titles)
            valid_titles = page.evaluate(
                "() => Object.values(window.ElTashkeelaTitles?.MATCH_TITLES || {}).flatMap(t => [t.en, t.ar])"
            )
            self.assertIn(stamp_main, valid_titles, f"Unexpected title stamp: {stamp_main}")
            self.assertIn("EL3ALAMY", valid_titles)

            orig_champ = page.locator("#championName").inner_text().strip()
            orig_headline = page.locator("#championHeadline").inner_text().strip()

            # 5. Shareable Match Report link: falls back cleanly to /#r= on static server,
            #    and mints short /r/:code links when /api/reports is available
            page.click("#btnShareReportLink")
            page.wait_for_function(
                "() => Boolean(document.getElementById('btnShareReportLink')?.getAttribute('data-share-url'))",
                timeout=8_000,
            )
            share_url = page.locator("#btnShareReportLink").get_attribute("data-share-url") or ""
            self.assertIn("/#r=", share_url, f"Expected #r= fallback share URL on static server, got {share_url!r}")

            self._assert_no_horizontal_overflow(page, "desktop-results")
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in draft/sim flow: {page_errors}")

            # Open the shared #r= URL in a fresh page and verify deterministic report load without modal
            ctx2, page2, page_errors2 = self._new_page(1280, 800)
            try:
                page2.goto(share_url, wait_until="domcontentloaded")
                self._wait_for_wasm_ready(page2)
                page2.wait_for_selector("#resultsSection:not(.hidden)", timeout=15_000)
                page2.wait_for_selector("#sharedReportBanner:not(.hidden)", timeout=8_000)
                self.assertIn("hidden", page2.locator("#resultOutcomeModal").get_attribute("class") or "")
                self.assertEqual(page2.locator("#championName").inner_text().strip(), orig_champ)
                self.assertEqual(page2.locator("#championHeadline").inner_text().strip(), orig_headline)

                # Verify short /r/:code link minting via POST /api/reports
                captured_token = share_url.split("/#r=", 1)[1]
                page2.route(
                    "**/api/reports",
                    lambda route: route.fulfill(
                        status=201,
                        content_type="application/json",
                        body='{"code":"k7m2p9x4","path":"/r/k7m2p9x4"}',
                    ),
                )
                page2.evaluate("() => { const b = document.getElementById('btnShareReportLink'); if (b) b.removeAttribute('data-share-url'); }")
                page2.click("#btnShareReportLink")
                page2.wait_for_function(
                    "() => (document.getElementById('btnShareReportLink')?.getAttribute('data-share-url') || '').includes('/r/k7m2p9x4')",
                    timeout=8_000,
                )
                short_url = page2.locator("#btnShareReportLink").get_attribute("data-share-url") or ""
                self.assertTrue(short_url.endswith("/r/k7m2p9x4"), f"Expected short /r/k7m2p9x4 URL, got {short_url!r}")
                self.assertLess(len(short_url), 60)
                self.assertTrue(len(captured_token) > 100)
                self.assertEqual(page_errors2, [], f"Uncaught JS pageerrors on shared report load: {page_errors2}")
            finally:
                ctx2.close()
        finally:
            ctx.close()

    def test_daily_tashkeela_opens_and_renders_leaderboard(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # Verify Daily date uses local calendar date (not stale UTC) & reflects Australia/Sydney ahead of UTC
            local_date_check = page.evaluate(
                """() => {
                    const now = new Date();
                    const expectedLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                    const got = window.ElTashkeelaDaily.getDailyDateKey(now);
                    // Simulate 23:00 UTC on Dec 31: in UTC+11 (Australia/Sydney) local date is Jan 1
                    const probe = new Date(2026, 0, 1, 9, 22, 0);
                    const probeKey = window.ElTashkeelaDaily.getDailyDateKey(probe);
                    const badgeTxt = (document.querySelector('#btnOpenDaily .daily-trigger-streak')?.textContent || '').trim();
                    return { expectedLocal, got, probeKey, badgeTxt };
                }"""
            )
            self.assertEqual(local_date_check["got"], local_date_check["expectedLocal"])
            self.assertEqual(local_date_check["probeKey"], "2026-01-01")
            self.assertEqual(local_date_check["badgeTxt"], local_date_check["expectedLocal"][5:])

            # Seed legacy fake rival row and confirm it gets stripped automatically
            page.evaluate(
                """() => {
                    const key = window.ElTashkeelaDaily.getDailyDateKey();
                    localStorage.setItem('eltashkeela_daily_lb_v1', JSON.stringify({
                        [key]: [{ id: 'r_old', nameEn: 'Fake Rival', score: 900, streak: 9, isRival: true }]
                    }));
                }"""
            )

            page.click("#btnOpenDaily")
            page.wait_for_selector("#dailySection:not(.hidden)", timeout=8_000)
            page.wait_for_selector("#dailySection .daily-lb-wrap .daily-lb-empty", timeout=8_000)

            # Zero fake rival rows before playing
            lb_rows = page.locator("#dailySection .daily-lb-row").count()
            self.assertEqual(lb_rows, 0, f"Expected 0 fake leaderboard rows, got {lb_rows}")
            self.assertTrue(page.locator("#btnDailyShareStreak").is_visible(), "Expected #btnDailyShareStreak visible")

            # Verify Daily specs strip has zero "UTC" wording and valid 60..180M budget + opponent formation
            daily_text = page.locator("#dailySection").inner_text()
            self.assertNotIn("UTC", daily_text, "Daily panel must not contain user-facing 'UTC' wording")
            specs_text = page.locator("#dailySection .daily-specs-strip").inner_text()
            import re
            budget_match = re.search(r"(\d+)M", specs_text)
            self.assertIsNotNone(budget_match, f"Expected budget pill in Daily specs, got {specs_text!r}")
            cap_val = int(budget_match.group(1))
            self.assertGreaterEqual(cap_val, 60)
            self.assertLessEqual(cap_val, 180)
            self.assertEqual(cap_val % 5, 0)
            self.assertRegex(specs_text, r"\((4-3-3|4-4-2|3-5-2|4-2-3-1|5-3-2)\)")

            # Zero horizontal overflow on 390px mobile in both LTR and RTL
            self._assert_no_horizontal_overflow(page, "mobile-daily-ltr")
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            self._assert_no_horizontal_overflow(page, "mobile-daily-rtl")
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'ltr'", timeout=5_000)

            # Click Play Today's XI and verify dynamic Daily budget cap, pool lock, opponent Captain (C), and forced user Captain prompt
            page.click("#btnDailyStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            page.wait_for_selector("#draftBudgetBadge:not(.hidden)", timeout=5_000)
            self.assertTrue(page.locator("#draftBudgetBadge").is_visible())
            self.assertTrue(page.locator("#btnToggleDraftBudget").is_disabled())
            self.assertIn(f"{cap_val}M", page.locator("#btnToggleDraftBudget").inner_text())
            self.assertGreater(page.locator("#draftQuickPicks .cand-style-pill").count(), 0, "Expected preferredStyle pills on quick picks")
            self.assertGreater(page.locator("#rosterListA .captain-tag").count(), 0, "Expected Daily opponent Captain (C) visible")
            self.assertFalse(page.locator("#draftThemeRow").is_visible(), "Expected locked draftThemeRow hidden during Daily Pick 1")
            self.assertGreaterEqual(page.locator("#draftQuickPicks .cand-archetype-pill").count(), 2)
            self._assert_no_horizontal_overflow(page, "mobile-daily-draft")
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#captainChoicePrompt:not(.hidden)", timeout=10_000)
            prog_w = page.evaluate("() => document.getElementById('draftProgressFill')?.style.width || ''")
            self.assertEqual(prog_w, "100%", f"Expected Daily progress bar to reach 100% after 11 picks, got {prog_w!r}")
            self.assertEqual(page.locator('#captainChoicePrompt [data-pick-captain-team="0"]').count(), 0)
            self.assertGreater(page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').count(), 0)
            page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').first.click()
            page.wait_for_selector('#lockerRoomCard [data-locker-step="1"].is-done', timeout=5_000)
            self.assertEqual(page.locator('#captainChoicePrompt .cap-chip.is-selected').count(), 1)
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Daily Tashkeela: {page_errors}")
        finally:
            ctx.close()

    def test_how_to_play_video_strip_and_modal(self) -> None:
        ctx, page, page_errors = self._new_page(1280, 800)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            cards = page.locator("#howToPlayGrid .htp-card")
            self.assertEqual(cards.count(), 4, "Expected 4 How-to-Play 15s video cards")

            cards.first.scroll_into_view_if_needed()
            cards.first.click()

            page.wait_for_selector("#videoPlayerModal:not(.hidden)", timeout=5_000)
            modal_title = page.locator("#videoModalTitle").inner_text().strip()
            video_src = page.locator("#videoModalPlayer").get_attribute("src") or ""
            self.assertTrue(len(modal_title) > 0, "Expected video modal title")
            self.assertTrue(video_src.endswith(".mp4"), f"Expected .mp4 video src, got {video_src!r}")

            page.click("#btnCloseVideoModal")
            page.wait_for_selector("#videoPlayerModal.hidden", state="attached", timeout=5_000)
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in video modal: {page_errors}")
        finally:
            ctx.close()

    def test_ahwa_tip_jar_placements_modal_and_url_validation(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # 1. Footer button + IG + email visible on 390px LTR & RTL, live Ko-fi configured
            footer_btn = page.locator("#btnFooterTipJar")
            footer_btn.scroll_into_view_if_needed()
            self.assertTrue(footer_btn.is_visible())
            self.assertEqual(footer_btn.inner_text().strip(), "☕ Buy me coffee")
            self.assertEqual(
                page.locator("footer a[href='https://instagram.com/eltashkeela']").count(),
                1,
            )
            self.assertEqual(
                page.locator("footer a[href='mailto:me@eltashkeela.com']").count(),
                1,
            )
            self._assert_no_horizontal_overflow(page, "mobile-tipjar-footer-ltr")

            # Live Ko-fi click opens externally via window.open
            live_open = page.evaluate(
                """() => {
                    const calls = [];
                    const origOpen = window.open;
                    window.open = (url, target, features) => { calls.push({ url, target, features }); return null; };
                    try {
                        const defaultUrl = window.ElTashkeelaTipJar.getTipUrl();
                        document.getElementById('btnFooterTipJar').click();
                        return { defaultUrl, calls };
                    } finally {
                        window.open = origOpen;
                    }
                }"""
            )
            self.assertEqual(live_open["defaultUrl"], "https://ko-fi.com/n8bibo")
            self.assertEqual(
                live_open["calls"],
                [{"url": "https://ko-fi.com/n8bibo", "target": "_blank", "features": "noopener,noreferrer"}],
            )

            # Temporarily unset dataset.tipUrl to verify fallback modal + copy
            page.evaluate("() => { delete document.body.dataset.tipUrl; }")
            footer_btn.click()
            page.wait_for_selector("#tipJarModal:not(.hidden)", timeout=5_000)
            self.assertEqual(page.locator("#tipJarModalTitle").inner_text().strip(), "☕ Buy me coffee")
            modal_text_en = page.locator("#tipJarModal").inner_text()
            self.assertIn("100% free forever", modal_text_en)
            self.assertIn("Ko-fi", modal_text_en)
            self.assertIn("Buy Me a Coffee", modal_text_en)
            self.assertIn("InstaPay", modal_text_en)
            self._assert_no_horizontal_overflow(page, "mobile-tipjar-modal-ltr")
            page.keyboard.press("Escape")
            page.wait_for_selector("#tipJarModal.hidden", state="attached", timeout=5_000)

            # Toggle to Arabic RTL and check translated '☕ اعزمني على قهوة' + Masri modal copy + backdrop close
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            footer_btn.scroll_into_view_if_needed()
            self.assertEqual(footer_btn.inner_text().strip(), "☕ اعزمني على قهوة")
            self.assertNotIn("اعزمني على شاي", page.content())
            self._assert_no_horizontal_overflow(page, "mobile-tipjar-footer-rtl")
            footer_btn.click()
            page.wait_for_selector("#tipJarModal:not(.hidden)", timeout=5_000)
            self.assertEqual(page.locator("#tipJarModalTitle").inner_text().strip(), "☕ اعزمني على قهوة")
            modal_text_ar = page.locator("#tipJarModal").inner_text()
            self.assertIn("ببلاش للأبد ومن غير تسجيل دخول", modal_text_ar)
            self.assertNotIn("اعزمني على شاي", modal_text_ar)
            self._assert_no_horizontal_overflow(page, "mobile-tipjar-modal-rtl")
            page.mouse.click(4, 4)
            page.wait_for_selector("#tipJarModal.hidden", state="attached", timeout=5_000)

            # Toggle back to EN for validation + round-gated post-match flow
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'ltr'", timeout=5_000)

            # 2. Safe https:// validation + unsafe URL rejection
            validation = page.evaluate(
                """() => {
                    const calls = [];
                    const origOpen = window.open;
                    window.open = (url, target, features) => { calls.push({ url, target, features }); return null; };
                    try {
                        const api = window.ElTashkeelaTipJar;
                        const results = {};

                        window.ELTASHKEELA_TIP_URL = 'javascript:alert(1)';
                        document.body.dataset.tipUrl = 'https://ko-fi.com/fallback';
                        results.jsUrl = api.getTipUrl();
                        results.jsAction = api.open();
                        api.closeModal();

                        window.ELTASHKEELA_TIP_URL = 'http://insecure.example/tip';
                        results.httpUrl = api.getTipUrl();

                        window.ELTASHKEELA_TIP_URL = 'https://user:pass@example.com/tip';
                        results.credUrl = api.getTipUrl();

                        delete window.ELTASHKEELA_TIP_URL;
                        document.body.dataset.tipUrl = 'https://ko-fi.com/eltashkeela';
                        results.datasetUrl = api.getTipUrl();
                        results.datasetAction = api.open();

                        window.ELTASHKEELA_TIP_URL = 'https://buymeacoffee.com/eltashkeela';
                        results.overrideUrl = api.getTipUrl();
                        results.overrideAction = api.open();

                        delete window.ELTASHKEELA_TIP_URL;
                        delete document.body.dataset.tipUrl;
                        results.calls = calls;
                        return results;
                    } finally {
                        window.open = origOpen;
                    }
                }"""
            )
            self.assertEqual(validation["jsUrl"], "")
            self.assertEqual(validation["jsAction"]["mode"], "modal")
            self.assertEqual(validation["httpUrl"], "")
            self.assertEqual(validation["credUrl"], "")
            self.assertEqual(validation["datasetUrl"], "https://ko-fi.com/eltashkeela")
            self.assertEqual(validation["datasetAction"]["mode"], "external")
            self.assertEqual(validation["overrideUrl"], "https://buymeacoffee.com/eltashkeela")
            self.assertEqual(validation["overrideAction"]["mode"], "external")
            self.assertEqual(
                validation["calls"],
                [
                    {"url": "https://ko-fi.com/eltashkeela", "target": "_blank", "features": "noopener,noreferrer"},
                    {"url": "https://buymeacoffee.com/eltashkeela", "target": "_blank", "features": "noopener,noreferrer"},
                ],
            )

            # 3. Round 1 (solo 1P + 1-Match Final default): post-match Tip Jar MUST stay hidden
            page.evaluate("() => localStorage.removeItem('eltashkeela_completed_rounds_v1')")
            page.click("#btnDraftTeams")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            page.click("#btnAhwaStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)
            page.wait_for_selector("#lockerRoomCard:not(.hidden)", timeout=5_000)
            page.click("#btnLockerKickoff")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=8_000)
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
            page.click("#btnHalftimeResume")
            page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
            page.click("#btnSkipSim")
            page.wait_for_selector("#resultOutcomeModal:not(.hidden)", timeout=15_000)
            self.assertTrue("hidden" in (page.locator("#btnOutcomeTipJar").get_attribute("class") or ""))
            self.assertTrue("hidden" in (page.locator("#resultsTipCard").get_attribute("class") or ""))
            page.click("#btnCloseOutcomeModal")
            page.wait_for_selector("#resultOutcomeModal.hidden", state="attached", timeout=5_000)

            # 4. Round 3: seed completed rounds = 2, click Rematch -> Tip Jar shows!
            page.evaluate("() => localStorage.setItem('eltashkeela_completed_rounds_v1', '2')")
            page.click("#btnResultsRematch")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=8_000)
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
            page.click("#btnHalftimeResume")
            page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
            page.click("#btnSkipSim")
            page.wait_for_selector("#resultOutcomeModal:not(.hidden)", timeout=15_000)

            outcome_tip = page.locator("#btnOutcomeTipJar")
            self.assertTrue(outcome_tip.is_visible())
            self.assertEqual(outcome_tip.inner_text().strip(), "☕ Buy me coffee")
            outcome_tip.click()
            page.wait_for_selector("#tipJarModal:not(.hidden)", timeout=5_000)

            # Escape closes only #tipJarModal, leaving #resultOutcomeModal visible
            page.keyboard.press("Escape")
            page.wait_for_selector("#tipJarModal.hidden", state="attached", timeout=5_000)
            self.assertFalse(
                "hidden" in (page.locator("#resultOutcomeModal").get_attribute("class") or ""),
                "Expected Escape to keep #resultOutcomeModal open after closing #tipJarModal",
            )
            page.click("#btnCloseOutcomeModal")
            page.wait_for_selector("#resultOutcomeModal.hidden", state="attached", timeout=5_000)

            # Verify #resultsTipCard below match results (LTR + RTL)
            results_card = page.locator("#resultsTipCard")
            results_card.scroll_into_view_if_needed()
            self.assertTrue(results_card.is_visible())
            self.assertIn("Enjoyed the match?", results_card.inner_text())
            self.assertEqual(page.locator("#btnResultsTipJar").inner_text().strip(), "☕ Buy me coffee")
            self._assert_no_horizontal_overflow(page, "mobile-tipjar-results-ltr")

            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            results_card.scroll_into_view_if_needed()
            self.assertIn("الماتش عجبك؟ ادعم المطور لو حبيت", results_card.inner_text())
            self.assertEqual(page.locator("#btnResultsTipJar").inner_text().strip(), "☕ اعزمني على قهوة")
            self.assertEqual(page.locator("#btnOutcomeTipJar").inner_text().strip(), "☕ اعزمني على قهوة")
            self._assert_no_horizontal_overflow(page, "mobile-tipjar-results-rtl")

            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Tip Jar test: {page_errors}")
        finally:
            ctx.close()

    def test_nyt_chem_link_tooltip_and_mobile_draft_order(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # 1. On mobile active draft, 1P skips Ban by default and #tacticPickerPanel MUST NOT sit above #soccerPitch
            page.click("#btnDraftTeams")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            page.click("#btnAhwaStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            page.wait_for_selector("#draftPickerBody:not(.hidden)", timeout=8_000)
            self.assertTrue(page.locator("#btnChemXray").is_visible(), "Expected Chem View visible on mobile pitch bar during drafting")
            tactic_hidden_or_below = page.evaluate(
                """() => {
                    const pitch = document.getElementById('soccerPitch');
                    const tac = document.getElementById('tacticPickerPanel');
                    if (!pitch || !tac) return true;
                    const tacStyle = window.getComputedStyle(tac);
                    if (tacStyle.display === 'none' || tacStyle.visibility === 'hidden') return true;
                    return tac.getBoundingClientRect().top >= pitch.getBoundingClientRect().top;
                }"""
            )
            self.assertTrue(tactic_hidden_or_below, "Expected #tacticPickerPanel not above #soccerPitch on 390px active draft")
            self._assert_no_horizontal_overflow(page, "mobile-draft-active-ltr")

            # 2. Quick-fill XI -> verify Gabriel-filtered interactive chem links + EN/AR color tooltip
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)
            self.assertEqual(page.locator("#pitchChemLayer .chem-beam-group[role='button']").count() > 0, True)
            self.assertEqual(page.locator("#pitchChemBadgesLayer .chem-mid-pill:not(.is-preview)").count(), 0)

            page.evaluate(
                """() => {
                    const g = document.querySelector('#pitchChemLayer .chem-beam-group[data-team-idx]');
                    if (g) g.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                }"""
            )
            page.wait_for_selector("#pitchChemTooltip:not(.hidden)", timeout=5_000)
            tt_en = page.locator("#pitchChemTooltip").inner_text()
            self.assertTrue(any(w in tt_en for w in ("Gold", "Green", "Blue", "Purple")), f"Unexpected EN tooltip: {tt_en!r}")
            self._assert_no_horizontal_overflow(page, "mobile-chem-tooltip-ltr")

            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            tt_ar = page.locator("#pitchChemTooltip").inner_text()
            self.assertTrue(any(w in tt_ar for w in ("ذهبي", "أخضر", "أزرق", "بنفسجي")), f"Unexpected AR tooltip: {tt_ar!r}")
            self._assert_no_horizontal_overflow(page, "mobile-chem-tooltip-rtl")

            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in NYT/chem test: {page_errors}")
        finally:
            ctx.close()

    def test_khomasy_5v5_inperson_colors_highlights_and_opta_preview(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # Open Khomasy 5v5 panel via Hero tile
            page.click("#btnModeLeagueQuick")
            page.wait_for_selector("#paneModeLeague:not(.hidden)", timeout=5_000)

            # Select Egypt pool & 70M shared budget & 5 friends Pass & Play
            page.select_option("#khomasyPoolSelect", "egypt")
            page.select_option("#khomasyBudgetSelect", "70")
            page.select_option("#khomasyHumansSelect", "5")
            page.click("#btnStartLocalKhomasy")
            page.wait_for_selector("#leagueDraftArea:not(.hidden)", timeout=8_000)

            # Verify Pick 1 starts on Seat 0 (Blue) with pool & budget badges visible
            self.assertEqual(page.evaluate("() => document.body.dataset.khomasyTurn"), "0")
            self.assertIn("Egypt", page.locator("#leaguePoolBadge").inner_text())
            self.assertIn("70M", page.locator("#leagueBudgetBadge").inner_text())
            self._assert_no_horizontal_overflow(page, "mobile-khomasy-draft-turn0-ltr")

            # Make Pick 1 -> transitions to Seat 1 (Red) & locks pool badge
            page.locator("#leagueCandidatesTray .league-card-btn").first.click()
            page.wait_for_function("() => document.body.dataset.khomasyTurn === '1'", timeout=5_000)
            self.assertIn("🔒", page.locator("#leaguePoolBadge").inner_text())

            # Quick-fill remaining 24 picks -> opens unified Opta Expert Analysis modal for 5v5!
            page.click("#btnLeagueQuickFill")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=10_000)
            self.assertEqual(page.locator("#expertAnalysisModal .ea-khomasy-row").count(), 5)
            pct_sum = page.evaluate(
                """() => Array.from(document.querySelectorAll('#expertAnalysisModal .ea-khomasy-pct'))
                    .reduce((acc, el) => acc + (parseInt(el.textContent, 10) || 0), 0)"""
            )
            self.assertEqual(pct_sum, 100, f"Expected 5v5 title odds to sum to 100, got {pct_sum}")
            self._assert_no_horizontal_overflow(page, "mobile-khomasy-opta-ltr")

            # Kick off 20-match season -> skip ticker -> verify highlights deck & 5-row standings table
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#leagueResultsArea:not(.hidden)", timeout=8_000)
            page.click("#btnSkipLeagueTicker")
            page.wait_for_selector("#leagueBanterBanner:not(.hidden)", timeout=8_000)
            self.assertEqual(page.locator("#leagueStandingsBody tr").count(), 5)
            self.assertTrue(page.locator("#leagueHighlightsDeck .league-hl-card").count() > 0)
            self._assert_no_horizontal_overflow(page, "mobile-khomasy-results-ltr")

            # Arabic RTL sanity check
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            self._assert_no_horizontal_overflow(page, "mobile-khomasy-results-rtl")

            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Khomasy test: {page_errors}")
        finally:
            ctx.close()

    def test_phase1_rps_budget_gem_and_mode_switch_reset(self) -> None:
        ctx, page, page_errors = self._new_page(1280, 800)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # 1. Start Ahwa draft (Pass & Play 2P) -> Step 0 -> Ban 1 star (with 2P handoff) -> verify banned strip visible
            page.click("#btnDraftTeams")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            page.click('#ahwaOpponentBar [data-ahwa-mode="pass_play"]')
            page.click("#btnAhwaStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            page.wait_for_selector("#draftBanPanel:not(.hidden) .ban-pick-chip", timeout=8_000)
            page.locator("#draftBanPanel .ban-pick-chip").first.click()
            page.wait_for_selector("#passHandoffOverlay:not(.hidden)", timeout=5_000)
            page.click("#btnPassHandoffReady")
            page.wait_for_selector("#btnLocalSkipAllBans", timeout=5_000)
            page.click("#btnLocalSkipAllBans")
            page.wait_for_selector("#draftBannedStrip:not(.hidden)", timeout=5_000)

            # 2. Enable budget cap on GK Pick #1 -> every quick pick card must still be a GK
            page.click("#btnToggleDraftBudget")
            page.wait_for_selector("#draftBudgetBadge:not(.hidden)", timeout=5_000)
            gk_positions = page.evaluate(
                """() => Array.from(document.querySelectorAll('#draftQuickPicks .cand-pos')).map(el => el.textContent.trim())"""
            )
            self.assertTrue(len(gk_positions) > 0, "Expected GK quick picks under budget cap")
            for pos in gk_positions:
                self.assertEqual(pos, "GK", f"Budget Gem / GK slot must only suggest GK players, got {gk_positions!r}")

            # 3. Quick fill -> verify High Press vs Park the Bus shows tactical edge (not Even) in Locker Room
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)
            page.locator('#captainChoicePrompt [data-pick-captain-team="0"]').first.click()
            page.wait_for_selector('#lockerRoomCard [data-locker-step="2"].is-open', timeout=5_000)
            page.locator('#tacticCardGrid [data-tactic-value="high_press"]').click()
            page.click("#btnLockBlueHandToRed")
            page.wait_for_selector("#passHandoffOverlay:not(.hidden)", timeout=5_000)
            page.click("#btnPassHandoffReady")
            page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').first.click()
            page.wait_for_selector('#lockerRoomCard [data-locker-step="2"].is-open', timeout=5_000)
            page.locator('#tacticCardGrid [data-tactic-value="park_the_bus"]').click()
            edge_text = page.locator("#tacticMatchupBadge").inner_text()
            self.assertNotIn("Even", edge_text, f"High Press vs Park the Bus must show directional edge, got {edge_text!r}")

            # 4. Switch to Daily Tashkeela -> stale Ahwa ban strip must be cleared cleanly
            page.click("#btnOpenDaily")
            page.wait_for_selector("#dailySection:not(.hidden)", timeout=8_000)
            page.click("#btnDailyStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            ban_hidden = page.evaluate("() => document.getElementById('draftBannedStrip')?.classList.contains('hidden') && !(document.getElementById('draftBannedStrip')?.innerHTML || '').trim()")
            self.assertTrue(ban_hidden, "Expected #draftBannedStrip cleared when switching from Ahwa to Daily Tashkeela")
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Phase 1 test: {page_errors}")
        finally:
            ctx.close()

    def test_phase2_ahwa_ai_personas_and_quickfill(self) -> None:
        ctx, page, page_errors = self._new_page(1280, 800)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            page.click("#btnDraftTeams")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            page.wait_for_selector("#ahwaOpponentBar:not(.hidden)", timeout=8_000)

            # Switch to vs Ahwa AI (1P), pick El Hafez persona, enable Secret Ban inside Customize Rules -> Start Draft
            page.click('#ahwaOpponentBar [data-ahwa-mode="ai"]')
            page.wait_for_selector("#ahwaPersonaGroup:not(.hidden)", timeout=5_000)
            page.click('#ahwaOpponentBar [data-ahwa-persona="el_hafez"]')
            page.click("#ahwaCustomizeDetails summary")
            page.click('#ahwaSetupCard [data-setup-ban="1"]')
            page.click("#btnAhwaStartDraft")

            # Wait for AI to finish Blue's mystery ban and hand ban Turn 2 to human
            page.wait_for_function(
                "() => (document.getElementById('draftTurnTitle')?.textContent || '').includes('AI banned 1 mystery star')",
                timeout=8_000,
            )
            page.wait_for_selector("#draftBanQuickPicks:not(.hidden) .ban-pick-chip", timeout=5_000)
            page.click("#btnLocalSkipAllBans")
            page.wait_for_selector("#draftQuickPicks .candidate-card, #draftWaitingOpponent:not(.hidden)", timeout=8_000)

            # Quick fill remaining draft -> verify AI Team 0 captain is auto-confirmed while human picks Red captain
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)
            page.wait_for_selector('#captainChoicePrompt [data-pick-captain-team="1"]', timeout=5_000)
            self.assertEqual(page.locator('#captainChoicePrompt [data-pick-captain-team="0"]').count(), 0)
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Ahwa AI test: {page_errors}")
        finally:
            ctx.close()

    def test_phase2_khomasy_1p_4bots_feed_and_clean_hud(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            page.click("#tabModeLeague")
            page.select_option("#khomasyHumansSelect", "1")
            page.click("#btnStartLocalKhomasy")
            page.wait_for_selector("#leagueDraftArea:not(.hidden)", timeout=8_000)
            self.assertTrue(page.locator("#leagueFlowStepper").is_visible(), "Khomasy 3-step stepper should be visible")
            self.assertTrue(page.locator("#leagueStageGuide").is_visible(), "Khomasy Stage Guide Card should be visible")
            self.assertIn("STEP 2 OF 3", page.locator("#leagueStageBadge").inner_text())

            # Human Seat 0 picks first -> title must say Your Pick (not Pass phone), Queue & Force-Pick hidden
            title_txt = page.locator("#leagueTurnTitle").inner_text()
            self.assertIn("Your Pick", title_txt)
            self.assertNotIn("Pass phone", title_txt)
            self.assertTrue(page.locator("#btnLeagueForcePick").evaluate("el => el.classList.contains('hidden')"))
            self.assertTrue(page.locator("#leagueQueueBar").evaluate("el => el.classList.contains('hidden')"))

            # Pick 1 player -> staggered bots take turns and update #leagueBotFeed
            page.locator("#leagueCandidatesTray .league-card-btn").first.click()
            page.wait_for_selector("#leagueBotFeed:not(.hidden)", timeout=6_000)
            feed_txt = page.locator("#leagueBotFeed").inner_text()
            self.assertIn("picked", feed_txt)

            # Wait for turn to return to human Seat 0 and Quick Fill to Opta
            page.click("#btnLeagueQuickFill")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=10_000)
            self._assert_no_horizontal_overflow(page, "mobile-khomasy-1p-opta")
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Khomasy 1P+4Bots test: {page_errors}")
        finally:
            ctx.close()

    def test_phase2_daily_halftime_modal_and_tactic_switch(self) -> None:
        ctx, page, page_errors = self._new_page(1280, 800)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            page.click("#btnOpenDaily")
            page.wait_for_selector("#dailySection:not(.hidden)", timeout=8_000)
            page.click("#btnDailyStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)

            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)

            # Confirm captain for Red so kickoff proceeds cleanly
            page.wait_for_selector("#captainChoicePrompt .cap-chip", timeout=8_000)
            page.locator("#captainChoicePrompt .cap-chip").first.click()

            # Start Daily 1-match final -> Expert Modal -> Kick Off -> Halftime 45' modal pauses playback
            page.click("#btnDraftKickoff")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=10_000)
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)

            # Switch tactic to High Press and resume 2nd half -> skip to results
            page.locator('#halftimeAdjustBody [data-ht-tactic="high_press"]').click()
            page.click("#btnHalftimeResume")
            page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
            page.click("#btnSkipSim")
            page.wait_for_selector("#resultsSection:not(.hidden)", timeout=10_000)
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Daily Halftime test: {page_errors}")
        finally:
            ctx.close()

    def test_playbook_guide_doc_pages_and_coach_hints_modal(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            for route in ("/guide", "/about", "/faq", "/privacy"):
                resp = page.goto(f"{self.base_url}{route}", wait_until="domcontentloaded")
                self.assertEqual(resp.status, 200, f"Expected HTTP 200 on {route}")
                body_en = page.locator("main").inner_text()
                self.assertNotIn("\u2014", body_en, f"Found em dash on {route} (EN)")
                self._assert_no_horizontal_overflow(page, f"mobile-{route.strip('/')}-ltr")
                if route == "/guide":
                    low = body_en.lower()
                    for banned in ("simulation", "simulate", "simulator", "utc", "webassembly", "durable object"):
                        self.assertNotIn(banned, low, f"Found banned word {banned!r} on /guide (EN)")

                page.click("#btnLangToggle")
                page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
                body_ar = page.locator("main").inner_text()
                self.assertNotIn("\u2014", body_ar, f"Found em dash on {route} (AR)")
                self._assert_no_horizontal_overflow(page, f"mobile-{route.strip('/')}-rtl")
                if route == "/guide":
                    for banned_ar in ("محاكاة", "المحاكي"):
                        self.assertNotIn(banned_ar, body_ar, f"Found banned Arabic word {banned_ar!r} on /guide (AR)")
                page.click("#btnLangToggle")
                page.wait_for_function("() => document.documentElement.dir === 'ltr'", timeout=5_000)

            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)
            page.click("#btnOpenHints")
            page.wait_for_selector("#coachHintsModal:not(.hidden)", timeout=5_000)
            page.click("#btnCloseCoachHints")
            page.wait_for_selector("#coachHintsModal", state="hidden", timeout=5_000)
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Playbook/Hints test: {page_errors}")
        finally:
            ctx.close()

    def test_phase3_mobile_ux_stepper_hints_and_polish(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # Start Daily Tashkeela draft on mobile (390x844)
            page.click("#btnOpenDaily")
            page.wait_for_selector("#dailySection:not(.hidden)", timeout=8_000)
            page.click("#btnDailyStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)

            # Search dropdown must NOT auto-open on draft load
            self.assertTrue(
                page.locator("#draftAcMenu").evaluate("el => el.classList.contains('hidden')"),
                "#draftAcMenu should stay closed on draft load",
            )

            # Draft Pool bar must scroll horizontally without causing page overflow
            self._assert_no_horizontal_overflow(page, "phase3-mobile-daily-ltr")
            pool_scroll = page.locator("#draftThemeRow").evaluate(
                "el => ({ overflowX: getComputedStyle(el).overflowX, scrollW: el.scrollWidth, clientW: el.clientWidth })"
            )
            self.assertIn(pool_scroll["overflowX"], ("auto", "scroll"))

            # 4-step match flow stepper & toggleable guided hint bar visible
            page.wait_for_selector("#matchFlowStepper:not(.hidden)", timeout=5_000)
            page.wait_for_selector("#guidedHintBar:not(.hidden)", timeout=5_000)
            page.click("#btnGuidedHintsToggle")
            self.assertEqual(page.locator("#btnGuidedHintsToggle").get_attribute("aria-pressed"), "false")
            page.click("#btnGuidedHintsToggle")
            self.assertEqual(page.locator("#btnGuidedHintsToggle").get_attribute("aria-pressed"), "true")

            # Escape closes player stat drawer if open
            page.locator("#draftQuickPicks .candidate-card").first.click()
            page.evaluate("() => { const d = document.getElementById('playerStatDrawer'); if (d) d.classList.remove('hidden'); }")
            page.wait_for_selector("#playerStatDrawer:not(.hidden)", timeout=5_000)
            page.keyboard.press("Escape")
            page.wait_for_selector("#playerStatDrawer", state="hidden", timeout=5_000)

            # Finish draft -> mobile-drafting removed -> scoreboard & ? rating popover visible on mobile
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)
            page.click("#btnRatingInfoA")
            page.wait_for_selector("#ratingHelpPopover:not(.hidden)", timeout=5_000)
            self.assertEqual(page.locator("#btnRatingInfoA").get_attribute("aria-expanded"), "true")
            page.click("#btnCloseRatingHelp")
            page.wait_for_selector("#ratingHelpPopover", state="hidden", timeout=5_000)

            # Pick captain and kick off Daily 1-match final -> Halftime -> Results
            page.wait_for_selector("#captainChoicePrompt .cap-chip", timeout=8_000)
            page.locator("#captainChoicePrompt .cap-chip").first.click()
            page.click("#btnDraftKickoff")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=10_000)
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
            page.click("#btnHalftimeResume")
            page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
            page.click("#btnSkipSim")
            page.wait_for_selector("#resultsSection:not(.hidden)", timeout=10_000)
            page.evaluate("() => window.ElTashkeelaApp && document.getElementById('btnSkipReveal')?.classList.remove('hidden')")
            page.evaluate("() => document.getElementById('btnCloseOutcomeModal')?.click()")
            self.assertTrue(
                page.locator("#btnSkipReveal").evaluate("el => el.classList.contains('hidden')"),
                "#btnSkipReveal must be hidden after closing result outcome modal",
            )

            # Stage 4 isolation: stale Draft & Locker cards stay hidden during Results; Change Mode hides stepper
            self.assertFalse(page.locator("#draftBar").is_visible(), "#draftBar should be hidden during Stage 4 Results")
            self.assertFalse(page.locator("#lockerRoomCard").is_visible(), "#lockerRoomCard should be hidden during Stage 4 Results")
            self.assertTrue(page.locator("#stageGuideBanner").is_visible(), "Stage Guide Banner should stay visible")
            page.click("#btnResultsChangeMode")
            page.wait_for_selector("#matchFlowStepper", state="hidden", timeout=5_000)

            # Arabic RTL check for no horizontal overflow
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            self._assert_no_horizontal_overflow(page, "phase3-mobile-daily-rtl")
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Phase 3 mobile UX test: {page_errors}")
        finally:
            ctx.close()

    def test_round2_qa_fog_mode_resets_formation_and_mobile_pitch(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # 1. Daily -> Ahwa transition must unlock budget toggle & allow toggling during BAN 1 STAR
            page.click("#btnOpenDaily")
            page.wait_for_selector("#dailySection:not(.hidden)", timeout=8_000)
            page.click("#btnDailyStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            self.assertTrue(
                page.locator("#btnToggleDraftBudget").is_disabled(),
                "Daily mode should lock the budget pill",
            )

            page.locator("#btnDraftTeams").evaluate("el => el.click()")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            # Solo 1P AI + 1-Match Final are now default; open Customize Rules to confirm 1-Match Final & enable Ban round test
            page.click('#ahwaOpponentBar [data-ahwa-mode="ai"]')
            page.click("#ahwaCustomizeDetails summary")
            page.click('#ahwaSetupCard [data-setup-series="1"]')
            page.click('#ahwaSetupCard [data-setup-ban="1"]')
            page.click("#btnAhwaStartDraft")

            page.wait_for_selector("#draftBanPanel:not(.hidden)", timeout=8_000)
            self.assertFalse(
                page.locator("#btnToggleDraftBudget").is_disabled(),
                "Daily -> Ahwa transition must immediately unlock #btnToggleDraftBudget",
            )
            self.assertNotIn(
                "Daily Cap",
                page.locator("#btnToggleDraftBudget").inner_text(),
                "Daily Cap text must not bleed into Ahwa Mode",
            )
            before_budget = page.locator("#btnToggleDraftBudget").get_attribute("aria-pressed")
            page.click("#btnToggleDraftBudget")
            after_budget = page.locator("#btnToggleDraftBudget").get_attribute("aria-pressed")
            self.assertNotEqual(before_budget, after_budget, "Budget pill must toggle during BAN 1 STAR")
            # Restore Free budget for fast Quick Fill
            if after_budget == "true":
                page.click("#btnToggleDraftBudget")

            # 2. Verify vs Ahwa AI (1P) Fog-of-War & Pass-and-Play boundaries in Unified Locker Room
            page.wait_for_selector("#btnDraftAutoFill:not(.hidden)", timeout=5_000)
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=12_000)

            self.assertEqual(
                page.locator("#btnLockPassTactic").count(),
                0,
                "#btnLockPassTactic must be hidden in vs Ahwa AI mode",
            )
            self.assertTrue(
                page.locator("#btnLockBlueHandToRed").evaluate("el => el.classList.contains('hidden')"),
                "#btnLockBlueHandToRed must be hidden in vs Ahwa AI mode",
            )
            self.assertEqual(
                page.locator('#captainChoicePrompt [data-pick-captain-team="0"]').count(),
                0,
                "Blue AI captain chips must stay hidden before reveal",
            )

            # 3. Step 0 1-Match Final format persists into numGamesInput
            self.assertEqual(page.locator("#numGamesInput").input_value(), "1")

            # 4. Formation round-trip 4-3-3 -> 3-5-2 -> 4-3-3 in Locker Room Sub-step 2 preserves GK & natural forwards
            page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').first.click()
            page.wait_for_selector('#lockerRoomCard [data-locker-step="2"].is-open', timeout=5_000)
            initial_gk = page.evaluate(
                "() => document.querySelector('#rosterListB .roster-row .roster-name')?.innerText"
            )
            page.click('#lockerFormationSwitcher [data-locker-form="3-5-2"]')
            page.click('#lockerFormationSwitcher [data-locker-form="4-3-3"]')
            after_gk = page.evaluate(
                "() => document.querySelector('#rosterListB .roster-row .roster-name')?.innerText"
            )
            if initial_gk and after_gk:
                self.assertEqual(initial_gk, after_gk, "GK must stay in GK slot across formation round-trip")

            # 5. Mobile 390x844 segmented pitch view (My XI + Both) has zero token overlaps in EN & AR RTL
            page.wait_for_selector("#mobilePitchViewBar", state="visible", timeout=5_000)
            def _check_pitch_no_overlap(label: str) -> None:
                stats = page.evaluate(
                    """() => {
                        const pitch = document.getElementById('soccerPitch').getBoundingClientRect();
                        const tokens = Array.from(document.querySelectorAll('#pitchPlayersLayer .pitch-token'));
                        const rects = tokens.map(t => {
                            const r = t.getBoundingClientRect();
                            return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, name: t.innerText.replace(/\\s+/g, ' ').trim() };
                        });
                        const overlaps = [];
                        for (let i = 0; i < rects.length; i++) {
                            for (let j = i + 1; j < rects.length; j++) {
                                const a = rects[i], b = rects[j];
                                const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                                const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                                if (ox > 4 && oy > 4) {
                                    overlaps.push({ a: a.name, b: b.name, ox: Math.round(ox), oy: Math.round(oy) });
                                }
                            }
                        }
                        const clipped = rects.filter(r => r.bottom > pitch.bottom + 4 || r.top < pitch.top - 4);
                        return { count: rects.length, overlaps, clippedCount: clipped.length };
                    }"""
                )
                self.assertGreater(stats["count"], 0, f"{label}: expected visible tokens")
                self.assertEqual(stats["overlaps"], [], f"{label}: overlapping pitch tokens: {stats['overlaps']}")
                self.assertEqual(stats["clippedCount"], 0, f"{label}: tokens clipped outside pitch border")

            page.click('#mobilePitchViewBar [data-pitch-view="my"]')
            _check_pitch_no_overlap("mobile-390-en-my-xi")
            page.click('#mobilePitchViewBar [data-pitch-view="both"]')
            _check_pitch_no_overlap("mobile-390-en-both")

            # Switch to Arabic RTL and re-check pitch tokens & pure-EN localization rule
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            _check_pitch_no_overlap("mobile-390-ar-both")
            page.click('#mobilePitchViewBar [data-pitch-view="my"]')
            _check_pitch_no_overlap("mobile-390-ar-my-xi")

            # Check pure English leagueWoodenSpoonBadge
            en_spoon = page.evaluate("() => window.ElTashkeelaI18n?.getDict?.('en')?.leagueWoodenSpoonBadge || ''")
            self.assertNotIn("هبوط", en_spoon, "EN leagueWoodenSpoonBadge must not contain Arabic text")

            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Round 2 QA test: {page_errors}")
        finally:
            ctx.close()

    def test_khomasy_parity_daily_stepper_and_cairo_print_consistency(self) -> None:
        ctx, page, page_errors = self._new_page(390, 844)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # 1. Daily Tashkeela: 3-step stepper (no Ban step) + hidden #draftThemeRow + 11-player completion copy
            page.click("#btnOpenDaily")
            page.wait_for_selector("#dailySection:not(.hidden)", timeout=8_000)
            daily_desc = page.locator("#dailySection .stage-guide-desc").inner_text()
            self.assertIn("Play Today's XI", daily_desc)
            page.click("#btnDailyStartDraft")
            page.wait_for_selector("#draftBar:not(.hidden)", timeout=8_000)
            step_chips = page.locator("#matchFlowStepper .flow-step-chip").all_inner_texts()
            self.assertEqual(len(step_chips), 3, f"Daily stepper must have 3 steps, got {step_chips}")
            self.assertIn("Pick XI", step_chips[0])
            self.assertTrue(
                page.locator("#draftThemeRow").evaluate("el => el.classList.contains('hidden') && getComputedStyle(el).display === 'none'"),
                "Locked Draft theme pool row must be fully collapsed during Daily Pick 1",
            )
            page.click("#btnDraftAutoFill")
            page.wait_for_selector("#draftCompleteBanner:not(.hidden)", timeout=10_000)
            done_txt = page.locator("#draftCompleteBanner > span").inner_text()
            self.assertIn("11", done_txt)
            self.assertNotIn("22", done_txt)

            # 2. Khomasy 5v5: Blocking + Secret Wild Card + Broadcast Drama Highlights + Replay/New Draft CTAs
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)
            page.click("#tabModeLeague")
            page.select_option("#khomasyHumansSelect", "1")
            page.click("#btnStartLocalKhomasy")
            page.wait_for_selector("#leagueDraftArea:not(.hidden)", timeout=8_000)

            # Block 1 Star drawer -> block top star -> appears in #leagueBannedStrip
            page.click("#btnToggleLeagueBan")
            page.wait_for_selector("#leagueBanDrawer:not(.hidden) .league-ban-chip", timeout=5_000)
            page.locator("#leagueBanDrawer .league-ban-chip").first.click()
            page.wait_for_selector("#leagueBannedStrip:not(.hidden) .banned-chip", timeout=5_000)

            # Secret Wild Card drawer -> flip 1 of 4 branded El Tashkeela backs
            page.click("#btnToggleLeagueTrumps")
            page.wait_for_selector("#leagueTrumpsDrawer:not(.hidden) .mg-mystery-card", timeout=5_000)
            page.locator("#leagueTrumpsDrawer .mg-mystery-card").first.click()
            page.wait_for_selector("#leagueTrumpsDrawer .mg-card-face", timeout=5_000)

            # Quick Fill -> Opta -> Kickoff -> Ahwa Mic + Broadcast Drama Ticker -> Replay & New Draft CTAs
            page.click("#btnLeagueQuickFill")
            page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=10_000)
            page.click("#btnExpertKickoff")
            page.wait_for_selector("#leagueAhwaMic", timeout=5_000)
            page.click("#btnSkipLeagueTicker")
            page.wait_for_selector("#leagueBanterBanner:not(.hidden)", timeout=8_000)
            self.assertTrue(page.locator("#btnReplayLeagueTheater").is_visible())
            self.assertTrue(page.locator("#btnLeagueNewDraft").is_visible())
            self._assert_no_horizontal_overflow(page, "mobile-khomasy-parity")
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in Khomasy parity test: {page_errors}")
        finally:
            ctx.close()

    def test_low_end_phone_320x568_instant_kickoff_and_optional_ban(self) -> None:
        ctx, page, page_errors = self._new_page(320, 568)
        try:
            page.goto(self.base_url, wait_until="domcontentloaded")
            self._wait_for_wasm_ready(page)

            # 1. Step 0 at 320x568: 1-tap Instant Kickoff launches live 1-Match Final directly
            page.click("#btnDraftTeams")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            self.assertTrue(page.locator("#btnAhwaInstantKickoff").is_visible())
            self._assert_no_horizontal_overflow(page, "320x568-step0")
            page.click("#btnAhwaInstantKickoff")

            # Live 1-Match Final pauses at 45' Halftime with sticky footer button reachable inside 568px viewport!
            page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
            ht_btn_rect = page.evaluate(
                """() => {
                    const b = document.getElementById('btnHalftimeResume');
                    const r = b ? b.getBoundingClientRect() : null;
                    return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight } : null;
                }"""
            )
            self.assertIsNotNone(ht_btn_rect)
            self.assertLessEqual(
                ht_btn_rect["bottom"],
                ht_btn_rect["vh"] + 2,
                f"Halftime sticky footer CTA must fit inside 568px screen without scrolling: {ht_btn_rect}",
            )
            page.click("#btnHalftimeResume")
            page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
            if page.locator("#btnSkipSim").is_visible():
                page.click("#btnSkipSim")

            # Victory/Defeat modal at 320x568: bottom 3 buttons wrap cleanly with zero horizontal clipping
            page.wait_for_selector("#resultOutcomeModal:not(.hidden)", timeout=15_000)
            clipped_btns = page.evaluate(
                """() => {
                    const card = document.getElementById('resultOutcomeCard');
                    const cr = card.getBoundingClientRect();
                    return Array.from(card.querySelectorAll('.result-outcome-next-row .btn')).filter(b => {
                        const r = b.getBoundingClientRect();
                        return r.right > cr.right + 2 || b.scrollWidth > b.clientWidth + 3;
                    }).map(b => b.id);
                }"""
            )
            self.assertEqual(clipped_btns, [], f"Outcome modal buttons clipped at 320px: {clipped_btns}")

            # Switch to Arabic RTL and confirm team-name score banner uses connected Arabic sans (monospace only on .mono span)
            page.click("#btnCloseOutcomeModal")
            page.click("#btnLangToggle")
            page.wait_for_function("() => document.documentElement.dir === 'rtl'", timeout=5_000)
            score_font = page.evaluate(
                "() => getComputedStyle(document.getElementById('resultOutcomeScore')).fontFamily"
            )
            self.assertNotIn("Mono", score_font, f"Arabic outcome score container must not force monospace: {score_font}")

            # 2. Optional 1P Secret Ban: New Draft -> toggle Ban ON inside Customize Rules -> 2-col Ban grid on <=360px
            page.click("#btnResultsNewDraft")
            page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
            page.click("#ahwaCustomizeDetails summary")
            page.click('#ahwaSetupCard [data-setup-ban="1"]')
            page.click("#btnAhwaStartDraft")
            page.wait_for_selector("#draftBanPanel:not(.hidden) .ban-pick-chip", timeout=8_000)
            ban_cols = page.evaluate(
                "() => getComputedStyle(document.getElementById('draftBanQuickPicks')).gridTemplateColumns.trim().split(/\\s+/).length"
            )
            self.assertEqual(ban_cols, 2, f"Expected 2-column Ban grid at 320px, got {ban_cols}")
            self._assert_no_horizontal_overflow(page, "320x568-ban-rtl")
            self.assertEqual(page_errors, [], f"Uncaught JS pageerrors in 320x568 test: {page_errors}")
        finally:
            ctx.close()


if __name__ == "__main__":
    if sync_playwright is None:
        raise SystemExit("ERROR: playwright is required to run tests/test_e2e.py directly.")
    unittest.main(verbosity=2)


