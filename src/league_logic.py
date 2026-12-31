"""Pure-Python 5-Player Mini-League (`LeagueRoom`) state machine for El Tashkeela.

Supports:
- 5-player rooms (`/league/<CODE>`) with compact JSON state for SQLite Durable Objects.
- Default 5-a-Side Blitz Snake Draft (1 GK + 4 outfielders = 25 picks, 15s DO Alarm timer)
  plus optional 11v11 snake mode (55 picks).
- 1-tap Pre-Draft Queue per manager (auto-used on timeout / force-pick before fallback pool).
- Host Force-Pick (Host can advance AFK seat immediately).
- Single deterministic `leagueSeed` issued on draft completion for 20-match Double Round-Robin.
- Run It Back (Reverse Order Season 2) where 5th place picks 1st.
"""

from __future__ import annotations

import hashlib
import time
from typing import Any

from room_logic import (
    AUTO_PICK_POOL,
    CATALOG_MAX_OVR,
    CATALOG_MIN_OVR,
    CUSTOM_PLAYER_MAX_OVR,
    CUSTOM_PLAYER_OUTFIELD_STAT,
    DRAFT_ROUNDS,
    VALID_POSITIONS,
    clamp_int,
    normalize_key,
    normalize_room_code,
    random_seed,
    role_for_pos,
    sanitize_player,
    sanitize_team_name,
)

LEAGUE_SIZE = 5
BLITZ_TURN_DURATION_MS = 15_000
FULL_TURN_DURATION_MS = 20_000

TEAM_COLORS = ["#d43232", "#1246a0", "#107a35", "#d97706", "#7c3aed"]
DEFAULT_TEAM_NAMES = ["Cairo Reds", "Alex Blues", "Nile Greens", "Giza Gold", "Delta Royals"]

BLITZ_ROUNDS: list[dict[str, Any]] = [
    {"pos": "GK", "role": "GK", "x": 50, "y": 10, "label": "Goalkeeper"},
    {"pos": "CB", "role": "DEF", "x": 50, "y": 26, "label": "Defender"},
    {"pos": "CM", "role": "MID", "x": 50, "y": 46, "label": "Midfielder"},
    {"pos": "LW", "role": "FWD", "x": 26, "y": 68, "label": "Winger"},
    {"pos": "ST", "role": "FWD", "x": 66, "y": 78, "label": "Striker"},
]


def _now(now_ms: int | None = None) -> int:
    return int(now_ms if now_ms is not None else time.time() * 1000)


def get_league_rounds(draft_format: str) -> list[dict[str, Any]]:
    if draft_format == "11v11":
        return [
            {
                "pos": r["pos"],
                "role": r["role"],
                "x": r["x"],
                "y": r["yBlue"],
                "label": r["label"],
            }
            for r in DRAFT_ROUNDS
        ]
    return BLITZ_ROUNDS


def get_league_slot(league: dict[str, Any], step: int | None = None) -> dict[str, Any] | None:
    """Compute active snake-draft slot for a 5-player league."""
    rounds = get_league_rounds(league.get("format", "5v5"))
    total_picks = len(rounds) * LEAGUE_SIZE
    cur_step = int(league["draftStep"] if step is None else step)
    if cur_step < 0 or cur_step >= total_picks:
        return None
    round_idx = cur_step // LEAGUE_SIZE
    pos_in_round = cur_step % LEAGUE_SIZE
    order = league.get("draftOrder") or [0, 1, 2, 3, 4]
    seat_idx = order[pos_in_round] if (round_idx % 2 == 0) else order[LEAGUE_SIZE - 1 - pos_in_round]
    rnd = rounds[round_idx]
    return {
        "step": cur_step,
        "round": round_idx + 1,
        "seatIdx": seat_idx,
        "pos": rnd["pos"],
        "role": rnd["role"],
        "x": rnd["x"],
        "y": rnd["y"],
        "label": rnd["label"],
    }


def _parse_standings_order(order: Any) -> list[int] | None:
    """Validate that standingsOrder is an exact permutation of 0..LEAGUE_SIZE-1."""
    if not isinstance(order, list) or len(order) != LEAGUE_SIZE:
        return None
    parsed: list[int] = []
    for item in order:
        if isinstance(item, bool):
            return None
        try:
            parsed.append(int(item))
        except (TypeError, ValueError):
            return None
    if sorted(parsed) != list(range(LEAGUE_SIZE)):
        return None
    return parsed


