"""Unit tests for El Tashkeela Live 1v1 Draft Room state machine (Milestone 1)."""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from room_logic import (  # noqa: E402
    BAN_DURATION_MS,
    CAPTAIN_DURATION_MS,
    TOTAL_DRAFT_PICKS,
    TRUMP_CARD_IDS,
    TURN_DURATION_MS,
    apply_action,
    apply_timeout,
    assign_seat,
    build_analytics_datapoint,
    build_public_info,
    build_snapshot,
    create_room_state,
    generate_room_code,
    get_canonical_redirect_url,
    get_draft_slot,
    get_series_label,
    normalize_referrer_source,
    normalize_room_code,
    normalize_telemetry_path,
    render_squad_og_svg,
    sanitize_telemetry_event,
)


def _complete_ban_round(
    room: dict,
    *,
    red_ban: dict | None = None,
    blue_ban: dict | None = None,
    now_ms: int = 1_000_000,
) -> None:
    if red_ban is None:
        apply_action(room, "red", {"type": "skip_ban"}, now_ms=now_ms)
    else:
        apply_action(room, "red", {"type": "submit_ban", "player": red_ban}, now_ms=now_ms)
    if blue_ban is None:
        apply_action(room, "blue", {"type": "skip_ban"}, now_ms=now_ms + 100)
    else:
        apply_action(room, "blue", {"type": "submit_ban", "player": blue_ban}, now_ms=now_ms + 100)


