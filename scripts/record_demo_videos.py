#!/usr/bin/env python3
"""Record all 4 El Tashkeela gameplay demo videos + WebP/JPG posters from the live UI.

Produces Safari/iOS-compatible 540x960 (9:16 portrait), 24fps, H.264 yuv420p +faststart MP4s
plus matching .webp and .jpg posters (for Safari 12 / iPad mini fallback) in `public/assets/videos/`:
  - demo-ahwa.mp4   (Ahwa Mode 11v11: Solo-First Step 0 -> Secret Ban -> Pick XI + War of Nerves ->
                     Guided Locker Room -> Pre-Match Studio -> 45' Halftime -> Broadcast Heat Map)
  - demo-daily.mp4  (Daily Tashkeela: Theme-True Daily XI -> 3-Step Draft -> Locker Room ->
                     45' Halftime Switch -> Results)
  - demo-1v1.mp4    (Online 1v1: Configurable Lobby -> WhatsApp Link + 120M/30s Rules -> Secret Ban ->
                     Live Online Draft)
  - demo-league.mp4 (Khomasy 5v5: 1P + 4 Bots -> Block 1 Star -> Secret Wild Card -> Live Bot Feed ->
                     Pre-Season Studio -> Broadcast Drama Matchday Ticker -> Final Table)
"""

from __future__ import annotations

import functools
import http.server
import json
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = REPO_ROOT / "public"
VIDEOS_DIR = PUBLIC_DIR / "assets" / "videos"
SRC_DIR = REPO_ROOT / "src"
sys.path.insert(0, str(SRC_DIR))

from room_logic import (  # noqa: E402
    apply_action,
    assign_seat,
    build_public_info,
    build_snapshot,
    create_room_state,
)


class _DemoHandler(http.server.SimpleHTTPRequestHandler):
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
        elif clean.startswith("/room/") or clean.startswith("/league/") or clean.startswith("/r/"):
            self.path = "/index.html"
        super().do_GET()


class _ThreadedServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


REELS_OUT_DIR: Path | None = None
REEL_FILENAMES: dict[str, str] = {
    "demo-ahwa": "reel_01_ahwa_11v11.mp4",
    "demo-daily": "reel_02_daily_tashkeela.mp4",
    "demo-1v1": "reel_03_online_1v1.mp4",
    "demo-league": "reel_04_khomasy_5v5.mp4",
}