def create_league_state(
    code: str,
    *,
    host_team_name: str | None = None,
    draft_format: str = "5v5",
    now_ms: int | None = None,
) -> dict[str, Any]:
    ts = _now(now_ms)
    clean_code = normalize_room_code(code) or str(code or "").strip().upper()[:10]
    fmt = "11v11" if str(draft_format).lower() == "11v11" else "5v5"
    turn_ms = FULL_TURN_DURATION_MS if fmt == "11v11" else BLITZ_TURN_DURATION_MS
    teams = []
    for i in range(LEAGUE_SIZE):
        name = sanitize_team_name(host_team_name, DEFAULT_TEAM_NAMES[i]) if i == 0 else DEFAULT_TEAM_NAMES[i]
        teams.append({"name": name, "color": TEAM_COLORS[i], "players": []})
    return {
        "code": clean_code,
        "format": fmt,
        "phase": "lobby",  # lobby -> drafting -> finished
        "seasonNumber": 1,
        "createdAt": ts,
        "updatedAt": ts,
        "turnDurationMs": turn_ms,
        "turnDeadline": None,
        "draftOrder": [0, 1, 2, 3, 4],
        "draftStep": 0,
        "leagueSeed": None,
        "seats": [None for _ in range(LEAGUE_SIZE)],  # { token, isBot, queue: [...] }
        "teams": teams,
        "history": [],
        "standingsOrder": None,  # [seat1st, seat2nd, ..., seat5th] reported after sim
    }


def _find_league_clash(league: dict[str, Any], name: str, wiki: str = "") -> str | None:
    norm_name = normalize_key(name)
    norm_wiki = normalize_key(wiki)
    for team in league["teams"]:
        for p in team["players"]:
            if norm_wiki and p.get("wiki") and normalize_key(p["wiki"]) == norm_wiki:
                return team["name"]
            if norm_name and normalize_key(p.get("name", "")) == norm_name:
                return team["name"]
    return None


def _choose_league_autopick(league: dict[str, Any], slot: dict[str, Any]) -> dict[str, Any]:
    """Use manager's Pre-Draft Queue first, then fall back to deterministic pool."""
    seat_idx = slot["seatIdx"]
    seat = league["seats"][seat_idx]
    if seat and isinstance(seat.get("queue"), list):
        remaining_q = []
        picked = None
        for q_item in seat["queue"]:
            if picked is None and not _find_league_clash(league, q_item.get("name", ""), q_item.get("wiki", "")):
                picked = sanitize_player(q_item, slot["pos"], slot["x"], slot["y"])
            else:
                remaining_q.append(q_item)
        seat["queue"] = remaining_q
        if picked is not None:
            picked["assignedPos"] = slot["pos"]
            picked["role"] = slot["role"]
            picked["x"] = slot["x"]
            picked["y"] = slot["y"]
            return picked

    pos = slot["pos"]
    role = slot["role"]
    exact = [p for p in AUTO_PICK_POOL if p["pos"] == pos and not _find_league_clash(league, p["name"], p.get("wiki", ""))]
    same_role = [
        p for p in AUTO_PICK_POOL if role_for_pos(p["pos"]) == role and not _find_league_clash(league, p["name"], p.get("wiki", ""))
    ]
    any_avail = [p for p in AUTO_PICK_POOL if not _find_league_clash(league, p["name"], p.get("wiki", ""))]
    pool = exact or same_role or any_avail
    if pool:
        seed_prefix = f"{league['code']}:S{league.get('seasonNumber', 1)}:{slot['step']}"
        pool.sort(
            key=lambda p: (
                -int(p["ovr"]),
                hashlib.sha256(f"{seed_prefix}:{p['id']}".encode()).hexdigest(),
            )
        )
        chosen = dict(pool[0])
        chosen["id"] = f"{chosen['id']}_lg_{slot['step']}"
        chosen["assignedPos"] = pos
        chosen["naturalPos"] = pool[0]["pos"]
        return sanitize_player(chosen, pos, slot["x"], slot["y"])  # type: ignore[return-value]

    return sanitize_player(
        {
            "id": f"lg_auto_{slot['step']}",
            "name": f"League Star {slot['step'] + 1}",
            "club": "El Tashkeela",
            "nation": "Egypt",
            "pos": pos,
            "ovr": 80,
            "isCustom": True,
        },
        pos,
        slot["x"],
        slot["y"],
    )  # type: ignore[return-value]


