"""Unit tests for the 5-Player Mini-League (`LeagueRoom`) state machine."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from league_logic import (  # noqa: E402
    BLITZ_TURN_DURATION_MS,
    LEAGUE_SIZE,
    apply_league_action,
    apply_league_timeout,
    assign_league_seat,
    build_league_snapshot,
    create_league_state,
    get_league_slot,
)


class LeagueLogicTests(unittest.TestCase):
    def test_5_player_blitz_snake_draft_queue_force_pick_and_season2_reverse_order(self) -> None:
        now = 1_700_000_000_000
        league = create_league_state("LEAG55", host_team_name="Ahly Host", draft_format="5v5", now_ms=now)
        self.assertEqual(league["phase"], "lobby")
        self.assertEqual(league["turnDurationMs"], BLITZ_TURN_DURATION_MS)

        for i in range(LEAGUE_SIZE):
            seat = assign_league_seat(league, f"tok-mgr-{i:04d}", requested_team_name=f"Club {i + 1}", now_ms=now + i)
            self.assertEqual(seat, i)

        # Auto-starts drafting once 5th player joins
        self.assertEqual(league["phase"], "drafting")
        self.assertEqual(league["turnDeadline"], now + 4 + BLITZ_TURN_DURATION_MS)

        # Verify snake order: Round 1 is [0,1,2,3,4], Round 2 is [4,3,2,1,0]
        round1_seats = [get_league_slot(league, s)["seatIdx"] for s in range(5)]
        round2_seats = [get_league_slot(league, s)["seatIdx"] for s in range(5, 10)]
        self.assertEqual(round1_seats, [0, 1, 2, 3, 4])
        self.assertEqual(round2_seats, [4, 3, 2, 1, 0])

        # Seat 1 queues Mohamed Salah before their turn
        q_res = apply_league_action(
            league,
            1,
            {"type": "set_queue", "queue": [{"id": "salah", "name": "Mohamed Salah", "pos": "RW", "ovr": 91}]},
        )
        self.assertEqual(q_res["kind"], "broadcast")

        # Seat 0 picks manually
        p0 = apply_league_action(
            league,
            0,
            {"type": "draft_pick", "player": {"name": "Essam El-Hadary", "pos": "GK", "ovr": 88}},
            now_ms=now + 1000,
        )
        self.assertEqual(p0["kind"], "broadcast")
        self.assertEqual(league["draftStep"], 1)

        # Seat 1 times out -> auto-picks from Pre-Draft Queue (Mohamed Salah)!
        self.assertTrue(apply_league_timeout(league, now_ms=league["turnDeadline"] + 1))
        self.assertEqual(league["draftStep"], 2)
        self.assertEqual(league["teams"][1]["players"][0]["name"], "Mohamed Salah")

        # Non-host cannot force-pick
        bad_fp = apply_league_action(league, 2, {"type": "force_pick"})
        self.assertEqual(bad_fp["kind"], "error")

        # Host force-picks Seat 2 (and remaining picks to complete all 25 picks!)
        for _ in range(23):
            fp = apply_league_action(league, 0, {"type": "force_pick"}, now_ms=now + 50_000)
            self.assertEqual(fp["kind"], "broadcast")

        self.assertEqual(league["phase"], "finished")
        self.assertIsInstance(league["leagueSeed"], int)
        self.assertGreater(league["leagueSeed"], 0)
        for i in range(LEAGUE_SIZE):
            self.assertEqual(len(league["teams"][i]["players"]), 5)

        # Run It Back (Season 2) reverses standings so 5th place picks 1st!
        standings = [2, 0, 4, 1, 3]  # 1st=Seat 2, ..., 5th=Seat 3
        s2 = apply_league_action(league, 0, {"type": "run_it_back", "standingsOrder": standings}, now_ms=now + 90_000)
        self.assertEqual(s2["kind"], "broadcast")
        self.assertEqual(league["seasonNumber"], 2)
        self.assertEqual(league["phase"], "drafting")
        self.assertEqual(league["draftOrder"], [3, 1, 4, 0, 2])
        self.assertEqual(get_league_slot(league, 0)["seatIdx"], 3)  # 5th place picks 1st!

        snap = build_league_snapshot(league, 0, {0, 1, 2}, spectator_count=1)
        self.assertNotIn("tok-mgr-", str(snap))
        self.assertEqual(snap["seasonNumber"], 2)
        self.assertEqual(snap["totalPicks"], 25)

    def test_khomasy_5v5_lock_shared_pool_budget_and_bot_fill(self) -> None:
        now = 1_700_000_000_000
        league = create_league_state(
            "KHM555",
            draft_format="11v11",  # must be forced to 5v5
            draft_pool="egypt",
            budget_cap=55,
            now_ms=now,
        )
        self.assertEqual(league["format"], "5v5")
        self.assertEqual(league["draftPool"], "egypt")
        self.assertEqual(league["budgetCap"], 55)
        assign_league_seat(league, "tok-host-0001", requested_team_name="Host FC", now_ms=now)
        # Host cannot switch out of 5v5
        apply_league_action(league, 0, {"type": "set_format", "format": "11v11"}, now_ms=now + 10)
        self.assertEqual(league["format"], "5v5")
        res = apply_league_action(league, 0, {"type": "start_draft"}, now_ms=now + 100)
        self.assertEqual(res["kind"], "broadcast")
        self.assertEqual(league["phase"], "drafting")

        # Out-of-pool pick rejected
        bad_pool = apply_league_action(
            league,
            0,
            {"type": "draft_pick", "player": {"name": "Lionel Messi", "club": "Inter Miami", "nation": "Argentina", "pos": "RW", "ovr": 90}},
            now_ms=now + 150,
        )
        self.assertEqual(bad_pool["kind"], "error")

        # Valid Egyptian pick succeeds & bots auto-advance within pool and budget
        p = apply_league_action(
            league,
            0,
            {"type": "draft_pick", "player": {"name": "Mohamed Aboutrika", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "CAM", "ovr": 90}},
            now_ms=now + 200,
        )
        self.assertEqual(p["kind"], "broadcast")
        self.assertEqual(get_league_slot(league)["seatIdx"], 0)
        self.assertEqual(league["draftStep"], 9)

        # Config locked after first pick
        lock_err = apply_league_action(league, 0, {"type": "set_config", "draftPool": "all"}, now_ms=now + 210)
        self.assertEqual(lock_err["kind"], "error")

        # Snapshot exposes pool/budget fields
        snap = build_league_snapshot(league, 0, {0})
        self.assertEqual(snap["format"], "5v5")
        self.assertEqual(snap["totalPicks"], 25)
        self.assertTrue(snap["poolLocked"])
        self.assertEqual(snap["draftPool"], "egypt")
        self.assertEqual(snap["budgetCap"], 55)
        self.assertIsNotNone(snap["seats"][0]["budgetRemaining"])

    def test_custom_queue_ovr_cap_and_malformed_standings_guards(self) -> None:
        from room_logic import CUSTOM_PLAYER_MAX_OVR, CUSTOM_PLAYER_OUTFIELD_STAT

        now = 1_700_000_000_000
        league = create_league_state("  lg99ab ", now_ms=now)
        self.assertEqual(league["code"], "LG99AB")
        assign_league_seat(league, "tok-host", now_ms=now)
        assign_league_seat(league, "tok-guest", now_ms=now + 1)

        # Malformed payload returns error cleanly
        self.assertEqual(apply_league_action(league, 0, "bad-payload")["kind"], "error")  # type: ignore[arg-type]

        # Custom queued players are dropped and catalog players are preserved
        q_res = apply_league_action(
            league,
            0,
            {
                "type": "set_queue",
                "queue": [
                    {"name": "Cheat Custom", "pos": "INVALID", "ovr": 99, "pac": 99, "isCustom": True},
                    {"name": "Mohamed Salah", "pos": "RW", "ovr": 99, "pac": 91, "club": "Liverpool", "nation": "Egypt", "isCustom": False},
                ],
            },
            now_ms=now + 10,
        )
        self.assertEqual(q_res["kind"], "broadcast")
        self.assertEqual(len(league["seats"][0]["queue"]), 1)
        queued = league["seats"][0]["queue"][0]
        self.assertEqual(queued["name"], "Mohamed Salah")
        self.assertEqual(queued["ovr"], 95)
        self.assertFalse(queued["isCustom"])

        # Custom players are rejected in draft_pick even in the All Stars pool
        league["phase"] = "drafting"
        league["draftPool"] = "all"
        bad_pick = apply_league_action(
            league,
            0,
            {"type": "draft_pick", "player": {"name": "Custom Star", "pos": "GK", "ovr": 80, "isCustom": True}},
            now_ms=now + 15,
        )
        self.assertEqual(bad_pick["kind"], "error")
        self.assertIn("official catalog", bad_pick["message"].lower())
        league["phase"] = "lobby"

        # report_standings rejected before finished phase, by non-host, or with malformed data
        self.assertEqual(
            apply_league_action(league, 0, {"type": "report_standings", "standingsOrder": [0, 1, 2, 3, 4]})["kind"],
            "noop",
        )
        league["phase"] = "finished"
        self.assertEqual(
            apply_league_action(league, 1, {"type": "report_standings", "standingsOrder": [0, 1, 2, 3, 4]})["kind"],
            "noop",
        )
        bad_standings = apply_league_action(
            league,
            0,
            {"type": "report_standings", "standingsOrder": ["a", "b", "c", "d", "e"]},
            now_ms=now + 20,
        )
        self.assertEqual(bad_standings["kind"], "noop")
        bool_standings = apply_league_action(
            league,
            0,
            {"type": "report_standings", "standingsOrder": [True, False, 2, 3, 4]},
            now_ms=now + 30,
        )
        self.assertEqual(bool_standings["kind"], "noop")
        # Valid host report succeeds once, second overwrite is ignored
        self.assertEqual(
            apply_league_action(league, 0, {"type": "report_standings", "standingsOrder": [4, 3, 2, 1, 0]})["kind"],
            "broadcast",
        )
        self.assertEqual(
            apply_league_action(league, 0, {"type": "report_standings", "standingsOrder": [0, 1, 2, 3, 4]})["kind"],
            "noop",
        )
        self.assertEqual(league["standingsOrder"], [4, 3, 2, 1, 0])

    def test_5v5_team_picker_viewer_mode_and_team_setup(self) -> None:
        from league_logic import build_league_public_info

        now = 1_700_000_010_000
        league = create_league_state("VIEW55", now_ms=now)

        # Explicitly claim seat 3
        s3 = assign_league_seat(league, "tok-3", "Maadi Kings", preferred_seat=3, now_ms=now)
        self.assertEqual(s3, 3)
        info = build_league_public_info(league, {3}, spectator_count=2, viewer_token="tok-3")
        self.assertEqual(info["yourSeatIdx"], 3)
        self.assertEqual(info["spectatorCount"], 2)
        self.assertTrue(info["canPickTeam"])
        self.assertEqual(len(info["seats"]), 5)
        self.assertTrue(info["seats"][3]["claimed"])
        self.assertFalse(info["seats"][0]["claimed"])

        # Explicit viewer never takes a seat
        spec = assign_league_seat(league, "tok-spec", "Spec FC", as_spectator=True, now_ms=now + 1)
        self.assertIsNone(spec)
        self.assertIsNone(league["seats"][0])

        # Once drafting starts, newcomers automatically become viewers; existing seat reconnects!
        league["phase"] = "drafting"
        late = assign_league_seat(league, "tok-late", "Late FC", preferred_seat=0, now_ms=now + 2)
        self.assertIsNone(late)
        reconn = assign_league_seat(league, "tok-3", now_ms=now + 3)
        self.assertEqual(reconn, 3)

        # set_team_setup updates tactic & captainId cleanly
        league["teams"][3]["players"].append({"id": "p_cap", "name": "Mohamed Salah", "ovr": 91})
        res = apply_league_action(league, 3, {"type": "set_team_setup", "tactic": "high_press", "captainId": "p_cap"})
        self.assertEqual(res["kind"], "broadcast")
        self.assertEqual(league["teams"][3]["tactic"], "high_press")
        self.assertEqual(league["teams"][3]["captainId"], "p_cap")

    def test_khomasy_bans_and_wild_cards(self) -> None:
        now = 1_700_000_020_000
        league = create_league_state("TRUMP5", now_ms=now)
        for i in range(5):
            assign_league_seat(league, f"tok-{i}", f"Squad {i + 1}", now_ms=now + i)
        self.assertEqual(league["phase"], "drafting")

        # 1. Ban 1 Star (including era-variant enforcement!)
        ban_res = apply_league_action(
            league,
            0,
            {"type": "ban_player", "player": {"name": "Lionel Messi", "pos": "RW", "ovr": 93, "wiki": "Lionel_Messi"}},
            now_ms=now + 10,
        )
        self.assertEqual(ban_res["kind"], "broadcast")
        self.assertEqual(len(league["bans"]), 1)
        # Second ban by same seat is rejected
        ban_again = apply_league_action(
            league,
            0,
            {"type": "ban_player", "player": {"name": "Mohamed Salah", "pos": "RW", "ovr": 91}},
            now_ms=now + 11,
        )
        self.assertEqual(ban_again["kind"], "error")
        # Drafting banned player or era variant is rejected
        bad_pick = apply_league_action(
            league,
            0,
            {"type": "draft_pick", "player": {"name": "Lionel Messi (Barcelona '12)", "pos": "RW", "ovr": 94}},
            now_ms=now + 12,
        )
        self.assertEqual(bad_pick["kind"], "error")
        self.assertIn("banned", bad_pick["message"].lower())

        # Draft 1 player for Seat 0 and Seat 1 so Hijack / Swap / Stick have valid targets
        p0 = apply_league_action(
            league,
            0,
            {"type": "draft_pick", "player": {"id": "gk0", "name": "Alisson Becker", "pos": "GK", "ovr": 90}},
            now_ms=now + 13,
        )
        self.assertEqual(p0["kind"], "broadcast")
        p1 = apply_league_action(
            league,
            1,
            {"type": "draft_pick", "player": {"id": "gk1", "name": "Thibaut Courtois", "pos": "GK", "ovr": 91}},
            now_ms=now + 14,
        )
        self.assertEqual(p1["kind"], "broadcast")

        # 2. Draw Wild Cards privately (other managers do not see yourCardId)
        draw0 = apply_league_action(league, 0, {"type": "draw_trump_card", "slot": 0}, now_ms=now + 15)
        self.assertEqual(draw0["kind"], "broadcast")
        snap0 = build_league_snapshot(league, 0, {0, 1}, now_ms=now + 16)
        snap1 = build_league_snapshot(league, 1, {0, 1}, now_ms=now + 16)
        self.assertIsNotNone(snap0["trumpState"]["yourCardId"])
        self.assertIsNone(snap1["trumpState"]["yourCardId"])
        self.assertTrue(snap1["trumpState"]["seats"][0]["drawn"])

        # 3. Exercise all 4 Khomasy Wild Cards cleanly while preserving roster counts
        # Force deterministic card assignments to verify each card type
        league["trumps"]["drawn"][0] = "daght"
        r_daght = apply_league_action(
            league,
            0,
            {"type": "play_trump_card", "player": {"name": "Kylian Mbappe", "pos": "ST", "ovr": 92}},
            now_ms=now + 17,
        )
        self.assertEqual(r_daght["kind"], "broadcast")
        self.assertEqual(len(league["bans"]), 2)

        league["trumps"]["drawn"][1] = "hakam"
        r_hakam = apply_league_action(
            league,
            1,
            {
                "type": "play_trump_card",
                "targetSeat": 0,
                "givePlayerId": league["teams"][1]["players"][0]["id"],
                "targetPlayerId": league["teams"][0]["players"][0]["id"],
            },
            now_ms=now + 18,
        )
        self.assertEqual(r_hakam["kind"], "broadcast")
        self.assertEqual(league["teams"][1]["players"][0]["name"], "Alisson Becker")
        self.assertEqual(league["teams"][0]["players"][0]["name"], "Thibaut Courtois")

        league["trumps"]["drawn"][2] = "a3sabo"
        r_a3sabo = apply_league_action(
            league,
            2,
            {
                "type": "play_trump_card",
                "targetSeat": 0,
                "targetPlayerId": league["teams"][0]["players"][0]["id"],
            },
            now_ms=now + 19,
        )
        self.assertEqual(r_a3sabo["kind"], "broadcast")
        self.assertEqual(len(league["teams"][0]["players"]), 1)
        self.assertNotEqual(league["teams"][0]["players"][0]["name"], "Thibaut Courtois")

        # Give seat 3 a player so seat 3 can Hijack (khatf) seat 1
        league["teams"][3]["players"].append({"id": "gk3", "name": "Ederson", "pos": "GK", "assignedPos": "GK", "role": "GK", "x": 50, "y": 10, "ovr": 88})
        league["trumps"]["drawn"][3] = "khatf"
        r_khatf = apply_league_action(
            league,
            3,
            {
                "type": "play_trump_card",
                "targetSeat": 1,
                "targetPlayerId": league["teams"][1]["players"][0]["id"],
            },
            now_ms=now + 20,
        )
        self.assertEqual(r_khatf["kind"], "broadcast")
        self.assertEqual(league["teams"][3]["players"][0]["name"], "Alisson Becker")
        self.assertEqual(len(league["teams"][1]["players"]), 1)

        # 4. Run It Back resets bans, seatBanUsed, and trumps cleanly for Season 2
        league["phase"] = "finished"
        s2 = apply_league_action(league, 0, {"type": "run_it_back", "standingsOrder": [0, 1, 2, 3, 4]}, now_ms=now + 30)
        self.assertEqual(s2["kind"], "broadcast")
        self.assertEqual(league["bans"], [])
        self.assertEqual(league["seatBanUsed"], [False] * 5)
        self.assertEqual(league["trumps"]["used"], [False] * 5)

    def test_khomasy_live_viewer_choke_picks_and_burst_chants(self) -> None:
        now = 900_000
        league = create_league_state("VIEW55", host_team_name="Host FC", now_ms=now)
        for i in range(5):
            assign_league_seat(league, f"tok_{i}", f"Team {i}", now_ms=now + i)

        # Spectators (seat_idx=None) can vote for who gets Wooden Spoon and trigger burst chants
        v1 = apply_league_action(league, None, {"type": "choke_pick", "targetSeat": 4}, now_ms=now + 10, voter_id="spec_a")
        self.assertEqual(v1["kind"], "broadcast")
        v2 = apply_league_action(league, None, {"type": "choke_pick", "targetSeat": 4}, now_ms=now + 11, voter_id="spec_b")
        self.assertEqual(v2["kind"], "broadcast")
        snap = build_league_snapshot(league, None, set(range(5)), spectator_count=2, now_ms=now + 12)
        self.assertEqual(snap["chokePoll"]["counts"][4], 2)
        self.assertEqual(snap["chokePoll"]["leadingSeat"], 4)

        ch = apply_league_action(league, None, {"type": "viewer_chant", "chantId": "qadeya"}, now_ms=now + 13, voter_id="spec_a")
        self.assertEqual(ch["kind"], "reaction")
        self.assertEqual(ch["event"]["type"], "viewer_chant")
        self.assertIn("QADEYA", ch["event"]["textEn"])
        self.assertIn("القاضية", ch["event"]["textAr"])

        # Run It Back resets chokeVotes for Season 2
        league["phase"] = "finished"
        s2 = apply_league_action(league, 0, {"type": "run_it_back", "standingsOrder": [0, 1, 2, 3, 4]}, now_ms=now + 20)
        self.assertEqual(s2["kind"], "broadcast")
        snap2 = build_league_snapshot(league, None, set(range(5)), spectator_count=2, now_ms=now + 21)
        self.assertEqual(snap2["chokePoll"]["totalVotes"], 0)


if __name__ == "__main__":
    unittest.main()