def _transcode_video(raw_webm: Path, out_mp4: Path, target_sec: float = 15.0) -> None:
    """Transcode Playwright WebM -> edge-to-edge 540x960 H.264 yuv420p 24fps +faststart MP4
    (and optional 1080x1920 30fps Full-HD Instagram Reel MP4 when REELS_OUT_DIR is set)."""
    probe = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(raw_webm),
        ],
        text=True,
    ).strip()
    dur = float(probe) if probe and probe != "N/A" else target_sec
    speed = max(1.0, min(2.4, dur / target_sec))
    pts_factor = 1.0 / speed
    # Exact 9:16 edge-to-edge crop+scale (zero gray Playwright border)
    vf = (
        f"setpts={pts_factor:.4f}*PTS,"
        "scale=540:960:flags=lanczos:force_original_aspect_ratio=increase,"
        "crop=540:960,"
        "fps=24"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(raw_webm),
        "-an",
        "-vf",
        vf,
        "-t",
        f"{target_sec:.2f}",
        "-c:v",
        "libx264",
        "-profile:v",
        "main",
        "-level:v",
        "3.1",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        "25",
        "-preset",
        "slow",
        "-movflags",
        "+faststart",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    if REELS_OUT_DIR is not None:
        reel_name = REEL_FILENAMES.get(out_mp4.stem, out_mp4.name)
        reel_out = REELS_OUT_DIR / reel_name
        REELS_OUT_DIR.mkdir(parents=True, exist_ok=True)
        # Instagram Reels spec: 1080x1920 (9:16), 30fps, H.264 High, yuv420p, +faststart, silent AAC audio
        # Frame the crisp 390x694 mobile screen cleanly inside IG safe zones (96px top, 180px bottom)
        # on warm Cairo Matchday Print newsprint (#f3ede0) with bold ink frame so IG UI never covers gameplay!
        reel_vf = (
            f"setpts={pts_factor:.4f}*PTS,"
            "scale=912:1624:flags=lanczos:force_original_aspect_ratio=decrease,"
            "pad=924:1636:6:6:color=#121417,"
            "pad=1080:1920:(ow-iw)/2:112:color=#f3ede0,"
            "fps=30"
        )
        reel_cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(raw_webm),
            "-f",
            "lavfi",
            "-i",
            "anullsrc=channel_layout=stereo:sample_rate=44100",
            "-vf",
            reel_vf,
            "-t",
            f"{target_sec:.2f}",
            "-shortest",
            "-c:v",
            "libx264",
            "-profile:v",
            "high",
            "-level:v",
            "4.2",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "20",
            "-preset",
            "medium",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-movflags",
            "+faststart",
            str(reel_out),
        ]
        subprocess.run(reel_cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def _save_posters(poster_png: Path, stem: str) -> None:
    """Convert captured hero action PNG to both .webp and .jpg (Safari 12 / iPad mini fallback)."""
    out_webp = VIDEOS_DIR / f"{stem}.webp"
    out_jpg = VIDEOS_DIR / f"{stem}.jpg"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(poster_png),
            "-vf",
            "scale=540:-2",
            "-c:v",
            "libwebp",
            "-quality",
            "82",
            str(out_webp),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(poster_png),
            "-vf",
            "scale=540:-2",
            "-q:v",
            "4",
            str(out_jpg),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def _wait_wasm(page) -> None:
    page.wait_for_selector("#wasmStatus.is-ready", state="attached", timeout=25_000)


def _new_recording_ctx(browser, tmp_dir: Path):
    # Match record_video_size 1:1 with viewport so Playwright never adds gray right/bottom padding
    return browser.new_context(
        viewport={"width": 390, "height": 694},
        device_scale_factor=2,
        record_video_dir=str(tmp_dir),
        record_video_size={"width": 390, "height": 694},
    )


def _pick_first_quick_card(page) -> None:
    cards = page.locator("#draftQuickPicks .cand-card")
    if cards.count() > 0:
        cards.first.click()
        page.wait_for_timeout(450)
        confirming = page.locator("#draftQuickPicks .cand-card.is-confirming")
        if confirming.count() > 0:
            confirming.first.click()
            page.wait_for_timeout(750)


def record_ahwa(browser, base_url: str, tmp_dir: Path) -> None:
    ctx = _new_recording_ctx(browser, tmp_dir)
    page = ctx.new_page()
    poster_png = tmp_dir / "poster-ahwa.png"
    try:
        page.goto(base_url, wait_until="domcontentloaded")
        _wait_wasm(page)
        page.wait_for_timeout(650)

        # Step 0: One-Screen Solo-First Setup (1P vs Ahwa AI + 1-Match Final default)
        page.click("#btnDraftTeams")
        page.wait_for_selector("#ahwaSetupCard:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(950)
        page.click("#btnAhwaStartDraft")

        # Phase 1: Optional Secret Ban (skipped automatically in casual 1P mode)
        page.wait_for_timeout(450)
        if page.locator("#draftBanPanel").is_visible() and page.locator("#btnLocalSkipAllBans").is_visible():
            page.wait_for_timeout(900)
            page.click("#btnLocalSkipAllBans")

        # Phase 2: Pick XI + War of Nerves Card Drawer
        page.wait_for_selector("#draftPickerBody:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(850)
        _pick_first_quick_card(page)

        if page.locator("#btnToggleMindGamesDrawer").is_visible():
            page.click("#btnToggleMindGamesDrawer")
            page.wait_for_selector("#draftMindGamesBar [data-mg-draw]", timeout=5_000)
            page.wait_for_timeout(650)
            page.locator("#draftMindGamesBar [data-mg-draw]").first.click()
            page.wait_for_timeout(1150)

        # Smart Auto-Fill XI -> Guided Locker Room
        page.click("#btnDraftAutoFill")
        page.wait_for_selector("#lockerRoomCard:not(.hidden)", timeout=12_000)
        page.wait_for_timeout(850)

        # Captain already pre-selected (Required); tap a starter to advance to Step 2 Tactics
        if page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').count() > 0:
            page.locator('#captainChoicePrompt [data-pick-captain-team="1"]').first.click()
            page.wait_for_selector('#lockerRoomCard [data-locker-step="2"].is-open', timeout=5_000)
            page.wait_for_timeout(750)

        # Step 3: Coach & Stadium
        page.click('#lockerRoomCard [data-locker-next="3"]')
        page.wait_for_selector('#lockerRoomCard [data-locker-step="3"].is-open', timeout=5_000)
        page.wait_for_timeout(650)
        if page.locator("#managerPickerStrip .mgr-card:not([disabled])").count() > 0:
            page.locator("#managerPickerStrip .mgr-card:not([disabled])").first.click()
            page.wait_for_timeout(450)
        if page.locator("#stadiumPickerStrip .std-card:not([disabled])").count() > 0:
            page.locator("#stadiumPickerStrip .std-card:not([disabled])").first.click()
            page.wait_for_timeout(550)

        # Phase 4: Pre-Match Studio -> 45' Halftime -> Broadcast Heat Map
        page.click("#btnLockerKickoff")
        page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(1050)
        page.screenshot(path=str(poster_png))
        page.click("#btnExpertKickoff")
        page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
        page.wait_for_timeout(1200)
        page.click("#btnHalftimeResume")
        page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
        page.wait_for_timeout(850)
        if page.locator("#btnSkipSim").is_visible():
            page.click("#btnSkipSim")
        page.wait_for_selector("#resultsSection:not(.hidden)", timeout=12_000)
        page.wait_for_timeout(1050)
        if page.locator("#btnCloseOutcomeModal").is_visible():
            page.click("#btnCloseOutcomeModal")
            page.wait_for_timeout(350)
        hm = page.locator("#resultHeatmapContainer")
        if hm.is_visible():
            hm.scroll_into_view_if_needed()
            page.wait_for_timeout(1100)
            page.screenshot(path=str(poster_png))
    finally:
        video_path = Path(page.video.path())
        ctx.close()
    _transcode_video(video_path, VIDEOS_DIR / "demo-ahwa.mp4", target_sec=15.0)
    _save_posters(poster_png, "demo-ahwa")


def record_daily(browser, base_url: str, tmp_dir: Path) -> None:
    ctx = _new_recording_ctx(browser, tmp_dir)
    page = ctx.new_page()
    poster_png = tmp_dir / "poster-daily.png"
    try:
        page.goto(base_url, wait_until="domcontentloaded")
        _wait_wasm(page)
        page.wait_for_timeout(600)

        # Open Daily Tashkeela card -> Play Today's XI
        page.click("#btnOpenDaily")
        page.wait_for_selector("#dailySection:not(.hidden)", timeout=10_000)
        page.wait_for_timeout(1300)
        page.screenshot(path=str(poster_png))
        page.click("#btnDailyStartDraft")

        # 3-Step Daily Draft (clean above-the-fold Search + Top 5)
        page.wait_for_selector("#draftPickerBody:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(950)
        _pick_first_quick_card(page)

        page.click("#btnDraftAutoFill")
        page.wait_for_selector("#lockerRoomCard:not(.hidden)", timeout=12_000)
        page.wait_for_timeout(750)

        # Step 2: Pre-Match Studio -> 45' Halftime Tactic Switch -> Full Match Results
        page.click("#btnLockerKickoff")
        page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(1150)
        page.click("#btnExpertKickoff")
        page.wait_for_selector("#halftimeAdjustModal:not(.hidden)", timeout=20_000)
        page.wait_for_timeout(1250)
        if page.locator('#halftimeTacticGrid [data-ht-tactic="high_press"]').is_visible():
            page.click('#halftimeTacticGrid [data-ht-tactic="high_press"]')
            page.wait_for_timeout(550)
        page.screenshot(path=str(poster_png))
        page.click("#btnHalftimeResume")
        page.wait_for_selector("#halftimeAdjustModal", state="hidden", timeout=5_000)
        page.wait_for_timeout(900)
        if page.locator("#btnSkipSim").is_visible():
            page.click("#btnSkipSim")
        page.wait_for_selector("#resultsSection:not(.hidden)", timeout=12_000)
        page.wait_for_timeout(1400)
    finally:
        video_path = Path(page.video.path())
        ctx.close()
    _transcode_video(video_path, VIDEOS_DIR / "demo-daily.mp4", target_sec=14.0)
    _save_posters(poster_png, "demo-daily")


def record_1v1(browser, base_url: str, tmp_dir: Path) -> None:
    ctx = _new_recording_ctx(browser, tmp_dir)
    page = ctx.new_page()
    poster_png = tmp_dir / "poster-1v1.png"

    room = create_room_state(
        "KORA99",
        host_team_name="El Ahly XI",
        num_games=100,
        draft_pool="all",
        budget_cap=120,
        turn_duration_ms=30000,
        war_of_nerves=True,
    )
    host_tok = "demo_host_token_123456"
    guest_tok = "demo_guest_token_654321"
    pres = {"redOnline": True, "blueOnline": False, "spectatorCount": 0}
    ws_ref = {"ws": None}

    def _send_state():
        ws = ws_ref["ws"]
        if ws is None:
            return
        snap = build_snapshot(room, "red", pres)
        ws.send(json.dumps({"type": "state", "room": snap}))

    def _handle_rooms_post(route):
        assign_seat(room, host_tok, "El Ahly XI", preferred_seat="red")
        info = build_public_info(room, pres, viewer_token=host_tok)
        route.fulfill(
            status=201,
            content_type="application/json",
            body=json.dumps({"code": "KORA99", "path": "/room/KORA99", "room": info}),
        )

    def _handle_room_info(route):
        info = build_public_info(room, pres, viewer_token=host_tok)
        route.fulfill(status=200, content_type="application/json", body=json.dumps(info))

    def _handle_reports_post(route):
        route.fulfill(
            status=201,
            content_type="application/json",
            body=json.dumps({"code": "k7m2p9x4", "path": "/r/k7m2p9x4", "url": "https://eltashkeela.com/r/k7m2p9x4"}),
        )

    def _handle_ws(ws):
        ws_ref["ws"] = ws
        _send_state()

        def on_msg(msg):
            try:
                data = json.loads(msg)
            except Exception:
                return
            act = data.get("type")
            if act in {
                "set_config",
                "submit_ban",
                "skip_ban",
                "draft_pick",
                "set_tactic",
                "set_captain",
                "set_ready",
                "draw_trump_card",
                "play_trump_card",
            }:
                res = apply_action(room, "red", data)
                if res.get("kind") == "broadcast":
                    _send_state()

        ws.on_message(on_msg)

    page.route("**/api/rooms", _handle_rooms_post)
    page.route("**/api/rooms/KORA99*", _handle_room_info)
    page.route("**/api/reports", _handle_reports_post)
    page.route_web_socket("**/api/rooms/KORA99/ws*", _handle_ws)

    try:
        page.goto(base_url, wait_until="domcontentloaded")
        _wait_wasm(page)
        page.wait_for_timeout(600)

        # Open Online 1v1 & create room
        page.click("#btnMode1v1Quick")
        page.wait_for_timeout(500)
        page.fill("#hostTeamNameInput", "El Ahly XI")
        page.wait_for_timeout(450)
        page.click("#btnCreateRoom")
        page.wait_for_selector("#liveRoomBar:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(1100)

        # Configure lobby Budget + Pick Timer
        if page.locator("#lobbyBudgetSelect").is_visible():
            page.select_option("#lobbyBudgetSelect", "120")
            page.wait_for_timeout(450)
        if page.locator("#lobbyTimerSelect").is_visible():
            page.select_option("#lobbyTimerSelect", "30000")
            page.wait_for_timeout(550)
        page.screenshot(path=str(poster_png))

        # Friend joins live -> Online Secret Ban!
        pres["blueOnline"] = True
        assign_seat(room, guest_tok, "Zamalek Legends", preferred_seat="blue")
        _send_state()
        page.wait_for_selector("#draftBanPanel:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(1150)

        # Both skip ban -> Live Online Draft with pick timer!
        apply_action(room, "blue", {"type": "skip_ban"})
        page.click("#btnSkipBan")
        page.wait_for_selector("#draftPickerBody:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(1100)

        # Red drafts first star -> Blue responds live!
        _pick_first_quick_card(page)
        apply_action(
            room,
            "blue",
            {
                "type": "draft_pick",
                "player": {
                    "name": "Thibaut Courtois",
                    "club": "Real Madrid",
                    "nation": "Belgium",
                    "pos": "GK",
                    "ovr": 89,
                    "wiki": "Thibaut_Courtois",
                },
            },
        )
        _send_state()
        page.wait_for_timeout(1300)
        page.screenshot(path=str(poster_png))
    finally:
        video_path = Path(page.video.path())
        ctx.close()
    _transcode_video(video_path, VIDEOS_DIR / "demo-1v1.mp4", target_sec=14.0)
    _save_posters(poster_png, "demo-1v1")


def record_league(browser, base_url: str, tmp_dir: Path) -> None:
    ctx = _new_recording_ctx(browser, tmp_dir)
    page = ctx.new_page()
    poster_png = tmp_dir / "poster-league.png"
    try:
        page.goto(base_url, wait_until="domcontentloaded")
        _wait_wasm(page)
        page.wait_for_timeout(600)

        # Open Khomasy 5v5 -> Start In-Person (1P + 4 Bots)
        page.click("#btnModeLeagueQuick")
        page.wait_for_selector("#btnStartLocalKhomasy", state="visible", timeout=8_000)
        page.wait_for_timeout(650)
        page.click("#btnStartLocalKhomasy")
        page.wait_for_selector("#leagueSection:not(.hidden)", timeout=8_000)
        page.wait_for_timeout(900)

        # Showcase Khomasy 5v5 Block 1 Star + Secret Wild Card parity!
        if page.locator("#btnToggleLeagueBan").is_visible():
            page.click("#btnToggleLeagueBan")
            page.wait_for_selector("#leagueBanDrawer:not(.hidden) [data-lg-ban-idx]", timeout=5_000)
            page.wait_for_timeout(600)
            page.locator("#leagueBanDrawer [data-lg-ban-idx]").first.click()
            page.wait_for_timeout(650)

        if page.locator("#btnToggleLeagueTrumps").is_visible():
            page.click("#btnToggleLeagueTrumps")
            page.wait_for_selector("#leagueTrumpsDrawer:not(.hidden) [data-lg-draw]", timeout=5_000)
            page.wait_for_timeout(600)
            page.locator("#leagueTrumpsDrawer [data-lg-draw]").first.click()
            page.wait_for_timeout(950)
            page.click("#btnToggleLeagueTrumps")
            page.wait_for_timeout(300)

        # Make 1 human pick so viewer sees staggered Live Bot Feed
        if page.locator("#leagueCandidatesTray .league-card-btn").count() > 0:
            page.locator("#leagueCandidatesTray .league-card-btn").first.click()
            page.wait_for_timeout(1700)

        # Quick Fill remaining 25 picks -> Pre-Season Studio -> Kick Off Season
        if page.locator("#btnLeagueQuickFill").is_visible():
            page.click("#btnLeagueQuickFill")
        page.wait_for_selector("#expertAnalysisModal:not(.hidden)", timeout=12_000)
        page.wait_for_timeout(1200)
        page.screenshot(path=str(poster_png))
        page.click("#btnExpertKickoff")

        # Broadcast Drama Matchday Ticker + Ahwa Mic -> Final Mini-League Table
        page.wait_for_selector("#leagueResultsArea:not(.hidden)", timeout=10_000)
        page.locator("#leagueTickerCard").scroll_into_view_if_needed()
        page.wait_for_timeout(2000)
        page.screenshot(path=str(poster_png))
        if page.locator("#btnSkipLeagueTicker").is_visible():
            page.click("#btnSkipLeagueTicker")
        page.wait_for_selector("#leagueBanterBanner:not(.hidden)", timeout=10_000)
        page.locator("#leagueBanterBanner").scroll_into_view_if_needed()
        page.wait_for_timeout(1500)
    finally:
        video_path = Path(page.video.path())
        ctx.close()
    _transcode_video(video_path, VIDEOS_DIR / "demo-league.mp4", target_sec=15.0)
    _save_posters(poster_png, "demo-league")


def main() -> None:
    global REELS_OUT_DIR
    args = sys.argv[1:]
    requested: set[str] = set()
    i = 0
    while i < len(args):
        if args[i] == "--reels-dir" and i + 1 < len(args):
            REELS_OUT_DIR = Path(args[i + 1]).resolve()
            i += 2
        else:
            requested.add(args[i])
            i += 1
    handler = functools.partial(_DemoHandler, directory=str(PUBLIC_DIR))
    srv = _ThreadedServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    base_url = f"http://127.0.0.1:{port}"
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    tmp_dir = Path(tempfile.mkdtemp(prefix="eltashkeela_videos_"))
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            try:
                all_clips = [
                    ("demo-ahwa", record_ahwa),
                    ("demo-daily", record_daily),
                    ("demo-1v1", record_1v1),
                    ("demo-league", record_league),
                ]
                selected = [(l, f) for l, f in all_clips if not requested or l in requested]
                for label, fn in selected:
                    t0 = time.time()
                    print(f"Recording {label}...", flush=True)
                    fn(browser, base_url, tmp_dir)
                    mp4 = VIDEOS_DIR / f"{label}.mp4"
                    print(
                        f"  -> {mp4.name} ({mp4.stat().st_size // 1024} KB) in {time.time() - t0:.1f}s",
                        flush=True,
                    )
            finally:
                browser.close()
    finally:
        srv.shutdown()
        srv.server_close()
        shutil.rmtree(tmp_dir, ignore_errors=True)
    print("All 4 gameplay demo videos & posters updated!")


if __name__ == "__main__":
    main()
