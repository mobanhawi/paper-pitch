"""Pure-Python Live 1v1 Draft Room state machine for El Tashkeela.

Kept free of Cloudflare runtime imports so it can be thoroughly tested with
standard `python3 -m unittest` and reused directly inside the `MatchRoom`
Python Durable Object.
"""

from __future__ import annotations

import re
import secrets
import time
import unicodedata
from typing import Any

ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
ROOM_CODE_RE = re.compile(r"^[A-Z2-9]{4,10}$")

ALLOWED_EMOJIS = frozenset({"⚽", "🔥", "🏆", "😱", "👏", "😂", "🇪🇬", "💪"})
VALID_POSITIONS = frozenset({
    "GK", "LB", "CB", "RB", "LWB", "RWB",
    "CDM", "CM", "CAM", "LM", "RM",
    "LW", "RW", "ST", "CF", "LF", "RF", "SS",
})

DRAFT_ROUNDS: list[dict[str, Any]] = [
    {"pos": "GK",  "role": "GK",  "x": 50, "yBlue": 8,  "yRed": 92, "label": "Goalkeeper"},
    {"pos": "LB",  "role": "DEF", "x": 14, "yBlue": 19, "yRed": 81, "label": "Left Back"},
    {"pos": "CB",  "role": "DEF", "x": 38, "yBlue": 18, "yRed": 82, "label": "Center Back"},
    {"pos": "CB",  "role": "DEF", "x": 62, "yBlue": 18, "yRed": 82, "label": "Center Back"},
    {"pos": "RB",  "role": "DEF", "x": 86, "yBlue": 19, "yRed": 81, "label": "Right Back"},
    {"pos": "CDM", "role": "MID", "x": 50, "yBlue": 31, "yRed": 70, "label": "Defensive Midfielder"},
    {"pos": "CM",  "role": "MID", "x": 25, "yBlue": 31, "yRed": 69, "label": "Center Midfielder"},
    {"pos": "CAM", "role": "MID", "x": 75, "yBlue": 31, "yRed": 69, "label": "Attacking Midfielder"},
    {"pos": "LW",  "role": "FWD", "x": 16, "yBlue": 42, "yRed": 58, "label": "Left Winger"},
    {"pos": "RW",  "role": "FWD", "x": 84, "yBlue": 42, "yRed": 58, "label": "Right Winger"},
    {"pos": "ST",  "role": "FWD", "x": 50, "yBlue": 42, "yRed": 58, "label": "Striker"},
]

TOTAL_DRAFT_PICKS = len(DRAFT_ROUNDS) * 2


def generate_room_code(length: int = 6) -> str:
    return "".join(secrets.choice(ROOM_ALPHABET) for _ in range(length))


def normalize_room_code(raw: str) -> str | None:
    clean = str(raw or "").strip().upper()
    return clean if ROOM_CODE_RE.match(clean) else None