class RoomLogicTests(unittest.TestCase):
    def test_canonical_redirect_and_zero_pii_telemetry(self) -> None:
        self.assertEqual(
            get_canonical_redirect_url("https://www.eltashkeela.com/about?ref=1"),
            "https://eltashkeela.com/about?ref=1",
        )
        self.assertEqual(
            get_canonical_redirect_url("https://paper-pitch.mobanhawi.com/room/KORA72"),
            "https://eltashkeela.com/room/KORA72",
        )
        self.assertEqual(
            get_canonical_redirect_url("http://eltashkeela.com/"),
            "https://eltashkeela.com/",
        )
        self.assertEqual(
            get_canonical_redirect_url("http://eltashkeela.com/r/xaf6zyye?lang=ar"),
            "https://eltashkeela.com/r/xaf6zyye?lang=ar",
        )
        self.assertIsNone(get_canonical_redirect_url("https://eltashkeela.com/"))
        self.assertIsNone(get_canonical_redirect_url("http://localhost:8787/"))

        # Zero-PII telemetry allowlist strips arbitrary fields
        ev = sanitize_telemetry_event(
            {
                "event": "room_created",
                "mode": "1v1",
                "lang": "ar",
                "numGames": 100,
                "format": "5v5",
                "shareChannel": "whatsapp",
                "seasonNumber": 3,
                "ip": "1.2.3.4",
                "token": "secret-token",
                "teamName": "Private Name",
            }
        )
        assert ev is not None
        self.assertEqual(ev["event"], "room_created")
        self.assertEqual(ev["lang"], "ar")
        self.assertEqual(ev["format"], "5v5")
        self.assertEqual(ev["shareChannel"], "whatsapp")
        self.assertEqual(ev["matchNumber"], 3)
        self.assertNotIn("ip", ev)
        self.assertNotIn("token", ev)
        self.assertNotIn("teamName", ev)

        # Invalid format / shareChannel are stripped; matchNumber takes precedence over seasonNumber
        ev_invalid_opt = sanitize_telemetry_event(
            {
                "event": "sim_shared",
                "mode": "invalid",
                "format": "7v7",
                "shareChannel": "email",
                "matchNumber": 2,
                "seasonNumber": 9,
            }
        )
        assert ev_invalid_opt is not None
        self.assertEqual(ev_invalid_opt["mode"], "1v1")
        self.assertEqual(ev_invalid_opt["matchNumber"], 2)
        self.assertNotIn("format", ev_invalid_opt)
        self.assertNotIn("shareChannel", ev_invalid_opt)

        self.assertIsNone(sanitize_telemetry_event({"event": "unknown_event"}))
        for allowed in (
            "room_created",
            "room_joined",
            "draft_started",
            "draft_completed",
            "demo_started",
            "manual_started",
            "sim_run",
            "sim_shared",
            "landing_view",
            "first_pick",
            "sim_viewed",
            "daily_completed",
            "daily_shared",
            "rematch_clicked",
            "lang_switched",
        ):
            self.assertIsNotNone(sanitize_telemetry_event({"event": allowed}))

        for mode in ("1v1", "solo", "league", "ghost", "daily", "demo", "manual"):
            res = sanitize_telemetry_event({"event": "sim_run", "mode": mode})
            assert res is not None
            self.assertEqual(res["mode"], mode)

        daily_ev = sanitize_telemetry_event({
            "event": "daily_completed",
            "mode": "daily",
            "lang": "ar",
            "date": "2026-12-31",
            "streak": 7,
            "email": "secret@example.com",
            "name": "Raw User",
        })
        assert daily_ev is not None
        self.assertEqual(daily_ev["mode"], "daily")
        self.assertEqual(daily_ev["date"], "2026-12-31")
        self.assertEqual(daily_ev["streak"], 7)
        self.assertNotIn("email", daily_ev)
        self.assertNotIn("name", daily_ev)

        bad_date_ev = sanitize_telemetry_event({
            "event": "daily_shared",
            "mode": "daily",
            "date": "not-a-date-or-pii",
        })
        assert bad_date_ev is not None
        self.assertNotIn("date", bad_date_ev)

        # Low-cardinality path normalization strips room codes and query params
        self.assertEqual(normalize_telemetry_path("/"), "/")
        self.assertEqual(normalize_telemetry_path("/about/"), "/about")
        self.assertEqual(normalize_telemetry_path("/room/KORA72?foo=bar"), "/room")
        self.assertEqual(normalize_telemetry_path("/league/ABC123"), "/league")
        self.assertEqual(normalize_telemetry_path("/api/telemetry"), "/api")
        self.assertEqual(normalize_telemetry_path("/random-missing-page"), "")

        # Referrer normalization keeps only external hostname
        self.assertEqual(normalize_referrer_source(""), "direct")
        self.assertEqual(normalize_referrer_source("https://eltashkeela.com/room/KORA72"), "direct")
        self.assertEqual(normalize_referrer_source("https://www.eltashkeela.com/about"), "direct")
        self.assertEqual(normalize_referrer_source("https://www.t.co/xyz123?a=1"), "t.co")

        # Analytics Engine 9-blob / 3-double datapoint formatting
        from room_logic import classify_device_bucket, compute_daily_visitor_id

        vid = compute_daily_visitor_id("203.0.113.7", "Mozilla/5.0 (iPhone)", salt="s1", date_key="2026-12-31")
        vid_next_day = compute_daily_visitor_id("203.0.113.7", "Mozilla/5.0 (iPhone)", salt="s1", date_key="2027-01-01")
        self.assertEqual(len(vid), 16)
        self.assertNotEqual(vid, vid_next_day)
        self.assertEqual(classify_device_bucket("Mozilla/5.0 (Linux; Android 13; Mobile)"), "mob")
        self.assertEqual(classify_device_bucket("Mozilla/5.0 (iPad; CPU OS 16_0)"), "tab")
        self.assertEqual(classify_device_bucket("Mozilla/5.0 (X11; Linux x86_64)"), "desk")

        dp = build_analytics_datapoint(
            ev,
            country="eg",
            path="/room/KORA72",
            visitor_id=vid,
            city="Cairo",
            device="mob",
            referrer="instagram.com",
        )
        self.assertEqual(len(dp["blobs"]), 9)
        self.assertEqual(dp["blobs"][:8], ["room_created", "1v1", "ar", "EG", "/room", "5v5", vid, "Cairo"])
        self.assertIn("|d=mob|", dp["blobs"][8])
        self.assertIn("|r=instagram.com|", dp["blobs"][8])
        self.assertEqual(dp["doubles"], [100.0, 3.0, 0.0])
        self.assertEqual(dp["indexes"], ["room_created:1v1"])

        dp_bad_country = build_analytics_datapoint(
            {"event": "page_view", "mode": "home", "lang": "en"},
            country="EGY",
            path="/",
            detail="t.co",
        )
        self.assertEqual(
            dp_bad_country,
            {
                "blobs": ["page_view", "home", "en", "", "/", "t.co", "", "", ""],
                "doubles": [0.0, 0.0, 0.0],
                "indexes": ["page_view:home"],
            },
        )

        # Verify collision-free keys (t=trumpCard, r=referrer, tac=tactic, td=turnDurationSec, role=spectator, wn=warOfNerves)
        spec_ev = sanitize_telemetry_event({
            "event": "spectator_joined",
            "mode": "1v1",
            "lang": "ar",
            "pool": "egypt",
            "trumpCard": "hakam",
            "budgetCap": 120,
            "source": "online",
            "role": "spectator",
            "phase": "drafting",
            "turnDurationSec": 30,
            "warOfNerves": 1,
            "tactic": "park_the_bus",
            "activeDurationSec": 42.5,
        })
        self.assertIsNotNone(spec_ev)
        dp_spec = build_analytics_datapoint(spec_ev, country="EG", path="/room/AB12", referrer="whatsapp.com")
        b9 = dp_spec["blobs"][8]
        for token in (
            "|r=whatsapp.com|",
            "|p=egypt|",
            "|t=hakam|",
            "|b=120|",
            "|s=online|",
            "|role=spectator|",
            "|ph=drafting|",
            "|td=30|",
            "|wn=1|",
            "|tac=park_the_bus|",
        ):
            self.assertIn(token, b9)
        self.assertEqual(dp_spec["doubles"][2], 42.5)

        ht_ev = sanitize_telemetry_event({"event": "halftime_adjusted", "mode": "daily", "tactic": "high_press", "source": "local"})
        self.assertIsNotNone(ht_ev)
        self.assertEqual(ht_ev["event"], "halftime_adjusted")
        self.assertEqual(normalize_telemetry_path("/guide"), "/guide")

    def test_render_squad_og_svg_and_xss_escaping(self) -> None:
        svg = render_squad_og_svg({
            "title": "Cairo Derby XI",
            "att": "92",
            "def": "88",
            "formation": "4-3-3",
            "lang": "ar",
            "club": "ahly",
            "date": "2026-12-31",
        })
        self.assertTrue(svg.startswith('<svg xmlns="http://www.w3.org/2000/svg"'))
        self.assertIn('width="1200" height="630"', svg)
        self.assertIn("EL TASHKEELA", svg)
        self.assertIn("Cairo Derby XI", svg)
        self.assertIn("أهلاوي", svg)
        self.assertIn("92", svg)
        self.assertIn("88", svg)
        self.assertIn("4-3-3", svg)
        self.assertIn("2026-12-31", svg)
        self.assertIn("Beat This XI", svg)
        self.assertNotIn("http://", svg.replace("http://www.w3.org/2000/svg", ""))
        self.assertNotIn("https://", svg)
        self.assertEqual(svg.count("http://"), 1)  # xmlns only

        # XSS payload must be strictly escaped across every dynamic parameter
        xss_svg = render_squad_og_svg({
            "title": '<script>alert("xss")</script>',
            "formation": '4-3-3"><script>',
            "club": "<img src=x onerror=alert(1)>",
            "att": "999",
            "def": "-5",
            "date": "<script>",
        })
        self.assertNotIn("<script>", xss_svg)
        self.assertNotIn("<img ", xss_svg)
        self.assertIn("&lt;script&gt;", xss_svg)
        self.assertIn("&lt;img", xss_svg)
        self.assertIn(">99<", xss_svg)  # att clamped
        self.assertIn(">0<", xss_svg)   # def clamped
        self.assertIn("MATCHDAY EDITION", xss_svg)  # bad date rejected

    def test_room_code_generation_and_validation(self) -> None:
        code = generate_room_code()
        self.assertEqual(len(code), 6)
        self.assertEqual(normalize_room_code(code.lower()), code)
        self.assertIsNone(normalize_room_code("O01I"))  # ambiguous chars excluded
        self.assertIsNone(normalize_room_code("ab"))

    def test_seat_assignment_reconnection_status_and_spectators(self) -> None:
        now = 1_700_000_000_000
        room = create_room_state("KORA72", host_team_name="Cairo XI", now_ms=now)
        self.assertEqual(room["phase"], "lobby")

        r1 = assign_seat(room, "token-red-1111", now_ms=now)
        self.assertEqual(r1, "red")
        self.assertEqual(room["phase"], "lobby")

        # Reconnecting with same token keeps red seat
        self.assertEqual(assign_seat(room, "token-red-1111", now_ms=now + 100), "red")

        # Second distinct player takes blue and starts 1-Ban Round
        r2 = assign_seat(room, "token-blue-2222", requested_team_name="Alexandria FC", now_ms=now + 200)
        self.assertEqual(r2, "blue")
        self.assertEqual(room["teams"][0]["name"], "Alexandria FC")
        self.assertEqual(room["phase"], "banning")
        self.assertEqual(room["turnDeadline"], now + 200 + BAN_DURATION_MS)

        # Third visitor becomes spectator
        r3 = assign_seat(room, "token-spec-3333", now_ms=now + 300)
        self.assertEqual(r3, "spectator")

        # Snapshot broadcasts live / reconnecting status and never leaks seat tokens
        snap = build_snapshot(
            room,
            "blue",
            {"redOnline": False, "blueOnline": True, "spectatorCount": 1},
            now_ms=now + 400,
        )
        serialized = json.dumps(snap)
        self.assertNotIn("token-red-1111", serialized)
        self.assertNotIn("token-blue-2222", serialized)
        self.assertEqual(snap["seats"]["red"]["connectionStatus"], "reconnecting")
        self.assertEqual(snap["seats"]["blue"]["connectionStatus"], "live")
        self.assertEqual(snap["you"]["role"], "blue")
        self.assertEqual(snap["you"]["teamIdx"], 0)
        self.assertEqual(snap["spectatorCount"], 1)

    def test_silent_ban_round_and_ban_enforcement(self) -> None:
        now = 1_700_000_000_000
        room = create_room_state("BAN777", now_ms=now)
        assign_seat(room, "tok-red-0001", now_ms=now)
        assign_seat(room, "tok-blue-0002", now_ms=now + 10)
        self.assertEqual(room["phase"], "banning")

        # Red silently bans Salah
        res1 = apply_action(
            room,
            "red",
            {"type": "submit_ban", "player": {"name": "Mohamed Salah", "wiki": "Mohamed_Salah", "ovr": 91}},
            now_ms=now + 20,
        )
        self.assertEqual(res1["kind"], "broadcast")
        self.assertEqual(room["phase"], "banning")

        # Blue snapshot must NOT reveal Red's banned player yet
        blue_snap = build_snapshot(room, "blue", {"redOnline": True, "blueOnline": True, "spectatorCount": 0})
        self.assertEqual(blue_snap["bans"], [])
        self.assertTrue(blue_snap["banState"]["opponentLocked"])
        self.assertIsNone(blue_snap["banState"]["yourBan"])
        self.assertNotIn("Mohamed Salah", json.dumps(blue_snap))

        # Blue silently bans Messi -> both bans reveal and drafting begins!
        res2 = apply_action(
            room,
            "blue",
            {"type": "submit_ban", "player": {"name": "Lionel Messi", "wiki": "Lionel_Messi", "ovr": 90}},
            now_ms=now + 30,
        )
        self.assertEqual(res2["kind"], "broadcast")
        self.assertEqual(room["phase"], "drafting")
        self.assertEqual(len(room["bans"]), 2)
        self.assertEqual(room["turnDeadline"], now + 30 + TURN_DURATION_MS)

        # Red cannot draft banned player
        blocked = apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "Mohamed Salah", "pos": "GK", "ovr": 91, "wiki": "Mohamed_Salah"}},
            now_ms=now + 40,
        )
        self.assertEqual(blocked["kind"], "error")
        self.assertIn("banned", blocked["message"].lower())

    def test_turn_countdown_deterministic_autopick_and_ban_timeout(self) -> None:
        now = 1_700_000_000_000
        room_a = create_room_state("TIME99", now_ms=now)
        assign_seat(room_a, "tok-red-0001", now_ms=now)
        assign_seat(room_a, "tok-blue-0002", now_ms=now)

        # Red bans El-Hadary; Blue times out during ban round
        apply_action(
            room_a,
            "red",
            {"type": "submit_ban", "player": {"name": "Essam El-Hadary", "wiki": "Essam_El-Hadary", "ovr": 88}},
            now_ms=now + 1000,
        )
        # Before deadline -> no timeout
        self.assertFalse(apply_timeout(room_a, now_ms=now + BAN_DURATION_MS - 1))
        # At deadline -> ban round finishes and drafting starts
        self.assertTrue(apply_timeout(room_a, now_ms=now + BAN_DURATION_MS + 1))
        self.assertEqual(room_a["phase"], "drafting")
        self.assertEqual(len(room_a["bans"]), 1)

        # Clone room to verify deterministic auto-pick produces identical player
        room_b = copy.deepcopy(room_a)
        draft_deadline = room_a["turnDeadline"]
        self.assertTrue(apply_timeout(room_a, now_ms=draft_deadline + 1))
        self.assertTrue(apply_timeout(room_b, now_ms=draft_deadline + 1))

        self.assertEqual(room_a["draftStep"], 1)
        pick_a = room_a["teams"][1]["players"][0]
        pick_b = room_b["teams"][1]["players"][0]
        self.assertEqual(pick_a["name"], pick_b["name"])
        self.assertEqual(pick_a["assignedPos"], "GK")
        # Must never auto-pick the banned player
        self.assertNotEqual(pick_a["name"], "Essam El-Hadary")

    def test_turn_enforcement_clash_prevention_and_undo(self) -> None:
        now = 1_700_000_000_000
        room = create_room_state("KORA72", now_ms=now)
        assign_seat(room, "tok-red-0001", now_ms=now)
        assign_seat(room, "tok-blue-0002", now_ms=now)
        _complete_ban_round(room, now_ms=now + 50)

        # Blue cannot pick on Red's turn
        out = apply_action(room, "blue", {"type": "draft_pick", "player": {"name": "Buffon", "pos": "GK", "ovr": 91}})
        self.assertEqual(out["kind"], "error")

        # Spectator cannot pick
        out = apply_action(room, "spectator", {"type": "draft_pick", "player": {"name": "Buffon", "pos": "GK", "ovr": 91}})
        self.assertEqual(out["kind"], "error")

        # Red picks GK
        out = apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "Essam El-Hadary", "pos": "GK", "ovr": 88, "wiki": "Essam_El-Hadary"}},
        )
        self.assertEqual(out["kind"], "broadcast")
        self.assertEqual(room["draftStep"], 1)
        self.assertEqual(len(room["teams"][1]["players"]), 1)

        # Blue cannot pick same player (clash check)
        clash = apply_action(
            room,
            "blue",
            {"type": "draft_pick", "player": {"name": "Essam El-Hadary", "pos": "GK", "ovr": 88, "wiki": "Essam_El-Hadary"}},
        )
        self.assertEqual(clash["kind"], "error")
        self.assertIn("already on", clash["message"])

        # Blue cannot undo Red's pick
        bad_undo = apply_action(room, "blue", {"type": "undo_pick"})
        self.assertEqual(bad_undo["kind"], "error")

        # Red can undo their own last pick
        good_undo = apply_action(room, "red", {"type": "undo_pick"})
        self.assertEqual(good_undo["kind"], "broadcast")
        self.assertEqual(room["draftStep"], 0)
        self.assertEqual(len(room["teams"][1]["players"]), 0)

    def test_full_22_pick_draft_captain_series_wdl_crown_and_escalation(self) -> None:
        now = 1_700_000_000_000
        room = create_room_state("NILE99", now_ms=now)
        assign_seat(room, "tok-red-0001", now_ms=now)
        assign_seat(room, "tok-blue-0002", now_ms=now)
        self.assertEqual(get_series_label(room["matchNumber"], room["series"])["en"], "First Leg")

        _complete_ban_round(room, now_ms=now + 50)

        for step in range(TOTAL_DRAFT_PICKS):
            slot = get_draft_slot(step, room["firstPickRole"])
            assert slot is not None
            res = apply_action(
                room,
                slot["seat"],
                {"type": "draft_pick", "player": {"name": f"Player {step + 1}", "pos": slot["pos"], "ovr": 85}},
                now_ms=now + 100 + step * 10,
            )
            self.assertEqual(res["kind"], "broadcast")

        # Enters Captain's Armband (C) phase before kickoff
        self.assertEqual(room["phase"], "captain")
        self.assertEqual(len(room["teams"][0]["players"]), 11)
        self.assertEqual(len(room["teams"][1]["players"]), 11)

        red_cap_id = room["teams"][1]["players"][10]["id"]
        blue_cap_id = room["teams"][0]["players"][10]["id"]
        res_c1 = apply_action(room, "red", {"type": "set_captain", "playerId": red_cap_id})
        self.assertEqual(res_c1["kind"], "broadcast")
        self.assertEqual(room["phase"], "captain")
        self.assertTrue(room["teams"][1]["players"][10]["isCaptain"])

        # Second captain selection keeps room in captain/Locker Room phase until both seats lock ready
        res_c2 = apply_action(room, "blue", {"type": "set_captain", "playerId": blue_cap_id})
        self.assertEqual(res_c2["kind"], "broadcast")
        self.assertEqual(room["phase"], "captain")
        self.assertTrue(room["teams"][0]["players"][10]["isCaptain"])

        r_red = apply_action(room, "red", {"type": "set_ready", "ready": True})
        self.assertEqual(r_red["kind"], "broadcast")
        self.assertEqual(room["phase"], "captain")
        r_blue = apply_action(room, "blue", {"type": "set_ready", "ready": True})
        self.assertEqual(r_blue["kind"], "broadcast")
        self.assertEqual(room["phase"], "finished")
        self.assertIsInstance(room["seed"], int)
        self.assertGreater(room["seed"], 0)

        # Report deterministic result -> requires 2-seat consensus, then updates W-D-L and Crown (idempotent)
        rep1 = apply_action(
            room,
            "red",
            {"type": "report_result", "matchNumber": 1, "seed": room["seed"], "winner": "red"},
        )
        self.assertEqual(rep1["kind"], "noop")
        rep2 = apply_action(
            room,
            "blue",
            {"type": "report_result", "matchNumber": 1, "seed": room["seed"], "winner": "red"},
        )
        self.assertEqual(rep2["kind"], "broadcast")
        rep_dup = apply_action(
            room,
            "blue",
            {"type": "report_result", "matchNumber": 1, "seed": room["seed"], "winner": "red"},
        )
        self.assertEqual(rep_dup["kind"], "noop")
        self.assertEqual(room["series"]["redWins"], 1)
        self.assertEqual(room["series"]["blueWins"], 0)
        self.assertEqual(room["series"]["defendingChamp"], "red")

        # Rematch -> flips firstPickRole, escalates to Return Leg, preserves W-D-L & Crown
        rematch = apply_action(room, "blue", {"type": "rematch"}, now_ms=now + 50_000)
        self.assertEqual(rematch["kind"], "broadcast")
        self.assertEqual(room["firstPickRole"], "blue")
        self.assertEqual(room["matchNumber"], 2)
        self.assertEqual(room["phase"], "banning")
        self.assertIsNone(room["seed"])
        self.assertEqual(len(room["teams"][0]["players"]), 0)
        self.assertEqual(len(room["teams"][1]["players"]), 0)
        self.assertEqual(room["series"]["redWins"], 1)
        self.assertEqual(room["series"]["defendingChamp"], "red")
        self.assertEqual(get_series_label(room["matchNumber"], room["series"])["en"], "Return Leg")

        # Match 2 finishes with Blue winning -> ties series 1-0-1, Blue takes Crown, Match 3 is Decider
        _complete_ban_round(room, now_ms=now + 51_000)
        apply_action(room, "blue", {"type": "draft_pick", "player": {"name": "Aboutrika", "pos": "GK", "ovr": 90}})
        apply_action(room, "red", {"type": "draft_pick", "player": {"name": "Salah", "pos": "GK", "ovr": 91}})
        apply_action(room, "blue", {"type": "set_ready", "ready": True})
        apply_action(room, "red", {"type": "set_ready", "ready": True})
        self.assertEqual(room["phase"], "captain")
        # Captain phase timeout auto-assigns highest OVR captains and kicks off!
        self.assertTrue(apply_timeout(room, now_ms=room["turnDeadline"] + 1))
        self.assertEqual(room["phase"], "finished")
        self.assertIsNotNone(room["teams"][0]["captainId"])
        self.assertIsNotNone(room["teams"][1]["captainId"])

        apply_action(room, "blue", {"type": "report_result", "matchNumber": 2, "seed": room["seed"], "winner": "blue"})
        apply_action(room, "red", {"type": "report_result", "matchNumber": 2, "seed": room["seed"], "winner": "blue"})
        self.assertEqual(room["series"]["blueWins"], 1)
        self.assertEqual(room["series"]["defendingChamp"], "blue")

        apply_action(room, "red", {"type": "rematch"}, now_ms=now + 90_000)
        self.assertEqual(room["matchNumber"], 3)
        self.assertEqual(get_series_label(room["matchNumber"], room["series"])["en"], "Decider")

    def test_early_ready_kickoff_and_reactions(self) -> None:
        now = 1_700_000_000_000
        room = create_room_state("EGYPT7", now_ms=now)
        assign_seat(room, "tok-red-0001", now_ms=now)
        assign_seat(room, "tok-blue-0002", now_ms=now)
        _complete_ban_round(room, now_ms=now + 10)

        apply_action(room, "red", {"type": "draft_pick", "player": {"name": "Mohamed Salah", "pos": "RW", "ovr": 91}})
        apply_action(room, "blue", {"type": "draft_pick", "player": {"name": "Mohamed Aboutrika", "pos": "CAM", "ovr": 89}})

        # Only Red ready -> still drafting
        apply_action(room, "red", {"type": "set_ready", "ready": True})
        self.assertEqual(room["phase"], "drafting")

        # Blue ready -> enters Captain phase, then kickoff starts immediately with shared seed
        apply_action(room, "blue", {"type": "set_ready", "ready": True})
        self.assertEqual(room["phase"], "captain")
        apply_action(room, "red", {"type": "kickoff"})
        self.assertEqual(room["phase"], "finished")
        self.assertGreater(room["seed"], 0)
        self.assertEqual(room["teams"][1]["captainId"], room["teams"][1]["players"][0]["id"])

        # Valid reaction vs invalid emoji
        react = apply_action(room, "red", {"type": "reaction", "emoji": "🇪🇬"})
        self.assertEqual(react["kind"], "reaction")
        self.assertEqual(react["event"]["emoji"], "🇪🇬")

        bad_react = apply_action(room, "red", {"type": "reaction", "emoji": "bad"})
        self.assertEqual(bad_react["kind"], "noop")

        info = build_public_info(room, {"redOnline": True, "blueOnline": False, "spectatorCount": 0})
        self.assertTrue(info["exists"])
        self.assertEqual(info["code"], "EGYPT7")
        self.assertEqual(info["redStatus"], "live")
        self.assertEqual(info["blueStatus"], "reconnecting")


    def test_war_of_nerves_trump_cards_draw_secrecy_and_play(self) -> None:
        room = create_room_state("TRUMP1", now_ms=10_000)
        assign_seat(room, "red_tok", "Red FC", now_ms=10_100)
        assign_seat(room, "blue_tok", "Blue FC", now_ms=10_200)
        _complete_ban_round(room)

        # Red draws slot 0 from shuffled deck; Blue cannot see Red's secret cardId
        res = apply_action(room, "red", {"type": "draw_trump_card", "slot": 0}, now_ms=10_300)
        self.assertEqual(res["kind"], "broadcast")
        red_snap = build_snapshot(room, "red", {"redOnline": True, "blueOnline": True})
        blue_snap = build_snapshot(room, "blue", {"redOnline": True, "blueOnline": True})
        self.assertIn(red_snap["trumpState"]["yourCardId"], TRUMP_CARD_IDS)
        self.assertFalse(red_snap["trumpState"]["yourUsed"])
        self.assertTrue(blue_snap["trumpState"]["oppDrawn"])
        self.assertIsNone(blue_snap["trumpState"]["oppCardId"])

        # Force deterministic card for testing daght (block)
        room["trumpCards"]["red"]["cardId"] = "daght"
        res_play = apply_action(
            room,
            "red",
            {"type": "play_trump_card", "player": {"name": "Mohamed Salah", "pos": "RW", "ovr": 90}},
            now_ms=10_400,
        )
        self.assertEqual(res_play["kind"], "broadcast")
        self.assertTrue(any(b["name"] == "Mohamed Salah" for b in room["bans"]))
        # Playing twice must error
        res_again = apply_action(
            room,
            "red",
            {"type": "play_trump_card", "player": {"name": "Lionel Messi", "pos": "RW", "ovr": 93}},
            now_ms=10_500,
        )
        self.assertEqual(res_again["kind"], "error")

        # Mid-draft rematch is rejected to prevent griefing; finished match rematch resets trumpCards
        res_mid_rematch = apply_action(room, "red", {"type": "rematch"}, now_ms=10_900)
        self.assertEqual(res_mid_rematch["kind"], "error")
        room["phase"] = "finished"
        res_rematch = apply_action(room, "red", {"type": "rematch"}, now_ms=11_000)
        self.assertEqual(res_rematch["kind"], "broadcast")
        snap_after = build_snapshot(room, "red", {"redOnline": True, "blueOnline": True})
        self.assertIsNone(snap_after["trumpState"]["yourCardId"])
        self.assertFalse(snap_after["trumpState"]["yourUsed"])

    def test_custom_player_ovr_cap_and_defensive_payload_bounds(self) -> None:
        from room_logic import (
            CATALOG_MAX_OVR,
            CUSTOM_PLAYER_MAX_OVR,
            CUSTOM_PLAYER_OUTFIELD_STAT,
            clamp_float,
            sanitize_player,
            sanitize_team_name,
        )

        # Team name sanitization strips angle brackets and control chars
        self.assertEqual(sanitize_team_name("<script>Ahly\x00</script>", "Fallback"), "scriptAhly/script")

        # Custom players are locked fairly server-side and cannot spoof 99 OVR or external img URLs
        spoofed = sanitize_player(
            {
                "id": "spoofed_id",
                "name": "Super Custom",
                "pos": "ST",
                "ovr": 99,
                "pac": 99,
                "sho": 99,
                "pas": 99,
                "dri": 99,
                "def": 99,
                "phy": 99,
                "gk": 99,
                "club": "Cheat FC",
                "nation": "Egypt",
                "img": "https://evil.example/tracker.png",
                "isCustom": True,
            },
            "ST",
            50.0,
            70.0,
        )
        self.assertIsNotNone(spoofed)
        assert spoofed is not None
        self.assertNotEqual(spoofed["id"], "spoofed_id")
        self.assertEqual(spoofed["ovr"], CUSTOM_PLAYER_MAX_OVR)
        self.assertEqual(spoofed["club"], "Custom")
        self.assertEqual(spoofed["nation"], "")
        self.assertNotIn("img", spoofed)
        for stat in ("pac", "sho", "pas", "dri", "def", "phy"):
            self.assertEqual(spoofed[stat], CUSTOM_PLAYER_OUTFIELD_STAT)
        self.assertEqual(spoofed["gk"], 30)

        # Catalog picks clamp OVR to 50..95 and only allow local /assets/ img paths
        catalog_pick = sanitize_player(
            {
                "name": "Real Star",
                "pos": "RW",
                "ovr": 99,
                "img": "/assets/badge-champion.png",
                "isCustom": False,
            },
            "RW",
            80.0,
            40.0,
        )
        assert catalog_pick is not None
        self.assertEqual(catalog_pick["ovr"], CATALOG_MAX_OVR)
        self.assertEqual(catalog_pick["img"], "/assets/badge-champion.png")

        # Non-finite floats and booleans fall back to defaults safely
        self.assertEqual(clamp_float(float("inf"), 0.0, 100.0, 50.0), 50.0)
        self.assertEqual(clamp_float(float("-inf"), 0.0, 100.0, 50.0), 50.0)
        self.assertEqual(clamp_float(True, 0.0, 100.0, 50.0), 50.0)

        # Post-draft edit_player only mutates assignedPos/x/y, never name/ovr/stats
        room = create_room_state("CAP99X", now_ms=1_000)
        assign_seat(room, "red-tok", now_ms=1_000)
        assign_seat(room, "blue-tok", now_ms=1_000)
        _complete_ban_round(room, now_ms=1_100)
        apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "Mohamed El-Shenawy", "pos": "GK", "ovr": 85}},
            now_ms=1_200,
        )
        edit_res = apply_action(
            room,
            "red",
            {
                "type": "edit_player",
                "playerIdx": 0,
                "player": {"name": "Forged 99", "ovr": 99, "assignedPos": "CB", "x": 42, "y": 82},
            },
            now_ms=1_300,
        )
        self.assertEqual(edit_res["kind"], "broadcast")
        edited = room["teams"][1]["players"][0]
        self.assertEqual(edited["name"], "Mohamed El-Shenawy")
        self.assertEqual(edited["ovr"], 85)
        self.assertEqual(edited["assignedPos"], "CB")
        self.assertEqual(edited["x"], 42.0)

        # Malformed payloads, bad seeds, and conflicting 2-seat votes never forge results
        self.assertEqual(apply_action(room, "red", "not-a-dict")["kind"], "error")  # type: ignore[arg-type]
        room["phase"] = "finished"
        room["seed"] = 12345
        self.assertEqual(
            apply_action(room, "red", {"type": "report_result", "seed": "bad-seed", "winner": "red"})["kind"],
            "noop",
        )
        self.assertEqual(
            apply_action(room, "red", {"type": "report_result", "seed": True, "winner": "red"})["kind"],
            "noop",
        )
        self.assertEqual(
            apply_action(room, "red", {"type": "report_result", "seed": 12345, "winner": "red"})["kind"],
            "noop",
        )
        self.assertEqual(
            apply_action(room, "blue", {"type": "report_result", "seed": 12345, "winner": "blue"})["kind"],
            "noop",
        )
        self.assertEqual(room["series"]["redWins"], 0)
        self.assertEqual(room["series"]["blueWins"], 0)

    def test_tactics_secret_until_kickoff_reveal_and_rematch_reset(self) -> None:
        from room_logic import VALID_TACTICS, _ensure_room_defaults

        self.assertEqual(
            set(VALID_TACTICS),
            {"auto", "balanced", "park_the_bus", "counter_attack", "high_press", "all_out_attack"},
        )

        # Default tactic on create_room_state
        room = create_room_state("TAC123", now_ms=10_000)
        self.assertEqual(room["teams"][0]["tactic"], "auto")
        self.assertEqual(room["teams"][1]["tactic"], "auto")

        # _ensure_room_defaults backfills missing/invalid tactic cleanly
        del room["teams"][0]["tactic"]
        room["teams"][1]["tactic"] = "bogus"
        _ensure_room_defaults(room)
        self.assertEqual(room["teams"][0]["tactic"], "auto")
        self.assertEqual(room["teams"][1]["tactic"], "auto")

        assign_seat(room, "red_tok", "Red FC", now_ms=10_100)
        assign_seat(room, "blue_tok", "Blue FC", now_ms=10_200)

        # Invalid tactic and spectator rejected
        self.assertEqual(
            apply_action(room, "red", {"type": "set_tactic", "tactic": "ultra_mega"})["kind"],
            "error",
        )
        self.assertEqual(
            apply_action(room, "spectator", {"type": "set_tactic", "tactic": "high_press"})["kind"],
            "error",
        )

        # Allowed during banning / drafting / captain / ready; Red sets counter_attack, Blue stays auto
        res_red = apply_action(room, "red", {"type": "set_tactic", "tactic": "counter_attack"}, now_ms=10_300)
        self.assertEqual(res_red["kind"], "broadcast")
        self.assertEqual(room["teams"][1]["tactic"], "counter_attack")

        pres = {"redOnline": True, "blueOnline": True, "spectatorCount": 1}
        red_snap = build_snapshot(room, "red", pres)
        blue_snap = build_snapshot(room, "blue", pres)
        spec_snap = build_snapshot(room, "spectator", pres)

        # Red sees own real tactic; opponent auto stays auto
        self.assertEqual(red_snap["teams"][1]["tactic"], "counter_attack")
        self.assertEqual(red_snap["teams"][0]["tactic"], "auto")
        # Blue & spectator see Red's non-auto tactic masked as "secret"
        self.assertEqual(blue_snap["teams"][1]["tactic"], "secret")
        self.assertEqual(blue_snap["teams"][0]["tactic"], "auto")
        self.assertEqual(spec_snap["teams"][1]["tactic"], "secret")
        # Underlying room state must NOT be mutated by build_snapshot
        self.assertEqual(room["teams"][1]["tactic"], "counter_attack")

        _complete_ban_round(room, now_ms=10_400)
        # Blue sets high_press during drafting
        res_blue = apply_action(room, "blue", {"type": "set_tactic", "tactic": "high_press"}, now_ms=10_500)
        self.assertEqual(res_blue["kind"], "broadcast")

        red_snap2 = build_snapshot(room, "red", pres)
        blue_snap2 = build_snapshot(room, "blue", pres)
        self.assertEqual(red_snap2["teams"][1]["tactic"], "counter_attack")
        self.assertEqual(red_snap2["teams"][0]["tactic"], "secret")
        self.assertEqual(blue_snap2["teams"][0]["tactic"], "high_press")
        self.assertEqual(blue_snap2["teams"][1]["tactic"], "secret")

        # Draft 1 player per side & kick off -> phase == "finished" reveals both real tactics!
        apply_action(room, "red", {"type": "draft_pick", "player": {"name": "Salah", "pos": "GK", "ovr": 91}})
        apply_action(room, "blue", {"type": "draft_pick", "player": {"name": "Messi", "pos": "GK", "ovr": 90}})
        apply_action(room, "red", {"type": "set_ready", "ready": True})
        apply_action(room, "blue", {"type": "set_ready", "ready": True})
        apply_action(room, "red", {"type": "kickoff"})
        self.assertEqual(room["phase"], "finished")

        # Tactics cannot be changed once finished
        self.assertEqual(
            apply_action(room, "red", {"type": "set_tactic", "tactic": "park_the_bus"})["kind"],
            "error",
        )

        # Both seats and spectators see real tactics after kickoff
        for role in ("red", "blue", "spectator"):
            snap = build_snapshot(room, role, pres)
            self.assertEqual(snap["teams"][0]["tactic"], "high_press")
            self.assertEqual(snap["teams"][1]["tactic"], "counter_attack")

        # Rematch resets both tactics back to auto
        rematch = apply_action(room, "blue", {"type": "rematch"}, now_ms=20_000)
        self.assertEqual(rematch["kind"], "broadcast")
        self.assertEqual(room["teams"][0]["tactic"], "auto")
        self.assertEqual(room["teams"][1]["tactic"], "auto")

    def test_draft_pool_lock_enforcement_trump_and_autopick(self) -> None:
        from room_logic import choose_deterministic_autopick, get_draft_slot, player_matches_pool

        # Multi-era cards without "Legends" in club classify under legends, not modern
        messi_12 = {"name": "Lionel Messi (Barça '12)", "club": "Barcelona", "nation": "Argentina", "era": "2010s"}
        self.assertTrue(player_matches_pool(messi_12, "legends"))
        self.assertFalse(player_matches_pool(messi_12, "modern"))
        self.assertTrue(player_matches_pool(messi_12, "la_liga"))
        self.assertFalse(player_matches_pool(messi_12, "egypt_legends"))

        trika = {"name": "Mohamed Aboutrika", "club": "Al Ahly Legends", "nation": "Egypt", "era": "2000s"}
        self.assertTrue(player_matches_pool(trika, "egypt_legends"))
        self.assertTrue(player_matches_pool(trika, "egypt"))
        self.assertTrue(player_matches_pool(trika, "legends"))
        self.assertFalse(player_matches_pool(trika, "modern"))

        room = create_room_state("POOL01", now_ms=10_000)
        pres = {"redOnline": True, "blueOnline": True, "spectatorCount": 0}
        assign_seat(room, "red_tok", "Red FC", now_ms=10_100)
        # Allowed in lobby before second seat joins
        self.assertEqual(apply_action(room, "red", {"type": "set_pool", "pool": "legends"})["kind"], "broadcast")
        self.assertEqual(apply_action(room, "red", {"type": "set_pool", "pool": "bogus_pool"})["kind"], "error")

        assign_seat(room, "blue_tok", "Blue FC", now_ms=10_200)
        # Allowed during banning
        self.assertEqual(apply_action(room, "blue", {"type": "set_pool", "pool": "egypt_legends"})["kind"], "broadcast")
        _complete_ban_round(room, now_ms=10_400)

        # Allowed at draftStep == 0; snapshot shows unlocked
        snap0 = build_snapshot(room, "red", pres)
        self.assertEqual(snap0["draftPool"], "egypt_legends")
        self.assertFalse(snap0["poolLocked"])

        # Reject custom player when draftPool != "all"
        custom_res = apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "My Friend", "pos": "GK", "isCustom": True}},
        )
        self.assertEqual(custom_res["kind"], "error")

        # Reject out-of-pool player for RED
        red_bad = apply_action(
            room,
            "red",
            {
                "type": "draft_pick",
                "player": {"name": "Alisson Becker", "club": "Liverpool", "nation": "Brazil", "era": "modern", "pos": "GK", "ovr": 89},
            },
        )
        self.assertEqual(red_bad["kind"], "error")

        # Accept valid Egypt Legend pick for RED -> pool locks after Pick #1!
        red_ok = apply_action(
            room,
            "red",
            {
                "type": "draft_pick",
                "player": {"name": "Essam El-Hadary", "club": "Al Ahly Legends", "nation": "Egypt", "era": "2000s", "pos": "GK", "ovr": 88},
            },
        )
        self.assertEqual(red_ok["kind"], "broadcast")
        snap1 = build_snapshot(room, "blue", pres)
        self.assertTrue(snap1["poolLocked"])

        # Pool switching is rejected for BOTH seats once Pick #1 is made
        self.assertEqual(apply_action(room, "red", {"type": "set_pool", "pool": "all"})["kind"], "error")
        self.assertEqual(apply_action(room, "blue", {"type": "set_pool", "pool": "premier_league"})["kind"], "error")

        # Reject out-of-pool player for BLUE too (modern Egyptian is NOT in egypt_legends!)
        blue_bad = apply_action(
            room,
            "blue",
            {
                "type": "draft_pick",
                "player": {"name": "Mohamed Salah", "club": "Liverpool", "nation": "Egypt", "era": "modern", "pos": "GK", "ovr": 91},
            },
        )
        self.assertEqual(blue_bad["kind"], "error")

        # edit_player blocks swapping identity to out-of-pool or custom player, allows pos/coord moves
        self.assertEqual(
            apply_action(
                room,
                "red",
                {"type": "edit_player", "playerIdx": 0, "player": {"name": "Alisson Becker", "club": "Liverpool", "nation": "Brazil", "era": "modern", "pos": "GK"}},
            )["kind"],
            "error",
        )
        self.assertEqual(
            apply_action(
                room,
                "red",
                {"type": "edit_player", "playerIdx": 0, "player": {"name": "Essam El-Hadary", "pos": "GK", "x": 52, "y": 89}},
            )["kind"],
            "broadcast",
        )

        # Undo back to step 0 unlocks pool again
        self.assertEqual(apply_action(room, "red", {"type": "undo_pick"})["kind"], "broadcast")
        self.assertFalse(build_snapshot(room, "red", pres)["poolLocked"])

        # Re-pick Hadary for RED, then test a3sabo trap enforcement for BLUE
        apply_action(
            room,
            "red",
            {
                "type": "draft_pick",
                "player": {"name": "Essam El-Hadary", "club": "Al Ahly Legends", "nation": "Egypt", "era": "2000s", "pos": "GK", "ovr": 88},
            },
        )
        room["trumpCards"]["blue"]["cardId"] = "a3sabo"
        room["trumpCards"]["blue"]["used"] = False
        trap_bad = apply_action(
            room,
            "blue",
            {
                "type": "play_trump_card",
                "player": {"name": "Random PL Player", "club": "Everton", "nation": "England", "era": "modern", "pos": "CB", "ovr": 72},
            },
        )
        self.assertEqual(trap_bad["kind"], "error")
        self.assertFalse(room["trumpCards"]["blue"]["used"])

        # Using country fallback field also works for valid Egypt Legend trap
        trap_ok = apply_action(
            room,
            "blue",
            {
                "type": "play_trump_card",
                "player": {"name": "Sayed Moawad", "club": "Al Ahly Legends", "country": "Egypt", "era": "2000s", "pos": "LB", "ovr": 80},
            },
        )
        self.assertEqual(trap_ok["kind"], "broadcast")
        self.assertTrue(room["trumpCards"]["blue"]["used"])

        # Timeout auto-pick filters strictly by draftPool across multiple pools
        for pool_key in ("egypt_legends", "premier_league", "la_liga"):
            auto_room = create_room_state("AUTO01", now_ms=10_000)
            auto_room["draftPool"] = pool_key
            slot = get_draft_slot(0, "red")
            assert slot is not None
            picked = choose_deterministic_autopick(auto_room, slot)
            self.assertFalse(picked.get("isCustom"), f"Expected catalog pick for {pool_key}")
            self.assertTrue(
                player_matches_pool(picked, pool_key),
                f"Auto-picked {picked} does not match pool {pool_key}",
            )

    def test_custom_players_rejected_in_all_pools_and_manager_stadium_masking(self) -> None:
        room = create_room_state("MGR001", now_ms=10_000)
        pres = {"redOnline": True, "blueOnline": True, "spectatorCount": 0}
        assign_seat(room, "red_tok", "Red FC", now_ms=10_100)
        assign_seat(room, "blue_tok", "Blue FC", now_ms=10_200)
        _complete_ban_round(room, now_ms=10_400)

        # Even in "all" pool, custom players are rejected on draft_pick
        self.assertEqual(room["draftPool"], "all")
        bad_custom = apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "Custom Guy", "pos": "GK", "ovr": 80, "isCustom": True}},
        )
        self.assertEqual(bad_custom["kind"], "error")
        self.assertIn("official catalog", bad_custom["message"].lower())

        # Valid catalog pick works, and edit_player rejects switching to custom
        ok_pick = apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "Alisson Becker", "club": "Liverpool", "nation": "Brazil", "pos": "GK", "ovr": 89}},
        )
        self.assertEqual(ok_pick["kind"], "broadcast")
        bad_edit = apply_action(
            room,
            "red",
            {"type": "edit_player", "playerIdx": 0, "player": {"name": "Fake Edit", "isCustom": True}},
        )
        self.assertEqual(bad_edit["kind"], "error")

        # Manager & stadium set via set_tactic, masked for opponent until finished, reset on rematch
        self.assertEqual(
            apply_action(room, "red", {"type": "set_tactic", "manager": "BAD SLUG!"})["kind"],
            "error",
        )
        self.assertEqual(
            apply_action(
                room,
                "red",
                {"type": "set_tactic", "tactic": "high_press", "manager": "pep_guardiola", "stadium": "etihad_stadium"},
            )["kind"],
            "broadcast",
        )
        self.assertEqual(
            apply_action(
                room,
                "blue",
                {"type": "set_tactic", "tactic": "park_the_bus", "manager": "jose_mourinho", "stadium": "wembley"},
            )["kind"],
            "broadcast",
        )
        red_snap = build_snapshot(room, "red", pres)
        self.assertEqual(red_snap["teams"][1]["manager"], "pep_guardiola")
        self.assertEqual(red_snap["teams"][1]["stadium"], "etihad_stadium")
        self.assertEqual(red_snap["teams"][0]["manager"], "secret")
        self.assertEqual(red_snap["teams"][0]["stadium"], "secret")

        room["phase"] = "finished"
        fin_snap = build_snapshot(room, "red", pres)
        self.assertEqual(fin_snap["teams"][0]["manager"], "jose_mourinho")
        self.assertEqual(fin_snap["teams"][0]["stadium"], "wembley")

        rem = apply_action(room, "red", {"type": "rematch"}, now_ms=11_000)
        self.assertEqual(rem["kind"], "broadcast")
        self.assertEqual(room["teams"][0]["manager"], "")
        self.assertEqual(room["teams"][0]["stadium"], "")
        self.assertEqual(room["teams"][1]["manager"], "")
        self.assertEqual(room["teams"][1]["stadium"], "")

    def test_8_card_war_of_nerves_zero_backfire_and_hakam_pos_swap(self) -> None:
        from room_logic import TRUMP_CARD_IDS, COACH_META

        self.assertEqual(len(TRUMP_CARD_IDS), 8)
        self.assertEqual(len(COACH_META), 38)

        room = create_room_state("WOV008", now_ms=20_000)
        pres = {"redOnline": True, "blueOnline": True, "spectatorCount": 1}
        assign_seat(room, "r_tok", "Red FC", preferred_seat="red", now_ms=20_100)
        assign_seat(room, "b_tok", "Blue FC", preferred_seat="blue", now_ms=20_200)
        _complete_ban_round(room, now_ms=20_300)

        # Red picks GK, Blue picks GK
        apply_action(room, "red", {"type": "draft_pick", "player": {"name": "Alisson Becker", "club": "Liverpool", "nation": "Brazil", "pos": "GK", "ovr": 89}})
        apply_action(room, "blue", {"type": "draft_pick", "player": {"name": "Mohamed El-Shenawy", "club": "Al Ahly", "nation": "Egypt", "pos": "GK", "ovr": 82}})
        # Red picks LB
        apply_action(room, "red", {"type": "draft_pick", "player": {"name": "Andrew Robertson", "club": "Liverpool", "nation": "Scotland", "pos": "LB", "ovr": 85}})

        # Test zero-backfire sack_coach when opponent has NO coach selected
        room["trumpCards"]["red"]["cardId"] = "sack_coach"
        room["trumpCards"]["red"]["used"] = False
        res = apply_action(room, "red", {"type": "play_trump_card"})
        self.assertEqual(res["kind"], "broadcast")
        self.assertEqual(room["teams"][0]["manager"], "")
        self.assertTrue(room["teams"][0]["managerLocked"])
        self.assertIn("Caretaker", room["trumpCards"]["lastEvent"]["detail"])

        # Test zero-backfire neutral_ground clears stadium & sets forceNeutralVenue
        apply_action(room, "blue", {"type": "set_tactic", "stadium": "wembley"})
        room["trumpCards"]["red"]["cardId"] = "neutral_ground"
        room["trumpCards"]["red"]["used"] = False
        res2 = apply_action(room, "red", {"type": "play_trump_card"})
        self.assertEqual(res2["kind"], "broadcast")
        self.assertEqual(room["teams"][0]["stadium"], "")
        self.assertTrue(room["forceNeutralVenue"])

        # Test hakam swaps players AND preserves assignedPos/role slots
        room["trumpCards"]["blue"]["cardId"] = "hakam"
        room["trumpCards"]["blue"]["used"] = False
        b_gk_id = room["teams"][0]["players"][0]["id"]
        r_lb_id = room["teams"][1]["players"][1]["id"]
        res3 = apply_action(room, "blue", {"type": "play_trump_card", "myPlayerId": b_gk_id, "targetPlayerId": r_lb_id})
        self.assertEqual(res3["kind"], "broadcast")
        self.assertEqual(room["teams"][0]["players"][0]["assignedPos"], "GK")
        self.assertEqual(room["teams"][1]["players"][1]["assignedPos"], "LB")

        # Verify rematch resets forceNeutralVenue
        room["phase"] = "finished"
        apply_action(room, "red", {"type": "rematch"}, now_ms=25_000)
        self.assertFalse(room["forceNeutralVenue"])

    def test_team_picker_join_as_viewer_and_anti_peek_redaction(self) -> None:
        room = create_room_state("VIEW01", now_ms=30_000)
        pres = {"redOnline": True, "blueOnline": True, "spectatorCount": 1}

        # First player chooses Blue explicitly
        r1 = assign_seat(room, "blue_tok", "Blue Eagles", preferred_seat="blue", now_ms=30_100)
        self.assertEqual(r1, "blue")
        info = build_public_info(room, pres, viewer_token="blue_tok")
        self.assertEqual(info["yourRole"], "blue")
        self.assertTrue(info["canPickTeam"])
        self.assertTrue(info["blueTaken"])
        self.assertFalse(info["redTaken"])

        # Explicit viewer never steals the open Red seat!
        spec_role = assign_seat(room, "spec_tok", "Hacker", as_spectator=True, now_ms=30_150)
        self.assertEqual(spec_role, "spectator")
        self.assertIsNone(room["seats"]["red"])

        # Second player takes Red -> starts banning phase
        r2 = assign_seat(room, "red_tok", "Red Lions", preferred_seat="red", now_ms=30_200)
        self.assertEqual(r2, "red")
        self.assertEqual(room["phase"], "banning")

        # Newcomer once play started becomes spectator even if seat slot cleared manually
        late_tok = assign_seat(room, "late_tok", "Late FC", preferred_seat="red", now_ms=30_250)
        self.assertEqual(late_tok, "spectator")
        # Returning seated owner reconnects safely even after play started!
        reconn = assign_seat(room, "blue_tok", now_ms=30_300)
        self.assertEqual(reconn, "blue")

        # Anti-peek: captainId/isCaptain & spy lastEvent redacted for spectators before finished
        _complete_ban_round(room, now_ms=30_400)
        apply_action(room, "red", {"type": "draft_pick", "player": {"name": "Alisson Becker", "club": "Liverpool", "nation": "Brazil", "pos": "GK", "ovr": 89}})
        apply_action(room, "blue", {"type": "draft_pick", "player": {"name": "Ederson", "club": "Manchester City", "nation": "Brazil", "pos": "GK", "ovr": 88}})
        r_pid = room["teams"][1]["players"][0]["id"]
        apply_action(room, "red", {"type": "set_captain", "playerId": r_pid})
        room["trumpCards"]["red"]["cardId"] = "spy"
        room["trumpCards"]["red"]["used"] = False
        apply_action(room, "red", {"type": "play_trump_card"})

        spec_snap = build_snapshot(room, "spectator", pres)
        self.assertIsNone(spec_snap["teams"][1]["captainId"])
        self.assertFalse(spec_snap["teams"][1]["players"][0]["isCaptain"])
        self.assertEqual(spec_snap["trumpState"]["lastEvent"]["detail"], "Confidential intel used")

        # Set captain during captain phase does NOT auto-kickoff before set_ready!
        room["phase"] = "captain"
        room["teams"][0]["captainId"] = None
        room["seats"]["red"]["ready"] = False
        room["seats"]["blue"]["ready"] = False
        b_pid = room["teams"][0]["players"][0]["id"]
        apply_action(room, "blue", {"type": "set_captain", "playerId": b_pid})
        self.assertEqual(room["phase"], "captain")
        apply_action(room, "red", {"type": "set_ready", "ready": True})
        self.assertEqual(room["phase"], "captain")
        apply_action(room, "blue", {"type": "set_ready", "ready": True})
        self.assertEqual(room["phase"], "finished")

    def test_online_lobby_settings_budget_timer_and_war_of_nerves(self) -> None:
        room = create_room_state("RULES1", now_ms=40_000)
        assign_seat(room, "red_tok", "Red Host", now_ms=40_100)

        # Host configures 100M budget cap, No Timer (0), and War of Nerves OFF before guest joins
        cfg_res = apply_action(
            room,
            "red",
            {
                "type": "set_config",
                "draftPool": "premier_league",
                "budgetCap": 100,
                "turnDurationMs": 0,
                "warOfNerves": False,
            },
            now_ms=40_200,
        )
        self.assertEqual(cfg_res["kind"], "broadcast")
        self.assertEqual(room["draftPool"], "premier_league")
        self.assertEqual(room["budgetCap"], 100)
        self.assertEqual(room["turnDurationMs"], 0)
        self.assertFalse(room["warOfNerves"])

        # Guest joins -> enters banning/drafting with settings visible in snapshot
        assign_seat(room, "blue_tok", "Blue Guest", now_ms=40_300)
        _complete_ban_round(room, now_ms=40_400)
        self.assertIsNone(room["turnDeadline"], "No Timer (turnDurationMs=0) must leave turnDeadline None")

        snap = build_snapshot(room, "red", {"redOnline": True, "blueOnline": True})
        self.assertEqual(snap["budgetCap"], 100)
        self.assertEqual(snap["turnDurationMs"], 0)
        self.assertFalse(snap["warOfNerves"])

        # War of Nerves OFF blocks draw_trump_card and play_trump_card
        draw_res = apply_action(room, "red", {"type": "draw_trump_card", "slot": 0}, now_ms=40_500)
        self.assertEqual(draw_res["kind"], "error")
        play_res = apply_action(room, "red", {"type": "play_trump_card"}, now_ms=40_510)
        self.assertEqual(play_res["kind"], "error")

        # Budget cap enforced on draft_pick: 4*94(23)=92M + 6*74(1)=6M -> 98M spent, 2M left!
        room["teams"][1]["players"] = [
            {"id": f"s{i}", "name": f"Star {i}", "club": "Liverpool", "nation": "England", "pos": "CB", "ovr": 94}
            for i in range(4)
        ] + [
            {"id": f"f{i}", "name": f"Bench {i}", "club": "Arsenal", "nation": "England", "pos": "CM", "ovr": 74}
            for i in range(6)
        ]
        # Next pick must cost <= 2M -> 90 OVR (14M) must fail
        over_res = apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "Alisson Becker", "club": "Liverpool", "nation": "Brazil", "pos": "GK", "ovr": 90}},
            now_ms=40_600,
        )
        self.assertEqual(over_res["kind"], "error")

        # Verify rematch preserves budgetCap, turnDurationMs, and warOfNerves
        room["phase"] = "finished"
        apply_action(room, "red", {"type": "rematch"}, now_ms=41_000)
        self.assertEqual(room["budgetCap"], 100)
        self.assertEqual(room["turnDurationMs"], 0)
        self.assertFalse(room["warOfNerves"])

    def test_short_report_links_validation_code_and_og_meta(self) -> None:
        import base64
        import json
        from room_logic import (
            generate_report_code,
            inject_report_og_meta,
            normalize_report_code,
            normalize_telemetry_path,
            validate_report_token,
        )

        payload = {
            "v": 1,
            "g": 100,
            "s": 511539629,
            "d": True,
            "t": [
                {"n": "El Mo3allem (AI)", "c": "#1b499b", "tc": "high_press", "p": [["Alisson", "GK", 50, 8, 90, 0, 0]]},
                {"n": "Mourinho <XI>", "c": "#c81d25", "tc": "balanced", "p": [["Ederson", "GK", 50, 92, 88, 0, 1]]},
            ],
        }
        token = base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8")).decode("ascii").rstrip("=")
        meta = validate_report_token(token)
        self.assertIsNotNone(meta)
        assert meta is not None
        self.assertEqual(meta["teamA"], "El Mo3allem (AI)")
        self.assertEqual(meta["teamB"], "Mourinho XI")
        self.assertEqual(meta["numGames"], 100)

        # Deterministic 8-char URL-safe code
        c1 = generate_report_code(token)
        c2 = generate_report_code(token)
        self.assertEqual(c1, c2)
        self.assertEqual(len(c1), 8)
        self.assertEqual(normalize_report_code(c1.upper()), c1)
        self.assertEqual(normalize_report_code("bad!"), "")

        # Reject invalid payloads
        self.assertIsNone(validate_report_token("not-base64!!!"))
        self.assertIsNone(validate_report_token(""))
        self.assertIsNone(validate_report_token("e30"))  # {}

        # Dynamic OG injection escapes HTML & replaces title/og tags
        sample_html = (
            '<html><head><title>Old</title>'
            '<meta property="og:title" content="Old" />'
            '<meta property="og:description" content="Old" />'
            '<meta property="og:url" content="https://eltashkeela.com/" />'
            '<meta name="twitter:title" content="Old" />'
            '<meta name="twitter:description" content="Old" />'
            '</head><body></body></html>'
        )
        out_html = inject_report_og_meta(sample_html, meta, c1)
        self.assertIn(f"<title>El Mo3allem (AI) vs Mourinho XI · El Tashkeela Match Report</title>", out_html)
        self.assertIn(f'content="https://eltashkeela.com/r/{c1}"', out_html)
        self.assertNotIn("<XI>", out_html)
        self.assertEqual(normalize_telemetry_path(f"/r/{c1}"), "/r")

    def test_unique_players_coaches_and_stadiums_enforced(self) -> None:
        from league_logic import create_league_state, assign_league_seat, apply_league_action

        # 1. Online 1v1: unique coaches, unique stadiums, and era-variant player clash (even without wiki)
        room = create_room_state("UNIQ01", now_ms=50_000)
        pres = {"redOnline": True, "blueOnline": True, "spectatorCount": 0}
        assign_seat(room, "r_tok", "Red FC", preferred_seat="red", now_ms=50_100)
        assign_seat(room, "b_tok", "Blue FC", preferred_seat="blue", now_ms=50_200)
        _complete_ban_round(room, now_ms=50_300)

        # Red picks Pep Guardiola + Wembley
        self.assertEqual(
            apply_action(room, "red", {"type": "set_tactic", "manager": "pep_guardiola", "stadium": "wembley"})["kind"],
            "broadcast",
        )
        # Blue snapshot exposes takenManagers/takenStadiums while keeping Red's team fields masked as "secret"
        blue_snap = build_snapshot(room, "blue", pres)
        self.assertEqual(blue_snap["teams"][1]["manager"], "secret")
        self.assertEqual(blue_snap["teams"][1]["stadium"], "secret")
        self.assertEqual(blue_snap["takenManagers"], ["pep_guardiola"])
        self.assertEqual(blue_snap["takenStadiums"], ["wembley"])

        # Blue CANNOT pick Pep Guardiola or Wembley
        dup_mgr = apply_action(room, "blue", {"type": "set_tactic", "manager": "pep_guardiola"})
        self.assertEqual(dup_mgr["kind"], "error")
        self.assertIn("already taken", dup_mgr["message"].lower())

        dup_std = apply_action(room, "blue", {"type": "set_tactic", "stadium": "wembley"})
        self.assertEqual(dup_std["kind"], "error")
        self.assertIn("already taken", dup_std["message"].lower())

        # Blue CAN pick a different coach & stadium
        self.assertEqual(
            apply_action(room, "blue", {"type": "set_tactic", "manager": "jose_mourinho", "stadium": "anfield"})["kind"],
            "broadcast",
        )
        # Once Red switches coach to Carlo Ancelotti, Pep becomes available again
        self.assertEqual(
            apply_action(room, "red", {"type": "set_tactic", "manager": "carlo_ancelotti"})["kind"],
            "broadcast",
        )
        self.assertEqual(
            apply_action(room, "blue", {"type": "set_tactic", "manager": "pep_guardiola"})["kind"],
            "broadcast",
        )

        # Era-variant player duplicate check (even if wiki omitted)
        pick1 = apply_action(
            room,
            "red",
            {"type": "draft_pick", "player": {"name": "Cristiano Ronaldo (Real Madrid '14)", "club": "Real Madrid Legends", "nation": "Portugal", "pos": "GK", "ovr": 94}},
        )
        self.assertEqual(pick1["kind"], "broadcast")
        pick2_dup = apply_action(
            room,
            "blue",
            {"type": "draft_pick", "player": {"name": "Cristiano Ronaldo (Man Utd '08)", "club": "Manchester United Legends", "nation": "Portugal", "pos": "GK", "ovr": 92}},
        )
        self.assertEqual(pick2_dup["kind"], "error")
        self.assertIn("already on", pick2_dup["message"].lower())

        # 2. Khomasy 5v5: era-variant player duplicate check (even if wiki omitted)
        lg = create_league_state("UNIQ55", host_team_name="Host FC", now_ms=60_000)
        for i in range(5):
            assign_league_seat(lg, f"tok_{i}", f"Team {i}", now_ms=60_100 + i)
        self.assertEqual(
            apply_league_action(
                lg,
                0,
                {"type": "draft_pick", "player": {"name": "Luka Modrić (Real Madrid '18)", "club": "Real Madrid", "nation": "Croatia", "pos": "GK", "ovr": 93}},
                now_ms=60_200,
            )["kind"],
            "broadcast",
        )
        dup_5v5 = apply_league_action(
            lg,
            1,
            {"type": "draft_pick", "player": {"name": "Luka Modrić", "club": "Real Madrid", "nation": "Croatia", "pos": "GK", "ovr": 90}},
            now_ms=60_300,
        )
        self.assertEqual(dup_5v5["kind"], "error")

    def test_shilla_mini_league_idempotency_and_weekly_roast(self) -> None:
        from room_logic import (
            apply_shilla_submit,
            build_shilla_public_view,
            create_shilla_state,
            generate_shilla_code,
            normalize_shilla_code,
        )

        code = generate_shilla_code()
        self.assertEqual(len(code), 6)
        self.assertEqual(normalize_shilla_code(f" {code.lower()} "), code)
        self.assertEqual(normalize_shilla_code("123"), "")

        now = 1_798_761_600_000  # 2027-01-01 UTC
        shilla = create_shilla_state(code, "Maadi Ahwa Crew", creator_name="Karim", member_id="u_karim", now_ms=now)
        v0 = build_shilla_public_view(shilla, now_ms=now)
        self.assertEqual(v0["memberCount"], 1)
        self.assertIsNone(v0["aweel"])

        # Karim posts Daily win (5 pts) + duplicate submit must NOT double-count
        r1 = apply_shilla_submit(
            shilla,
            {"memberId": "u_karim", "memberName": "Karim", "mode": "daily", "eventKey": "2027-01-01", "points": 5, "won": True, "detail": "Daily 3-1"},
            now_ms=now + 1000,
        )
        self.assertFalse(r1["duplicate"])
        r1_dup = apply_shilla_submit(
            shilla,
            {"memberId": "u_karim", "memberName": "Karim", "mode": "daily", "eventKey": "2027-01-01", "points": 5, "won": True, "detail": "Daily 3-1"},
            now_ms=now + 2000,
        )
        self.assertTrue(r1_dup["duplicate"])

        # Tarek joins and finishes last in Khomasy (1 pt) -> Tarek becomes 3aweel of the Week!
        apply_shilla_submit(
            shilla,
            {"memberId": "u_tarek", "memberName": "Tarek", "mode": "khomasy", "eventKey": "LOCAL5:s1", "points": 1, "won": False, "lost": True, "detail": "#5 Khomasy"},
            now_ms=now + 3000,
        )
        view = build_shilla_public_view(shilla, now_ms=now + 4000)
        self.assertEqual(view["memberCount"], 2)
        self.assertEqual(view["leader"]["name"], "Karim")
        self.assertEqual(view["leader"]["weeklyPoints"], 5)
        self.assertEqual(view["leader"]["weeklyDailyPoints"], 5)
        self.assertIsNotNone(view["aweel"])
        self.assertEqual(view["aweel"]["name"], "Tarek")
        self.assertIn("Tarek", view["aweel"]["roastEn"])
        self.assertIn("Tarek", view["aweel"]["roastAr"])

    def test_live_viewer_choke_picks_and_burst_chants(self) -> None:
        room = create_room_state("VIEW01", now_ms=10_000)
        pres = {"redOnline": True, "blueOnline": True, "spectatorCount": 2}
        assign_seat(room, "red_tok", "Red FC", now_ms=10_100)
        assign_seat(room, "blue_tok", "Blue FC", now_ms=10_200)

        # Spectators can submit pre-match choke picks and change their pick
        c1 = apply_action(room, "spectator", {"type": "choke_pick", "target": "red"}, voter_id="spec_1")
        self.assertEqual(c1["kind"], "broadcast")
        c2 = apply_action(room, "spectator", {"type": "choke_pick", "target": "blue"}, voter_id="spec_2")
        self.assertEqual(c2["kind"], "broadcast")
        c1_flip = apply_action(room, "spectator", {"type": "choke_pick", "target": "blue"}, voter_id="spec_1")
        self.assertEqual(c1_flip["kind"], "broadcast")

        snap = build_snapshot(room, "spectator", pres)
        self.assertEqual(snap["chokePoll"]["redVotes"], 0)
        self.assertEqual(snap["chokePoll"]["blueVotes"], 2)
        self.assertEqual(snap["chokePoll"]["leadingChoke"], "blue")

        # Spectators can trigger allowlisted bilingual burst chants
        ch = apply_action(room, "spectator", {"type": "viewer_chant", "chantId": "ya_lahwy"}, voter_id="spec_1")
        self.assertEqual(ch["kind"], "reaction")
        self.assertEqual(ch["event"]["type"], "viewer_chant")
        self.assertIn("YA LAHWY", ch["event"]["textEn"])
        self.assertIn("يا لهوي", ch["event"]["textAr"])

        # Unknown chant is ignored
        bad_ch = apply_action(room, "spectator", {"type": "viewer_chant", "chantId": "xss_hack"}, voter_id="spec_1")
        self.assertEqual(bad_ch["kind"], "noop")

        # Choke picks lock when finished and reset on rematch
        room["phase"] = "finished"
        locked = apply_action(room, "spectator", {"type": "choke_pick", "target": "red"}, voter_id="spec_3")
        self.assertEqual(locked["kind"], "error")
        rem = apply_action(room, "red", {"type": "rematch"})
        self.assertEqual(rem["kind"], "broadcast")
        self.assertEqual(build_snapshot(room, "spectator", pres)["chokePoll"]["totalVotes"], 0)


if __name__ == "__main__":
    unittest.main()




