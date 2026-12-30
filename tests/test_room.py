"""Unit tests for El Tashkeela Live 1v1 Draft Room state machine."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from room_logic import (  # noqa: E402
    TOTAL_DRAFT_PICKS,
    apply_action,
    assign_seat,
    build_public_info,
    build_snapshot,
    create_room_state,
    generate_room_code,
    get_draft_slot,
    normalize_room_code,
)


class RoomLogicTests(unittest.TestCase):
    def test_room_code_generation_and_validation(self) -> None:
        code = generate_room_code()
        self.assertEqual(len(code), 6)
        self.assertEqual(normalize_room_code(code.lower()), code)
        self.assertIsNone(normalize_room_code("O01I"))  # ambiguous chars excluded
        self.assertIsNone(normalize_room_code("ab"))

    def test_seat_assignment_reconnection_and_spectators(self) -> None:
        room = create_room_state("KORA72", host_team_name="Cairo XI")
        self.assertEqual(room["phase"], "lobby")

        r1 = assign_seat(room, "token-red-1111")
        self.assertEqual(r1, "red")
        self.assertEqual(room["phase"], "lobby")

        # Reconnecting with same token keeps red seat
        self.assertEqual(assign_seat(room, "token-red-1111"), "red")

        # Second distinct player takes blue and auto-starts drafting
        r2 = assign_seat(room, "token-blue-2222", requested_team_name="Alexandria FC")
        self.assertEqual(r2, "blue")
        self.assertEqual(room["teams"][0]["name"], "Alexandria FC")
        self.assertEqual(room["phase"], "drafting")

        # Third visitor becomes spectator
        r3 = assign_seat(room, "token-spec-3333")
        self.assertEqual(r3, "spectator")

        # Snapshot must never leak seat tokens
        snap = build_snapshot(room, "blue", {"redOnline": True, "blueOnline": True, "spectatorCount": 1})
        serialized = json.dumps(snap)
        self.assertNotIn("token-red-1111", serialized)
        self.assertNotIn("token-blue-2222", serialized)
        self.assertEqual(snap["you"]["role"], "blue")
        self.assertEqual(snap["you"]["teamIdx"], 0)
        self.assertEqual(snap["spectatorCount"], 1)

    def test_turn_enforcement_clash_prevention_and_undo(self) -> None:
        room = create_room_state("KORA72")
        assign_seat(room, "tok-red-0001")
        assign_seat(room, "tok-blue-0002")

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

    def test_full_22_pick_draft_kickoff_and_rematch(self) -> None:
        room = create_room_state("NILE99")
        assign_seat(room, "tok-red-0001")
        assign_seat(room, "tok-blue-0002")

        for step in range(TOTAL_DRAFT_PICKS):
            slot = get_draft_slot(step, room["firstPickRole"])
            assert slot is not None
            res = apply_action(
                room,
                slot["seat"],
                {"type": "draft_pick", "player": {"name": f"Player {step + 1}", "pos": slot["pos"], "ovr": 85}},
            )
            self.assertEqual(res["kind"], "broadcast")

        self.assertEqual(room["phase"], "ready")
        self.assertEqual(len(room["teams"][0]["players"]), 11)
        self.assertEqual(len(room["teams"][1]["players"]), 11)

        # Kickoff generates deterministic positive seed
        kick = apply_action(room, "red", {"type": "kickoff"})
        self.assertEqual(kick["kind"], "broadcast")
        self.assertEqual(room["phase"], "finished")
        self.assertIsInstance(room["seed"], int)
        self.assertGreater(room["seed"], 0)

        # Rematch flips firstPickRole and resets rosters
        rematch = apply_action(room, "blue", {"type": "rematch"})
        self.assertEqual(rematch["kind"], "broadcast")
        self.assertEqual(room["firstPickRole"], "blue")
        self.assertEqual(room["matchNumber"], 2)
        self.assertEqual(room["phase"], "drafting")
        self.assertIsNone(room["seed"])
        self.assertEqual(len(room["teams"][0]["players"]), 0)
        self.assertEqual(len(room["teams"][1]["players"]), 0)

    def test_early_ready_kickoff_and_reactions(self) -> None:
        room = create_room_state("EGYPT7")
        assign_seat(room, "tok-red-0001")
        assign_seat(room, "tok-blue-0002")

        apply_action(room, "red", {"type": "draft_pick", "player": {"name": "Mohamed Salah", "pos": "RW", "ovr": 91}})
        apply_action(room, "blue", {"type": "draft_pick", "player": {"name": "Mohamed Aboutrika", "pos": "CAM", "ovr": 89}})

        # Only Red ready -> still drafting
        apply_action(room, "red", {"type": "set_ready", "ready": True})
        self.assertEqual(room["phase"], "drafting")

        # Blue ready -> starts immediately with shared seed
        apply_action(room, "blue", {"type": "set_ready", "ready": True})
        self.assertEqual(room["phase"], "finished")
        self.assertGreater(room["seed"], 0)

        # Valid reaction vs invalid emoji
        react = apply_action(room, "red", {"type": "reaction", "emoji": "🇪🇬"})
        self.assertEqual(react["kind"], "reaction")
        self.assertEqual(react["event"]["emoji"], "🇪🇬")

        bad_react = apply_action(room, "red", {"type": "reaction", "emoji": "bad"})
        self.assertEqual(bad_react["kind"], "noop")

        info = build_public_info(room, {"redOnline": True, "blueOnline": False, "spectatorCount": 0})
        self.assertTrue(info["exists"])
        self.assertEqual(info["code"], "EGYPT7")


if __name__ == "__main__":
    unittest.main()