def normalize_key(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", str(text or ""))
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    lowered = stripped.lower()
    cleaned = re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", lowered)
    return cleaned.strip()


def clamp_float(value: Any, lo: float, hi: float, default: float) -> float:
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    if num != num:  # NaN
        return default
    return max(lo, min(hi, num))


def clamp_int(value: Any, lo: int, hi: int, default: int) -> int:
    return int(round(clamp_float(value, float(lo), float(hi), float(default))))


def random_seed() -> int:
    return secrets.randbelow(2_000_000_000) + 1


def seat_to_team_idx(role: str) -> int:
    return 0 if role == "blue" else 1


def sanitize_team_name(name: Any, fallback: str) -> str:
    clean = re.sub(r"\s+", " ", str(name or "").strip())[:28]
    return clean or fallback


def role_for_pos(pos: str) -> str:
    p = str(pos or "CM").upper()
    if p == "GK":
        return "GK"
    if p in {"CB", "LB", "RB", "LWB", "RWB"}:
        return "DEF"
    if p in {"ST", "CF", "LW", "RW", "LF", "RF", "SS"}:
        return "FWD"
    return "MID"


def get_draft_slot(step: int, first_pick_role: str) -> dict[str, Any] | None:
    if step < 0 or step >= TOTAL_DRAFT_PICKS:
        return None
    round_idx = step // 2
    is_first = (step % 2) == 0
    rnd = DRAFT_ROUNDS[round_idx]
    seat = first_pick_role if is_first else ("blue" if first_pick_role == "red" else "red")
    team_idx = seat_to_team_idx(seat)
    return {
        "step": step,
        "seat": seat,
        "teamIdx": team_idx,
        "pos": rnd["pos"],
        "role": rnd["role"],
        "x": rnd["x"],
        "y": rnd["yBlue"] if team_idx == 0 else rnd["yRed"],
        "label": rnd["label"],
    }


def sanitize_player(
    raw: Any, fallback_pos: str, fallback_x: float, fallback_y: float
) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    name = str(raw.get("name") or raw.get("rawName") or "").strip()[:48]
    if not name:
        return None

    assigned_raw = str(raw.get("assignedPos") or raw.get("pos") or fallback_pos).upper()
    assigned_pos = assigned_raw if assigned_raw in VALID_POSITIONS else fallback_pos
    natural_raw = str(raw.get("naturalPos") or assigned_pos).upper()
    natural_pos = natural_raw if natural_raw in VALID_POSITIONS else assigned_pos

    ovr = clamp_int(raw.get("ovr"), 40, 99, 80)
    is_custom = bool(raw.get("isCustom", False))

    player: dict[str, Any] = {
        "id": str(raw.get("id") or f"p_{secrets.token_hex(4)}")[:64],
        "rawName": str(raw.get("rawName") or name).strip()[:48],
        "name": name,
        "club": str(raw.get("club") or ("Custom" if is_custom else "World Football")).strip()[:48],
        "nation": str(raw.get("nation") or "").strip()[:32],
        "naturalPos": natural_pos,
        "assignedPos": assigned_pos,
        "role": role_for_pos(assigned_pos),
        "ovr": ovr,
        "pac": clamp_int(raw.get("pac"), 25, 99, ovr),
        "sho": clamp_int(raw.get("sho"), 25, 99, ovr),
        "pas": clamp_int(raw.get("pas"), 25, 99, ovr),
        "dri": clamp_int(raw.get("dri"), 25, 99, ovr),
        "def": clamp_int(raw.get("def"), 25, 99, ovr),
        "phy": clamp_int(raw.get("phy"), 25, 99, ovr),
        "gk": clamp_int(raw.get("gk"), 25, 99, ovr if assigned_pos == "GK" else 30),
        "wiki": str(raw.get("wiki") or "").strip()[:120],
        "x": round(clamp_float(raw.get("x"), 5.0, 95.0, fallback_x), 1),
        "y": round(clamp_float(raw.get("y"), 5.0, 95.0, fallback_y), 1),
        "isCustom": is_custom,
    }
    img = raw.get("img")
    if isinstance(img, str) and img.startswith("https://"):
        player["img"] = img[:300]
    return player


def create_room_state(
    code: str,
    *,
    host_team_name: str | None = None,
    num_games: int = 100,
    now_ms: int | None = None,
) -> dict[str, Any]:
    ts = int(now_ms if now_ms is not None else time.time() * 1000)
    return {
        "code": code,
        "phase": "lobby",
        "createdAt": ts,
        "updatedAt": ts,
        "firstPickRole": "red",
        "draftStep": 0,
        "numGames": clamp_int(num_games, 1, 10000, 100),
        "dynamicElo": True,
        "seed": None,
        "matchNumber": 1,
        "seats": {
            "red": None,
            "blue": None,
        },
        "teams": [
            {"name": "Blue Squad", "color": "#1246a0", "players": []},
            {"name": sanitize_team_name(host_team_name, "Red Squad"), "color": "#d43232", "players": []},
        ],
        "history": [],
    }


def assign_seat(
    room: dict[str, Any], token: str, requested_team_name: str | None = None
) -> str:
    """Assign or reconnect a player token to 'red', 'blue', or 'spectator'."""
    seats = room["seats"]
    if seats["red"] and seats["red"]["token"] == token:
        role = "red"
    elif seats["blue"] and seats["blue"]["token"] == token:
        role = "blue"
    elif seats["red"] is None:
        seats["red"] = {"token": token, "ready": False}
        if requested_team_name:
            room["teams"][1]["name"] = sanitize_team_name(
                requested_team_name, room["teams"][1]["name"]
            )
        role = "red"
    elif seats["blue"] is None:
        seats["blue"] = {"token": token, "ready": False}
        if requested_team_name:
            room["teams"][0]["name"] = sanitize_team_name(
                requested_team_name, room["teams"][0]["name"]
            )
        role = "blue"
    else:
        role = "spectator"

    if room["phase"] == "lobby" and seats["red"] and seats["blue"]:
        room["phase"] = "drafting"

    return role


def find_clash_team(
    room: dict[str, Any],
    name: str,
    wiki: str,
    exclude: tuple[int, int] | None = None,
) -> str | None:
    norm_name = normalize_key(name)
    norm_wiki = normalize_key(wiki)
    for t_idx, team in enumerate(room["teams"]):
        for p_idx, p in enumerate(team["players"]):
            if exclude is not None and exclude == (t_idx, p_idx):
                continue
            if norm_wiki and p.get("wiki") and normalize_key(p["wiki"]) == norm_wiki:
                return team["name"]
            if norm_name and normalize_key(p.get("name", "")) == norm_name:
                return team["name"]
    return None


def build_public_info(
    room: dict[str, Any] | None, presence: dict[str, Any] | None = None
) -> dict[str, Any]:
    pres = presence or {"redOnline": False, "blueOnline": False, "spectatorCount": 0}
    if not room:
        return {
            "exists": False,
            "code": "",
            "phase": "lobby",
            "redName": "Red Squad",
            "blueName": "Blue Squad",
            "redTaken": False,
            "blueTaken": False,
            "redOnline": False,
            "blueOnline": False,
            "spectatorCount": 0,
            "draftStep": 0,
            "totalPicks": TOTAL_DRAFT_PICKS,
        }
    return {
        "exists": True,
        "code": room["code"],
        "phase": room["phase"],
        "redName": room["teams"][1]["name"],
        "blueName": room["teams"][0]["name"],
        "redTaken": room["seats"]["red"] is not None,
        "blueTaken": room["seats"]["blue"] is not None,
        "redOnline": bool(pres.get("redOnline", False)),
        "blueOnline": bool(pres.get("blueOnline", False)),
        "spectatorCount": int(pres.get("spectatorCount", 0)),
        "draftStep": int(room["draftStep"]),
        "totalPicks": TOTAL_DRAFT_PICKS,
    }


def build_snapshot(
    room: dict[str, Any], viewer_role: str, presence: dict[str, Any]
) -> dict[str, Any]:
    """Build a client-safe room snapshot without leaking seat tokens."""
    current_slot = (
        get_draft_slot(room["draftStep"], room["firstPickRole"])
        if room["phase"] == "drafting"
        else None
    )
    last_pick = room["history"][-1] if room["history"] else None
    can_undo = (
        room["phase"] in {"drafting", "ready"}
        and last_pick is not None
        and last_pick.get("seat") == viewer_role
    )
    team_idx = 0 if viewer_role == "blue" else (1 if viewer_role == "red" else None)

    return {
        "code": room["code"],
        "phase": room["phase"],
        "firstPickRole": room["firstPickRole"],
        "draftStep": room["draftStep"],
        "totalPicks": TOTAL_DRAFT_PICKS,
        "numGames": room["numGames"],
        "dynamicElo": room["dynamicElo"],
        "seed": room["seed"],
        "matchNumber": room["matchNumber"],
        "teams": room["teams"],
        "currentSlot": current_slot,
        "canUndo": can_undo,
        "you": {
            "role": viewer_role,
            "teamIdx": team_idx,
        },
        "seats": {
            "red": {
                "claimed": room["seats"]["red"] is not None,
                "online": bool(presence.get("redOnline", False)),
                "ready": bool(room["seats"]["red"]["ready"]) if room["seats"]["red"] else False,
            },
            "blue": {
                "claimed": room["seats"]["blue"] is not None,
                "online": bool(presence.get("blueOnline", False)),
                "ready": bool(room["seats"]["blue"]["ready"]) if room["seats"]["blue"] else False,
            },
        },
        "spectatorCount": int(presence.get("spectatorCount", 0)),
    }


def apply_action(
    room: dict[str, Any], role: str, payload: dict[str, Any]
) -> dict[str, Any]:
    """Apply a client WebSocket action to room state.

    Returns one of:
      {"kind": "broadcast"}
      {"kind": "reaction", "event": {...}}
      {"kind": "error", "message": "..."}
      {"kind": "noop"}
    """
    action = str(payload.get("type") or "")

    if action == "reaction":
        emoji = str(payload.get("emoji") or "")
        if emoji not in ALLOWED_EMOJIS:
            return {"kind": "noop"}
        sender_name = (
            room["teams"][1]["name"]
            if role == "red"
            else (room["teams"][0]["name"] if role == "blue" else "Spectator")
        )
        return {
            "kind": "reaction",
            "event": {
                "type": "reaction",
                "emoji": emoji,
                "role": role,
                "senderName": sender_name,
                "ts": int(time.time() * 1000),
            },
        }

    if role not in {"red", "blue"}:
        return {
            "kind": "error",
            "message": "Spectators can watch live, but only Red and Blue managers can make moves.",
        }

    my_team_idx = seat_to_team_idx(role)

    if action == "rename_team":
        fallback = "Red Squad" if my_team_idx == 1 else "Blue Squad"
        room["teams"][my_team_idx]["name"] = sanitize_team_name(payload.get("name"), fallback)
        return {"kind": "broadcast"}

    if action == "set_config":
        if room["phase"] == "finished":
            return {"kind": "noop"}
        if "numGames" in payload:
            room["numGames"] = clamp_int(payload.get("numGames"), 1, 10000, room["numGames"])
        if "dynamicElo" in payload:
            room["dynamicElo"] = bool(payload.get("dynamicElo"))
        return {"kind": "broadcast"}

    if action == "draft_pick":
        if room["phase"] != "drafting":
            return {"kind": "error", "message": "Draft is not active right now."}
        slot = get_draft_slot(room["draftStep"], room["firstPickRole"])
        if not slot or slot["seat"] != role:
            return {"kind": "error", "message": "Hold on — it is your opponent's turn to pick!"}

        clean = sanitize_player(payload.get("player"), slot["pos"], slot["x"], slot["y"])
        if not clean:
            return {"kind": "error", "message": "Invalid player pick."}

        clean["assignedPos"] = slot["pos"]
        clean["role"] = slot["role"]
        clean["x"] = slot["x"]
        clean["y"] = slot["y"]

        clash_team = find_clash_team(room, clean["name"], clean["wiki"])
        if clash_team:
            return {
                "kind": "error",
                "message": f"{clean['name']} is already on {clash_team} — pick someone else!",
            }

        room["teams"][slot["teamIdx"]]["players"].append(clean)
        room["history"].append({
            "teamIdx": slot["teamIdx"],
            "playerId": clean["id"],
            "seat": role,
        })
        room["draftStep"] += 1

        if room["seats"]["red"]:
            room["seats"]["red"]["ready"] = False
        if room["seats"]["blue"]:
            room["seats"]["blue"]["ready"] = False

        if room["draftStep"] >= TOTAL_DRAFT_PICKS:
            room["phase"] = "ready"

        return {"kind": "broadcast"}

    if action == "undo_pick":
        if room["phase"] not in {"drafting", "ready"}:
            return {"kind": "noop"}
        if not room["history"] or room["history"][-1].get("seat") != role:
            return {"kind": "error", "message": "You can only undo your own most recent pick."}
        last = room["history"].pop()
        team = room["teams"][last["teamIdx"]]
        team["players"] = [p for p in team["players"] if p.get("id") != last["playerId"]]
        room["draftStep"] = max(0, room["draftStep"] - 1)
        room["phase"] = "drafting"
        if room["seats"]["red"]:
            room["seats"]["red"]["ready"] = False
        if room["seats"]["blue"]:
            room["seats"]["blue"]["ready"] = False
        return {"kind": "broadcast"}

    if action == "move_player":
        if room["phase"] == "finished":
            return {"kind": "noop"}
        team = room["teams"][my_team_idx]
        p_idx = payload.get("playerIdx")
        if not isinstance(p_idx, int) or p_idx < 0 or p_idx >= len(team["players"]):
            return {"kind": "noop"}
        team["players"][p_idx]["x"] = round(clamp_float(payload.get("x"), 5.0, 95.0, 50.0), 1)
        team["players"][p_idx]["y"] = round(clamp_float(payload.get("y"), 5.0, 95.0, 50.0), 1)
        return {"kind": "broadcast"}

    if action == "edit_player":
        if room["phase"] == "finished":
            return {"kind": "noop"}
        team = room["teams"][my_team_idx]
        p_idx = payload.get("playerIdx")
        if not isinstance(p_idx, int) or p_idx < 0 or p_idx >= len(team["players"]):
            return {"kind": "noop"}
        existing = team["players"][p_idx]
        clean = sanitize_player(
            payload.get("player"), existing["assignedPos"], existing["x"], existing["y"]
        )
        if not clean:
            return {"kind": "error", "message": "Invalid player update."}
        clash_team = find_clash_team(room, clean["name"], clean["wiki"], exclude=(my_team_idx, p_idx))
        if clash_team:
            return {"kind": "error", "message": f"{clean['name']} is already on {clash_team}!"}
        clean["id"] = existing["id"]
        team["players"][p_idx] = clean
        return {"kind": "broadcast"}

    if action == "set_ready":
        if room["phase"] not in {"drafting", "ready"}:
            return {"kind": "noop"}
        if not room["teams"][0]["players"] or not room["teams"][1]["players"]:
            return {
                "kind": "error",
                "message": "Both teams need at least 1 player before readying up!",
            }
        seat = room["seats"][role]
        if seat is None:
            return {"kind": "noop"}
        seat["ready"] = bool(payload.get("ready", False))
        if room["seats"]["red"] and room["seats"]["blue"]:
            if room["seats"]["red"]["ready"] and room["seats"]["blue"]["ready"]:
                room["seed"] = random_seed()
                room["phase"] = "finished"
        return {"kind": "broadcast"}

    if action == "kickoff":
        if not room["teams"][0]["players"] or not room["teams"][1]["players"]:
            return {
                "kind": "error",
                "message": "Both teams need at least 1 player before kickoff!",
            }
        if room["phase"] == "ready":
            room["seed"] = random_seed()
            room["phase"] = "finished"
        elif room["phase"] == "drafting":
            seat = room["seats"][role]
            if seat:
                seat["ready"] = True
            if (
                room["seats"]["red"]
                and room["seats"]["blue"]
                and room["seats"]["red"]["ready"]
                and room["seats"]["blue"]["ready"]
            ):
                room["seed"] = random_seed()
                room["phase"] = "finished"
        return {"kind": "broadcast"}

    if action == "rematch":
        room["firstPickRole"] = "blue" if room["firstPickRole"] == "red" else "red"
        room["draftStep"] = 0
        room["seed"] = None
        room["matchNumber"] = int(room.get("matchNumber", 1)) + 1
        room["teams"][0]["players"] = []
        room["teams"][1]["players"] = []
        room["history"] = []
        if room["seats"]["red"]:
            room["seats"]["red"]["ready"] = False
        if room["seats"]["blue"]:
            room["seats"]["blue"]["ready"] = False
        room["phase"] = (
            "drafting" if (room["seats"]["red"] and room["seats"]["blue"]) else "lobby"
        )
        return {"kind": "broadcast"}

    return {"kind": "error", "message": f"Unknown action: {action}"}
