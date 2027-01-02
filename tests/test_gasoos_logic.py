"""Unit tests for El Gasoos (الجاسوس) pure-Python state machine and secret isolation."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from gasoos_logic import (  # noqa: E402
    CLUE_DURATION_MS,
    GASOOS_CELEBRITIES,
    REVEAL_DURATION_MS,
    ROUND_TWISTS,
    SPY_GUESS_DURATION_MS,
    VOICE_CLUE_DURATION_MS,
    VOTE_DURATION_MS,
    _pick_secret_celebrity,
    apply_gasoos_action,
    apply_gasoos_timeout,
    assign_gasoos_seat,
    build_gasoos_public_info,
    build_gasoos_snapshot,
    create_gasoos_state,
    find_gasoos_seat_by_token,
)


def _setup_room(
    player_count: int = 4,
    *,
    settings: dict | None = None,
    now_ms: int = 1_700_000_000_000,
) -> tuple[dict, list[str]]:
    state = create_gasoos_state("SPYX42", host_name="Omar", settings=settings, now_ms=now_ms)
    tokens: list[str] = []
    names = ["Omar", "Youssef", "Salma", "Nour", "Karim", "Hana", "Ziad", "Mona"]
    for i in range(player_count):
        tok = f"tok-player-{i:04d}"
        seat = assign_gasoos_seat(state, tok, requested_name=names[i], now_ms=now_ms + i)
        assert seat == i
        tokens.append(tok)
    return state, tokens


def _assert_no_secrets_leaked(
    tc: unittest.TestCase,
    state: dict,
    tokens: list[str],
    *,
    phase_label: str,
) -> None:
    secret = state["secretCelebrity"]
    spy_set = set(state["spySeatIndices"])
    online = set(range(len(state["seats"])))

    for i in range(len(state["seats"])):
        snap = build_gasoos_snapshot(state, i, online, spectators=1)
        raw = json.dumps(snap, ensure_ascii=False)
        for tok in tokens:
            tc.assertNotIn(tok, raw, msg=f"{phase_label}: token leaked to seat {i}")
        for seat_out in snap["seats"]:
            tc.assertNotIn("isSpy", seat_out, msg=f"{phase_label}: isSpy exposed")
            tc.assertNotIn("wasSpy", seat_out, msg=f"{phase_label}: wasSpy exposed early")
        if i in spy_set:
            tc.assertEqual(snap["roleView"]["role"], "spy")
            tc.assertIsNone(snap["roleView"]["secret"])
            # In spy_guess, candidates intentionally list 8 names including secret without flag
            if state["phase"] != "spy_guess":
                tc.assertNotIn(secret["id"], raw, msg=f"{phase_label}: secret id leaked to spy")
                tc.assertNotIn(secret["name"], raw, msg=f"{phase_label}: secret name leaked to spy")
                tc.assertNotIn(secret["nameAr"], raw, msg=f"{phase_label}: secret nameAr leaked to spy")
        else:
            tc.assertEqual(snap["roleView"]["role"], "insider")
            tc.assertEqual(snap["roleView"]["secret"]["id"], secret["id"])
            tc.assertNotIn("fellowSpies", snap["roleView"])

    spec_snap = build_gasoos_snapshot(state, None, online, spectators=1)
    spec_raw = json.dumps(spec_snap, ensure_ascii=False)
    tc.assertEqual(spec_snap["roleView"]["role"], "spectator")
    tc.assertIsNone(spec_snap["roleView"]["secret"])
    tc.assertNotIn("fellowSpies", spec_snap["roleView"])
    if state["phase"] != "spy_guess":
        tc.assertNotIn(secret["id"], spec_raw, msg=f"{phase_label}: secret leaked to spectator")
        tc.assertNotIn(secret["name"], spec_raw, msg=f"{phase_label}: secret leaked to spectator")


class GasoosLogicTests(unittest.TestCase):
    def test_full_text_mode_flow_and_secret_isolation(self) -> None:
        now = 1_700_000_000_000
        state, tokens = _setup_room(4, settings={"totalRounds": 1, "clueMode": "text", "hintMode": "vibe"}, now_ms=now)

        # Public info in lobby
        info = build_gasoos_public_info(state, {0, 1})
        self.assertTrue(info["exists"])
        self.assertEqual(info["playerCount"], 4)
        self.assertEqual(info["onlineCount"], 2)

        # Non-host cannot start or change settings
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "start_game"})["kind"], "error")
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "update_settings", "totalRounds": 5})["kind"], "error")

        # Start game
        res = apply_gasoos_action(state, 0, {"type": "start_game"}, now_ms=now + 10)
        self.assertEqual(res["kind"], "broadcast")
        self.assertEqual(state["phase"], "reveal")
        self.assertEqual(len(state["spySeatIndices"]), 1)
        _assert_no_secrets_leaked(self, state, tokens, phase_label="reveal")

        spy_idx = state["spySeatIndices"][0]
        spy_snap = build_gasoos_snapshot(state, spy_idx, set(range(4)))
        self.assertEqual(spy_snap["roleView"]["hintEn"], state["secretCelebrity"]["vibeTagEn"])
        self.assertEqual(spy_snap["roleView"]["hintAr"], state["secretCelebrity"]["vibeTagAr"])
        if state["secretCelebrity"]["vibeTagEn"] != state["secretCelebrity"]["hintEn"]:
            self.assertNotEqual(spy_snap["roleView"]["hintEn"], state["secretCelebrity"]["hintEn"])
        self.assertNotIn("activePrompt", spy_snap)
        self.assertNotIn("askerSeatIdx", spy_snap)
        self.assertNotIn("targetSeatIdx", spy_snap)
        self.assertEqual(spy_snap["spyGuessCandidates"], [])

        # All ready -> clues
        for i in range(4):
            self.assertEqual(apply_gasoos_action(state, i, {"type": "ready_reveal"}, now_ms=now + 20 + i)["kind"], "broadcast")
        self.assertEqual(state["phase"], "clues")
        self.assertEqual(state["phaseDeadline"], now + 23 + CLUE_DURATION_MS)
        _assert_no_secrets_leaked(self, state, tokens, phase_label="clues")

        # Wrong turn player rejected
        active = state["clueOrder"][0]
        other = (active + 1) % 4
        self.assertEqual(apply_gasoos_action(state, other, {"type": "submit_clue", "text": "Nope"})["kind"], "error")

        # Complete both smart cycles (4 players -> 2 cycles = 8 clues) -> auto-voting
        self.assertEqual(state["totalCycles"], 2)
        for cycle in (1, 2):
            for step in range(4):
                turn_seat = state["clueOrder"][step]
                out = apply_gasoos_action(
                    state,
                    turn_seat,
                    {"type": "submit_clue", "text": f"Clue {cycle}-{step}"},
                    now_ms=now + 100 + (cycle - 1) * 10 + step,
                )
                self.assertEqual(out["kind"], "broadcast")
        self.assertEqual(state["phase"], "voting")
        self.assertEqual(len(state["clues"]), 8)
        _assert_no_secrets_leaked(self, state, tokens, phase_label="voting")

        # Self-vote blocked
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "cast_vote", "targetSeatIdx": 0})["kind"], "error")

        # Cast partial votes and verify commit-reveal secrecy
        insiders = [i for i in range(4) if i != spy_idx]
        apply_gasoos_action(state, insiders[0], {"type": "cast_vote", "targetSeatIdx": spy_idx}, now_ms=now + 200)
        mid_snap = build_gasoos_snapshot(state, insiders[1], set(range(4)))
        self.assertIsNone(mid_snap["voteTally"])
        self.assertEqual(mid_snap["voteProgress"]["submittedCount"], 1)
        self.assertEqual(mid_snap["voteProgress"]["totalCount"], 4)
        self.assertIsNone(mid_snap["voteProgress"]["myVoteTarget"])
        voter_snap = build_gasoos_snapshot(state, insiders[0], set(range(4)))
        self.assertEqual(voter_snap["voteProgress"]["myVoteTarget"], spy_idx)

        # Remaining votes nail the spy -> spy_guess
        apply_gasoos_action(state, insiders[1], {"type": "cast_vote", "targetSeatIdx": spy_idx}, now_ms=now + 201)
        apply_gasoos_action(state, insiders[2], {"type": "cast_vote", "targetSeatIdx": spy_idx}, now_ms=now + 202)
        apply_gasoos_action(state, spy_idx, {"type": "cast_vote", "targetSeatIdx": insiders[0]}, now_ms=now + 203)
        self.assertEqual(state["phase"], "spy_guess")
        self.assertEqual(state["exposedSpySeatIdx"], spy_idx)
        _assert_no_secrets_leaked(self, state, tokens, phase_label="spy_guess")

        # Spy gets 8 candidates with NO isAnswer flag
        sg_snap = build_gasoos_snapshot(state, spy_idx, set(range(4)))
        cands = sg_snap["spyGuessCandidates"]
        self.assertEqual(len(cands), 8)
        self.assertTrue(any(c["id"] == state["secretCelebrity"]["id"] for c in cands))
        for c in cands:
            self.assertNotIn("isAnswer", c)

        # Insider cannot submit spy_guess
        self.assertEqual(
            apply_gasoos_action(state, insiders[0], {"type": "spy_guess", "celebrityId": state["secretCelebrity"]["id"]})["kind"],
            "error",
        )

        # Spy picks correct celebrity by ID -> spy_stole_win (+4)
        res_guess = apply_gasoos_action(
            state,
            spy_idx,
            {"type": "spy_guess", "celebrityId": state["secretCelebrity"]["id"]},
            now_ms=now + 300,
        )
        self.assertEqual(res_guess["kind"], "broadcast")
        self.assertEqual(state["phase"], "round_over")
        last_res = state["lastRoundResult"]
        self.assertEqual(last_res["outcome"], "spy_stole_win")
        self.assertEqual(last_res["spyGuessEn"], state["secretCelebrity"]["name"])
        self.assertEqual(last_res["spyGuessAr"], state["secretCelebrity"]["nameAr"])
        self.assertIn("قلب الترابيزة", last_res["verdictAr"])
        self.assertNotIn("لفّقها", last_res["verdictAr"])
        self.assertNotIn("إنه", last_res["verdictAr"])
        self.assertIn("STILL stole it!", last_res["verdictEn"])
        self.assertEqual(state["seats"][spy_idx]["score"], 4)
        self.assertIsNotNone(build_gasoos_snapshot(state, spy_idx)["voteTally"])

        # Next round after final round -> match_over with awards + icons + per-seat roast titles
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "next_round"})["kind"], "broadcast")
        self.assertEqual(state["phase"], "match_over")
        match_snap = build_gasoos_snapshot(state, 0)
        fox = next((a for a in match_snap["awards"] if a["id"] == "ahwa_fox"), None)
        self.assertIsNotNone(fox)
        assert fox is not None
        self.assertEqual(fox["seatIdx"], spy_idx)
        self.assertEqual(fox["icon"], "🕶️")
        self.assertEqual(fox["titleEn"], "Smooth Criminal")
        self.assertEqual(fox["titleAr"], "أصيع جاسوس")
        korombo = next((a for a in match_snap["awards"] if a["id"] == "inspector_korombo"), None)
        self.assertIsNotNone(korombo)
        assert korombo is not None
        self.assertEqual(korombo["icon"], "🔎")
        for s_out in match_snap["seats"]:
            if s_out["seatIdx"] == spy_idx:
                self.assertEqual(s_out["titleEn"], "Smooth Criminal")
                self.assertEqual(s_out["titleAr"], "أصيع جاسوس")
            elif s_out["seatIdx"] == korombo["seatIdx"]:
                self.assertEqual(s_out["titleEn"], "Inspector Korombo")
                self.assertEqual(s_out["titleAr"], "المفتش كرومبو")
            else:
                self.assertEqual(s_out["titleEn"], "Quiet Observer")
                self.assertEqual(s_out["titleAr"], "بيراقب في صمت")

        # Play again -> back to lobby keeping players and resetting scores
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "play_again"})["kind"], "broadcast")
        self.assertEqual(state["phase"], "lobby")
        self.assertEqual(len(state["seats"]), 4)
        self.assertTrue(all(s["score"] == 0 for s in state["seats"]))

    def test_franco_text_spy_guess_and_shilla_win(self) -> None:
        state, _ = _setup_room(3, settings={"totalRounds": 3, "hintMode": "pack"})
        apply_gasoos_action(state, 0, {"type": "start_game"})
        # Force deterministic secret celebrity for Franco test
        state["secretCelebrity"] = {
            "id": "adel_imam",
            "name": "Adel Imam",
            "nameAr": "عادل إمام",
            "pack": "cinema",
            "era": "Legend",
            "vibeTagEn": "El-Za3eem",
            "vibeTagAr": "الزعيم",
            "hintEn": "Stage and film legend.",
            "hintAr": "أيقونة المسرح والسينما.",
            "aliases": ["El Zaeem", "الزعيم"],
        }
        spy_idx = state["spySeatIndices"][0]
        # Pack hint mode hides vibe hints from spy
        spy_snap = build_gasoos_snapshot(state, spy_idx)
        self.assertIsNone(spy_snap["roleView"]["hintEn"])
        self.assertIsNone(spy_snap["roleView"]["hintAr"])

        for i in range(3):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})

        insiders = [i for i in range(3) if i != spy_idx]
        apply_gasoos_action(state, insiders[0], {"type": "cast_vote", "targetSeatIdx": spy_idx})
        apply_gasoos_action(state, insiders[1], {"type": "cast_vote", "targetSeatIdx": spy_idx})
        apply_gasoos_action(state, spy_idx, {"type": "cast_vote", "targetSeatIdx": insiders[0]})
        self.assertEqual(state["phase"], "spy_guess")

        # Spy steals using Franco text "3adel emam" (not even in aliases!)
        apply_gasoos_action(state, spy_idx, {"type": "spy_guess", "guessText": "3adel emam"})
        self.assertEqual(state["lastRoundResult"]["outcome"], "spy_stole_win")
        self.assertEqual(state["seats"][spy_idx]["score"], 4)

        # Round 2: spy guesses wrong -> shilla_caught_spy (+2 insider, +1 bonus for nailing spy)
        apply_gasoos_action(state, 0, {"type": "next_round"})
        self.assertEqual(state["roundNumber"], 2)
        spy2 = state["spySeatIndices"][0]
        insiders2 = [i for i in range(3) if i != spy2]
        prev_scores = [s["score"] for s in state["seats"]]
        for i in range(3):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})
        # insiders2[0] nails spy2, insiders2[1] votes wrong -> 3-way tie escapes!
        apply_gasoos_action(state, insiders2[0], {"type": "cast_vote", "targetSeatIdx": spy2})
        apply_gasoos_action(state, insiders2[1], {"type": "cast_vote", "targetSeatIdx": insiders2[0]})
        apply_gasoos_action(state, spy2, {"type": "cast_vote", "targetSeatIdx": insiders2[1]})
        self.assertEqual(state["phase"], "round_over")
        self.assertTrue(state["lastRoundResult"]["isTie"])
        self.assertEqual(state["seats"][insiders2[0]]["score"], prev_scores[insiders2[0]] + 1)
        self.assertEqual(state["seats"][insiders2[1]]["score"], prev_scores[insiders2[1]])
        self.assertEqual(state["seats"][spy2]["score"], prev_scores[spy2] + 3)

        # Round 3: both insiders catch spy3, spy3 guesses wrong -> shilla_caught_spy (+3 each)
        apply_gasoos_action(state, 0, {"type": "next_round"})
        self.assertEqual(state["roundNumber"], 3)
        spy3 = state["spySeatIndices"][0]
        insiders3 = [i for i in range(3) if i != spy3]
        prev_scores3 = [s["score"] for s in state["seats"]]
        for i in range(3):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})
        apply_gasoos_action(state, insiders3[0], {"type": "cast_vote", "targetSeatIdx": spy3})
        apply_gasoos_action(state, insiders3[1], {"type": "cast_vote", "targetSeatIdx": spy3})
        apply_gasoos_action(state, spy3, {"type": "cast_vote", "targetSeatIdx": insiders3[0]})
        self.assertEqual(state["phase"], "spy_guess")
        apply_gasoos_action(state, spy3, {"type": "spy_guess", "guessText": "Definitely Nobody"})
        self.assertEqual(state["lastRoundResult"]["outcome"], "shilla_caught_spy")
        self.assertEqual(state["seats"][insiders3[0]]["score"], prev_scores3[insiders3[0]] + 3)
        self.assertEqual(state["seats"][insiders3[1]]["score"], prev_scores3[insiders3[1]] + 3)
        self.assertEqual(state["seats"][spy3]["score"], prev_scores3[spy3])

    def test_tie_and_wrong_accusation_spies_escape(self) -> None:
        # Tie in 4-player game: 2 votes on spy, 2 votes on innocent
        state, _ = _setup_room(4)
        apply_gasoos_action(state, 0, {"type": "start_game"})
        for i in range(4):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})

        spy_idx = state["spySeatIndices"][0]
        insiders = [i for i in range(4) if i != spy_idx]
        apply_gasoos_action(state, insiders[0], {"type": "cast_vote", "targetSeatIdx": spy_idx})
        apply_gasoos_action(state, insiders[1], {"type": "cast_vote", "targetSeatIdx": insiders[2]})
        apply_gasoos_action(state, insiders[2], {"type": "cast_vote", "targetSeatIdx": spy_idx})
        apply_gasoos_action(state, spy_idx, {"type": "cast_vote", "targetSeatIdx": insiders[2]})
        self.assertEqual(state["phase"], "round_over")
        self.assertEqual(state["lastRoundResult"]["outcome"], "spies_escaped")
        self.assertTrue(state["lastRoundResult"]["isTie"])
        self.assertEqual(state["seats"][spy_idx]["score"], 3)
        self.assertEqual(state["seats"][insiders[0]]["score"], 1)  # caught_vote_bonus
        self.assertEqual(state["seats"][insiders[1]]["score"], 0)
        self.assertEqual(state["seats"][insiders[2]]["score"], 1)

        # Wrong accusation in round 2
        apply_gasoos_action(state, 0, {"type": "next_round"})
        spy2 = state["spySeatIndices"][0]
        ins2 = [i for i in range(4) if i != spy2]
        prev = [s["score"] for s in state["seats"]]
        for i in range(4):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})
        apply_gasoos_action(state, ins2[0], {"type": "cast_vote", "targetSeatIdx": ins2[1]})
        apply_gasoos_action(state, ins2[1], {"type": "cast_vote", "targetSeatIdx": spy2})
        apply_gasoos_action(state, ins2[2], {"type": "cast_vote", "targetSeatIdx": ins2[1]})
        apply_gasoos_action(state, spy2, {"type": "cast_vote", "targetSeatIdx": ins2[1]})
        self.assertEqual(state["lastRoundResult"]["outcome"], "spies_escaped")
        self.assertFalse(state["lastRoundResult"]["isTie"])
        self.assertEqual(state["seats"][spy2]["score"], prev[spy2] + 3)
        self.assertEqual(state["seats"][ins2[1]]["score"], prev[ins2[1]] + 1)

    def test_two_spy_mode_and_fellow_spies_visibility(self) -> None:
        # <5 players clamps spyCount to 1
        s4, _ = _setup_room(4, settings={"spyCount": 2})
        apply_gasoos_action(s4, 0, {"type": "start_game"})
        self.assertEqual(len(s4["spySeatIndices"]), 1)

        # >=5 players spawns 2 spies who see each other, insiders don't
        s5, tokens = _setup_room(5, settings={"spyCount": 2})
        apply_gasoos_action(s5, 0, {"type": "start_game"})
        self.assertEqual(len(s5["spySeatIndices"]), 2)
        spy_a, spy_b = s5["spySeatIndices"]
        snap_a = build_gasoos_snapshot(s5, spy_a)
        snap_b = build_gasoos_snapshot(s5, spy_b)
        self.assertEqual([f["seatIdx"] for f in snap_a["roleView"]["fellowSpies"]], [spy_b])
        self.assertEqual([f["seatIdx"] for f in snap_b["roleView"]["fellowSpies"]], [spy_a])
        _assert_no_secrets_leaked(self, s5, tokens, phase_label="two_spy_reveal")

        # Exposed spy_a steals win -> spy_a +4, fellow spy_b +2
        for i in range(5):
            apply_gasoos_action(s5, i, {"type": "ready_reveal"})
        apply_gasoos_action(s5, 0, {"type": "start_vote"})
        for i in range(5):
            target = spy_a if i != spy_a else spy_b
            apply_gasoos_action(s5, i, {"type": "cast_vote", "targetSeatIdx": target})
        self.assertEqual(s5["phase"], "spy_guess")
        self.assertEqual(s5["exposedSpySeatIdx"], spy_a)
        apply_gasoos_action(s5, spy_a, {"type": "spy_guess", "celebrityId": s5["secretCelebrity"]["id"]})
        self.assertEqual(s5["seats"][spy_a]["score"], 4)
        self.assertEqual(s5["seats"][spy_b]["score"], 2)

    def test_voice_mode_no_questions_and_kick_token_stability(self) -> None:
        now = 1_700_000_000_000
        state, tokens = _setup_room(4, settings={"clueMode": "voice"}, now_ms=now)

        # Cannot kick host or invalid seat
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "kick_seat", "seatIdx": 0})["kind"], "error")
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "kick_seat", "seatIdx": 2})["kind"], "error")

        # Kick seat 1 -> seat 2 (Salma) shifts to seatIdx 1, resolved cleanly by token!
        res = apply_gasoos_action(state, 0, {"type": "kick_seat", "seatIdx": 1})
        self.assertEqual(res["kind"], "broadcast")
        self.assertEqual(res["kickedTokens"], [tokens[1]])
        self.assertIsNone(find_gasoos_seat_by_token(state, tokens[1]))
        self.assertEqual(find_gasoos_seat_by_token(state, tokens[2]), 1)
        self.assertEqual(find_gasoos_seat_by_token(state, tokens[3]), 2)
        self.assertEqual([s["seatIdx"] for s in state["seats"]], [0, 1, 2])

        # Rename & upgraded reaction labels
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "rename", "name": "Salma Pro"})["kind"], "broadcast")
        self.assertEqual(state["seats"][1]["name"], "Salma Pro")
        react = apply_gasoos_action(state, 1, {"type": "reaction", "emoji": "👀"})
        self.assertEqual(react["kind"], "reaction")
        self.assertEqual(react["reaction"]["labelEn"], "Sus!")
        self.assertEqual(react["reaction"]["labelAr"], "فيها إنّ!")
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "reaction", "emoji": "🧢"})["reaction"]["labelAr"], "هبد!")
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "reaction", "emoji": "🕵️"})["reaction"]["labelAr"], "كرومبو!")
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "reaction", "emoji": "🔥"})["reaction"]["labelAr"], "ولّعت!")
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "reaction", "emoji": "invalid"})["kind"], "noop")

        # Start voice mode: clean timer, NO interrogation questions, next_prompt removed
        apply_gasoos_action(state, 0, {"type": "start_game"}, now_ms=now)
        for i in range(3):
            apply_gasoos_action(state, i, {"type": "ready_reveal"}, now_ms=now + 10)
        self.assertEqual(state["phase"], "clues")
        self.assertEqual(state["phaseDeadline"], now + 10 + VOICE_CLUE_DURATION_MS)
        self.assertNotIn("activePrompt", state)
        self.assertNotIn("usedPromptIds", state)
        self.assertNotIn("askerSeatIdx", state)
        self.assertNotIn("targetSeatIdx", state)
        voice_snap = build_gasoos_snapshot(state, 0)
        self.assertNotIn("activePrompt", voice_snap)
        self.assertNotIn("askerSeatIdx", voice_snap)
        self.assertNotIn("targetSeatIdx", voice_snap)
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "submit_clue", "text": "hi"})["kind"], "error")
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "next_prompt"}, now_ms=now + 20)["kind"], "error")
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "start_vote"}, now_ms=now + 30)["kind"], "broadcast")
        self.assertEqual(state["phase"], "voting")

    def test_photo_secret_isolation_and_optional_pass_through(self) -> None:
        state, tokens = _setup_room(4, settings={"totalRounds": 1, "clueMode": "text"})
        apply_gasoos_action(state, 0, {"type": "start_game"})
        photo_url = "https://cdn.example.com/secret-celeb.jpg"
        state["secretCelebrity"] = {
            **state["secretCelebrity"],
            "photo": photo_url,
        }
        spy_idx = state["spySeatIndices"][0]
        insider_idx = next(i for i in range(4) if i != spy_idx)

        # Reveal: insider sees photo, spy & spectator NEVER see photo
        insider_snap = build_gasoos_snapshot(state, insider_idx)
        spy_snap = build_gasoos_snapshot(state, spy_idx)
        spec_snap = build_gasoos_snapshot(state, None)
        self.assertEqual(insider_snap["roleView"]["secret"]["photo"], photo_url)
        self.assertIsNone(spy_snap["roleView"]["secret"])
        self.assertNotIn(photo_url, json.dumps(spy_snap))
        self.assertNotIn(photo_url, json.dumps(spec_snap))
        _assert_no_secrets_leaked(self, state, tokens, phase_label="photo_reveal")

        for i in range(4):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})
        for i in range(4):
            target = spy_idx if i != spy_idx else insider_idx
            apply_gasoos_action(state, i, {"type": "cast_vote", "targetSeatIdx": target})
        self.assertEqual(state["phase"], "spy_guess")

        # spy_guess: candidates carry photo when present (and omit when absent); roleView.secret still None
        sg_spy_snap = build_gasoos_snapshot(state, spy_idx)
        self.assertIsNone(sg_spy_snap["roleView"]["secret"])
        secret_cand = next(c for c in sg_spy_snap["spyGuessCandidates"] if c["id"] == state["secretCelebrity"]["id"])
        self.assertEqual(secret_cand["photo"], photo_url)
        no_photo_ids = {c["id"] for c in state["spyGuessCandidates"] if not c.get("photo")}
        if no_photo_ids:
            other_cand = next(c for c in sg_spy_snap["spyGuessCandidates"] if c["id"] in no_photo_ids)
            self.assertNotIn("photo", other_cand)
        else:
            # All randomly chosen decoys have fetched portraits; confirm non-empty photo strings and omission works
            for cand in sg_spy_snap["spyGuessCandidates"]:
                self.assertTrue(str(cand.get("photo") or "").strip())
            sample_raw = {k: v for k, v in state["spyGuessCandidates"][0].items() if k != "photo"}
            state["spyGuessCandidates"][0] = sample_raw
            sg_refreshed = build_gasoos_snapshot(state, spy_idx)
            self.assertNotIn("photo", sg_refreshed["spyGuessCandidates"][0])

        # round_over: secret exposes photo
        apply_gasoos_action(state, spy_idx, {"type": "spy_guess", "celebrityId": state["secretCelebrity"]["id"]})
        ro_snap = build_gasoos_snapshot(state, spy_idx)
        self.assertEqual(ro_snap["lastRoundResult"]["secret"]["photo"], photo_url)

    def test_fair_clue_order_skip_and_80_char_clue(self) -> None:
        # In pack mode, clueOrder[0] must never be a spy (3 players / 1 spy & 5 players / 2 spies)
        for p_count, s_count in ((3, 1), (5, 2)):
            for _ in range(30):
                st, _ = _setup_room(p_count, settings={"hintMode": "pack", "spyCount": s_count})
                apply_gasoos_action(st, 0, {"type": "start_game"})
                self.assertNotIn(st["clueOrder"][0], st["spySeatIndices"])

        state, _ = _setup_room(3, settings={"clueMode": "text", "hintMode": "pack"})
        apply_gasoos_action(state, 0, {"type": "start_game"})
        for i in range(3):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})

        # 80-char limit (85 truncated to 80)
        long_clue = "a" * 85
        first = state["clueOrder"][0]
        self.assertEqual(apply_gasoos_action(state, first, {"type": "submit_clue", "text": long_clue})["kind"], "broadcast")
        self.assertEqual(len(state["clues"][0]["text"]), 80)
        self.assertFalse(state["clues"][0]["skipped"])

        # Explicit skip allowed on text clue turn
        second = state["clueOrder"][1]
        self.assertEqual(apply_gasoos_action(state, second, {"type": "submit_clue", "skip": True, "text": "ignored"})["kind"], "broadcast")
        self.assertEqual(state["clues"][1], {"seatIdx": second, "cycle": 1, "text": "", "skipped": True})
        self.assertEqual(state["clueTurnIdx"], 2)

        # Empty text without skip still rejected
        third = state["clueOrder"][2]
        self.assertEqual(apply_gasoos_action(state, third, {"type": "submit_clue", "text": "   "})["kind"], "error")

    def test_spy_guess_en_ar_and_singular_plural_arabic_verdicts(self) -> None:
        # Arabic guessText matches candidate and attaches spyGuessEn + spyGuessAr
        state, _ = _setup_room(3, settings={"totalRounds": 1})
        apply_gasoos_action(state, 0, {"type": "start_game"})
        spy = state["spySeatIndices"][0]
        ins = [i for i in range(3) if i != spy]
        for i in range(3):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})
        apply_gasoos_action(state, ins[0], {"type": "cast_vote", "targetSeatIdx": spy})
        apply_gasoos_action(state, ins[1], {"type": "cast_vote", "targetSeatIdx": spy})
        apply_gasoos_action(state, spy, {"type": "cast_vote", "targetSeatIdx": ins[0]})
        decoy = next(c for c in state["spyGuessCandidates"] if c["id"] != state["secretCelebrity"]["id"])
        apply_gasoos_action(state, spy, {"type": "spy_guess", "guessText": decoy["nameAr"]})
        self.assertEqual(state["lastRoundResult"]["spyGuessEn"], decoy["name"])
        self.assertEqual(state["lastRoundResult"]["spyGuessAr"], decoy["nameAr"])

        # 1 spy escaped: nobody voted
        s1_none, _ = _setup_room(3, settings={"totalRounds": 1})
        apply_gasoos_action(s1_none, 0, {"type": "start_game"})
        for i in range(3):
            apply_gasoos_action(s1_none, i, {"type": "ready_reveal"})
        apply_gasoos_action(s1_none, 0, {"type": "start_vote"})
        apply_gasoos_timeout(s1_none, now_ms=s1_none["phaseDeadline"] + 1)
        self.assertIn("خلع بالسلامة ومحدش صوّت", s1_none["lastRoundResult"]["verdictAr"])

        # 1 spy escaped: tie
        s1_tie, _ = _setup_room(3, settings={"totalRounds": 1})
        apply_gasoos_action(s1_tie, 0, {"type": "start_game"})
        spy1 = s1_tie["spySeatIndices"][0]
        ins1 = [i for i in range(3) if i != spy1]
        for i in range(3):
            apply_gasoos_action(s1_tie, i, {"type": "ready_reveal"})
        apply_gasoos_action(s1_tie, 0, {"type": "start_vote"})
        apply_gasoos_action(s1_tie, ins1[0], {"type": "cast_vote", "targetSeatIdx": spy1})
        apply_gasoos_action(s1_tie, ins1[1], {"type": "cast_vote", "targetSeatIdx": ins1[0]})
        apply_gasoos_action(s1_tie, spy1, {"type": "cast_vote", "targetSeatIdx": ins1[1]})
        self.assertIn("الشلة اتفرقت وتاهت!", s1_tie["lastRoundResult"]["verdictAr"])
        self.assertIn("خلع منكم بالسلامة", s1_tie["lastRoundResult"]["verdictAr"])
        self.assertIn("slipped right out", s1_tie["lastRoundResult"]["verdictEn"])

        # 1 spy escaped: wrong accusation
        s1_wrong, _ = _setup_room(4, settings={"totalRounds": 1})
        apply_gasoos_action(s1_wrong, 0, {"type": "start_game"})
        spy_w = s1_wrong["spySeatIndices"][0]
        ins_w = [i for i in range(4) if i != spy_w]
        for i in range(4):
            apply_gasoos_action(s1_wrong, i, {"type": "ready_reveal"})
        apply_gasoos_action(s1_wrong, 0, {"type": "start_vote"})
        apply_gasoos_action(s1_wrong, ins_w[0], {"type": "cast_vote", "targetSeatIdx": ins_w[1]})
        apply_gasoos_action(s1_wrong, ins_w[1], {"type": "cast_vote", "targetSeatIdx": spy_w})
        apply_gasoos_action(s1_wrong, ins_w[2], {"type": "cast_vote", "targetSeatIdx": ins_w[1]})
        apply_gasoos_action(s1_wrong, spy_w, {"type": "cast_vote", "targetSeatIdx": ins_w[1]})
        self.assertIn("قاعد بيضحك عليكم", s1_wrong["lastRoundResult"]["verdictAr"])
        self.assertIn("laughed all the way out", s1_wrong["lastRoundResult"]["verdictEn"])

        # 2 spies escaped: plural Arabic grammar
        s2_none, _ = _setup_room(5, settings={"totalRounds": 1, "spyCount": 2})
        apply_gasoos_action(s2_none, 0, {"type": "start_game"})
        for i in range(5):
            apply_gasoos_action(s2_none, i, {"type": "ready_reveal"})
        apply_gasoos_action(s2_none, 0, {"type": "start_vote"})
        apply_gasoos_timeout(s2_none, now_ms=s2_none["phaseDeadline"] + 1)
        self.assertIn("خلعوا بالسلامة ومحدش صوّت", s2_none["lastRoundResult"]["verdictAr"])

        s2_wrong, _ = _setup_room(5, settings={"totalRounds": 1, "spyCount": 2})
        apply_gasoos_action(s2_wrong, 0, {"type": "start_game"})
        spies2 = set(s2_wrong["spySeatIndices"])
        ins2 = [i for i in range(5) if i not in spies2]
        for i in range(5):
            apply_gasoos_action(s2_wrong, i, {"type": "ready_reveal"})
        apply_gasoos_action(s2_wrong, 0, {"type": "start_vote"})
        for i in range(5):
            target = ins2[0] if i != ins2[0] else ins2[1]
            apply_gasoos_action(s2_wrong, i, {"type": "cast_vote", "targetSeatIdx": target})
        self.assertIn("ضحكوا عليكم", s2_wrong["lastRoundResult"]["verdictAr"])

    def test_awards_icons_and_no_football_fallback(self) -> None:
        from gasoos_logic import PACK_BY_ID

        self.assertEqual(len(PACK_BY_ID), 9)
        self.assertNotIn("football", PACK_BY_ID)
        logic_src = (ROOT / "src" / "gasoos_logic.py").read_text(encoding="utf-8")
        self.assertNotIn('"football"', logic_src)

        state, _ = _setup_room(3, settings={"totalRounds": 1})
        apply_gasoos_action(state, 0, {"type": "start_game"})
        spy = state["spySeatIndices"][0]
        ins = [i for i in range(3) if i != spy]
        for i in range(3):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})
        apply_gasoos_action(state, 0, {"type": "start_vote"})
        apply_gasoos_action(state, ins[0], {"type": "cast_vote", "targetSeatIdx": spy})
        apply_gasoos_action(state, ins[1], {"type": "cast_vote", "targetSeatIdx": spy})
        apply_gasoos_action(state, spy, {"type": "cast_vote", "targetSeatIdx": ins[0]})
        # Trigger wrong guess -> spy gets caught_red_handed; insiders get inspector_korombo
        apply_gasoos_action(state, spy, {"type": "spy_guess", "guessText": "Definitely Nobody"})
        # Also bump wrongVotes on ins[1] so chief_bluffer fires too
        state["seats"][ins[1]]["stats"]["wrongVotes"] = 2
        apply_gasoos_action(state, 0, {"type": "next_round"})
        snap = build_gasoos_snapshot(state, 0)
        by_id = {a["id"]: a for a in snap["awards"]}
        self.assertEqual(by_id["inspector_korombo"]["icon"], "🔎")
        self.assertEqual(by_id["chief_bluffer"]["icon"], "🧢")
        self.assertEqual(by_id["caught_red_handed"]["icon"], "🚨")
        self.assertEqual(by_id["caught_red_handed"]["titleEn"], "Zero Poker Face")
        self.assertEqual(by_id["caught_red_handed"]["titleAr"], "وشه مفضوح")
        spy_out = next(s for s in snap["seats"] if s["seatIdx"] == spy)
        self.assertEqual(spy_out["titleEn"], "Zero Poker Face")
        self.assertEqual(spy_out["titleAr"], "وشه مفضوح")

    def test_timeouts_across_every_phase_and_capacity_limits(self) -> None:
        now = 1_700_000_000_000
        state, _ = _setup_room(3, now_ms=now)

        # Max 8 players enforced; 9th is spectator
        for extra in range(3, 8):
            self.assertEqual(assign_gasoos_seat(state, f"tok-extra-{extra:04d}"), extra)
        self.assertIsNone(assign_gasoos_seat(state, "tok-spectator-9999"))

        # Trim back down to 3 for crisp timeout tests
        for _ in range(5):
            apply_gasoos_action(state, 0, {"type": "kick_seat", "seatIdx": 3})

        # Start game -> reveal timeout
        apply_gasoos_action(state, 0, {"type": "start_game"}, now_ms=now)
        self.assertFalse(apply_gasoos_timeout(state, now_ms=now + REVEAL_DURATION_MS - 1))
        self.assertTrue(apply_gasoos_timeout(state, now_ms=now + REVEAL_DURATION_MS + 1))
        self.assertEqual(state["phase"], "clues")

        # Clue timeouts skip all 3 turns across 2 smart cycles (6 total) and transition to voting
        for idx in range(6):
            dl = state["phaseDeadline"]
            self.assertTrue(apply_gasoos_timeout(state, now_ms=dl + 1))
            if idx < 5:
                self.assertEqual(state["phase"], "clues")
            else:
                self.assertEqual(state["phase"], "voting")
        self.assertEqual(len(state["clues"]), 6)
        self.assertTrue(all(c["skipped"] for c in state["clues"]))

        # Voting timeout with ZERO votes -> spies escape
        dl_vote = state["phaseDeadline"]
        self.assertTrue(apply_gasoos_timeout(state, now_ms=dl_vote + 1))
        self.assertEqual(state["phase"], "round_over")
        self.assertEqual(state["lastRoundResult"]["outcome"], "spies_escaped")

        # Round 2: spy_guess timeout -> shilla_caught_spy
        apply_gasoos_action(state, 0, {"type": "next_round"}, now_ms=dl_vote + 100)
        spy_idx = state["spySeatIndices"][0]
        apply_gasoos_timeout(state, now_ms=state["phaseDeadline"] + 1)
        apply_gasoos_action(state, 0, {"type": "start_vote"}, now_ms=dl_vote + 200)
        for i in range(3):
            if i != spy_idx:
                apply_gasoos_action(state, i, {"type": "cast_vote", "targetSeatIdx": spy_idx}, now_ms=dl_vote + 210)
        # Force timeout with partial votes (only insiders voted spy)
        vote_timeout_at = state["phaseDeadline"] + 1
        self.assertTrue(apply_gasoos_timeout(state, now_ms=vote_timeout_at))
        self.assertEqual(state["phase"], "spy_guess")
        self.assertEqual(state["phaseDeadline"], vote_timeout_at + SPY_GUESS_DURATION_MS)
        self.assertTrue(apply_gasoos_timeout(state, now_ms=state["phaseDeadline"] + 1))
        self.assertEqual(state["phase"], "round_over")
        self.assertEqual(state["lastRoundResult"]["outcome"], "shilla_caught_spy")
        self.assertTrue(state["lastRoundResult"]["timedOut"])

    def test_spy_hijack_steal_fail_and_isolation(self) -> None:
        now = 1_700_000_000_000
        state, tokens = _setup_room(4, settings={"totalRounds": 1, "clueMode": "text"}, now_ms=now)
        apply_gasoos_action(state, 0, {"type": "start_game"}, now_ms=now)
        spy_idx = state["spySeatIndices"][0]
        insider_idx = next(i for i in range(4) if i != spy_idx)

        # Wrong phase rejected
        self.assertEqual(
            apply_gasoos_action(state, spy_idx, {"type": "spy_hijack"}, now_ms=now + 1)["message"],
            "Can only hijack during clues.",
        )

        # Enter clues; hijacked flag must stay False before spy_guess even if mutated internally
        for i in range(4):
            apply_gasoos_action(state, i, {"type": "ready_reveal"}, now_ms=now + 10)
        state["hijacked"] = True
        self.assertFalse(build_gasoos_snapshot(state, insider_idx)["hijacked"])
        self.assertFalse(build_gasoos_snapshot(state, spy_idx)["hijacked"])
        state["hijacked"] = False

        # Non-spy & spectator rejected
        self.assertEqual(
            apply_gasoos_action(state, insider_idx, {"type": "spy_hijack"}, now_ms=now + 20)["message"],
            "Only a spy can hijack the round.",
        )
        self.assertEqual(
            apply_gasoos_action(state, None, {"type": "spy_hijack"}, now_ms=now + 21)["message"],
            "Only a spy can hijack the round.",
        )

        # Spy hijacks and steals the round
        res = apply_gasoos_action(state, spy_idx, {"type": "spy_hijack"}, now_ms=now + 30)
        self.assertEqual(res["kind"], "broadcast")
        self.assertEqual(state["phase"], "spy_guess")
        self.assertEqual(state["exposedSpySeatIdx"], spy_idx)
        self.assertEqual(state["phaseDeadline"], now + 30 + SPY_GUESS_DURATION_MS)
        self.assertTrue(build_gasoos_snapshot(state, spy_idx)["hijacked"])
        self.assertEqual(len(build_gasoos_snapshot(state, spy_idx)["spyGuessCandidates"]), 8)
        _assert_no_secrets_leaked(self, state, tokens, phase_label="hijack_spy_guess")

        secret = state["secretCelebrity"]
        apply_gasoos_action(state, spy_idx, {"type": "spy_guess", "celebrityId": secret["id"]}, now_ms=now + 40)
        self.assertEqual(state["phase"], "round_over")
        lr = state["lastRoundResult"]
        self.assertTrue(lr["hijacked"])
        self.assertEqual(lr["outcome"], "spy_stole_win")
        self.assertEqual(state["seats"][spy_idx]["score"], 4)
        self.assertEqual(
            lr["verdictEn"],
            f"HIJACKED! {state['seats'][spy_idx]['name']} jumped in early, nailed {secret['name']}, and stole the round (+4)!",
        )
        self.assertEqual(
            lr["verdictAr"],
            f"خطف الجيم! {state['seats'][spy_idx]['name']} دخل على الخط ولقط الاسم ({secret['nameAr']}) وسرق الجولة (+4)!",
        )
        self.assertTrue(build_gasoos_snapshot(state, insider_idx)["hijacked"])
        apply_gasoos_action(state, 0, {"type": "next_round"}, now_ms=now + 50)
        self.assertEqual(state["phase"], "match_over")
        self.assertTrue(build_gasoos_snapshot(state, insider_idx)["hijacked"])

        # Hijack backfire (wrong guess and timeout)
        for timed_out in (False, True):
            st2, _ = _setup_room(4, settings={"totalRounds": 1, "clueMode": "text"}, now_ms=now)
            apply_gasoos_action(st2, 0, {"type": "start_game"}, now_ms=now)
            spy2 = st2["spySeatIndices"][0]
            for i in range(4):
                apply_gasoos_action(st2, i, {"type": "ready_reveal"}, now_ms=now + 10)
            apply_gasoos_action(st2, spy2, {"type": "spy_hijack"}, now_ms=now + 20)
            if timed_out:
                apply_gasoos_timeout(st2, now_ms=st2["phaseDeadline"] + 1)
            else:
                apply_gasoos_action(st2, spy2, {"type": "spy_guess", "guessText": "Definitely Nobody"})
            lr2 = st2["lastRoundResult"]
            sec2 = st2["secretCelebrity"]
            self.assertTrue(lr2["hijacked"])
            self.assertEqual(lr2["outcome"], "shilla_caught_spy")
            self.assertEqual(
                lr2["verdictEn"],
                f"Hijack backfired! {st2['seats'][spy2]['name']} jumped the gun and missed {sec2['name']}. Shilla wins (+2)!",
            )
            self.assertEqual(
                lr2["verdictAr"],
                f"الخطفة باظت! {st2['seats'][spy2]['name']} استعجل وهبد غلط ({sec2['nameAr']}) والشلة كسبت (+2)!",
            )
            for i in range(4):
                expected = 0 if i == spy2 else 2
                self.assertEqual(st2["seats"][i]["score"], expected)

    def test_host_reroll_star_limits_and_state_preservation(self) -> None:
        now = 1_700_000_000_000
        state, _ = _setup_room(4, settings={"totalRounds": 1}, now_ms=now)
        apply_gasoos_action(state, 0, {"type": "start_game"}, now_ms=now)
        self.assertEqual(build_gasoos_snapshot(state, 0)["rerollsLeft"], 2)

        orig_id = state["secretCelebrity"]["id"]
        orig_spies = list(state["spySeatIndices"])
        orig_round = state["roundNumber"]

        # Non-host rejected
        self.assertEqual(apply_gasoos_action(state, 1, {"type": "reroll_star"}, now_ms=now + 5)["kind"], "error")

        # Mark some players ready, then host rerolls
        apply_gasoos_action(state, 1, {"type": "ready_reveal"}, now_ms=now + 6)
        apply_gasoos_action(state, 2, {"type": "ready_reveal"}, now_ms=now + 7)
        res1 = apply_gasoos_action(state, 0, {"type": "reroll_star"}, now_ms=now + 100)
        self.assertEqual(res1["kind"], "broadcast")
        second_id = state["secretCelebrity"]["id"]
        self.assertNotEqual(second_id, orig_id)
        self.assertEqual(state["rerollsLeft"], 1)
        self.assertEqual(state["roundNumber"], orig_round)
        self.assertEqual(state["spySeatIndices"], orig_spies)
        self.assertTrue(all(not s["ready"] for s in state["seats"]))
        self.assertEqual(state["phaseDeadline"], now + 100 + REVEAL_DURATION_MS)

        # Second reroll succeeds and hits cap at 0
        res2 = apply_gasoos_action(state, 0, {"type": "reroll_star"}, now_ms=now + 200)
        self.assertEqual(res2["kind"], "broadcast")
        self.assertNotIn(state["secretCelebrity"]["id"], {orig_id, second_id})
        self.assertEqual(build_gasoos_snapshot(state, 0)["rerollsLeft"], 0)

        # Third reroll rejected
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "reroll_star"}, now_ms=now + 300)["kind"], "error")

        # Wrong phase rejected
        for i in range(4):
            apply_gasoos_action(state, i, {"type": "ready_reveal"}, now_ms=now + 400)
        self.assertEqual(apply_gasoos_action(state, 0, {"type": "reroll_star"}, now_ms=now + 410)["kind"], "error")

        # Reset on play_again
        state["phase"] = "match_over"
        apply_gasoos_action(state, 0, {"type": "play_again"}, now_ms=now + 500)
        self.assertEqual(state["rerollsLeft"], 2)

    def test_anti_spoiler_clue_guard_insiders_vs_spy(self) -> None:
        state, _ = _setup_room(4, settings={"clueMode": "text", "hintMode": "vibe"})
        apply_gasoos_action(state, 0, {"type": "start_game"})
        state["secretCelebrity"] = {
            "id": "ahmed_helmy",
            "name": "Ahmed Helmy",
            "nameAr": "أحمد حلمي",
            "pack": "cinema_new",
            "era": "2000s",
            "vibeTagEn": "Smart Laughs",
            "vibeTagAr": "كوميديا ذكية",
            "hintEn": "Comedy icon.",
            "hintAr": "نجم كوميدي.",
            "aliases": ["A7med 7elmy", "El Nazer", "حلمي"],
        }
        spy_idx = state["spySeatIndices"][0]
        insider_idx = next(i for i in range(4) if i != spy_idx)
        for i in range(4):
            apply_gasoos_action(state, i, {"type": "ready_reveal"})

        # Insider leaks blocked: full name, nameAr, Franco, alias, distinctive token
        state["clueOrder"][0] = insider_idx
        state["clueTurnIdx"] = 0
        for bad_clue in ("Ahmed Helmy", "أحمد حلمي", "هو أحمد حلمي جامد", "A7med 7elmy", "El Nazer", "Helmy", "حلمي"):
            res = apply_gasoos_action(state, insider_idx, {"type": "submit_clue", "text": bad_clue})
            self.assertEqual(res["kind"], "error", msg=f"Expected leak block for {bad_clue!r}")
            self.assertEqual(res["message"], "Don't name the star — drop a sly hint!")

        # Common first name alone is allowed for insiders
        self.assertEqual(apply_gasoos_action(state, insider_idx, {"type": "submit_clue", "text": "ahmed"})["kind"], "broadcast")

        # Spy MUST NOT get an anti-spoiler oracle error even if typing the exact name
        state["clueOrder"][1] = spy_idx
        state["clueTurnIdx"] = 1
        spy_res = apply_gasoos_action(state, spy_idx, {"type": "submit_clue", "text": "Ahmed Helmy"})
        self.assertEqual(spy_res["kind"], "broadcast")

    def test_smart_two_cycle_text_clues(self) -> None:
        # 4 players text mode -> 2 cycles
        s4, _ = _setup_room(4, settings={"clueMode": "text"})
        apply_gasoos_action(s4, 0, {"type": "start_game"})
        self.assertEqual(s4["totalCycles"], 2)
        self.assertEqual(build_gasoos_snapshot(s4, 0)["totalCycles"], 2)
        for i in range(4):
            apply_gasoos_action(s4, i, {"type": "ready_reveal"})
        for step in range(4):
            apply_gasoos_action(s4, s4["clueOrder"][step], {"type": "submit_clue", "text": f"C1-{step}"})
        self.assertEqual(s4["phase"], "clues")
        self.assertEqual(s4["clueCycle"], 2)
        self.assertEqual(s4["clueTurnIdx"], 0)
        for step in range(4):
            apply_gasoos_action(s4, s4["clueOrder"][step], {"type": "submit_clue", "text": f"C2-{step}"})
        self.assertEqual(s4["phase"], "voting")
        self.assertEqual(len(s4["clues"]), 8)

        # 5 players text mode -> 1 cycle
        s5, _ = _setup_room(5, settings={"clueMode": "text"})
        apply_gasoos_action(s5, 0, {"type": "start_game"})
        self.assertEqual(s5["totalCycles"], 1)
        for i in range(5):
            apply_gasoos_action(s5, i, {"type": "ready_reveal"})
        for step in range(5):
            apply_gasoos_action(s5, s5["clueOrder"][step], {"type": "submit_clue", "text": f"C1-{step}"})
        self.assertEqual(s5["phase"], "voting")
        self.assertEqual(len(s5["clues"]), 5)

        # 4 players voice mode -> 1 cycle
        sv, _ = _setup_room(4, settings={"clueMode": "voice"})
        apply_gasoos_action(sv, 0, {"type": "start_game"})
        self.assertEqual(sv["totalCycles"], 1)

    def test_difficulty_filter_and_graceful_fallback(self) -> None:
        # popular excludes d >= 2
        sp, _ = _setup_room(4, settings={"difficulty": "popular"})
        pub = build_gasoos_public_info(sp)
        self.assertEqual(pub["difficulty"], "popular")
        self.assertFalse(pub["chaosMode"])
        for _ in range(40):
            chosen = _pick_secret_celebrity(sp)
            self.assertLessEqual(int(chosen.get("difficulty") or 1), 1)

        # mixed excludes d == 3
        sm, _ = _setup_room(4, settings={"difficulty": "mixed"})
        for _ in range(60):
            chosen = _pick_secret_celebrity(sm)
            self.assertLessEqual(int(chosen.get("difficulty") or 1), 2)

        # all allows d == 3 (verify pool isn't capped at 2)
        sa, _ = _setup_room(4, settings={"difficulty": "all", "packs": ["rappers"]})
        seen_diffs = {int(_pick_secret_celebrity(sa).get("difficulty") or 1) for _ in range(len(GASOOS_CELEBRITIES))}
        self.assertIn(3, seen_diffs)

        # Graceful fallback: pack with NO difficulty==1 items still yields a star
        import gasoos_logic

        saved_celebs = list(gasoos_logic.GASOOS_CELEBRITIES)
        try:
            gasoos_logic.GASOOS_CELEBRITIES = [
                {
                    "id": "deep_only_1",
                    "name": "Deep One",
                    "nameAr": "ديب ١",
                    "pack": "rappers",
                    "era": "Gen Z",
                    "vibeTagEn": "Deep",
                    "vibeTagAr": "عميق",
                    "hintEn": "Deep cut",
                    "hintAr": "ديب كات",
                    "aliases": [],
                    "difficulty": 3,
                }
            ]
            sf, _ = _setup_room(3, settings={"difficulty": "popular", "packs": ["rappers"]})
            picked = _pick_secret_celebrity(sf)
            self.assertEqual(picked["id"], "deep_only_1")
        finally:
            gasoos_logic.GASOOS_CELEBRITIES = saved_celebs

    def test_chaos_mode_twists_double_blind_one_word(self) -> None:
        # 1) Final round of 3-round chaos match MUST be double_points
        s3, _ = _setup_room(4, settings={"totalRounds": 3, "chaosMode": True, "clueMode": "text"})
        self.assertTrue(build_gasoos_public_info(s3)["chaosMode"])
        apply_gasoos_action(s3, 0, {"type": "start_game"})
        self.assertIsNotNone(s3["roundTwist"])
        s3["phase"] = "round_over"
        apply_gasoos_action(s3, 0, {"type": "next_round"})  # R2
        s3["phase"] = "round_over"
        apply_gasoos_action(s3, 0, {"type": "next_round"})  # R3 (final)
        self.assertEqual(s3["roundNumber"], 3)
        self.assertEqual(s3["roundTwist"]["id"], "double_points")
        self.assertEqual(build_gasoos_snapshot(s3, 0)["roundTwist"]["id"], "double_points")

        # Voice mode never picks one_word across many rounds
        sv, _ = _setup_room(4, settings={"totalRounds": 3, "chaosMode": True, "clueMode": "voice"})
        for _ in range(30):
            apply_gasoos_action(sv, 0, {"type": "start_game"}) if sv["phase"] == "lobby" else None
            self.assertNotEqual(sv["roundTwist"]["id"], "one_word")
            sv["phase"] = "match_over"
            apply_gasoos_action(sv, 0, {"type": "play_again"})

        # Double points ×2 scoring (spy steals -> +8)
        spy3 = s3["spySeatIndices"][0]
        ins3 = [i for i in range(4) if i != spy3]
        for i in range(4):
            apply_gasoos_action(s3, i, {"type": "ready_reveal"})
        apply_gasoos_action(s3, 0, {"type": "start_vote"})
        for i in range(4):
            target = spy3 if i != spy3 else ins3[0]
            apply_gasoos_action(s3, i, {"type": "cast_vote", "targetSeatIdx": target})
        apply_gasoos_action(s3, spy3, {"type": "spy_guess", "celebrityId": s3["secretCelebrity"]["id"]})
        self.assertEqual(s3["seats"][spy3]["score"], 8)
        self.assertEqual(s3["lastRoundResult"]["scoreDeltas"][str(spy3)], 8)
        self.assertEqual(s3["lastRoundResult"]["roundTwist"]["id"], "double_points")

        # 2) blind_spy strips pack + hint for Spy and pays +2 bonus on escape/steal
        sb, _ = _setup_room(4, settings={"totalRounds": 1, "hintMode": "vibe", "chaosMode": True})
        apply_gasoos_action(sb, 0, {"type": "start_game"})
        sb["roundTwist"] = dict(ROUND_TWISTS["blind_spy"])
        spy_b = sb["spySeatIndices"][0]
        ins_b = next(i for i in range(4) if i != spy_b)
        spy_snap = build_gasoos_snapshot(sb, spy_b)
        self.assertIsNone(spy_snap["roleView"]["pack"])
        self.assertIsNone(spy_snap["roleView"]["hintEn"])
        self.assertIsNone(spy_snap["roleView"]["hintAr"])
        self.assertIsNotNone(build_gasoos_snapshot(sb, ins_b)["roleView"]["pack"])
        for i in range(4):
            apply_gasoos_action(sb, i, {"type": "ready_reveal"})
        apply_gasoos_action(sb, 0, {"type": "start_vote"})
        apply_gasoos_timeout(sb, now_ms=sb["phaseDeadline"] + 1)
        self.assertEqual(sb["seats"][spy_b]["score"], 5)  # 3 escape + 2 blind bonus

        # 3) one_word rejects multi-word clues and accepts single word
        so, _ = _setup_room(4, settings={"totalRounds": 1, "clueMode": "text", "chaosMode": True})
        apply_gasoos_action(so, 0, {"type": "start_game"})
        so["roundTwist"] = dict(ROUND_TWISTS["one_word"])
        for i in range(4):
            apply_gasoos_action(so, i, {"type": "ready_reveal"})
        first = so["clueOrder"][0]
        bad = apply_gasoos_action(so, first, {"type": "submit_clue", "text": "two words"})
        self.assertEqual(bad["kind"], "error")
        self.assertEqual(bad["message"], "One-word clues only in this twist round!")
        ok = apply_gasoos_action(so, first, {"type": "submit_clue", "text": "comedy"})
        self.assertEqual(ok["kind"], "broadcast")

    def test_point_finger_reaction_and_validation(self) -> None:
        now = 1_700_000_000_000
        state, _ = _setup_room(4, now_ms=now)
        apply_gasoos_action(state, 0, {"type": "start_game"}, now_ms=now)

        # Wrong phase rejected
        self.assertEqual(
            apply_gasoos_action(state, 0, {"type": "point_finger", "targetSeatIdx": 1}, now_ms=now + 1)["kind"],
            "error",
        )
        for i in range(4):
            apply_gasoos_action(state, i, {"type": "ready_reveal"}, now_ms=now + 10)

        # Self-point, invalid target, spectator rejected
        self.assertEqual(
            apply_gasoos_action(state, 0, {"type": "point_finger", "targetSeatIdx": 0}, now_ms=now + 20)["kind"],
            "error",
        )
        self.assertEqual(
            apply_gasoos_action(state, 0, {"type": "point_finger", "targetSeatIdx": 9}, now_ms=now + 21)["kind"],
            "error",
        )
        self.assertEqual(
            apply_gasoos_action(state, None, {"type": "point_finger", "targetSeatIdx": 1}, now_ms=now + 22)["kind"],
            "error",
        )

        # Valid suspicion ping emits ephemeral reaction payload
        res = apply_gasoos_action(state, 0, {"type": "point_finger", "targetSeatIdx": 2}, now_ms=now + 30)
        self.assertEqual(
            res,
            {
                "kind": "reaction",
                "reaction": {
                    "type": "point_finger",
                    "fromSeatIdx": 0,
                    "fromName": state["seats"][0]["name"],
                    "targetSeatIdx": 2,
                    "targetName": state["seats"][2]["name"],
                    "ts": now + 30,
                },
            },
        )


if __name__ == "__main__":
    unittest.main()