def _advance_bot_turns(league: dict[str, Any], ts: int) -> None:
    """Immediately execute consecutive bot-seat turns so human players never wait on bots."""
    rounds = get_league_rounds(league.get("format", "5v5"))
    total_picks = len(rounds) * LEAGUE_SIZE
    guard = 0
    while league["phase"] == "drafting" and league["draftStep"] < total_picks and guard < total_picks:
        guard += 1
        slot = get_league_slot(league)
        if not slot:
            break
        seat = league["seats"][slot["seatIdx"]]
        if not seat or not seat.get("isBot"):
            league["turnDeadline"] = ts + int(league.get("turnDurationMs") or BLITZ_TURN_DURATION_MS)
            return
        pick = _choose_league_autopick(league, slot)
        _commit_league_pick(league, slot, pick, auto_picked=True)
    if league["draftStep"] >= total_picks and league["phase"] == "drafting":
        league["phase"] = "finished"
        league["leagueSeed"] = random_seed()
        league["turnDeadline"] = None


def _commit_league_pick(
    league: dict[str, Any], slot: dict[str, Any], player: dict[str, Any], *, auto_picked: bool = False
) -> None:
    player["assignedPos"] = slot["pos"]
    player["role"] = slot["role"]
    player["x"] = slot["x"]
    player["y"] = slot["y"]
    if auto_picked:
        player["autoPicked"] = True
    league["teams"][slot["seatIdx"]]["players"].append(player)
    league["history"].append({
        "seatIdx": slot["seatIdx"],
        "playerId": player["id"],
        "round": slot["round"],
        "autoPicked": auto_picked,
    })
    league["draftStep"] += 1
    rounds = get_league_rounds(league.get("format", "5v5"))
    if league["draftStep"] >= len(rounds) * LEAGUE_SIZE:
        league["phase"] = "finished"
        league["leagueSeed"] = random_seed()
        league["turnDeadline"] = None


def assign_league_seat(
    league: dict[str, Any],
    token: str,
    requested_team_name: str | None = None,
    *,
    now_ms: int | None = None,
) -> int | None:
    """Assign or reconnect a token to seat index 0..4, or None for spectator."""
    ts = _now(now_ms)
    seats = league["seats"]
    for idx, seat in enumerate(seats):
        if seat and not seat.get("isBot") and seat.get("token") == token:
            return idx

    for idx, seat in enumerate(seats):
        if seat is None:
            seats[idx] = {"token": token, "isBot": False, "queue": []}
            if requested_team_name:
                league["teams"][idx]["name"] = sanitize_team_name(
                    requested_team_name, league["teams"][idx]["name"]
                )
            # Auto-start drafting once all 5 managers are seated!
            if league["phase"] == "lobby" and all(s is not None for s in seats):
                league["phase"] = "drafting"
                league["turnDeadline"] = ts + int(league.get("turnDurationMs") or BLITZ_TURN_DURATION_MS)
            return idx

    return None


def apply_league_timeout(league: dict[str, Any], now_ms: int | None = None) -> bool:
    """Resolve an expired 15s turn deadline using Pre-Draft Queue or deterministic fallback."""
    ts = _now(now_ms)
    if league.get("phase") != "drafting":
        return False
    deadline = league.get("turnDeadline")
    if deadline is None or ts < int(deadline):
        return False
    slot = get_league_slot(league)
    if not slot:
        league["phase"] = "finished"
        league["leagueSeed"] = league.get("leagueSeed") or random_seed()
        league["turnDeadline"] = None
        return True
    pick = _choose_league_autopick(league, slot)
    _commit_league_pick(league, slot, pick, auto_picked=True)
    if league["phase"] == "drafting":
        _advance_bot_turns(league, ts)
    return True


def build_league_public_info(
    league: dict[str, Any] | None, online_seats: set[int] | None = None
) -> dict[str, Any]:
    if not league:
        return {"exists": False, "code": "", "phase": "lobby", "joinedCount": 0, "maxPlayers": LEAGUE_SIZE}
    joined = sum(1 for s in league["seats"] if s is not None)
    rounds = get_league_rounds(league.get("format", "5v5"))
    return {
        "exists": True,
        "code": league["code"],
        "format": league["format"],
        "phase": league["phase"],
        "seasonNumber": int(league.get("seasonNumber", 1)),
        "joinedCount": joined,
        "maxPlayers": LEAGUE_SIZE,
        "onlineCount": len(online_seats or set()),
        "draftStep": int(league.get("draftStep", 0)),
        "totalPicks": len(rounds) * LEAGUE_SIZE,
    }


