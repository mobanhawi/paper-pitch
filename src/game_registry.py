"""Multi-game catalog and Durable Object engine dispatch registry."""

from __future__ import annotations

from typing import Any

from gasoos_logic import (
    apply_gasoos_action,
    apply_gasoos_timeout,
    assign_gasoos_seat,
    build_gasoos_public_info,
    build_gasoos_snapshot,
    create_gasoos_state,
    find_gasoos_seat_by_token,
)

GAME_CATALOG: list[dict[str, Any]] = [
    {
        "id": "tashkeela",
        "titleEn": "El Tashkeela",
        "titleAr": "التشكيلة",
        "taglineEn": "Draft legends, outsmart friends, and simulate Cairo derby nights.",
        "taglineAr": "اختار تشكيلتك، العبها بذكاء، وشوف الماتش هيخلص كام.",
        "url": "https://eltashkeela.com",
        "localPath": "/",
        "minPlayers": 1,
        "maxPlayers": 5,
        "modes": ["1v1", "league", "daily", "solo"],
        "status": "live",
        "accent": "#0e6334",
        "banner": "/assets/banner.webp",
        "logo": "/assets/logo.png",
    },
    {
        "id": "gasoos",
        "titleEn": "El Gasoos",
        "titleAr": "الجاسوس",
        "taglineEn": "Everyone knows the Egyptian star except the spy. Interrogate your shilla!",
        "taglineAr": "الكل عارف النجم إلا الجاسوس. حقق مع الشلة واقفشوه قبل ما يهرب!",
        "url": "https://gasoos.mobanhawi.com",
        "localPath": "/gasoos",
        "minPlayers": 3,
        "maxPlayers": 8,
        "modes": ["online", "pass_and_play", "voice", "text"],
        "status": "live",
        "accent": "#c81d25",
        "banner": "/assets/gasoos/banner.webp",
        "logo": "/assets/gasoos/logo.png",
    },
]

_GAME_BY_ID: dict[str, dict[str, Any]] = {g["id"]: g for g in GAME_CATALOG}

_GAME_ENGINES: dict[str, dict[str, Any]] = {
    "gasoos": {
        "create_state": create_gasoos_state,
        "assign_seat": assign_gasoos_seat,
        "find_seat_by_token": find_gasoos_seat_by_token,
        "apply_action": apply_gasoos_action,
        "apply_timeout": apply_gasoos_timeout,
        "build_public_info": build_gasoos_public_info,
        "build_snapshot": build_gasoos_snapshot,
    },
}


def get_game_entry(game_id: str) -> dict[str, Any] | None:
    gid = str(game_id or "").strip().lower()
    entry = _GAME_BY_ID.get(gid)
    return dict(entry) if entry is not None else None


def get_game_engine(game_id: str) -> dict[str, Any] | None:
    gid = str(game_id or "").strip().lower()
    return _GAME_ENGINES.get(gid)
