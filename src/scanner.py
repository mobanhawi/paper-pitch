"""Prompt construction and strict JSON parsing for paper soccer lineup scans."""

from __future__ import annotations

import json
import re
from typing import Any

VISION_SYSTEM_PROMPT = """You are an expert soccer coach reading a photo of a hand-drawn sheet of paper created by a kid showing two soccer teams on a pitch.

Extract BOTH teams and every player written or drawn on the paper.
Return ONLY valid JSON matching this exact schema (no markdown, no explanation):
{
  "teams": [
    {
      "name": "Team A name (or 'Blue Team' if unlabeled)",
      "players": [
        {
          "rawName": "Player name as written on paper (fix obvious typos only if 100% clear, otherwise keep handwritten spelling)",
          "pos": "Best soccer position code based on location on pitch: GK, LB, CB, RB, CDM, CM, CAM, LM, RM, LW, RW, or ST",
          "x": 50,
          "y": 15
        }
      ]
    },
    {
      "name": "Team B name (or 'Red Team' if unlabeled)",
      "players": [
        {
          "rawName": "Player name",
          "pos": "GK",
          "x": 50,
          "y": 85
        }
      ]
    }
  ]
}

Coordinate rules:
- Treat the whole pitch as x from 0 (left) to 100 (right) and y from 0 (top) to 100 (bottom).
- Team 0 defends the TOP goal (GK near y=8, defenders y=20..30, midfielders y=34..42, forwards y=44..48) OR if the paper is split left-vs-right, rotate mentally so Team 0 occupies y=5..48 and Team 1 occupies y=52..95 (with Team 1's GK near y=92).
- Never invent extra players that aren't on the paper, and never drop players you can read.
- If a name is hard to read, give your best phonetic transcription rather than skipping the player."""

VISION_USER_PROMPT = (
    "Read the two soccer teams, player names, and their positions from this sheet of paper. "
    "Output strictly JSON matching the schema."
)

VALID_POSITIONS = {
    "GK", "LB", "CB", "LCB", "RCB", "RB", "LWB", "RWB",
    "CDM", "CM", "LCM", "RCM", "CAM", "LM", "RM",
    "LW", "RW", "ST", "CF", "LF", "RF", "SS",
}


def _clamp(val: Any, lo: float, hi: float, default: float) -> float:
    try:
        num = float(val)
    except (TypeError, ValueError):
        return default
    return round(max(lo, min(hi, num)), 1)


def extract_json_object(raw_text: str) -> dict[str, Any]:
    """Extract the first valid JSON object from an LLM response string."""
    text = raw_text.strip()
    # Strip markdown fences like ```json ... ```
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, flags=re.DOTALL)
    if fence_match:
        text = fence_match.group(1)

    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    # Fallback: locate outermost {...}
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        parsed = json.loads(text[start : end + 1])
        if isinstance(parsed, dict):
            return parsed

    raise ValueError("Model output did not contain a valid JSON object")


def normalize_scan_result(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate and sanitize Vision AI output into the exact contract expected by Go-Wasm."""
    raw_teams = payload.get("teams")
    if not isinstance(raw_teams, list) or len(raw_teams) == 0:
        raise ValueError("No teams detected on the sheet. Try a brighter, clearer photo.")

    default_names = ["Blue Strikers", "Red United"]
    default_colors = ["#2563eb", "#dc2626"]
    cleaned_teams: list[dict[str, Any]] = []

    for idx, team in enumerate(raw_teams[:2]):
        if not isinstance(team, dict):
            continue
        name = str(team.get("name") or default_names[idx]).strip()[:40]
        raw_players = team.get("players") or []
        if not isinstance(raw_players, list):
            raw_players = []

        cleaned_players: list[dict[str, Any]] = []
        for p_idx, p in enumerate(raw_players[:15]):
            if not isinstance(p, dict):
                continue
            raw_name = str(p.get("rawName") or p.get("name") or "").strip()[:50]
            if not raw_name:
                continue

            pos_raw = str(p.get("pos") or p.get("position") or "").upper().strip()
            pos = pos_raw if pos_raw in VALID_POSITIONS else ""

            # Default coordinates nicely inside each team's half if omitted
            default_x = 18.0 + ((p_idx * 23) % 64)
            default_y = 12.0 + (p_idx * 3.2) if idx == 0 else 88.0 - (p_idx * 3.2)

            x = _clamp(p.get("x"), 4.0, 96.0, default_x)
            y = _clamp(p.get("y"), 4.0, 96.0, default_y)

            cleaned_players.append(
                {
                    "rawName": raw_name,
                    "pos": pos,
                    "x": x,
                    "y": y,
                }
            )

        cleaned_teams.append(
            {
                "name": name or default_names[idx],
                "color": default_colors[idx],
                "players": cleaned_players,
            }
        )

    # Ensure we always return exactly 2 teams so the pitch editor works cleanly
    while len(cleaned_teams) < 2:
        i = len(cleaned_teams)
        cleaned_teams.append(
            {
                "name": default_names[i],
                "color": default_colors[i],
                "players": [],
            }
        )

    total_players = sum(len(t["players"]) for t in cleaned_teams)
    if total_players == 0:
        raise ValueError("Could not read any player names from the photo. Please retry with clearer handwriting.")

    return {"teams": cleaned_teams}


def build_vision_messages(image_data_url: str) -> list[dict[str, Any]]:
    """Build OpenAI-compatible multimodal chat messages for Workers AI."""
    return [
        {"role": "system", "content": VISION_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": [
                {"type": "text", "text": VISION_USER_PROMPT},
                {"type": "image_url", "image_url": {"url": image_data_url}},
            ],
        },
    ]