def build_league_snapshot(
    league: dict[str, Any],
    viewer_seat: int | None,
    online_seats: set[int],
    spectator_count: int = 0,
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    ts = _now(now_ms)
    rounds = get_league_rounds(league.get("format", "5v5"))
    total_picks = len(rounds) * LEAGUE_SIZE
    current_slot = get_league_slot(league) if league["phase"] == "drafting" else None

    seat_views = []
    for idx, seat in enumerate(league["seats"]):
        claimed = seat is not None
        is_bot = bool(seat and seat.get("isBot"))
        online = is_bot or (idx in online_seats)
        conn = "waiting" if not claimed else ("bot" if is_bot else ("live" if online else "reconnecting"))
        seat_views.append({
            "seatIdx": idx,
            "claimed": claimed,
            "isBot": is_bot,
            "online": online,
            "connectionStatus": conn,
            "isHost": idx == 0,
            "teamName": league["teams"][idx]["name"],
            "color": league["teams"][idx]["color"],
            "playerCount": len(league["teams"][idx]["players"]),
        })

    my_queue = []
    if viewer_seat is not None and 0 <= viewer_seat < LEAGUE_SIZE and league["seats"][viewer_seat]:
        my_queue = list(league["seats"][viewer_seat].get("queue") or [])

    return {
        "code": league["code"],
        "format": league["format"],
        "phase": league["phase"],
        "seasonNumber": int(league.get("seasonNumber", 1)),
        "serverNow": ts,
        "turnDeadline": league.get("turnDeadline"),
        "turnDurationMs": int(league.get("turnDurationMs") or BLITZ_TURN_DURATION_MS),
        "draftOrder": list(league.get("draftOrder") or [0, 1, 2, 3, 4]),
        "draftStep": int(league.get("draftStep", 0)),
        "totalPicks": total_picks,
        "leagueSeed": league.get("leagueSeed"),
        "currentSlot": current_slot,
        "seats": seat_views,
        "teams": league["teams"],
        "standingsOrder": league.get("standingsOrder"),
        "you": {
            "seatIdx": viewer_seat,
            "isHost": viewer_seat == 0,
            "isSpectator": viewer_seat is None,
            "queue": my_queue,
        },
        "spectatorCount": spectator_count,
    }


def apply_league_action(
    league: dict[str, Any],
    seat_idx: int | None,
    payload: dict[str, Any],
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    if not isinstance(payload, dict):
        return {"kind": "error", "message": "Invalid league action payload."}
    ts = _now(now_ms)
    action = str(payload.get("type") or "")

    if action == "check_timeout":
        if apply_league_timeout(league, now_ms=ts):
            return {"kind": "broadcast"}
        return {"kind": "noop"}

    if seat_idx is None or isinstance(seat_idx, bool) or not (0 <= seat_idx < LEAGUE_SIZE):
        return {"kind": "error", "message": "Spectators cannot modify the league."}

    if action == "rename_team":
        league["teams"][seat_idx]["name"] = sanitize_team_name(
            payload.get("name"), DEFAULT_TEAM_NAMES[seat_idx]
        )
        return {"kind": "broadcast"}

    if action == "set_format":
        if seat_idx != 0 or league["phase"] != "lobby":
            return {"kind": "error", "message": "Only the host can change league format in the lobby."}
        fmt = "11v11" if str(payload.get("format")).lower() == "11v11" else "5v5"
        league["format"] = fmt
        league["turnDurationMs"] = FULL_TURN_DURATION_MS if fmt == "11v11" else BLITZ_TURN_DURATION_MS
        return {"kind": "broadcast"}

    if action == "start_draft":
        if seat_idx != 0:
            return {"kind": "error", "message": "Only the league host can start the draft early."}
        if league["phase"] != "lobby":
            return {"kind": "noop"}
        # Fill any unclaimed seats with bot managers so the 5-team league always runs cleanly
        for i in range(LEAGUE_SIZE):
            if league["seats"][i] is None:
                league["seats"][i] = {"token": f"bot-{i}", "isBot": True, "queue": []}
                league["teams"][i]["name"] = f"{DEFAULT_TEAM_NAMES[i]} (AI)"
        league["phase"] = "drafting"
        _advance_bot_turns(league, ts)
        return {"kind": "broadcast"}

    if action == "set_queue":
        raw_q = payload.get("queue")
        if not isinstance(raw_q, list):
            return {"kind": "error", "message": "Invalid queue payload."}
        cleaned = []
        seen = set()
        for item in raw_q[:15]:
            if not isinstance(item, dict):
                continue
            name = str(item.get("name") or "").strip()[:48]
            if not name:
                continue
            nk = normalize_key(name)
            if nk in seen:
                continue
            seen.add(nk)
            is_custom = bool(item.get("isCustom", False))
            raw_pos = str(item.get("pos") or "CM").upper()[:6]
            pos = raw_pos if raw_pos in VALID_POSITIONS else "CM"
            if is_custom:
                ovr = CUSTOM_PLAYER_MAX_OVR
                pac = sho = pas = dri = dfn = phy = CUSTOM_PLAYER_OUTFIELD_STAT
                gk = CUSTOM_PLAYER_MAX_OVR if pos == "GK" else 30
                club = "Custom"
                nation = ""
            else:
                ovr = clamp_int(item.get("ovr"), CATALOG_MIN_OVR, CATALOG_MAX_OVR, 80)
                pac = clamp_int(item.get("pac"), 25, 99, ovr)
                sho = clamp_int(item.get("sho"), 25, 99, ovr)
                pas = clamp_int(item.get("pas"), 25, 99, ovr)
                dri = clamp_int(item.get("dri"), 25, 99, ovr)
                dfn = clamp_int(item.get("def"), 25, 99, ovr)
                phy = clamp_int(item.get("phy"), 25, 99, ovr)
                gk = clamp_int(item.get("gk"), 25, 99, 40)
                club = str(item.get("club") or "")[:48]
                nation = str(item.get("nation") or "")[:32]
            cleaned.append({
                "id": str(item.get("id") or nk)[:64],
                "name": name,
                "club": club,
                "nation": nation,
                "pos": pos,
                "ovr": ovr,
                "pac": pac,
                "sho": sho,
                "pas": pas,
                "dri": dri,
                "def": dfn,
                "phy": phy,
                "gk": gk,
                "wiki": "" if is_custom else str(item.get("wiki") or "")[:120],
                "isCustom": is_custom,
            })
        league["seats"][seat_idx]["queue"] = cleaned
        return {"kind": "broadcast"}

    if action == "draft_pick":
        if league["phase"] != "drafting":
            return {"kind": "error", "message": "League draft is not active."}
        slot = get_league_slot(league)
        if not slot or slot["seatIdx"] != seat_idx:
            return {"kind": "error", "message": "Hold on — it is another manager's turn to pick!"}
        clean = sanitize_player(payload.get("player"), slot["pos"], slot["x"], slot["y"])
        if not clean:
            return {"kind": "error", "message": "Invalid player pick."}
        clash = _find_league_clash(league, clean["name"], clean["wiki"])
        if clash:
            return {"kind": "error", "message": f"{clean['name']} was already drafted by {clash}!"}
        _commit_league_pick(league, slot, clean, auto_picked=False)
        if league["phase"] == "drafting":
            _advance_bot_turns(league, ts)
        return {"kind": "broadcast"}

    if action == "force_pick":
        if seat_idx != 0:
            return {"kind": "error", "message": "Only the league host can force-pick an AFK turn."}
        if league["phase"] != "drafting":
            return {"kind": "noop"}
        slot = get_league_slot(league)
        if not slot:
            return {"kind": "noop"}
        pick = _choose_league_autopick(league, slot)
        _commit_league_pick(league, slot, pick, auto_picked=True)
        if league["phase"] == "drafting":
            _advance_bot_turns(league, ts)
        return {"kind": "broadcast"}

    if action == "report_standings":
        if seat_idx != 0 or league["phase"] != "finished" or league.get("standingsOrder") is not None:
            return {"kind": "noop"}
        parsed = _parse_standings_order(payload.get("standingsOrder"))
        if parsed is not None:
            league["standingsOrder"] = parsed
            return {"kind": "broadcast"}
        return {"kind": "noop"}

    if action == "run_it_back":
        if seat_idx != 0:
            return {"kind": "error", "message": "Only the host can start Season 2."}
        if league["phase"] != "finished":
            return {"kind": "error", "message": "Finish the current season before running it back!"}
        parsed = _parse_standings_order(payload.get("standingsOrder") or league.get("standingsOrder"))
        if parsed is not None:
            # Reverse order: 5th place picks 1st in Season 2!
            league["draftOrder"] = list(reversed(parsed))
        else:
            league["draftOrder"] = list(reversed(league.get("draftOrder") or [0, 1, 2, 3, 4]))

        league["seasonNumber"] = int(league.get("seasonNumber", 1)) + 1
        league["draftStep"] = 0
        league["leagueSeed"] = None
        league["standingsOrder"] = None
        league["history"] = []
        for t in league["teams"]:
            t["players"] = []
        for s in league["seats"]:
            if s:
                s["queue"] = []
        league["phase"] = "drafting"
        _advance_bot_turns(league, ts)
        return {"kind": "broadcast"}

    return {"kind": "error", "message": f"Unknown league action: {action}"}
