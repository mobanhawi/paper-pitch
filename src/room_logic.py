"""Pure-Python Live 1v1 Draft Room state machine for El Tashkeela.

Kept free of Cloudflare runtime imports so it can be thoroughly tested with
standard `python3 -m unittest` and reused directly inside the `MatchRoom`
Python Durable Object.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import html
import json
import math
import re
import secrets
import time
import unicodedata
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlsplit, urlunsplit

ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
ROOM_CODE_RE = re.compile(r"^[A-Z2-9]{4,10}$")
SHILLA_CODE_RE = re.compile(r"^[A-Z2-9]{6}$")
MAX_SHILLA_MEMBERS = 40
MAX_SHILLA_FEED = 20
REPORT_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"
REPORT_CODE_RE = re.compile(r"^[a-z0-9]{6,12}$")
REPORT_TOKEN_RE = re.compile(r"^[A-Za-z0-9\-_]+={0,2}$")
MAX_REPORT_TOKEN_LEN = 16_000
CUSTOM_PLAYER_MAX_OVR = 80
CUSTOM_PLAYER_MAX_STAT = 80
CUSTOM_PLAYER_OUTFIELD_STAT = 78
CATALOG_MIN_OVR = 50
CATALOG_MAX_OVR = 95
_CTRL_AND_ANGLE_RE = re.compile(r"[<>\x00-\x1f\x7f]")
_SLUG_RE = re.compile(r"^[a-z0-9_]{0,32}$")

CANONICAL_HOST = "eltashkeela.com"
REDIRECT_LEGACY_HOSTS = frozenset({
    "www.eltashkeela.com",
    "paper-pitch.mobanhawi.com",
})

ALLOWED_TELEMETRY_EVENTS = frozenset({
    "page_view",
    "session_ping",
    "room_created",
    "room_joined",
    "spectator_joined",
    "draft_started",
    "draft_completed",
    "demo_started",
    "manual_started",
    "pool_selected",
    "trump_drawn",
    "trump_played",
    "halftime_adjusted",
    "sim_run",
    "sim_shared",
    "landing_view",
    "first_pick",
    "sim_viewed",
    "daily_completed",
    "daily_shared",
    "rematch_clicked",
    "lang_switched",
    "shilla_created",
    "shilla_joined",
    "shilla_submitted",
    "viewer_chant",
    "choke_pick",
})
ALLOWED_TELEMETRY_MODES = frozenset({"1v1", "solo", "league", "ghost", "daily", "demo", "manual", "home", "about", "faq", "privacy", "guide", "report", "shilla"})
ALLOWED_TELEMETRY_FORMATS = frozenset({"5v5", "11v11"})
ALLOWED_SHARE_CHANNELS = frozenset({"link", "whatsapp", "png"})
ALLOWED_TELEMETRY_SOURCES = frozenset({
    "online",
    "local",
    "pass_play",
    "ai_mo3allem",
    "ai_hafez",
    "ai_3alamy",
    "practice_ai",
})
ALLOWED_TELEMETRY_ROLES = frozenset({"player", "spectator"})
ALLOWED_TELEMETRY_PHASES = frozenset({"lobby", "banning", "drafting", "captain", "ready", "finished"})

DATE_KEY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

ALLOWED_EMOJIS = frozenset({"⚽", "🔥", "🏆", "😱", "👏", "😂", "🇪🇬", "💪"})
VIEWER_CHANTS: dict[str, dict[str, str]] = {
    "ya_lahwy": {
        "emoji": "😱",
        "en": "YA LAHWY! The ahwa crowd just lost it!",
        "ar": "يا لهوي! القهوة اتقلبت دلوقتي!",
    },
    "hato_elkora": {
        "emoji": "⚽",
        "en": "HATO EL KORA! Bring the ball out, we want goals!",
        "ar": "هاتوا الكورة! عايزين جون يا رجالة!",
    },
    "park_bus": {
        "emoji": "🚌",
        "en": "PARK THE BUS! Shut the shop down!",
        "ar": "اركن الأتوبيس! اقفلها بالضبة والمفتاح!",
    },
    "gassed": {
        "emoji": "💨",
        "en": "GASSED! Their legs are completely gone!",
        "ar": "فطسوا! اللياقة خلصت يا كابتن!",
    },
    "qadeya": {
        "emoji": "💥",
        "en": "EL QADEYA MOMKEN! 90th-minute drama incoming!",
        "ar": "القاضية ممكن! الكورة في الـ 90!",
    },
}
VALID_POSITIONS = frozenset({
    "GK", "LB", "CB", "RB", "LWB", "RWB",
    "CDM", "CM", "CAM", "LM", "RM",
    "LW", "RW", "ST", "CF", "LF", "RF", "SS",
})
VALID_TACTICS = frozenset({
    "auto",
    "balanced",
    "park_the_bus",
    "counter_attack",
    "high_press",
    "all_out_attack",
})

VALID_POOLS = (
    "all",
    "egypt",
    "egypt_legends",
    "legends",
    "premier_league",
    "champions_league",
    "la_liga",
    "modern",
)
VALID_POOL_SET = frozenset(VALID_POOLS)

PL_CLUBS = frozenset({
    "arsenal", "arsenal legends", "aston villa", "bournemouth", "brentford", "brighton",
    "burnley", "chelsea", "chelsea legends", "crystal palace", "everton", "fulham",
    "ipswich town", "leeds united", "leicester city", "liverpool", "liverpool legends",
    "manchester city", "manchester city legends", "manchester united", "manchester united legends",
    "newcastle united", "newcastle legends", "nottingham forest", "southampton", "sunderland",
    "tottenham", "west ham", "wolves",
})
LA_LIGA_CLUBS = frozenset({
    "real madrid", "real madrid legends", "barcelona", "barcelona legends",
    "atlético madrid", "atletico madrid", "athletic bilbao", "real sociedad",
    "sevilla", "villarreal", "valencia", "real betis", "girona", "celta vigo",
    "osasuna", "mallorca", "getafe", "rayo vallecano", "espanyol", "alavés", "alaves",
    "las palmas", "levante", "elche", "real oviedo",
})
UCL_EXTRA_CLUBS = frozenset({
    "bayern munich", "bayern munich legends", "borussia dortmund", "bayer leverkusen",
    "rb leipzig", "eintracht frankfurt", "vfb stuttgart", "psg", "as monaco", "lille",
    "olympique marseille", "olympique lyon", "brest", "inter milan", "inter milan legends",
    "ac milan", "ac milan legends", "juventus", "juventus legends", "napoli", "as roma",
    "as roma legends", "atalanta", "bologna", "lazio", "fiorentina", "ajax", "ajax legends",
    "psv eindhoven", "feyenoord", "benfica", "fc porto", "sporting cp", "galatasaray",
    "fenerbahçe", "fenerbahce", "beşiktaş", "besiktas", "club brugge", "celtic", "rangers",
    "rb salzburg", "shakhtar donetsk",
})


def player_matches_pool(player: dict[str, Any] | None, pool: str) -> bool:
    """Return True if player belongs to the given draft pool (exact mirror of frontend predicate)."""
    key = str(pool or "all").strip().lower()
    if not key or key == "all":
        return True
    if not isinstance(player, dict):
        return False
    club = str(player.get("club") or "").strip().lower()
    nation = str(player.get("nation") or player.get("country") or "").strip().lower()
    era = str(player.get("era") or "").strip().lower()
    has_legend_club = "legend" in club
    is_legend = bool((era and era != "modern") or has_legend_club)
    if key == "egypt":
        return nation == "egypt"
    if key == "egypt_legends":
        return nation == "egypt" and is_legend
    if key == "legends":
        return is_legend
    if key == "premier_league":
        return club in PL_CLUBS
    if key == "champions_league":
        return club in PL_CLUBS or club in LA_LIGA_CLUBS or club in UCL_EXTRA_CLUBS
    if key == "la_liga":
        return club in LA_LIGA_CLUBS
    if key == "modern":
        return (not era or era == "modern") and not has_legend_club
    return False


ROLE_BUDGET_SHARES_11V11: dict[str, float] = {
    "FWD": 0.38,
    "MID": 0.29,
    "DEF": 0.24,
    "GK": 0.09,
}


def get_player_budget_price(ovr: Any) -> float:
    """Shared budget price curve matching public/daily.js and src/league_logic.py."""
    try:
        r = int(round(float(ovr)))
    except Exception:
        r = 75
    if r >= 95:
        return 26.0
    if r == 94:
        return 23.0
    if r == 93:
        return 20.0
    if r == 92:
        return 18.0
    if r == 91:
        return 16.0
    if r == 90:
        return 14.0
    if r == 89:
        return 12.5
    if r == 88:
        return 11.0
    if r == 87:
        return 10.0
    if r == 86:
        return 9.0
    if r == 85:
        return 8.0
    if r == 84:
        return 7.0
    if r == 83:
        return 6.0
    if r == 82:
        return 5.0
    if r == 81:
        return 4.5
    if r == 80:
        return 4.0
    if r >= 78:
        return 3.0
    if r >= 75:
        return 2.0
    return 1.0



BAN_DURATION_MS = 20_000
TURN_DURATION_MS = 25_000
CAPTAIN_DURATION_MS = 35_000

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

# Deterministic server-side fallback pool used when a per-turn countdown expires.
AUTO_PICK_POOL: list[dict[str, Any]] = [
    {"id": "hadary", "name": "Essam El-Hadary", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "GK", "ovr": 88, "pac": 56, "sho": 40, "pas": 74, "dri": 58, "def": 55, "phy": 86, "gk": 90, "wiki": "Essam_El-Hadary"},
    {"id": "shenawy", "name": "Mohamed El-Shenawy", "club": "Al Ahly", "nation": "Egypt", "pos": "GK", "ovr": 84, "pac": 54, "sho": 38, "pas": 72, "dri": 55, "def": 52, "phy": 83, "gk": 85, "wiki": "Mohamed_El_Shenawy"},
    {"id": "alisson", "name": "Alisson Becker", "club": "Liverpool", "nation": "Brazil", "pos": "GK", "ovr": 89, "pac": 56, "sho": 40, "pas": 85, "dri": 60, "def": 55, "phy": 82, "gk": 90, "wiki": "Alisson_Becker"},
    {"id": "buffon", "name": "Gianluigi Buffon", "club": "Juventus Legends", "nation": "Italy", "pos": "GK", "ovr": 91, "pac": 50, "sho": 35, "pas": 76, "dri": 54, "def": 52, "phy": 84, "gk": 92, "wiki": "Gianluigi_Buffon"},
    {"id": "moawad", "name": "Sayed Moawad", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "LB", "ovr": 83, "pac": 86, "sho": 70, "pas": 81, "dri": 82, "def": 79, "phy": 76, "gk": 22, "wiki": "Sayed_Moawad"},
    {"id": "maaloul", "name": "Ali Maâloul", "club": "Al Ahly", "nation": "Tunisia", "pos": "LB", "ovr": 83, "pac": 84, "sho": 76, "pas": 85, "dri": 81, "def": 77, "phy": 75, "gk": 20, "wiki": "Ali_Maâloul"},
    {"id": "fatouh", "name": "Ahmed Fatouh", "club": "Zamalek", "nation": "Egypt", "pos": "LB", "ovr": 81, "pac": 83, "sho": 69, "pas": 80, "dri": 80, "def": 78, "phy": 74, "gk": 20, "wiki": "Ahmed_Fatouh"},
    {"id": "rcarlos", "name": "Roberto Carlos", "club": "Real Madrid Legends", "nation": "Brazil", "pos": "LB", "ovr": 91, "pac": 94, "sho": 88, "pas": 85, "dri": 84, "def": 84, "phy": 88, "gk": 20, "wiki": "Roberto_Carlos"},
    {"id": "gomaa", "name": "Wael Gomaa", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "CB", "ovr": 88, "pac": 76, "sho": 52, "pas": 74, "dri": 68, "def": 90, "phy": 90, "gk": 22, "wiki": "Wael_Gomaa"},
    {"id": "hegazi", "name": "Ahmed Hegazi", "club": "Egypt", "nation": "Egypt", "pos": "CB", "ovr": 83, "pac": 72, "sho": 54, "pas": 73, "dri": 66, "def": 84, "phy": 88, "gk": 20, "wiki": "Ahmed_Hegazi"},
    {"id": "abdelmonem", "name": "Mohamed Abdelmonem", "club": "Nice", "nation": "Egypt", "pos": "CB", "ovr": 83, "pac": 80, "sho": 55, "pas": 79, "dri": 75, "def": 84, "phy": 82, "gk": 20, "wiki": "Mohamed_Abdelmonem"},
    {"id": "maldini", "name": "Paolo Maldini", "club": "AC Milan Legends", "nation": "Italy", "pos": "CB", "ovr": 94, "pac": 85, "sho": 58, "pas": 82, "dri": 76, "def": 96, "phy": 86, "gk": 20, "wiki": "Paolo_Maldini"},
    {"id": "vandijk", "name": "Virgil van Dijk", "club": "Liverpool", "nation": "Netherlands", "pos": "CB", "ovr": 90, "pac": 81, "sho": 64, "pas": 79, "dri": 73, "def": 91, "phy": 89, "gk": 20, "wiki": "Virgil_van_Dijk"},
    {"id": "ramos", "name": "Sergio Ramos", "club": "Real Madrid Legends", "nation": "Spain", "pos": "CB", "ovr": 91, "pac": 82, "sho": 74, "pas": 81, "dri": 76, "def": 91, "phy": 90, "gk": 20, "wiki": "Sergio_Ramos"},
    {"id": "fathy", "name": "Ahmed Fathy", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "RB", "ovr": 85, "pac": 84, "sho": 76, "pas": 81, "dri": 78, "def": 84, "phy": 87, "gk": 20, "wiki": "Ahmed_Fathy"},
    {"id": "hany", "name": "Mohamed Hany", "club": "Al Ahly", "nation": "Egypt", "pos": "RB", "ovr": 80, "pac": 82, "sho": 66, "pas": 77, "dri": 76, "def": 79, "phy": 77, "gk": 20, "wiki": "Mohamed_Hany"},
    {"id": "cafu", "name": "Cafu", "club": "AC Milan Legends", "nation": "Brazil", "pos": "RB", "ovr": 92, "pac": 91, "sho": 72, "pas": 85, "dri": 86, "def": 86, "phy": 84, "gk": 20, "wiki": "Cafu"},
    {"id": "hakimi", "name": "Achraf Hakimi", "club": "Paris Saint-Germain", "nation": "Morocco", "pos": "RB", "ovr": 87, "pac": 94, "sho": 75, "pas": 82, "dri": 83, "def": 79, "phy": 80, "gk": 20, "wiki": "Achraf_Hakimi"},
    {"id": "shawky", "name": "Mohamed Shawky", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "CDM", "ovr": 84, "pac": 76, "sho": 75, "pas": 83, "dri": 78, "def": 84, "phy": 85, "gk": 20, "wiki": "Mohamed_Shawky"},
    {"id": "tarekhamed", "name": "Tarek Hamed", "club": "Zamalek Legends", "nation": "Egypt", "pos": "CDM", "ovr": 84, "pac": 76, "sho": 68, "pas": 79, "dri": 74, "def": 86, "phy": 89, "gk": 20, "wiki": "Tarek_Hamed"},
    {"id": "rodri", "name": "Rodri", "club": "Manchester City", "nation": "Spain", "pos": "CDM", "ovr": 91, "pac": 68, "sho": 81, "pas": 89, "dri": 84, "def": 88, "phy": 86, "gk": 20, "wiki": "Rodri_(footballer,_born_1996)"},
    {"id": "kante", "name": "N'Golo Kanté", "club": "Chelsea Legends", "nation": "France", "pos": "CDM", "ovr": 89, "pac": 82, "sho": 68, "pas": 81, "dri": 82, "def": 90, "phy": 87, "gk": 20, "wiki": "N'Golo_Kanté"},
    {"id": "hassan", "name": "Ahmed Hassan", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "CM", "ovr": 88, "pac": 82, "sho": 84, "pas": 87, "dri": 86, "def": 76, "phy": 84, "gk": 20, "wiki": "Ahmed_Hassan"},
    {"id": "emam", "name": "Emam Ashour", "club": "Al Ahly", "nation": "Egypt", "pos": "CM", "ovr": 84, "pac": 84, "sho": 83, "pas": 83, "dri": 84, "def": 75, "phy": 82, "gk": 20, "wiki": "Emam_Ashour"},
    {"id": "modric", "name": "Luka Modrić", "club": "Real Madrid", "nation": "Croatia", "pos": "CM", "ovr": 90, "pac": 74, "sho": 79, "pas": 92, "dri": 90, "def": 74, "phy": 70, "gk": 20, "wiki": "Luka_Modrić"},
    {"id": "iniesta", "name": "Andrés Iniesta", "club": "Barcelona Legends", "nation": "Spain", "pos": "CM", "ovr": 92, "pac": 78, "sho": 78, "pas": 93, "dri": 94, "def": 66, "phy": 68, "gk": 20, "wiki": "Andrés_Iniesta"},
    {"id": "aboutrika", "name": "Mohamed Aboutrika", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "CAM", "ovr": 90, "pac": 80, "sho": 89, "pas": 91, "dri": 91, "def": 56, "phy": 78, "gk": 20, "wiki": "Mohamed_Aboutrika"},
    {"id": "hazem", "name": "Hazem Emam", "club": "Zamalek Legends", "nation": "Egypt", "pos": "CAM", "ovr": 88, "pac": 82, "sho": 83, "pas": 90, "dri": 92, "def": 50, "phy": 72, "gk": 20, "wiki": "Hazem_Emam"},
    {"id": "zidane", "name": "Zinedine Zidane", "club": "Real Madrid Legends", "nation": "France", "pos": "CAM", "ovr": 95, "pac": 81, "sho": 88, "pas": 94, "dri": 96, "def": 66, "phy": 84, "gk": 20, "wiki": "Zinedine_Zidane"},
    {"id": "debruyne", "name": "Kevin De Bruyne", "club": "Manchester City", "nation": "Belgium", "pos": "CAM", "ovr": 90, "pac": 74, "sho": 87, "pas": 94, "dri": 86, "def": 64, "phy": 78, "gk": 20, "wiki": "Kevin_De_Bruyne"},
    {"id": "marmoush", "name": "Omar Marmoush", "club": "Manchester City", "nation": "Egypt", "pos": "LW", "ovr": 86, "pac": 91, "sho": 85, "pas": 82, "dri": 88, "def": 46, "phy": 76, "gk": 18, "wiki": "Omar_Marmoush"},
    {"id": "trezeguet", "name": "Mahmoud Trezeguet", "club": "Egypt", "nation": "Egypt", "pos": "LW", "ovr": 83, "pac": 88, "sho": 80, "pas": 79, "dri": 84, "def": 56, "phy": 78, "gk": 18, "wiki": "Trézéguet_(Egyptian_footballer)"},
    {"id": "ronaldinho", "name": "Ronaldinho", "club": "Barcelona Legends", "nation": "Brazil", "pos": "LW", "ovr": 94, "pac": 91, "sho": 89, "pas": 91, "dri": 97, "def": 42, "phy": 78, "gk": 18, "wiki": "Ronaldinho"},
    {"id": "vinicius", "name": "Vinícius Júnior", "club": "Real Madrid", "nation": "Brazil", "pos": "LW", "ovr": 91, "pac": 96, "sho": 85, "pas": 83, "dri": 95, "def": 34, "phy": 70, "gk": 16, "wiki": "Vinícius_Júnior"},
    {"id": "salah", "name": "Mohamed Salah", "club": "Liverpool", "nation": "Egypt", "pos": "RW", "ovr": 91, "pac": 90, "sho": 90, "pas": 86, "dri": 90, "def": 46, "phy": 78, "gk": 18, "wiki": "Mohamed_Salah"},
    {"id": "zizo", "name": "Ahmed Sayed Zizo", "club": "Zamalek", "nation": "Egypt", "pos": "RW", "ovr": 85, "pac": 87, "sho": 84, "pas": 85, "dri": 86, "def": 54, "phy": 78, "gk": 18, "wiki": "Zizo_(footballer)"},
    {"id": "barakat", "name": "Mohamed Barakat", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "RW", "ovr": 87, "pac": 90, "sho": 83, "pas": 85, "dri": 90, "def": 54, "phy": 74, "gk": 18, "wiki": "Mohamed_Barakat"},
    {"id": "messi", "name": "Lionel Messi", "club": "Inter Miami", "nation": "Argentina", "pos": "RW", "ovr": 90, "pac": 80, "sho": 89, "pas": 90, "dri": 94, "def": 34, "phy": 64, "gk": 18, "wiki": "Lionel_Messi"},
    {"id": "khatib", "name": "Mahmoud El-Khatib", "club": "Al Ahly Legends", "nation": "Egypt", "pos": "ST", "ovr": 91, "pac": 87, "sho": 92, "pas": 86, "dri": 92, "def": 42, "phy": 76, "gk": 18, "wiki": "Mahmoud_El_Khatib"},
    {"id": "hossam", "name": "Hossam Hassan", "club": "Egypt Legends", "nation": "Egypt", "pos": "ST", "ovr": 89, "pac": 86, "sho": 90, "pas": 78, "dri": 84, "def": 48, "phy": 86, "gk": 18, "wiki": "Hossam_Hassan"},
    {"id": "mostafa", "name": "Mostafa Mohamed", "club": "Nantes", "nation": "Egypt", "pos": "ST", "ovr": 83, "pac": 82, "sho": 84, "pas": 74, "dri": 78, "def": 44, "phy": 86, "gk": 18, "wiki": "Mostafa_Mohamed_(footballer)"},
    {"id": "haaland", "name": "Erling Haaland", "club": "Manchester City", "nation": "Norway", "pos": "ST", "ovr": 91, "pac": 89, "sho": 94, "pas": 70, "dri": 81, "def": 45, "phy": 90, "gk": 16, "wiki": "Erling_Haaland"},
    {"id": "mbappe", "name": "Kylian Mbappé", "club": "Real Madrid", "nation": "France", "pos": "ST", "ovr": 92, "pac": 97, "sho": 91, "pas": 82, "dri": 93, "def": 36, "phy": 78, "gk": 14, "wiki": "Kylian_Mbappé"},
]


def get_canonical_redirect_url(url: str) -> str | None:
    """Return canonical https://eltashkeela.com URL for legacy/www hosts or plain HTTP."""
    parts = urlsplit(str(url or ""))
    scheme = (parts.scheme or "").lower()
    host = (parts.hostname or "").lower()
    if host in REDIRECT_LEGACY_HOSTS or (host == CANONICAL_HOST and scheme == "http"):
        return urlunsplit(("https", CANONICAL_HOST, parts.path or "/", parts.query, ""))
    return None


def sanitize_telemetry_event(payload: Any) -> dict[str, Any] | None:
    """Validate and strip telemetry payloads to strict zero-PII fields."""
    if not isinstance(payload, dict):
        return None
    event = str(payload.get("event") or "").strip().lower()
    if event not in ALLOWED_TELEMETRY_EVENTS:
        return None
    mode = str(payload.get("mode") or "1v1").strip().lower()
    if mode not in ALLOWED_TELEMETRY_MODES:
        mode = "1v1"
    lang = str(payload.get("lang") or "en").strip().lower()
    if lang not in {"en", "ar"}:
        lang = "en"
    out: dict[str, Any] = {
        "telemetry": True,
        "event": event,
        "mode": mode,
        "lang": lang,
        "ts": int(time.time() * 1000),
    }
    if "numGames" in payload:
        out["numGames"] = clamp_int(payload.get("numGames"), 1, 10000, 100)
    if "matchNumber" in payload:
        out["matchNumber"] = clamp_int(payload.get("matchNumber"), 1, 999, 1)
    elif "seasonNumber" in payload:
        out["matchNumber"] = clamp_int(payload.get("seasonNumber"), 1, 999, 1)
    if "streak" in payload:
        out["streak"] = clamp_int(payload.get("streak"), 0, 9999, 0)
    if "date" in payload:
        raw_date = str(payload.get("date") or "").strip()
        if DATE_KEY_RE.match(raw_date):
            out["date"] = raw_date
    fmt = str(payload.get("format") or "").strip().lower()
    if fmt in ALLOWED_TELEMETRY_FORMATS:
        out["format"] = fmt
    share_channel = str(payload.get("shareChannel") or "").strip().lower()
    if share_channel in ALLOWED_SHARE_CHANNELS:
        out["shareChannel"] = share_channel
    pool = str(payload.get("pool") or "").strip().lower()
    if pool in VALID_POOL_SET:
        out["pool"] = pool
    trump_card = str(payload.get("trumpCard") or "").strip().lower()
    if trump_card in TRUMP_CARD_IDS:
        out["trumpCard"] = trump_card
    if "budgetCap" in payload and not isinstance(payload.get("budgetCap"), bool):
        out["budgetCap"] = clamp_int(payload.get("budgetCap"), 0, 500, 0)
    source = str(payload.get("source") or "").strip().lower()
    if source in ALLOWED_TELEMETRY_SOURCES:
        out["source"] = source
    role = str(payload.get("role") or "").strip().lower()
    if role in ALLOWED_TELEMETRY_ROLES:
        out["role"] = role
    phase = str(payload.get("phase") or "").strip().lower()
    if phase in ALLOWED_TELEMETRY_PHASES:
        out["phase"] = phase
    if "turnDurationSec" in payload and not isinstance(payload.get("turnDurationSec"), bool):
        out["turnDurationSec"] = clamp_int(payload.get("turnDurationSec"), 0, 120, 0)
    if "warOfNerves" in payload:
        wn_val = payload.get("warOfNerves")
        out["warOfNerves"] = 1 if wn_val in (True, 1, "1", "true", "on") else 0
    tactic = str(payload.get("tactic") or "").strip().lower()
    if tactic in VALID_TACTICS:
        out["tactic"] = tactic
    if "activeDurationSec" in payload:
        out["activeDurationSec"] = round(clamp_float(payload.get("activeDurationSec"), 0.0, 3600.0, 0.0), 1)
    return out


_CLUB_OG_META: dict[str, tuple[str, str, str]] = {
    "ahly": ("Al Ahly", "أهلاوي", "#c81d25"),
    "zamalek": ("Zamalek", "زملكاوي", "#121417"),
    "egypt": ("Egypt NT", "منتخب مصر", "#0e6334"),
    "neutral": ("Neutral", "محايد", "#1b499b"),
}


def _clean_svg_text(value: Any, max_len: int, fallback: str = "") -> str:
    raw = re.sub(r"[\x00-\x1f\x7f]+", " ", str(value if value is not None else ""))
    compact = re.sub(r"\s+", " ", raw).strip()[:max_len]
    return html.escape(compact or fallback, quote=True)


def render_squad_og_svg(params: dict[str, Any]) -> str:
    """Render a pure-SVG 1200x630 Cairo Matchday Print OG preview card.

    All dynamic parameters are strictly sanitized and XML/HTML-escaped with
    zero external font or image requests.
    """
    p = params if isinstance(params, dict) else {}
    lang = "ar" if str(p.get("lang") or "en").strip().lower() == "ar" else "en"
    is_ar = lang == "ar"

    default_title = "تشكيلة الأحلام" if is_ar else "Dream Matchday XI"
    title = _clean_svg_text(p.get("title"), 38, default_title)
    formation = _clean_svg_text(p.get("formation"), 12, "4-3-3")
    att_val = clamp_int(p.get("att"), 0, 99, 85)
    def_val = clamp_int(p.get("def"), 0, 99, 84)

    raw_club = str(p.get("club") or "").strip()
    club_key = raw_club.lower()
    club_badge_svg = ""
    if club_key in _CLUB_OG_META:
        label_en, label_ar, club_color = _CLUB_OG_META[club_key]
        club_text = html.escape(label_ar if is_ar else label_en, quote=True)
        club_badge_svg = (
            f'<g transform="translate(88, 224)">'
            f'<rect x="0" y="0" width="210" height="36" rx="6" fill="{club_color}" stroke="#121417" stroke-width="2.5"/>'
            f'<text x="105" y="24" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="#fcf9f2">{club_text}</text>'
            f'</g>'
        )
    elif raw_club:
        club_text = _clean_svg_text(raw_club, 22, "")
        if club_text:
            club_badge_svg = (
                f'<g transform="translate(88, 224)">'
                f'<rect x="0" y="0" width="260" height="36" rx="6" fill="#e8e0ce" stroke="#121417" stroke-width="2.5"/>'
                f'<text x="130" y="24" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="#121417">{club_text}</text>'
                f'</g>'
            )

    raw_date = str(p.get("date") or "").strip()
    date_label = html.escape(raw_date, quote=True) if DATE_KEY_RE.match(raw_date) else "MATCHDAY EDITION"
    title_dir = 'direction="rtl" unicode-bidi="plaintext"' if is_ar else ""
    att_label = "هجوم" if is_ar else "ATT CHEM"
    def_label = "دفاع" if is_ar else "DEF CHEM"
    form_label = "الخطة" if is_ar else "FORMATION"
    kicker = "ورقة ماتش القاهرة · التشكيلة" if is_ar else "CAIRO MATCHDAY PRINT"

    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="El Tashkeela Squad Preview">'
        '<rect x="0" y="0" width="1200" height="630" fill="#f3ede0"/>'
        # Outer newsprint card with crisp ink drop shadow
        '<rect x="40" y="38" width="1128" height="560" rx="10" fill="#121417"/>'
        '<rect x="32" y="30" width="1128" height="560" rx="10" fill="#fcf9f2" stroke="#121417" stroke-width="4"/>'
        # Subtle editorial rules
        '<line x1="64" y1="126" x2="1128" y2="126" stroke="#121417" stroke-width="3"/>'
        '<line x1="64" y1="134" x2="1128" y2="134" stroke="#cfc5b0" stroke-width="2"/>'
        # Masthead
        '<rect x="64" y="54" width="52" height="52" rx="8" fill="#0e6334" stroke="#121417" stroke-width="3"/>'
        '<circle cx="90" cy="80" r="16" fill="none" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="90" cy="80" r="4" fill="#eab308"/>'
        '<text x="132" y="84" font-family="Georgia, system-ui, sans-serif" font-size="30" font-weight="900" letter-spacing="1" fill="#121417">EL TASHKEELA · التشكيلة</text>'
        f'<text x="132" y="108" font-family="system-ui, sans-serif" font-size="14" font-weight="700" letter-spacing="1.6" fill="#666c75">{kicker}</text>'
        '<rect x="920" y="58" width="208" height="44" rx="6" fill="#fef3c7" stroke="#121417" stroke-width="2.5"/>'
        f'<text x="1024" y="86" text-anchor="middle" font-family="monospace, system-ui, sans-serif" font-size="15" font-weight="800" fill="#121417">{date_label}</text>'
        # Left column: Squad Title, Club Badge, Chem Boxes
        '<rect x="64" y="160" width="676" height="394" rx="10" fill="#f3ede0" stroke="#cfc5b0" stroke-width="2"/>'
        f'<text x="88" y="202" font-family="system-ui, sans-serif" font-size="15" font-weight="800" letter-spacing="1.5" fill="#0e6334">{form_label}: {formation}</text>'
        f'{club_badge_svg}'
        f'<text x="88" y="318" font-family="Georgia, system-ui, sans-serif" font-size="44" font-weight="900" fill="#121417" {title_dir}>{title}</text>'
        # ATT Chem box
        '<g transform="translate(88, 354)">'
        '<rect x="4" y="4" width="194" height="98" rx="8" fill="#121417"/>'
        '<rect x="0" y="0" width="194" height="98" rx="8" fill="#e6eefc" stroke="#121417" stroke-width="3"/>'
        f'<text x="97" y="30" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" letter-spacing="1.2" fill="#1b499b">{att_label}</text>'
        f'<text x="97" y="78" text-anchor="middle" font-family="monospace, system-ui, sans-serif" font-size="44" font-weight="900" fill="#121417">{att_val}</text>'
        '</g>'
        # DEF Chem box
        '<g transform="translate(304, 354)">'
        '<rect x="4" y="4" width="194" height="98" rx="8" fill="#121417"/>'
        '<rect x="0" y="0" width="194" height="98" rx="8" fill="#fce8e9" stroke="#121417" stroke-width="3"/>'
        f'<text x="97" y="30" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" letter-spacing="1.2" fill="#c81d25">{def_label}</text>'
        f'<text x="97" y="78" text-anchor="middle" font-family="monospace, system-ui, sans-serif" font-size="44" font-weight="900" fill="#121417">{def_val}</text>'
        '</g>'
        # Formation pill box
        '<g transform="translate(520, 354)">'
        '<rect x="4" y="4" width="194" height="98" rx="8" fill="#121417"/>'
        '<rect x="0" y="0" width="194" height="98" rx="8" fill="#fef3c7" stroke="#121417" stroke-width="3"/>'
        f'<text x="97" y="30" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" letter-spacing="1.2" fill="#3b4048">{form_label}</text>'
        f'<text x="97" y="75" text-anchor="middle" font-family="monospace, system-ui, sans-serif" font-size="34" font-weight="900" fill="#121417">{formation}</text>'
        '</g>'
        # Bottom CTA bar inside left column (Cairo Turf Emerald + Cream ink, matching PNG receipts)
        '<rect x="92" y="484" width="626" height="52" rx="8" fill="#121417"/>'
        '<rect x="88" y="480" width="626" height="52" rx="8" fill="#0e6334" stroke="#121417" stroke-width="3"/>'
        '<text x="401" y="514" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="800" fill="#fcf9f2">Beat This XI · تقدر تكسب التشكيلة دي؟</text>'
        # Right column: Pure SVG Cairo Turf Mini-Pitch
        '<g transform="translate(768, 160)">'
        '<rect x="5" y="5" width="360" height="394" rx="10" fill="#121417"/>'
        '<rect x="0" y="0" width="360" height="394" rx="10" fill="#0e6334" stroke="#121417" stroke-width="3.5"/>'
        '<rect x="0" y="44" width="360" height="44" fill="#13743e"/>'
        '<rect x="0" y="132" width="360" height="44" fill="#13743e"/>'
        '<rect x="0" y="220" width="360" height="44" fill="#13743e"/>'
        '<rect x="0" y="308" width="360" height="44" fill="#13743e"/>'
        '<rect x="18" y="18" width="324" height="358" fill="none" stroke="#fcf9f2" stroke-opacity="0.82" stroke-width="2.5"/>'
        '<line x1="18" y1="197" x2="342" y2="197" stroke="#fcf9f2" stroke-opacity="0.82" stroke-width="2.5"/>'
        '<circle cx="180" cy="197" r="40" fill="none" stroke="#fcf9f2" stroke-opacity="0.82" stroke-width="2.5"/>'
        '<rect x="96" y="18" width="168" height="58" fill="none" stroke="#fcf9f2" stroke-opacity="0.82" stroke-width="2.5"/>'
        '<rect x="96" y="318" width="168" height="58" fill="none" stroke="#fcf9f2" stroke-opacity="0.82" stroke-width="2.5"/>'
        # Tactical chemistry link lines
        '<line x1="180" y1="342" x2="122" y2="274" stroke="#eab308" stroke-width="3" opacity="0.85"/>'
        '<line x1="180" y1="342" x2="238" y2="274" stroke="#eab308" stroke-width="3" opacity="0.85"/>'
        '<line x1="122" y1="274" x2="180" y2="197" stroke="#fcf9f2" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.85"/>'
        '<line x1="238" y1="274" x2="180" y2="197" stroke="#fcf9f2" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.85"/>'
        '<line x1="180" y1="197" x2="92" y2="112" stroke="#eab308" stroke-width="3" opacity="0.9"/>'
        '<line x1="180" y1="197" x2="268" y2="112" stroke="#eab308" stroke-width="3" opacity="0.9"/>'
        '<line x1="92" y1="112" x2="180" y2="76" stroke="#eab308" stroke-width="3" opacity="0.9"/>'
        '<line x1="268" y1="112" x2="180" y2="76" stroke="#eab308" stroke-width="3" opacity="0.9"/>'
        # 11 schematic player tokens (4-3-3)
        '<circle cx="180" cy="342" r="14" fill="#eab308" stroke="#121417" stroke-width="2.5"/>'
        '<circle cx="64" cy="274" r="13" fill="#c81d25" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="132" cy="284" r="13" fill="#c81d25" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="228" cy="284" r="13" fill="#c81d25" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="296" cy="274" r="13" fill="#c81d25" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="104" cy="197" r="13" fill="#1b499b" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="180" cy="212" r="13" fill="#1b499b" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="256" cy="197" r="13" fill="#1b499b" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="84" cy="112" r="13" fill="#c81d25" stroke="#fcf9f2" stroke-width="2.5"/>'
        '<circle cx="180" cy="76" r="14" fill="#c81d25" stroke="#eab308" stroke-width="3"/>'
        '<circle cx="276" cy="112" r="13" fill="#c81d25" stroke="#fcf9f2" stroke-width="2.5"/>'
        '</g>'
        '</svg>'
    )


def normalize_telemetry_path(path: str) -> str:
    """Bucket request paths to low-cardinality routes without room codes or query strings."""
    clean = urlsplit(str(path or "")).path.strip().lower()
    if not clean or clean == "/":
        return "/"
    if len(clean) > 1 and clean.endswith("/"):
        clean = clean.rstrip("/")
    if clean in {"/about", "/faq", "/privacy", "/guide"}:
        return clean
    if clean == "/room" or clean.startswith("/room/"):
        return "/room"
    if clean == "/league" or clean.startswith("/league/"):
        return "/league"
    if clean == "/r" or clean.startswith("/r/"):
        return "/r"
    if clean == "/shilla" or clean.startswith("/shilla/"):
        return "/shilla"
    if clean == "/api" or clean.startswith("/api/"):
        return "/api"
    return ""


def normalize_referrer_source(referer: str) -> str:
    """Extract only a sanitized referrer hostname (no path, query, or PII)."""
    raw = str(referer or "").strip()
    if not raw:
        return "direct"
    host = (urlsplit(raw).hostname or "").strip().lower()
    if host.startswith("www."):
        host = host[4:]
    if not host or host == CANONICAL_HOST or host in REDIRECT_LEGACY_HOSTS:
        return "direct"
    sanitized = re.sub(r"[^a-z0-9.-]+", "", host)[:40]
    return sanitized or "direct"


def classify_device_bucket(user_agent: str) -> str:
    ua = str(user_agent or "").lower()
    if not ua:
        return "unk"
    if any(k in ua for k in ("bot", "crawler", "spider", "headless", "curl/", "python-")):
        return "bot"
    if any(k in ua for k in ("ipad", "tablet", "silk/")):
        return "tab"
    if any(k in ua for k in ("mobi", "iphone", "android", "windows phone")):
        return "mob"
    return "desk"


def sanitize_city(city: str) -> str:
    raw = re.sub(r"[\x00-\x1f\x7f|]+", " ", str(city or ""))
    return re.sub(r"\s+", " ", raw).strip()[:40]


def compute_daily_visitor_id(ip: str, user_agent: str, *, salt: str = "", date_key: str = "") -> str:
    """Return a non-reversible daily-rotating 16-char HMAC-SHA256 visitor hash (zero raw PII)."""
    if not ip and not user_agent:
        return ""
    dk = date_key if DATE_KEY_RE.match(str(date_key or "")) else datetime.now(timezone.utc).strftime("%Y-%m-%d")
    secret_key = f"eltashkeela-telemetry:{dk}:{salt}".encode("utf-8")
    msg = f"{str(ip or '').strip()}|{str(user_agent or '').strip()[:160]}".encode("utf-8")
    return hmac.new(secret_key, msg, hashlib.sha256).hexdigest()[:16]


def build_analytics_datapoint(
    record: dict[str, Any],
    *,
    country: str = "",
    path: str = "",
    detail: str = "",
    visitor_id: str = "",
    city: str = "",
    device: str = "",
    referrer: str = "",
) -> dict[str, Any]:
    """Format a sanitized event into a Cloudflare Workers Analytics Engine 9-blob / 3-double data point."""
    raw_country = str(country or "").strip().upper()
    clean_country = raw_country if re.fullmatch(r"[A-Z]{2}", raw_country) else ""
    clean_vid = str(visitor_id or "").strip().lower()[:16]
    if clean_vid and not re.fullmatch(r"[0-9a-f]{1,16}", clean_vid):
        clean_vid = ""
    clean_city = sanitize_city(city)
    dev_val = str(device or "").strip().lower()
    if dev_val not in {"mob", "tab", "desk", "bot", "unk"}:
        dev_val = ""
    ref_val = re.sub(r"[^a-z0-9._-]+", "", str(referrer or "").strip().lower())[:40]
    pool_val = str(record.get("pool") or "")
    trump_val = str(record.get("trumpCard") or "")
    ch_val = str(record.get("shareChannel") or "")
    cap_val = str(record["budgetCap"]) if "budgetCap" in record else ""
    src_val = str(record.get("source") or "")
    role_val = str(record.get("role") or "")
    phase_val = str(record.get("phase") or "")
    td_val = str(record["turnDurationSec"]) if "turnDurationSec" in record else ""
    wn_val = str(record["warOfNerves"]) if "warOfNerves" in record else ""
    tac_val = str(record.get("tactic") or "")

    # Collision-free pipe-delimited kv bag: keep t= for trumpCard, r= for referrer, tac= for tactic, td= for turn duration (s)
    parts: list[str] = []
    for k, v in (
        ("d", dev_val),
        ("r", ref_val),
        ("p", pool_val),
        ("t", trump_val),
        ("c", ch_val),
        ("b", cap_val),
        ("s", src_val),
        ("role", role_val),
        ("ph", phase_val),
        ("td", td_val),
        ("wn", wn_val),
        ("tac", tac_val),
    ):
        if v != "":
            parts.append(f"{k}={v}")
    blob9 = f"|{'|'.join(parts)}|" if parts else ""

    extra_detail = str(detail or record.get("format") or record.get("tactic") or record.get("shareChannel") or "")[:40]
    event = str(record.get("event") or "")
    mode = str(record.get("mode") or "")
    return {
        "blobs": [
            event,
            mode,
            str(record.get("lang") or "en"),
            clean_country,
            normalize_telemetry_path(path),
            extra_detail,
            clean_vid,
            clean_city,
            blob9,
        ],
        "doubles": [
            float(record.get("numGames") or 0),
            float(record.get("matchNumber") or 0),
            float(record.get("activeDurationSec") or 0),
        ],
        "indexes": [
            f"{event}:{mode}"[:96],
        ],
    }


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


_ERA_SUFFIX_RE = re.compile(r"\s*\([^)]*\)\s*$")


def normalize_player_base_key(text: str) -> str:
    """Normalize a player's name with trailing era/club parentheticals stripped."""
    stripped = _ERA_SUFFIX_RE.sub("", str(text or "")).strip()
    return normalize_key(stripped)


def clamp_float(value: Any, lo: float, hi: float, default: float) -> float:
    if isinstance(value, bool):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(num):
        return default
    return max(lo, min(hi, num))


def clamp_int(value: Any, lo: int, hi: int, default: int) -> int:
    return int(round(clamp_float(value, float(lo), float(hi), float(default))))


def random_seed() -> int:
    return secrets.randbelow(2_000_000_000) + 1


def seat_to_team_idx(role: str) -> int:
    return 0 if role == "blue" else 1


def sanitize_team_name(name: Any, fallback: str) -> str:
    stripped = _CTRL_AND_ANGLE_RE.sub("", str(name or ""))
    clean = re.sub(r"\s+", " ", stripped.strip())[:28]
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


def _get_next_open_draft_slot(room: dict[str, Any]) -> dict[str, Any] | None:
    """Slot-aware draft turn picker so mid-draft Steal/Trap cards never create 12-player or 10-player XIs."""
    teams = room.get("teams") or []
    if len(teams) < 2:
        return None
    blue_cnt = len(teams[0].get("players") or [])
    red_cnt = len(teams[1].get("players") or [])
    if blue_cnt >= len(DRAFT_ROUNDS) and red_cnt >= len(DRAFT_ROUNDS):
        return None
    # Start with standard schedule seat, then enforce team needing a player if either hit 11
    sched = get_draft_slot(room.get("draftStep", 0), room.get("firstPickRole", "red"))
    if sched and len(teams[sched["teamIdx"]].get("players") or []) < len(DRAFT_ROUNDS):
        seat = sched["seat"]
        team_idx = sched["teamIdx"]
    else:
        # Whichever team has fewer players gets the next turn
        if red_cnt <= blue_cnt and red_cnt < len(DRAFT_ROUNDS):
            seat, team_idx = "red", 1
        elif blue_cnt < len(DRAFT_ROUNDS):
            seat, team_idx = "blue", 0
        else:
            seat, team_idx = "red", 1
    existing_pos = [
        str(p.get("assignedPos") or p.get("pos") or "").upper()
        for p in teams[team_idx].get("players") or []
    ]
    # Find the first DRAFT_ROUNDS slot not yet covered by remaining count of assigned positions
    remaining = list(existing_pos)
    chosen_rnd = None
    for rnd in DRAFT_ROUNDS:
        rp = rnd["pos"].upper()
        if rp in remaining:
            remaining.remove(rp)
        else:
            chosen_rnd = rnd
            break
    if chosen_rnd is None:
        chosen_rnd = DRAFT_ROUNDS[min(len(DRAFT_ROUNDS) - 1, len(teams[team_idx].get("players") or []))]
    return {
        "step": int(room.get("draftStep", 0)),
        "seat": seat,
        "teamIdx": team_idx,
        "pos": chosen_rnd["pos"],
        "role": chosen_rnd["role"],
        "x": chosen_rnd["x"],
        "y": chosen_rnd["yBlue"] if team_idx == 0 else chosen_rnd["yRed"],
        "label": chosen_rnd["label"],
    }


def get_series_label(match_number: int, series: dict[str, Any] | None = None) -> dict[str, str]:
    """Return automatic bilingual series escalation label for Match 1, 2, and 3+."""
    n = max(1, int(match_number or 1))
    if n == 1:
        return {"key": "first_leg", "en": "First Leg", "ar": "ماتش الذهاب"}
    if n == 2:
        return {"key": "return_leg", "en": "Return Leg", "ar": "ماتش الإياب"}
    s = series or {}
    if int(s.get("redWins", 0)) == int(s.get("blueWins", 0)):
        return {"key": "decider", "en": "Decider", "ar": "الماتش الفاصل"}
    return {"key": "derby", "en": "Derby / Decider", "ar": "ديربي / حسم السلسلة"}


def sanitize_player(
    raw: Any, fallback_pos: str, fallback_x: float, fallback_y: float
) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    name = _CTRL_AND_ANGLE_RE.sub("", str(raw.get("name") or raw.get("rawName") or "")).strip()[:48]
    if not name:
        return None

    assigned_raw = str(raw.get("assignedPos") or raw.get("pos") or fallback_pos).upper()
    assigned_pos = assigned_raw if assigned_raw in VALID_POSITIONS else fallback_pos
    natural_raw = str(raw.get("naturalPos") or assigned_pos).upper()
    natural_pos = natural_raw if natural_raw in VALID_POSITIONS else assigned_pos

    is_custom = bool(raw.get("isCustom", False))
    if is_custom:
        ovr = CUSTOM_PLAYER_MAX_OVR
        pac = sho = pas = dri = dfn = phy = CUSTOM_PLAYER_OUTFIELD_STAT
        gk = CUSTOM_PLAYER_MAX_OVR if assigned_pos == "GK" else 30
        club = "Custom"
        nation = ""
    else:
        ovr = clamp_int(raw.get("ovr"), CATALOG_MIN_OVR, CATALOG_MAX_OVR, 80)
        pac = clamp_int(raw.get("pac"), 25, 99, ovr)
        sho = clamp_int(raw.get("sho"), 25, 99, ovr)
        pas = clamp_int(raw.get("pas"), 25, 99, ovr)
        dri = clamp_int(raw.get("dri"), 25, 99, ovr)
        dfn = clamp_int(raw.get("def"), 25, 99, ovr)
        phy = clamp_int(raw.get("phy"), 25, 99, ovr)
        gk = clamp_int(raw.get("gk"), 25, 99, ovr if assigned_pos == "GK" else 30)
        club = _CTRL_AND_ANGLE_RE.sub("", str(raw.get("club") or "World Football")).strip()[:48] or "World Football"
        nation = _CTRL_AND_ANGLE_RE.sub("", str(raw.get("nation") or raw.get("country") or "")).strip()[:32]

    player: dict[str, Any] = {
        "id": f"p_{secrets.token_hex(6)}",
        "rawName": _CTRL_AND_ANGLE_RE.sub("", str(raw.get("rawName") or name)).strip()[:48] or name,
        "name": name,
        "club": club,
        "nation": nation,
        "naturalPos": natural_pos,
        "assignedPos": assigned_pos,
        "role": role_for_pos(assigned_pos),
        "ovr": ovr,
        "pac": pac,
        "sho": sho,
        "pas": pas,
        "dri": dri,
        "def": dfn,
        "phy": phy,
        "gk": gk,
        "wiki": "" if is_custom else str(raw.get("wiki") or "").strip()[:120],
        "x": round(clamp_float(raw.get("x"), 5.0, 95.0, fallback_x), 1),
        "y": round(clamp_float(raw.get("y"), 5.0, 95.0, fallback_y), 1),
        "isCustom": is_custom,
        "isCaptain": bool(raw.get("isCaptain", False)),
    }
    if not is_custom and raw.get("era"):
        clean_era = _CTRL_AND_ANGLE_RE.sub("", str(raw.get("era"))).strip()[:24]
        if clean_era:
            player["era"] = clean_era
    img = raw.get("img")
    if isinstance(img, str):
        clean_img = img.strip()
        if clean_img.startswith("/assets/") and ".." not in clean_img and not re.search(r"\s", clean_img):
            player["img"] = clean_img[:300]
    return player


def _sanitize_ban_entry(raw: Any, by_role: str) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    name = str(raw.get("name") or raw.get("rawName") or "").strip()[:48]
    if not name:
        return None
    return {
        "id": str(raw.get("id") or normalize_key(name))[:64],
        "name": name,
        "wiki": str(raw.get("wiki") or "").strip()[:120],
        "pos": str(raw.get("pos") or raw.get("assignedPos") or "").upper()[:6],
        "ovr": clamp_int(raw.get("ovr"), 40, 99, 85),
        "by": by_role,
    }


TRUMP_CARD_IDS = (
    "daght",
    "a3sabo",
    "khatf",
    "hakam",
    "spy",
    "armband",
    "sack_coach",
    "neutral_ground",
)

COACH_META: dict[str, tuple[str, str]] = {
    "hassan_shehata": ("Hassan Shehata", "counter_attack"),
    "mahmoud_el_gohary": ("Mahmoud El-Gohary", "park_the_bus"),
    "manuel_jose": ("Manuel José", "all_out_attack"),
    "hossam_hassan": ("Hossam Hassan", "high_press"),
    "marcel_koller": ("Marcel Koller", "high_press"),
    "pitso_mosimane": ("Pitso Mosimane", "counter_attack"),
    "jesualdo_ferreira": ("Jesualdo Ferreira", "balanced"),
    "jose_gomes": ("José Gomes", "high_press"),
    "christian_gross": ("Christian Gross", "balanced"),
    "krunoslav_jurcic": ("Krunoslav Jurčić", "high_press"),
    "ehab_galal": ("Ehab Galal", "high_press"),
    "hector_cuper": ("Héctor Cúper", "park_the_bus"),
    "pep_guardiola": ("Pep Guardiola", "high_press"),
    "alex_ferguson": ("Sir Alex Ferguson", "all_out_attack"),
    "arsene_wenger": ("Arsène Wenger", "all_out_attack"),
    "jurgen_klopp": ("Jürgen Klopp", "high_press"),
    "arne_slot": ("Arne Slot", "high_press"),
    "mikel_arteta": ("Mikel Arteta", "high_press"),
    "unai_emery": ("Unai Emery", "counter_attack"),
    "claudio_ranieri": ("Claudio Ranieri", "counter_attack"),
    "carlo_ancelotti": ("Carlo Ancelotti", "balanced"),
    "zinedine_zidane": ("Zinedine Zidane", "all_out_attack"),
    "diego_simeone": ("Diego Simeone", "park_the_bus"),
    "johan_cruyff": ("Johan Cruyff", "all_out_attack"),
    "hansi_flick": ("Hansi Flick", "high_press"),
    "xabi_alonso": ("Xabi Alonso", "high_press"),
    "jose_mourinho": ("José Mourinho", "park_the_bus"),
    "arrigo_sacchi": ("Arrigo Sacchi", "high_press"),
    "fabio_capello": ("Fabio Capello", "park_the_bus"),
    "antonio_conte": ("Antonio Conte", "counter_attack"),
    "simone_inzaghi": ("Simone Inzaghi", "balanced"),
    "massimiliano_allegri": ("Massimiliano Allegri", "park_the_bus"),
    "lionel_scaloni": ("Lionel Scaloni", "balanced"),
    "didier_deschamps": ("Didier Deschamps", "counter_attack"),
    "vicente_del_bosque": ("Vicente del Bosque", "balanced"),
    "luis_enrique": ("Luis Enrique", "high_press"),
    "jupp_heynckes": ("Jupp Heynckes", "all_out_attack"),
    "mario_zagallo": ("Mário Zagallo", "all_out_attack"),
}

SACK_COACH_POOL = tuple(COACH_META.keys())

NEUTRAL_STADIUM_POOL = (
    "borg_el_arab", "al_salam", "air_defense", "ismailia_stadium",
    "wembley", "anfield", "old_trafford", "etihad", "emirates",
    "stamford_bridge", "bernabeu", "camp_nou", "metropolitano",
    "san_siro", "allianz_turin", "stadio_maradona", "allianz_arena",
    "signal_iduna", "parc_des_princes", "maracana", "monumental",
)


def _shuffled_trump_deck() -> list[str]:
    deck = list(TRUMP_CARD_IDS)
    # Fisher-Yates using cryptographic secrets.randbelow; deal 4 face-down cards from the 8-card deck
    for i in range(len(deck) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        deck[i], deck[j] = deck[j], deck[i]
    return deck[:4]


def _make_trump_state() -> dict[str, Any]:
    return {
        "decks": {
            "red": _shuffled_trump_deck(),
            "blue": _shuffled_trump_deck(),
        },
        "red": {"cardId": None, "used": False, "spyIntel": False},
        "blue": {"cardId": None, "used": False, "spyIntel": False},
        "lastEvent": None,
    }


def _ensure_room_defaults(room: dict[str, Any]) -> None:
    """Backfill fields for rooms persisted before v1.1 hardening."""
    if "turnDurationMs" not in room:
        room["turnDurationMs"] = TURN_DURATION_MS
    if "turnDeadline" not in room:
        room["turnDeadline"] = None
    if "pendingBans" not in room:
        room["pendingBans"] = {"red": None, "blue": None}
    if "bans" not in room:
        room["bans"] = []
    if "trumpCards" not in room:
        room["trumpCards"] = _make_trump_state()
    if "forceNeutralVenue" not in room:
        room["forceNeutralVenue"] = False
    if "series" not in room:
        room["series"] = {
            "redWins": 0,
            "blueWins": 0,
            "draws": 0,
            "defendingChamp": None,
            "reportedMatches": {},
        }
    if room.get("draftPool") not in VALID_POOL_SET:
        room["draftPool"] = "all"
    if "budgetCap" not in room:
        room["budgetCap"] = 0
    if "warOfNerves" not in room:
        room["warOfNerves"] = True
    if not isinstance(room.get("chokeVotes"), dict):
        room["chokeVotes"] = {}
    for team in room.get("teams", []):
        if "captainId" not in team:
            team["captainId"] = None
        if team.get("tactic") not in VALID_TACTICS:
            team["tactic"] = "auto"
        mgr = str(team.get("manager") or "").strip().lower()
        team["manager"] = mgr if _SLUG_RE.match(mgr) else ""
        std = str(team.get("stadium") or "").strip().lower()
        team["stadium"] = std if _SLUG_RE.match(std) else ""


def _normalize_room_budget(raw: Any) -> int:
    val = clamp_int(raw, 0, 200, 0)
    return val if val in {0, 100, 120, 150} else 0


def _normalize_room_timer_ms(raw: Any, default_ms: int = TURN_DURATION_MS) -> int:
    if raw is None or isinstance(raw, bool):
        return default_ms
    try:
        ms = int(raw)
    except (TypeError, ValueError):
        return default_ms
    if ms <= 0:
        return 0
    return clamp_int(ms, 5_000, 120_000, default_ms)


def create_room_state(
    code: str,
    *,
    host_team_name: str | None = None,
    num_games: int = 100,
    turn_duration_ms: int = TURN_DURATION_MS,
    draft_pool: str = "all",
    budget_cap: int = 0,
    war_of_nerves: bool = True,
    now_ms: int | None = None,
) -> dict[str, Any]:
    ts = int(now_ms if now_ms is not None else time.time() * 1000)
    pool = str(draft_pool or "all").strip().lower()
    if pool not in VALID_POOL_SET:
        pool = "all"
    return {
        "code": code,
        "phase": "lobby",
        "createdAt": ts,
        "updatedAt": ts,
        "firstPickRole": "red",
        "draftStep": 0,
        "draftPool": pool,
        "budgetCap": _normalize_room_budget(budget_cap),
        "warOfNerves": bool(war_of_nerves),
        "numGames": clamp_int(num_games, 1, 10000, 100),
        "dynamicElo": True,
        "seed": None,
        "matchNumber": 1,
        "turnDurationMs": _normalize_room_timer_ms(turn_duration_ms, TURN_DURATION_MS),
        "turnDeadline": None,
        "pendingBans": {"red": None, "blue": None},
        "bans": [],
        "trumpCards": _make_trump_state(),
        "chokeVotes": {},
        "series": {
            "redWins": 0,
            "blueWins": 0,
            "draws": 0,
            "defendingChamp": None,
            "reportedMatches": {},
        },
        "seats": {
            "red": None,
            "blue": None,
        },
        "teams": [
            {"name": "Blue Squad", "color": "#1246a0", "captainId": None, "tactic": "auto", "manager": "", "stadium": "", "players": []},
            {"name": sanitize_team_name(host_team_name, "Red Squad"), "color": "#d43232", "captainId": None, "tactic": "auto", "manager": "", "stadium": "", "players": []},
        ],
        "history": [],
    }


def _now(now_ms: int | None = None) -> int:
    return int(now_ms if now_ms is not None else time.time() * 1000)


def _enter_banning_phase(room: dict[str, Any], now_ms: int | None = None) -> None:
    ts = _now(now_ms)
    room["phase"] = "banning"
    room["pendingBans"] = {"red": None, "blue": None}
    room["bans"] = []
    room["turnDeadline"] = ts + BAN_DURATION_MS


def _enter_drafting_phase(room: dict[str, Any], now_ms: int | None = None) -> None:
    ts = _now(now_ms)
    room["phase"] = "drafting"
    dur = int(room.get("turnDurationMs") if room.get("turnDurationMs") is not None else TURN_DURATION_MS)
    room["turnDeadline"] = (ts + dur) if dur > 0 else None


def _enter_captain_phase(room: dict[str, Any], now_ms: int | None = None) -> None:
    ts = _now(now_ms)
    room["phase"] = "captain"
    room["turnDeadline"] = ts + CAPTAIN_DURATION_MS
    for team in room["teams"]:
        team["captainId"] = None
        for p in team["players"]:
            p["isCaptain"] = False


def _finalize_bans_and_start_draft(room: dict[str, Any], now_ms: int | None = None) -> None:
    pending = room.get("pendingBans") or {}
    revealed: list[dict[str, Any]] = []
    seen_keys: set[str] = set()
    for role in ("red", "blue"):
        entry = pending.get(role)
        if isinstance(entry, dict) and not entry.get("skipped") and entry.get("name"):
            key = normalize_key(entry.get("wiki") or entry.get("name") or "")
            if key and key not in seen_keys:
                seen_keys.add(key)
                revealed.append(entry)
    room["bans"] = revealed
    _enter_drafting_phase(room, now_ms=now_ms)


def _auto_assign_missing_captains(room: dict[str, Any]) -> None:
    for team in room["teams"]:
        if team.get("captainId") or not team["players"]:
            continue
        # Deterministic: pick highest OVR player (ties broken by first index)
        best = max(team["players"], key=lambda p: (int(p.get("ovr", 0)), -team["players"].index(p)))
        team["captainId"] = best["id"]
        for p in team["players"]:
            p["isCaptain"] = p["id"] == best["id"]


def _kickoff_now(room: dict[str, Any]) -> None:
    _auto_assign_missing_captains(room)
    room["seed"] = random_seed()
    room["phase"] = "finished"
    room["turnDeadline"] = None


def assign_seat(
    room: dict[str, Any],
    token: str,
    requested_team_name: str | None = None,
    *,
    preferred_seat: str | None = None,
    as_spectator: bool = False,
    now_ms: int | None = None,
) -> str:
    """Assign or reconnect a player token to 'red', 'blue', or 'spectator'."""
    _ensure_room_defaults(room)
    seats = room["seats"]
    # Explicit viewer join never claims or mutates seats.
    if as_spectator:
        return "spectator"
    # Reconnect check always runs FIRST so dropped managers never get demoted to viewer!
    if seats["red"] and seats["red"]["token"] == token:
        return "red"
    if seats["blue"] and seats["blue"]["token"] == token:
        return "blue"
    # Once play has started, newcomers automatically join as live read-only viewers.
    if room.get("phase") != "lobby":
        return "spectator"

    def _claim(seat_key: str) -> str:
        seats[seat_key] = {"token": token, "ready": False}
        if requested_team_name:
            t_idx = 1 if seat_key == "red" else 0
            room["teams"][t_idx]["name"] = sanitize_team_name(
                requested_team_name, room["teams"][t_idx]["name"]
            )
        return seat_key

    if preferred_seat in {"red", "blue"} and seats[preferred_seat] is None:
        role = _claim(preferred_seat)
    elif seats["red"] is None:
        role = _claim("red")
    elif seats["blue"] is None:
        role = _claim("blue")
    else:
        role = "spectator"

    if room["phase"] == "lobby" and seats["red"] and seats["blue"]:
        _enter_banning_phase(room, now_ms=now_ms)

    return role


def is_player_banned(room: dict[str, Any], name: str, wiki: str = "") -> dict[str, Any] | None:
    norm_name = normalize_key(name)
    norm_wiki = normalize_key(wiki)
    base_key = normalize_player_base_key(name)
    for b in room.get("bans") or []:
        if norm_wiki and b.get("wiki") and normalize_key(b["wiki"]) == norm_wiki:
            return b
        if norm_name and normalize_key(b.get("name", "")) == norm_name:
            return b
        if len(base_key) >= 4 and normalize_player_base_key(b.get("name", "")) == base_key:
            return b
    return None


def find_clash_team(
    room: dict[str, Any],
    name: str,
    wiki: str,
    exclude: tuple[int, int] | None = None,
) -> str | None:
    norm_name = normalize_key(name)
    norm_wiki = normalize_key(wiki)
    base_key = normalize_player_base_key(name)
    for t_idx, team in enumerate(room["teams"]):
        for p_idx, p in enumerate(team["players"]):
            if exclude is not None and exclude == (t_idx, p_idx):
                continue
            if norm_wiki and p.get("wiki") and normalize_key(p["wiki"]) == norm_wiki:
                return team["name"]
            if norm_name and normalize_key(p.get("name", "")) == norm_name:
                return team["name"]
            if len(base_key) >= 4 and normalize_player_base_key(p.get("name", "")) == base_key:
                return team["name"]
    return None


def choose_deterministic_autopick(room: dict[str, Any], slot: dict[str, Any]) -> dict[str, Any]:
    """Deterministically pick an available fallback player for the timed-out slot."""
    pos = slot["pos"]
    role = slot["role"]
    draft_pool = room.get("draftPool", "all")
    cap = int(room.get("budgetCap") or 0)
    team_players = room["teams"][slot["teamIdx"]]["players"]
    spent = sum(get_player_budget_price(p.get("ovr", 75)) for p in team_players)
    open_after = max(0, len(DRAFT_ROUNDS) - len(team_players) - 1)
    max_spendable = (cap - spent - open_after * 1.0) if cap > 0 else None
    role_counts = {"GK": 1, "DEF": 4, "MID": 3, "FWD": 3}
    role_share = ROLE_BUDGET_SHARES_11V11.get(role, 0.25)
    target_price = (cap * role_share / role_counts.get(role, 3)) if cap > 0 else 999.0

    def _is_available(cand: dict[str, Any]) -> bool:
        if draft_pool != "all" and not player_matches_pool(cand, draft_pool):
            return False
        if is_player_banned(room, cand["name"], cand.get("wiki", "")):
            return False
        if find_clash_team(room, cand["name"], cand.get("wiki", "")):
            return False
        if max_spendable is not None and get_player_budget_price(cand.get("ovr", 75)) > max_spendable + 1e-6:
            return False
        return True

    exact = [p for p in AUTO_PICK_POOL if p["pos"] == pos and _is_available(p)]
    same_role = [p for p in AUTO_PICK_POOL if role_for_pos(p["pos"]) == role and _is_available(p)]
    any_avail = [p for p in AUTO_PICK_POOL if _is_available(p)]

    pool = exact or same_role or any_avail
    if not pool:
        # Fallback ignoring budget only if the static fallback pool has no ultra-cheap player left
        def _is_open_no_budget(cand: dict[str, Any]) -> bool:
            if draft_pool != "all" and not player_matches_pool(cand, draft_pool):
                return False
            if is_player_banned(room, cand["name"], cand.get("wiki", "")):
                return False
            if find_clash_team(room, cand["name"], cand.get("wiki", "")):
                return False
            return True
        exact = [p for p in AUTO_PICK_POOL if p["pos"] == pos and _is_open_no_budget(p)]
        same_role = [p for p in AUTO_PICK_POOL if role_for_pos(p["pos"]) == role and _is_open_no_budget(p)]
        any_avail = [p for p in AUTO_PICK_POOL if _is_open_no_budget(p)]
        pool = exact or same_role or any_avail
    if pool:
        # Sort by role-paced value + chemistry when budget-capped, else OVR desc
        seed_prefix = f"{room['code']}:{room.get('matchNumber', 1)}:{slot['step']}"
        clubs = {str(p.get("club") or "").strip().lower() for p in team_players if p.get("club")}
        nations = {str(p.get("nation") or "").strip().lower() for p in team_players if p.get("nation")}

        def _score_key(p: dict[str, Any]) -> tuple[float, str]:
            ovr = float(p["ovr"])
            price = get_player_budget_price(ovr)
            club_hit = 1.0 if str(p.get("club") or "").strip().lower() in clubs else 0.0
            nat_hit = 1.0 if str(p.get("nation") or "").strip().lower() in nations else 0.0
            chem_bonus = 3.5 if (club_hit and nat_hit) else 1.5 * (club_hit + nat_hit)
            pace_penalty = max(0.0, price - target_price * 1.25) * 1.35 if cap > 0 else 0.0
            score = ovr + chem_bonus - pace_penalty
            tie = hashlib.sha256(f"{seed_prefix}:{p['id']}".encode()).hexdigest()
            return (-score, tie)

        pool.sort(key=_score_key)
        chosen = dict(pool[0])
        chosen["id"] = f"{chosen['id']}_auto_{slot['step']}"
        chosen["assignedPos"] = pos
        chosen["naturalPos"] = pool[0]["pos"]
        return sanitize_player(chosen, pos, slot["x"], slot["y"])  # type: ignore[return-value]

    # Ultimate fallback if pool ever exhausted
    return sanitize_player(
        {
            "id": f"auto_{room['code'].lower()}_{slot['step']}",
            "name": f"Auto {pos} #{slot['step'] + 1}",
            "club": "El Tashkeela XI",
            "nation": "Egypt",
            "pos": pos,
            "ovr": 74 if cap > 0 else 80,
            "isCustom": True,
        },
        pos,
        slot["x"],
        slot["y"],
    )  # type: ignore[return-value]


def apply_timeout(room: dict[str, Any], now_ms: int | None = None) -> bool:
    """Resolve an expired turn deadline deterministically. Returns True if state changed."""
    _ensure_room_defaults(room)
    ts = _now(now_ms)
    deadline = room.get("turnDeadline")
    if deadline is None or ts < int(deadline):
        return False

    phase = room.get("phase")
    if phase == "banning":
        for role in ("red", "blue"):
            if room["pendingBans"].get(role) is None:
                room["pendingBans"][role] = {"skipped": True, "by": role}
        _finalize_bans_and_start_draft(room, now_ms=ts)
        return True

    if phase == "drafting":
        slot = _get_next_open_draft_slot(room)
        if not slot or len(room["teams"][slot["teamIdx"]]["players"]) >= len(DRAFT_ROUNDS):
            _enter_captain_phase(room, now_ms=ts)
            return True
        auto_player = choose_deterministic_autopick(room, slot)
        auto_player["assignedPos"] = slot["pos"]
        auto_player["role"] = slot["role"]
        auto_player["x"] = slot["x"]
        auto_player["y"] = slot["y"]
        auto_player["autoPicked"] = True

        room["teams"][slot["teamIdx"]]["players"].append(auto_player)
        room["history"].append({
            "teamIdx": slot["teamIdx"],
            "playerId": auto_player["id"],
            "seat": slot["seat"],
            "autoPicked": True,
        })
        room["draftStep"] = len(room["teams"][0]["players"]) + len(room["teams"][1]["players"])
        if room["seats"]["red"]:
            room["seats"]["red"]["ready"] = False
        if room["seats"]["blue"]:
            room["seats"]["blue"]["ready"] = False

        if len(room["teams"][0]["players"]) >= len(DRAFT_ROUNDS) and len(room["teams"][1]["players"]) >= len(DRAFT_ROUNDS):
            _enter_captain_phase(room, now_ms=ts)
        else:
            raw_dur = room.get("turnDurationMs")
            dur = TURN_DURATION_MS if raw_dur is None else int(raw_dur)
            room["turnDeadline"] = (ts + dur) if dur > 0 else None
        return True

    if phase == "captain":
        _kickoff_now(room)
        return True

    return False


def _seat_connection_status(claimed: bool, online: bool) -> str:
    if not claimed:
        return "waiting"
    return "live" if online else "reconnecting"


def build_public_info(
    room: dict[str, Any] | None,
    presence: dict[str, Any] | None = None,
    viewer_token: str = "",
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
            "yourRole": None,
            "canPickTeam": False,
            "draftStep": 0,
            "totalPicks": TOTAL_DRAFT_PICKS,
        }
    _ensure_room_defaults(room)
    your_role: str | None = None
    if viewer_token:
        if room["seats"]["red"] and room["seats"]["red"].get("token") == viewer_token:
            your_role = "red"
        elif room["seats"]["blue"] and room["seats"]["blue"].get("token") == viewer_token:
            your_role = "blue"
    red_taken = room["seats"]["red"] is not None
    blue_taken = room["seats"]["blue"] is not None
    return {
        "exists": True,
        "code": room["code"],
        "phase": room["phase"],
        "redName": room["teams"][1]["name"],
        "blueName": room["teams"][0]["name"],
        "redTaken": red_taken,
        "blueTaken": blue_taken,
        "redOnline": bool(pres.get("redOnline", False)),
        "blueOnline": bool(pres.get("blueOnline", False)),
        "redStatus": _seat_connection_status(red_taken, bool(pres.get("redOnline", False))),
        "blueStatus": _seat_connection_status(blue_taken, bool(pres.get("blueOnline", False))),
        "spectatorCount": int(pres.get("spectatorCount", 0)),
        "yourRole": your_role,
        "canPickTeam": bool(room["phase"] == "lobby" and (not red_taken or not blue_taken)),
        "draftStep": int(room["draftStep"]),
        "draftPool": room.get("draftPool", "all"),
        "budgetCap": int(room.get("budgetCap", 0)),
        "turnDurationMs": int(room.get("turnDurationMs") if room.get("turnDurationMs") is not None else TURN_DURATION_MS),
        "warOfNerves": bool(room.get("warOfNerves", True)),
        "poolLocked": bool(int(room.get("draftStep", 0)) > 0),
        "totalPicks": TOTAL_DRAFT_PICKS,
        "matchNumber": int(room.get("matchNumber", 1)),
        "series": {
            "redWins": int(room["series"].get("redWins", 0)),
            "blueWins": int(room["series"].get("blueWins", 0)),
            "draws": int(room["series"].get("draws", 0)),
            "defendingChamp": room["series"].get("defendingChamp"),
        },
        "seriesLabel": get_series_label(room.get("matchNumber", 1), room["series"]),
    }


def build_snapshot(
    room: dict[str, Any],
    viewer_role: str,
    presence: dict[str, Any],
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    """Build a client-safe room snapshot without leaking seat tokens or hidden opponent bans."""
    _ensure_room_defaults(room)
    ts = _now(now_ms)
    current_slot = (
        _get_next_open_draft_slot(room)
        if room["phase"] == "drafting"
        else None
    )
    last_pick = room["history"][-1] if room["history"] else None
    can_undo = (
        room["phase"] in {"drafting", "ready", "captain"}
        and last_pick is not None
        and last_pick.get("seat") == viewer_role
    )
    team_idx = 0 if viewer_role == "blue" else (1 if viewer_role == "red" else None)

    red_claimed = room["seats"]["red"] is not None
    blue_claimed = room["seats"]["blue"] is not None
    red_online = bool(presence.get("redOnline", False))
    blue_online = bool(presence.get("blueOnline", False))

    pending = room.get("pendingBans") or {}
    red_ban_locked = pending.get("red") is not None
    blue_ban_locked = pending.get("blue") is not None
    your_ban = pending.get(viewer_role) if viewer_role in {"red", "blue"} else None
    opp_role = "blue" if viewer_role == "red" else ("red" if viewer_role == "blue" else None)
    opp_ban_locked = bool(pending.get(opp_role) is not None) if opp_role else False

    tc = room.get("trumpCards") or _make_trump_state()
    your_tc = tc.get(viewer_role) if viewer_role in {"red", "blue"} else None
    opp_tc = tc.get(opp_role) if opp_role in {"red", "blue"} else None
    viewer_spied = bool(your_tc and your_tc.get("spyIntel"))

    serialized_teams: list[dict[str, Any]] = []
    spy_intel_payload: dict[str, Any] | None = None
    for t_idx, team in enumerate(room["teams"]):
        raw_tactic = team.get("tactic")
        real_tactic = raw_tactic if raw_tactic in VALID_TACTICS else "auto"
        real_mgr = str(team.get("manager") or "").strip().lower()
        real_std = str(team.get("stadium") or "").strip().lower()
        if room["phase"] == "finished":
            vis_tactic = real_tactic
            vis_mgr = real_mgr
            vis_std = real_std
            vis_cap = team.get("captainId")
            vis_players = team.get("players") or []
            spy_revealed = False
        elif viewer_role in {"red", "blue"} and t_idx == team_idx:
            vis_tactic = real_tactic
            vis_mgr = real_mgr
            vis_std = real_std
            vis_cap = team.get("captainId")
            vis_players = team.get("players") or []
            spy_revealed = False
        elif viewer_spied and viewer_role in {"red", "blue"} and t_idx != team_idx:
            vis_tactic = real_tactic
            vis_mgr = real_mgr
            vis_std = real_std
            vis_cap = team.get("captainId")
            vis_players = team.get("players") or []
            spy_revealed = True
            cap_player = next((p for p in vis_players if p.get("id") == vis_cap), None)
            spy_intel_payload = {
                "tactic": real_tactic,
                "manager": real_mgr,
                "stadium": real_std,
                "captainName": str(cap_player.get("name") or "") if cap_player else "",
            }
        else:
            # Anti-screen-peeking: hide tactic, coach, stadium AND captain from opponent/spectators until finished
            vis_tactic = "secret" if real_tactic != "auto" else "auto"
            vis_mgr = "secret" if real_mgr else ""
            vis_std = "secret" if real_std else ""
            vis_cap = None
            vis_players = [{**p, "isCaptain": False} for p in (team.get("players") or [])]
            spy_revealed = False
        serialized_teams.append({
            **team,
            "tactic": vis_tactic,
            "manager": vis_mgr,
            "stadium": vis_std,
            "captainId": vis_cap,
            "players": vis_players,
            "spyRevealed": spy_revealed,
        })

    raw_last_event = tc.get("lastEvent")
    vis_last_event = raw_last_event
    if (
        isinstance(raw_last_event, dict)
        and raw_last_event.get("cardId") == "spy"
        and viewer_role == "spectator"
        and room["phase"] != "finished"
    ):
        vis_last_event = {**raw_last_event, "detail": "Confidential intel used"}

    taken_managers: list[str] = []
    taken_stadiums: list[str] = []
    if viewer_role in {"red", "blue"}:
        opp_idx = 0 if viewer_role == "red" else 1
        opp_mgr = str(room["teams"][opp_idx].get("manager") or "").strip().lower()
        opp_std = str(room["teams"][opp_idx].get("stadium") or "").strip().lower()
        if opp_mgr:
            taken_managers.append(opp_mgr)
        if opp_std:
            taken_stadiums.append(opp_std)

    series = room["series"]
    return {
        "code": room["code"],
        "phase": room["phase"],
        "serverNow": ts,
        "turnDeadline": room.get("turnDeadline"),
        "turnDurationMs": int(room.get("turnDurationMs") if room.get("turnDurationMs") is not None else TURN_DURATION_MS),
        "firstPickRole": room["firstPickRole"],
        "draftStep": room["draftStep"],
        "draftPool": room.get("draftPool", "all"),
        "budgetCap": int(room.get("budgetCap", 0)),
        "warOfNerves": bool(room.get("warOfNerves", True)),
        "forceNeutralVenue": bool(room.get("forceNeutralVenue", False)),
        "takenManagers": taken_managers,
        "takenStadiums": taken_stadiums,
        "poolLocked": bool(room["draftStep"] > 0),
        "totalPicks": TOTAL_DRAFT_PICKS,
        "numGames": room["numGames"],
        "dynamicElo": room["dynamicElo"],
        "seed": room["seed"],
        "matchNumber": room["matchNumber"],
        "series": {
            "redWins": int(series.get("redWins", 0)),
            "blueWins": int(series.get("blueWins", 0)),
            "draws": int(series.get("draws", 0)),
            "defendingChamp": series.get("defendingChamp"),
        },
        "seriesLabel": get_series_label(room["matchNumber"], series),
        "bans": room["bans"] if room["phase"] != "banning" else [],
        "banState": {
            "redLocked": red_ban_locked,
            "blueLocked": blue_ban_locked,
            "yourBan": your_ban,
            "opponentLocked": opp_ban_locked,
        },
        "trumpState": {
            "yourCardId": your_tc.get("cardId") if your_tc else None,
            "yourUsed": bool(your_tc.get("used")) if your_tc else False,
            "oppDrawn": bool(opp_tc and opp_tc.get("cardId") is not None),
            "oppUsed": bool(opp_tc and opp_tc.get("used")),
            "oppCardId": (opp_tc.get("cardId") if (opp_tc and opp_tc.get("used")) else None),
            "spyIntel": spy_intel_payload,
            "lastEvent": vis_last_event,
        },
        "teams": serialized_teams,
        "currentSlot": current_slot,
        "canUndo": can_undo,
        "you": {
            "role": viewer_role,
            "teamIdx": team_idx,
        },
        "seats": {
            "red": {
                "claimed": red_claimed,
                "online": red_online,
                "connectionStatus": _seat_connection_status(red_claimed, red_online),
                "ready": bool(room["seats"]["red"]["ready"]) if red_claimed else False,
                "captainSelected": bool(room["teams"][1].get("captainId")),
            },
            "blue": {
                "claimed": blue_claimed,
                "online": blue_online,
                "connectionStatus": _seat_connection_status(blue_claimed, blue_online),
                "ready": bool(room["seats"]["blue"]["ready"]) if blue_claimed else False,
                "captainSelected": bool(room["teams"][0].get("captainId")),
            },
        },
        "spectatorCount": int(presence.get("spectatorCount", 0)),
        "chokePoll": _build_room_choke_poll(room),
    }


def _build_room_choke_poll(room: dict[str, Any]) -> dict[str, Any]:
    votes = room.get("chokeVotes") if isinstance(room.get("chokeVotes"), dict) else {}
    red_votes = sum(1 for v in votes.values() if v == "red")
    blue_votes = sum(1 for v in votes.values() if v == "blue")
    total = red_votes + blue_votes
    leading = "red" if red_votes > blue_votes else ("blue" if blue_votes > red_votes else None)
    return {
        "redVotes": red_votes,
        "blueVotes": blue_votes,
        "totalVotes": total,
        "leadingChoke": leading,
    }


def _record_series_winner(room: dict[str, Any], match_number: int, winner: str) -> bool:
    if winner not in {"red", "blue", "draw"}:
        return False
    series = room["series"]
    reported = series.setdefault("reportedMatches", {})
    key = str(match_number)
    if key in reported:
        return False
    reported[key] = winner
    if winner == "red":
        series["redWins"] = int(series.get("redWins", 0)) + 1
        series["defendingChamp"] = "red"
    elif winner == "blue":
        series["blueWins"] = int(series.get("blueWins", 0)) + 1
        series["defendingChamp"] = "blue"
    else:
        series["draws"] = int(series.get("draws", 0)) + 1
    return True


def apply_action(
    room: dict[str, Any],
    role: str,
    payload: dict[str, Any],
    *,
    now_ms: int | None = None,
    voter_id: str = "",
) -> dict[str, Any]:
    """Apply a client WebSocket action to room state.

    Returns one of:
      {"kind": "broadcast"}
      {"kind": "reaction", "event": {...}}
      {"kind": "error", "message": "..."}
      {"kind": "noop"}
    """
    _ensure_room_defaults(room)
    if not isinstance(payload, dict):
        return {"kind": "error", "message": "Invalid action payload."}
    ts = _now(now_ms)
    action = str(payload.get("type") or "")

    if action == "check_timeout":
        if apply_timeout(room, now_ms=ts):
            return {"kind": "broadcast"}
        return {"kind": "noop"}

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
                "ts": ts,
            },
        }

    if action == "viewer_chant":
        chant_id = str(payload.get("chantId") or "").strip().lower()
        chant = VIEWER_CHANTS.get(chant_id)
        if not chant:
            return {"kind": "noop"}
        sender_name = (
            room["teams"][1]["name"]
            if role == "red"
            else (room["teams"][0]["name"] if role == "blue" else "Ahwa Crowd")
        )
        return {
            "kind": "reaction",
            "event": {
                "type": "viewer_chant",
                "chantId": chant_id,
                "emoji": chant["emoji"],
                "textEn": chant["en"],
                "textAr": chant["ar"],
                "role": role,
                "senderName": sender_name,
                "ts": ts,
            },
        }

    if action == "choke_pick":
        target = str(payload.get("target") or "").strip().lower()
        if target not in {"red", "blue"}:
            return {"kind": "error", "message": "Pick either Red or Blue to choke!"}
        if room.get("phase") == "finished":
            return {"kind": "error", "message": "Pre-match choke picks close once the final whistle blows!"}
        clean_voter = re.sub(r"[^a-zA-Z0-9_-]+", "", str(voter_id or payload.get("voterId") or role))[:40]
        if not clean_voter:
            clean_voter = f"{role}_{ts % 100000}"
        votes = room.setdefault("chokeVotes", {})
        if clean_voter not in votes and len(votes) >= 200:
            return {"kind": "noop"}
        votes[clean_voter] = target
        return {"kind": "broadcast"}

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
        if room["phase"] == "lobby":
            if role != "red":
                return {"kind": "error", "message": "Only the room host can change lobby settings."}
            if "draftPool" in payload:
                p_key = str(payload.get("draftPool") or "all").strip().lower()
                if p_key in VALID_POOL_SET:
                    room["draftPool"] = p_key
            if "budgetCap" in payload:
                room["budgetCap"] = _normalize_room_budget(payload.get("budgetCap"))
            if "turnDurationMs" in payload:
                room["turnDurationMs"] = _normalize_room_timer_ms(payload.get("turnDurationMs"), TURN_DURATION_MS)
            if "warOfNerves" in payload:
                room["warOfNerves"] = bool(payload.get("warOfNerves"))
        return {"kind": "broadcast"}

    if action == "set_tactic":
        if room["phase"] not in {"lobby", "banning", "drafting", "captain", "ready"}:
            return {"kind": "error", "message": "Tactics are locked once kickoff starts!"}
        if "tactic" in payload:
            tactic = str(payload.get("tactic") or "").strip().lower()
            if tactic not in VALID_TACTICS:
                return {"kind": "error", "message": "Invalid tactic choice."}
            room["teams"][my_team_idx]["tactic"] = tactic
        if "manager" in payload:
            if room["teams"][my_team_idx].get("managerLocked"):
                return {"kind": "error", "message": "Your coach was sacked by a Trump Card this match!"}
            mgr = str(payload.get("manager") or "").strip().lower()
            if not _SLUG_RE.match(mgr):
                return {"kind": "error", "message": "Invalid manager choice."}
            opp_mgr = str(room["teams"][1 - my_team_idx].get("manager") or "").strip().lower()
            if mgr and opp_mgr and mgr == opp_mgr:
                return {"kind": "error", "message": "That coach is already taken by the other team! Pick another coach."}
            room["teams"][my_team_idx]["manager"] = mgr
        if "stadium" in payload:
            if room["teams"][my_team_idx].get("stadiumLocked"):
                return {"kind": "error", "message": "Your home stadium was moved to neutral ground this match!"}
            std = str(payload.get("stadium") or "").strip().lower()
            if not _SLUG_RE.match(std):
                return {"kind": "error", "message": "Invalid stadium choice."}
            opp_std = str(room["teams"][1 - my_team_idx].get("stadium") or "").strip().lower()
            if std and opp_std and std == opp_std:
                return {"kind": "error", "message": "That stadium is already taken by the other team! Pick another stadium."}
            room["teams"][my_team_idx]["stadium"] = std
        if "tactic" not in payload and "manager" not in payload and "stadium" not in payload:
            return {"kind": "error", "message": "Invalid tactic choice."}
        return {"kind": "broadcast"}

    if action == "set_pool":
        can_switch = room["phase"] in {"lobby", "banning"} or (
            room["phase"] == "drafting" and int(room.get("draftStep", 0)) == 0
        )
        if not can_switch:
            return {"kind": "error", "message": "Draft pool is locked after Pick #1!"}
        pool = str(payload.get("pool") or "").strip().lower()
        if pool not in VALID_POOL_SET:
            return {"kind": "error", "message": "Invalid draft pool."}
        room["draftPool"] = pool
        return {"kind": "broadcast"}

    if action == "submit_ban":
        if room["phase"] != "banning":
            return {"kind": "error", "message": "Ban round is not active right now."}
        entry = _sanitize_ban_entry(payload.get("player"), role)
        if not entry:
            return {"kind": "error", "message": "Choose a valid player to ban."}
        room["pendingBans"][role] = entry
        if room["pendingBans"].get("red") is not None and room["pendingBans"].get("blue") is not None:
            _finalize_bans_and_start_draft(room, now_ms=ts)
        return {"kind": "broadcast"}

    if action == "skip_ban":
        if room["phase"] != "banning":
            return {"kind": "noop"}
        room["pendingBans"][role] = {"skipped": True, "by": role}
        if room["pendingBans"].get("red") is not None and room["pendingBans"].get("blue") is not None:
            _finalize_bans_and_start_draft(room, now_ms=ts)
        return {"kind": "broadcast"}

    if action == "draft_pick":
        if room["phase"] != "drafting":
            return {"kind": "error", "message": "Draft is not active right now."}
        slot = _get_next_open_draft_slot(room)
        if not slot or slot["seat"] != role:
            return {"kind": "error", "message": "Hold on, it is your opponent's turn to pick!"}
        if len(room["teams"][slot["teamIdx"]]["players"]) >= len(DRAFT_ROUNDS):
            return {"kind": "error", "message": "Your El Tashkeela XI is already full!"}

        clean = sanitize_player(payload.get("player"), slot["pos"], slot["x"], slot["y"])
        if not clean:
            return {"kind": "error", "message": "Invalid player pick."}

        if clean["isCustom"]:
            return {
                "kind": "error",
                "message": "Only official catalog players can be drafted.",
            }

        draft_pool = room.get("draftPool", "all")
        if draft_pool != "all":
            if not player_matches_pool(clean, draft_pool):
                return {
                    "kind": "error",
                    "message": f"{clean['name']} is not in the {draft_pool} draft pool!",
                }

        clean["assignedPos"] = slot["pos"]
        clean["role"] = slot["role"]
        clean["x"] = slot["x"]
        clean["y"] = slot["y"]

        banned = is_player_banned(room, clean["name"], clean["wiki"])
        if banned:
            return {
                "kind": "error",
                "message": f"{clean['name']} was banned in the Ban Round. Pick someone else!",
            }

        clash_team = find_clash_team(room, clean["name"], clean["wiki"])
        if clash_team:
            return {
                "kind": "error",
                "message": f"{clean['name']} is already on {clash_team}. Pick someone else!",
            }

        cap = int(room.get("budgetCap") or 0)
        if cap > 0:
            cur_players = room["teams"][slot["teamIdx"]]["players"]
            spent = sum(get_player_budget_price(p.get("ovr", 75)) for p in cur_players)
            open_after = max(0, len(DRAFT_ROUNDS) - len(cur_players) - 1)
            price = get_player_budget_price(clean.get("ovr", 75))
            if spent + price + open_after * 1.0 > cap + 1e-6:
                max_ok = round(max(0.0, cap - spent - open_after * 1.0) * 2) / 2
                return {
                    "kind": "error",
                    "message": f"{clean['name']} ({price}M) exceeds remaining spendable budget ({max_ok}M max)!",
                }

        room["teams"][slot["teamIdx"]]["players"].append(clean)
        room["history"].append({
            "teamIdx": slot["teamIdx"],
            "playerId": clean["id"],
            "seat": role,
        })
        room["draftStep"] = len(room["teams"][0]["players"]) + len(room["teams"][1]["players"])

        if room["seats"]["red"]:
            room["seats"]["red"]["ready"] = False
        if room["seats"]["blue"]:
            room["seats"]["blue"]["ready"] = False

        if len(room["teams"][0]["players"]) >= len(DRAFT_ROUNDS) and len(room["teams"][1]["players"]) >= len(DRAFT_ROUNDS):
            _enter_captain_phase(room, now_ms=ts)
        else:
            dur = int(room.get("turnDurationMs") if room.get("turnDurationMs") is not None else TURN_DURATION_MS)
            room["turnDeadline"] = (ts + dur) if dur > 0 else None

        return {"kind": "broadcast"}

    if action == "undo_pick":
        if room["phase"] not in {"drafting", "ready", "captain"}:
            return {"kind": "noop"}
        if not room["history"] or room["history"][-1].get("seat") != role:
            return {"kind": "error", "message": "You can only undo your own most recent pick."}
        last = room["history"].pop()
        team = room["teams"][last["teamIdx"]]
        team["players"] = [p for p in team["players"] if p.get("id") != last["playerId"]]
        if team.get("captainId") == last["playerId"]:
            team["captainId"] = None
        room["draftStep"] = len(room["teams"][0]["players"]) + len(room["teams"][1]["players"])
        _enter_drafting_phase(room, now_ms=ts)
        if room["seats"]["red"]:
            room["seats"]["red"]["ready"] = False
        if room["seats"]["blue"]:
            room["seats"]["blue"]["ready"] = False
        return {"kind": "broadcast"}

    if action == "set_captain":
        if room["phase"] not in {"captain", "ready", "drafting"}:
            return {"kind": "noop"}
        team = room["teams"][my_team_idx]
        if team.get("captainLocked"):
            return {"kind": "error", "message": "Your captain armband was stripped by a Trump Card this match!"}
        if not team["players"]:
            return {"kind": "error", "message": "Pick at least one player before choosing a captain."}
        player_id = str(payload.get("playerId") or "").strip()
        matched = next((p for p in team["players"] if p.get("id") == player_id), None)
        if matched is None:
            return {"kind": "error", "message": "Selected captain is not on your Tashkeela."}
        team["captainId"] = matched["id"]
        for p in team["players"]:
            p["isCaptain"] = p["id"] == matched["id"]
        # Wait for BOTH players to lock their full Locker Room Setup (Strategy, Coach, Stadium, Captain) via set_ready!
        if (
            room["phase"] == "captain"
            and room["seats"]["red"]
            and room["seats"]["blue"]
            and room["seats"]["red"].get("ready")
            and room["seats"]["blue"].get("ready")
            and room["teams"][0].get("captainId")
            and room["teams"][1].get("captainId")
        ):
            _kickoff_now(room)
        return {"kind": "broadcast"}

    if action == "move_player":
        if room["phase"] == "finished":
            return {"kind": "noop"}
        team = room["teams"][my_team_idx]
        p_idx = payload.get("playerIdx")
        if isinstance(p_idx, bool) or not isinstance(p_idx, int) or p_idx < 0 or p_idx >= len(team["players"]):
            return {"kind": "noop"}
        team["players"][p_idx]["x"] = round(clamp_float(payload.get("x"), 5.0, 95.0, 50.0), 1)
        team["players"][p_idx]["y"] = round(clamp_float(payload.get("y"), 5.0, 95.0, 50.0), 1)
        return {"kind": "broadcast"}

    if action == "edit_player":
        if room["phase"] == "finished":
            return {"kind": "noop"}
        team = room["teams"][my_team_idx]
        p_idx = payload.get("playerIdx")
        if isinstance(p_idx, bool) or not isinstance(p_idx, int) or p_idx < 0 or p_idx >= len(team["players"]):
            return {"kind": "noop"}
        raw_update = payload.get("player")
        if not isinstance(raw_update, dict):
            return {"kind": "error", "message": "Invalid player update."}
        existing = team["players"][p_idx]
        draft_pool = room.get("draftPool", "all")
        incoming_name = _CTRL_AND_ANGLE_RE.sub(
            "", str(raw_update.get("name") or raw_update.get("rawName") or "")
        ).strip()[:48]
        incoming_custom = bool(raw_update.get("isCustom", existing.get("isCustom", False)))
        if incoming_custom:
            return {
                "kind": "error",
                "message": "Only official catalog players can be drafted.",
            }
        identity_changed = bool(
            (incoming_name and normalize_key(incoming_name) != normalize_key(existing.get("name", "")))
            or incoming_custom != bool(existing.get("isCustom", False))
        )
        if identity_changed and draft_pool != "all":
            candidate_for_pool = {
                "club": raw_update.get("club") or existing.get("club") or "",
                "nation": raw_update.get("nation") or raw_update.get("country") or existing.get("nation") or "",
                "era": raw_update.get("era") if "era" in raw_update else existing.get("era", ""),
            }
            if not player_matches_pool(candidate_for_pool, draft_pool):
                return {
                    "kind": "error",
                    "message": f"{incoming_name or existing['name']} is not in the {draft_pool} draft pool!",
                }
        pos_raw = str(raw_update.get("assignedPos") or raw_update.get("pos") or existing["assignedPos"]).upper()
        if pos_raw in VALID_POSITIONS:
            existing["assignedPos"] = pos_raw
            existing["role"] = role_for_pos(pos_raw)
        if "x" in raw_update:
            existing["x"] = round(clamp_float(raw_update.get("x"), 5.0, 95.0, existing["x"]), 1)
        if "y" in raw_update:
            existing["y"] = round(clamp_float(raw_update.get("y"), 5.0, 95.0, existing["y"]), 1)
        return {"kind": "broadcast"}

    if action == "set_ready":
        if room["phase"] not in {"drafting", "ready", "captain"}:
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
                if room["phase"] == "drafting":
                    _enter_captain_phase(room, now_ms=ts)
                else:
                    _kickoff_now(room)
        return {"kind": "broadcast"}

    if action == "kickoff":
        if not room["teams"][0]["players"] or not room["teams"][1]["players"]:
            return {
                "kind": "error",
                "message": "Both teams need at least 1 player before kickoff!",
            }
        if room["phase"] in {"ready", "captain"}:
            _kickoff_now(room)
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
                _enter_captain_phase(room, now_ms=ts)
        return {"kind": "broadcast"}

    if action == "report_result":
        if room["phase"] != "finished" or not room.get("seed"):
            return {"kind": "noop"}
        match_no = clamp_int(payload.get("matchNumber"), 1, 999, int(room.get("matchNumber", 1)))
        if match_no != int(room.get("matchNumber", 1)):
            return {"kind": "noop"}
        raw_seed = payload.get("seed")
        if raw_seed is None or isinstance(raw_seed, bool):
            return {"kind": "noop"}
        try:
            if int(raw_seed) != int(room["seed"]):
                return {"kind": "noop"}
        except (TypeError, ValueError):
            return {"kind": "noop"}
        winner = str(payload.get("winner") or "").strip().lower()
        if winner not in {"red", "blue", "draw"}:
            return {"kind": "noop"}
        series = room["series"]
        pending_all = series.setdefault("pendingResults", {})
        match_votes = pending_all.setdefault(str(match_no), {})
        match_votes[role] = winner
        if (
            "red" in match_votes
            and "blue" in match_votes
            and match_votes["red"] == match_votes["blue"]
        ):
            if _record_series_winner(room, match_no, winner):
                return {"kind": "broadcast"}
        return {"kind": "noop"}

    if action == "draw_trump_card":
        if not room.get("warOfNerves", True):
            return {"kind": "error", "message": "War of Nerves is turned off for this room."}
        if room["phase"] not in {"banning", "drafting", "ready", "captain"}:
            return {"kind": "noop"}
        tc = room["trumpCards"]
        seat_tc = tc.get(role)
        if not isinstance(seat_tc, dict):
            return {"kind": "noop"}
        if seat_tc.get("cardId"):
            return {"kind": "noop"}
        slot_idx = clamp_int(payload.get("slot"), 0, 3, 0)
        deck = (tc.get("decks") or {}).get(role) or list(TRUMP_CARD_IDS)
        seat_tc["cardId"] = deck[slot_idx % len(deck)]
        seat_tc["used"] = False
        return {"kind": "broadcast"}

    if action == "play_trump_card":
        if not room.get("warOfNerves", True):
            return {"kind": "error", "message": "War of Nerves is turned off for this room."}
        if room["phase"] not in {"drafting", "ready", "captain"}:
            return {"kind": "error", "message": "Trump cards can only be played during draft or before kickoff."}
        tc = room["trumpCards"]
        seat_tc = tc.get(role)
        if not isinstance(seat_tc, dict) or not seat_tc.get("cardId"):
            return {"kind": "error", "message": "Draw your secret Trump Card first!"}
        if seat_tc.get("used"):
            return {"kind": "error", "message": "You already used your Trump Card this match!"}

        card_id = seat_tc["cardId"]
        my_idx = 0 if role == "blue" else 1
        opp_idx = 1 - my_idx
        my_team = room["teams"][my_idx]
        opp_team = room["teams"][opp_idx]
        event_detail = ""

        def _swap_players(mi: int, oi: int) -> str:
            mp = my_team["players"][mi]
            op = opp_team["players"][oi]
            my_was_cap = my_team.get("captainId") == mp.get("id")
            opp_was_cap = opp_team.get("captainId") == op.get("id")
            mx, my_y = mp.get("x", 50), mp.get("y", 28 if my_idx == 0 else 72)
            ox, oy = op.get("x", 50), op.get("y", 28 if opp_idx == 0 else 72)
            m_pos = mp.get("assignedPos") or mp.get("pos") or "CM"
            o_pos = op.get("assignedPos") or op.get("pos") or "CM"
            m_role = mp.get("role") or role_for_pos(m_pos)
            o_role = op.get("role") or role_for_pos(o_pos)
            mp["x"], mp["y"], mp["assignedPos"], mp["role"], mp["isCaptain"] = ox, oy, o_pos, o_role, False
            op["x"], op["y"], op["assignedPos"], op["role"], op["isCaptain"] = mx, my_y, m_pos, m_role, False
            my_team["players"][mi] = op
            opp_team["players"][oi] = mp
            if my_was_cap:
                if my_team.get("captainLocked") and my_team["players"]:
                    low = min(my_team["players"], key=lambda p: (int(p.get("ovr") or 80), str(p.get("id") or "")))
                    for p in my_team["players"]:
                        p["isCaptain"] = p.get("id") == low.get("id")
                    my_team["captainId"] = low.get("id")
                else:
                    my_team["captainId"] = None
            if opp_was_cap:
                if opp_team.get("captainLocked") and opp_team["players"]:
                    low = min(opp_team["players"], key=lambda p: (int(p.get("ovr") or 80), str(p.get("id") or "")))
                    for p in opp_team["players"]:
                        p["isCaptain"] = p.get("id") == low.get("id")
                    opp_team["captainId"] = low.get("id")
                else:
                    opp_team["captainId"] = None
            return f"{op.get('name', '')} ↔ {mp.get('name', '')}"

        if card_id == "daght":
            # Full-XI fallback: 1-for-1 Late Whistle Swap when both teams have 11 players
            my_pid = str(payload.get("myPlayerId") or "").strip()
            opp_pid = str(payload.get("targetPlayerId") or "").strip()
            if len(my_team["players"]) >= 11 and len(opp_team["players"]) >= 11 and my_pid and opp_pid:
                mi = next((i for i, p in enumerate(my_team["players"]) if p.get("id") == my_pid), -1)
                oi = next((i for i, p in enumerate(opp_team["players"]) if p.get("id") == opp_pid), -1)
                if mi == -1 or oi == -1:
                    return {"kind": "error", "message": "Select one player from each team to swap!"}
                room["history"] = []
                event_detail = _swap_players(mi, oi)
            else:
                # Block / Crowd Pressure: ban a star from the match
                raw_p = payload.get("player")
                if not isinstance(raw_p, dict) or not str(raw_p.get("name") or "").strip():
                    return {"kind": "error", "message": "Select a player to block!"}
                ban_name = _CTRL_AND_ANGLE_RE.sub("", str(raw_p.get("name"))).strip()[:48]
                ban_wiki = str(raw_p.get("wiki") or "").strip()[:120]
                if not ban_name:
                    return {"kind": "error", "message": "Select a player to block!"}
                if is_player_banned(room, ban_name, ban_wiki):
                    return {"kind": "error", "message": f"{ban_name} is already banned!"}
                clash = find_clash_team(room, ban_name, ban_wiki)
                if clash:
                    return {"kind": "error", "message": f"{ban_name} is already picked on {clash}!"}
                room["bans"].append({
                    "name": ban_name,
                    "wiki": ban_wiki,
                    "pos": str(raw_p.get("pos") or "CM").upper()[:4],
                    "ovr": clamp_int(raw_p.get("ovr"), CATALOG_MIN_OVR, CATALOG_MAX_OVR, 85),
                    "by": role,
                })
                event_detail = ban_name

        elif card_id == "khatf":
            # Steal (Khatf fel 90): hijack an opponent's player (or 90th-minute swap if full 11/11)
            target_id = str(payload.get("targetPlayerId") or "").strip()
            target_pos_idx = next(
                (i for i, p in enumerate(opp_team["players"]) if p.get("id") == target_id),
                -1,
            )
            if target_pos_idx == -1:
                return {"kind": "error", "message": "Tap an opponent player to steal!"}
            if len(my_team["players"]) >= 11:
                my_pid = str(payload.get("myPlayerId") or "").strip()
                my_swap_idx = next(
                    (i for i, p in enumerate(my_team["players"]) if my_pid and p.get("id") == my_pid),
                    -1,
                )
                if my_swap_idx == -1:
                    non_gk_indices = [
                        i for i, p in enumerate(my_team["players"])
                        if str(p.get("assignedPos") or p.get("pos") or "").upper() != "GK"
                    ]
                    cand_indices = non_gk_indices if non_gk_indices else list(range(len(my_team["players"])))
                    my_swap_idx = min(
                        cand_indices,
                        key=lambda i: (int(my_team["players"][i].get("ovr") or 80), str(my_team["players"][i].get("id") or "")),
                    )
                room["history"] = []
                event_detail = _swap_players(my_swap_idx, target_pos_idx)
            else:
                stolen = opp_team["players"].pop(target_pos_idx)
                if opp_team.get("captainId") == stolen.get("id"):
                    if opp_team.get("captainLocked") and opp_team["players"]:
                        low = min(opp_team["players"], key=lambda p: (int(p.get("ovr") or 80), str(p.get("id") or "")))
                        for p in opp_team["players"]:
                            p["isCaptain"] = p.get("id") == low.get("id")
                        opp_team["captainId"] = low.get("id")
                    else:
                        opp_team["captainId"] = None
                sy = clamp_float(stolen.get("y"), 6.0, 94.0, 50.0)
                stolen["y"] = round(max(6.0, min(94.0, 100.0 - sy)), 1)
                stolen["isCaptain"] = False
                my_team["players"].append(stolen)
                room["draftStep"] = len(room["teams"][0]["players"]) + len(room["teams"][1]["players"])
                room["history"] = []
                event_detail = str(stolen.get("name") or "")

        elif card_id == "a3sabo":
            # Stick 'Em (A3sabo Bayza): force-drop a trap player (or replace last non-GK at 11/11)
            raw_p = payload.get("player")
            if not isinstance(raw_p, dict) or not str(raw_p.get("name") or "").strip():
                return {"kind": "error", "message": "Pick a trap player to drop on your opponent!"}
            if bool(raw_p.get("isCustom", False)):
                return {"kind": "error", "message": "Trap player must be a real catalog player!"}
            trap_name = _CTRL_AND_ANGLE_RE.sub("", str(raw_p.get("name"))).strip()[:48]
            trap_wiki = str(raw_p.get("wiki") or "").strip()[:120]
            if not trap_name:
                return {"kind": "error", "message": "Pick a valid trap player to drop on your opponent!"}
            if is_player_banned(room, trap_name, trap_wiki):
                return {"kind": "error", "message": f"{trap_name} was banned in the Ban Round!"}
            clash = find_clash_team(room, trap_name, trap_wiki)
            if clash:
                return {"kind": "error", "message": f"{trap_name} is already on {clash}!"}
            trap_pos = str(raw_p.get("pos") or "CM").upper()[:4]
            if trap_pos not in VALID_POSITIONS:
                trap_pos = "CM"
            trap_ovr = clamp_int(raw_p.get("ovr"), 65, 84, 72)
            fallback_y = 28 if opp_idx == 0 else 72
            trap_player = sanitize_player(
                {
                    **raw_p,
                    "name": trap_name,
                    "pos": trap_pos,
                    "ovr": trap_ovr,
                    "isCustom": False,
                    "x": 50,
                    "y": fallback_y,
                },
                fallback_pos=trap_pos,
                fallback_x=50,
                fallback_y=fallback_y,
            )
            if not trap_player:
                return {"kind": "error", "message": "Pick a valid trap player to drop on your opponent!"}
            draft_pool = room.get("draftPool", "all")
            if draft_pool != "all" and not player_matches_pool(trap_player, draft_pool):
                return {
                    "kind": "error",
                    "message": f"{trap_player['name']} is not in the {draft_pool} draft pool!",
                }
            trap_player["ovr"] = trap_ovr
            if len(opp_team["players"]) >= 11:
                non_gk_indices = [
                    i for i, p in enumerate(opp_team["players"])
                    if str(p.get("assignedPos") or p.get("pos") or "").upper() != "GK"
                ]
                rep_idx = non_gk_indices[-1] if non_gk_indices else len(opp_team["players"]) - 1
                old_p = opp_team["players"][rep_idx]
                trap_player["x"] = old_p.get("x", 50)
                trap_player["y"] = old_p.get("y", fallback_y)
                trap_player["assignedPos"] = old_p.get("assignedPos") or trap_pos
                trap_player["role"] = old_p.get("role") or role_for_pos(trap_player["assignedPos"])
                trap_player["isCaptain"] = False
                was_cap = opp_team.get("captainId") == old_p.get("id")
                opp_team["players"][rep_idx] = trap_player
                if was_cap:
                    if opp_team.get("captainLocked"):
                        low = min(opp_team["players"], key=lambda p: (int(p.get("ovr") or 80), str(p.get("id") or "")))
                        for p in opp_team["players"]:
                            p["isCaptain"] = p.get("id") == low.get("id")
                        opp_team["captainId"] = low.get("id")
                    else:
                        opp_team["captainId"] = None
                event_detail = f"{trap_name} → {old_p.get('name', '')}"
            else:
                opp_team["players"].append(trap_player)
                room["draftStep"] = len(room["teams"][0]["players"]) + len(room["teams"][1]["players"])
                event_detail = trap_name
            room["history"] = []

        elif card_id == "hakam":
            # El Hakam Ma3ana: swap 1 of your players with 1 of opponent's players (unified _swap_players!)
            my_pid = str(payload.get("myPlayerId") or "").strip()
            opp_pid = str(payload.get("targetPlayerId") or "").strip()
            mi = next((i for i, p in enumerate(my_team["players"]) if p.get("id") == my_pid), -1)
            oi = next((i for i, p in enumerate(opp_team["players"]) if p.get("id") == opp_pid), -1)
            if mi == -1 or oi == -1:
                return {"kind": "error", "message": "Select one player from each team to swap!"}
            room["history"] = []
            event_detail = _swap_players(mi, oi)

        elif card_id == "spy":
            # Locker Room Spy: secretly reveals opponent's tactic, coach, stadium & captain to caster only
            seat_tc["spyIntel"] = True
            event_detail = "Locker room notes leaked!"

        elif card_id == "armband":
            # Stripped Armband: strips opponent's captain and assigns (C) to their lowest-OVR starter
            if len(opp_team["players"]) < 2:
                return {"kind": "error", "message": "Opponent needs at least 2 players before stripping the armband!"}
            lowest = min(
                opp_team["players"],
                key=lambda p: (int(p.get("ovr") or 80), str(p.get("id") or "")),
            )
            for p in opp_team["players"]:
                p["isCaptain"] = p.get("id") == lowest.get("id")
            opp_team["captainId"] = lowest.get("id")
            opp_team["captainLocked"] = True
            event_detail = f"{lowest.get('name', '')} ({int(lowest.get('ovr') or 75)})"

        elif card_id == "sack_coach":
            # Coach Sacked!: zero-backfire — if empty, lock Caretaker Bench; else swap to a clashing coach
            cur_opp_mgr = str(opp_team.get("manager") or "").strip().lower()
            cur_my_mgr = str(my_team.get("manager") or "").strip().lower()
            opp_tac = str(opp_team.get("tactic") or "auto").strip().lower()
            if not cur_opp_mgr:
                opp_team["manager"] = ""
                opp_team["managerLocked"] = True
                event_detail = "Caretaker Bench (No Coach)"
            else:
                clashing = [
                    m for m in SACK_COACH_POOL
                    if m not in {cur_opp_mgr, cur_my_mgr} and COACH_META[m][1] != opp_tac
                ]
                pool = clashing or [m for m in SACK_COACH_POOL if m not in {cur_opp_mgr, cur_my_mgr}] or list(SACK_COACH_POOL)
                new_mgr = pool[secrets.randbelow(len(pool))]
                opp_team["manager"] = new_mgr
                opp_team["managerLocked"] = True
                event_detail = COACH_META[new_mgr][0]

        elif card_id == "neutral_ground":
            # Neutral Ground: zero-backfire — strips opponent home stadium & locks neutral venue for the match
            opp_team["stadium"] = ""
            opp_team["stadiumLocked"] = True
            room["forceNeutralVenue"] = True
            event_detail = "Neutral Ground"

        else:
            return {"kind": "error", "message": "Unknown trump card."}

        seat_tc["used"] = True
        tc["lastEvent"] = {
            "id": f"tc-{ts}-{role}",
            "role": role,
            "cardId": card_id,
            "detail": event_detail,
            "ts": ts,
        }
        return {"kind": "broadcast"}

    if action == "rematch":
        if room["phase"] != "finished":
            return {"kind": "error", "message": "Finish the current match before starting a rematch!"}

        room["firstPickRole"] = "blue" if room["firstPickRole"] == "red" else "red"
        room["draftStep"] = 0
        room["seed"] = None
        room["forceNeutralVenue"] = False
        room["matchNumber"] = int(room.get("matchNumber", 1)) + 1
        room["teams"][0]["players"] = []
        room["teams"][1]["players"] = []
        room["teams"][0]["captainId"] = None
        room["teams"][1]["captainId"] = None
        room["teams"][0]["captainLocked"] = False
        room["teams"][1]["captainLocked"] = False
        room["teams"][0]["tactic"] = "auto"
        room["teams"][1]["tactic"] = "auto"
        room["teams"][0]["manager"] = ""
        room["teams"][1]["manager"] = ""
        room["teams"][0]["managerLocked"] = False
        room["teams"][1]["managerLocked"] = False
        room["teams"][0]["stadium"] = ""
        room["teams"][1]["stadium"] = ""
        room["teams"][0]["stadiumLocked"] = False
        room["teams"][1]["stadiumLocked"] = False
        room["history"] = []
        room["trumpCards"] = _make_trump_state()
        room["chokeVotes"] = {}
        if room["seats"]["red"]:
            room["seats"]["red"]["ready"] = False
        if room["seats"]["blue"]:
            room["seats"]["blue"]["ready"] = False
        if room["seats"]["red"] and room["seats"]["blue"]:
            _enter_banning_phase(room, now_ms=ts)
        else:
            room["phase"] = "lobby"
            room["turnDeadline"] = None
        return {"kind": "broadcast"}

    return {"kind": "error", "message": f"Unknown action: {action}"}


def normalize_report_code(raw: Any) -> str:
    """Normalize and validate a short report link code (6-12 lowercase alphanumeric chars)."""
    code = re.sub(r"[^a-z0-9]", "", str(raw or "").strip().lower())
    if not REPORT_CODE_RE.match(code):
        return ""
    return code


def validate_report_token(raw_token: Any) -> dict[str, Any] | None:
    """Validate an encoded match report payload token and extract safe display metadata."""
    if not isinstance(raw_token, str):
        return None
    token = raw_token.strip()
    if token.startswith("#r="):
        token = token[3:]
    if not token or len(token) > MAX_REPORT_TOKEN_LEN:
        return None
    if not REPORT_TOKEN_RE.match(token):
        return None
    try:
        padded = token + "=" * ((4 - len(token) % 4) % 4)
        decoded_bytes = base64.urlsafe_b64decode(padded.encode("ascii"))
        if len(decoded_bytes) > MAX_REPORT_TOKEN_LEN:
            return None
        data = json.loads(decoded_bytes.decode("utf-8"))
    except Exception:
        return None
    if not isinstance(data, dict) or data.get("v") != 1:
        return None
    teams = data.get("t")
    if not isinstance(teams, list) or len(teams) != 2:
        return None
    seed = data.get("s")
    if isinstance(seed, bool) or not isinstance(seed, (int, float)) or int(seed) < 1:
        return None
    raw_games = data.get("g", 100)
    num_games = 100
    if not isinstance(raw_games, bool) and isinstance(raw_games, (int, float)):
        num_games = max(1, min(10_000, int(raw_games)))
    team_names: list[str] = []
    for idx, tm in enumerate(teams):
        if not isinstance(tm, dict):
            return None
        players = tm.get("p")
        if not isinstance(players, list) or len(players) == 0 or len(players) > 11:
            return None
        fallback = "Blue Squad" if idx == 0 else "Red Squad"
        raw_name = _CTRL_AND_ANGLE_RE.sub("", str(tm.get("n") or "")).strip()[:28]
        team_names.append(raw_name or fallback)
    return {
        "token": token,
        "teamA": team_names[0],
        "teamB": team_names[1],
        "numGames": num_games,
        "seed": int(seed),
    }


def generate_report_code(token: str, length: int = 8) -> str:
    """Derive a deterministic, URL-safe, human-friendly short code from a report token."""
    digest = hashlib.sha256(token.encode("utf-8")).digest()
    num = int.from_bytes(digest[:10], "big")
    base = len(REPORT_ALPHABET)
    chars: list[str] = []
    for _ in range(max(6, min(12, length))):
        num, rem = divmod(num, base)
        chars.append(REPORT_ALPHABET[rem])
    return "".join(chars)


def inject_report_og_meta(html_text: str, meta: dict[str, Any], code: str) -> str:
    """Rewrite <title> and OG tags on served index.html for rich short report link previews."""
    team_a = html.escape(str(meta.get("teamA") or "Blue Squad"), quote=True)
    team_b = html.escape(str(meta.get("teamB") or "Red Squad"), quote=True)
    num_games = int(meta.get("numGames") or 100)
    match_label = "1-Match Final" if num_games == 1 else f"{num_games}-Match Series"
    title = f"{team_a} vs {team_b} · El Tashkeela Match Report"
    desc = f"Full tactical match report ({match_label}): heat map, shot map, chemistry, and highlights on El Tashkeela."
    report_url = f"https://{CANONICAL_HOST}/r/{html.escape(code, quote=True)}"
    out = re.sub(r"<title>.*?</title>", lambda _: f"<title>{title}</title>", html_text, count=1, flags=re.S)
    out = re.sub(
        r'(<meta\s+property="og:title"\s+content=")[^"]*(")',
        lambda m: f"{m.group(1)}{title}{m.group(2)}",
        out,
        count=1,
    )
    out = re.sub(
        r'(<meta\s+property="og:description"\s+content=")[^"]*(")',
        lambda m: f"{m.group(1)}{desc}{m.group(2)}",
        out,
        count=1,
    )
    out = re.sub(
        r'(<meta\s+property="og:url"\s+content=")[^"]*(")',
        lambda m: f"{m.group(1)}{report_url}{m.group(2)}",
        out,
        count=1,
    )
    out = re.sub(
        r'(<meta\s+name="twitter:title"\s+content=")[^"]*(")',
        lambda m: f"{m.group(1)}{title}{m.group(2)}",
        out,
        count=1,
    )
    out = re.sub(
        r'(<meta\s+name="twitter:description"\s+content=")[^"]*(")',
        lambda m: f"{m.group(1)}{desc}{m.group(2)}",
        out,
        count=1,
    )
    return out


# =====================================================================
# Zero-Login 6-Char "Shilla" Mini-Leagues (Daily + Khomasy Leaderboard)
# =====================================================================

_SHILLA_ROASTS: list[tuple[str, str]] = [
    (
        "Tea round is officially on {name} this week. Relegated to the plastic chair!",
        "الشاي والليمون على حساب {name} الأسبوع ده. انزل على كرسي البلاستيك!",
    ),
    (
        "{name} finished bottom of the Shilla table. Even the keeper refused to pass!",
        "{name} في قاع جدول الشلة. ده الحارس نفسه مش راضي يباصيله!",
    ),
    (
        "Certified 3aweel of the Week: {name}. Tactics looked like an accidental pocket-dial.",
        "عويل الأسبوع رسمي: {name}. التشكيلة شكلها اتعملت بالغلط في الجيب!",
    ),
    (
        "{name} owes the whole WhatsApp group an apology and two mint teas.",
        "{name} مديون لجروب الواتساب كله باعتذار وكوبايتين شاي بالنعناع.",
    ),
    (
        "Woodenspoon alert! {name} is fighting relegation in their own friends group.",
        "إنذار هبوط! {name} بينافس على المركز الأخير وسط صحابه!",
    ),
]


def normalize_shilla_code(raw: Any) -> str:
    """Normalize and validate a 6-char Shilla code from ROOM_ALPHABET."""
    code = re.sub(r"[^A-Za-z0-9]", "", str(raw or "").strip().upper())
    if not SHILLA_CODE_RE.match(code):
        return ""
    return code


def generate_shilla_code() -> str:
    return "".join(secrets.choice(ROOM_ALPHABET) for _ in range(6))


def get_iso_week_key(now_ms: int | None = None) -> str:
    ts_s = (_now(now_ms)) / 1000.0
    iso = datetime.fromtimestamp(ts_s, tz=timezone.utc).isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def _sanitize_shilla_label(raw: Any, fallback: str, max_len: int = 28) -> str:
    cleaned = _CTRL_AND_ANGLE_RE.sub("", str(raw or "")).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)[:max_len].strip()
    return cleaned or fallback


def _sanitize_shilla_member_id(raw_id: Any, member_name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "", str(raw_id or "").strip())[:36]
    if len(cleaned) >= 4:
        return cleaned
    slug = hashlib.sha256(member_name.strip().lower().encode("utf-8")).hexdigest()[:12]
    return f"m_{slug}"


def create_shilla_state(
    code: str,
    name: Any,
    creator_name: Any = "",
    member_id: Any = "",
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    ts = _now(now_ms)
    clean_code = normalize_shilla_code(code) or generate_shilla_code()
    shilla_name = _sanitize_shilla_label(name, f"Shilla {clean_code}", 32)
    members: dict[str, dict[str, Any]] = {}
    if str(creator_name or "").strip():
        m_name = _sanitize_shilla_label(creator_name, "Captain", 24)
        mid = _sanitize_shilla_member_id(member_id, m_name)
        members[mid] = {
            "id": mid,
            "name": m_name,
            "joinedAt": ts,
            "dailyPoints": 0,
            "khomasyPoints": 0,
            "dailyPlayed": 0,
            "khomasyPlayed": 0,
            "wins": 0,
            "losses": 0,
            "weekly": {},
            "seenEvents": [],
        }
    return {
        "kind": "shilla_group",
        "code": clean_code,
        "name": shilla_name,
        "createdAt": ts,
        "updatedAt": ts,
        "members": members,
        "feed": [],
    }


def apply_shilla_submit(
    shilla: dict[str, Any],
    payload: dict[str, Any],
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    """Register a member join or idempotent Daily/Khomasy match score in a Shilla group."""
    if not isinstance(shilla, dict) or shilla.get("kind") != "shilla_group":
        return {"error": "Shilla group not found"}
    if not isinstance(payload, dict):
        return {"error": "Invalid Shilla payload"}

    ts = _now(now_ms)
    week_key = get_iso_week_key(ts)
    members = shilla.setdefault("members", {})
    m_name = _sanitize_shilla_label(payload.get("memberName") or payload.get("name"), "Manager", 24)
    mid = _sanitize_shilla_member_id(payload.get("memberId"), m_name)

    if mid not in members:
        if len(members) >= MAX_SHILLA_MEMBERS:
            return {"error": f"Shilla is full (max {MAX_SHILLA_MEMBERS} friends)."}
        members[mid] = {
            "id": mid,
            "name": m_name,
            "joinedAt": ts,
            "dailyPoints": 0,
            "khomasyPoints": 0,
            "dailyPlayed": 0,
            "khomasyPlayed": 0,
            "wins": 0,
            "losses": 0,
            "weekly": {},
            "seenEvents": [],
        }
    else:
        members[mid]["name"] = m_name

    member = members[mid]
    mode = str(payload.get("mode") or "join").strip().lower()
    if mode == "join":
        shilla["updatedAt"] = ts
        return {"duplicate": False, "joined": True, "memberId": mid, "view": build_shilla_public_view(shilla, now_ms=ts)}

    if mode not in {"daily", "khomasy"}:
        return {"error": "Mode must be 'daily', 'khomasy', or 'join'."}

    raw_event_key = re.sub(r"[^a-zA-Z0-9:_-]+", "", str(payload.get("eventKey") or "").strip())[:64]
    if not raw_event_key:
        raw_event_key = f"{mode}:{week_key}:{ts // 60000}"
    event_key = f"{mode}:{raw_event_key}" if not raw_event_key.startswith(f"{mode}:") else raw_event_key

    seen = member.setdefault("seenEvents", [])
    if event_key in seen:
        return {"duplicate": True, "memberId": mid, "view": build_shilla_public_view(shilla, now_ms=ts)}

    pts = clamp_int(payload.get("points"), 0, 50, 0)
    won = bool(payload.get("won", False))
    lost = bool(payload.get("lost", not won and pts <= 1))
    detail = _sanitize_shilla_label(payload.get("detail"), "", 48)

    seen.append(event_key)
    if len(seen) > 80:
        del seen[:-80]

    if mode == "daily":
        member["dailyPoints"] = int(member.get("dailyPoints", 0)) + pts
        member["dailyPlayed"] = int(member.get("dailyPlayed", 0)) + 1
    else:
        member["khomasyPoints"] = int(member.get("khomasyPoints", 0)) + pts
        member["khomasyPlayed"] = int(member.get("khomasyPlayed", 0)) + 1

    if won:
        member["wins"] = int(member.get("wins", 0)) + 1
    elif lost:
        member["losses"] = int(member.get("losses", 0)) + 1

    weekly = member.setdefault("weekly", {})
    wb = weekly.setdefault(
        week_key,
        {"points": 0, "dailyPoints": 0, "khomasyPoints": 0, "wins": 0, "losses": 0, "played": 0},
    )
    wb["points"] = int(wb.get("points", 0)) + pts
    if mode == "daily":
        wb["dailyPoints"] = int(wb.get("dailyPoints", 0)) + pts
    else:
        wb["khomasyPoints"] = int(wb.get("khomasyPoints", 0)) + pts
    wb["played"] = int(wb.get("played", 0)) + 1
    if won:
        wb["wins"] = int(wb.get("wins", 0)) + 1
    elif lost:
        wb["losses"] = int(wb.get("losses", 0)) + 1
    wb["lastEventAt"] = ts

    # Keep only the latest 8 ISO weeks per member to keep DO storage compact
    if len(weekly) > 8:
        for old_k in sorted(weekly.keys())[:-8]:
            weekly.pop(old_k, None)

    feed = shilla.setdefault("feed", [])
    feed.insert(
        0,
        {
            "memberId": mid,
            "memberName": m_name,
            "mode": mode,
            "points": pts,
            "won": won,
            "detail": detail,
            "weekKey": week_key,
            "ts": ts,
        },
    )
    if len(feed) > MAX_SHILLA_FEED:
        del feed[MAX_SHILLA_FEED:]

    shilla["updatedAt"] = ts
    return {"duplicate": False, "memberId": mid, "view": build_shilla_public_view(shilla, now_ms=ts)}


def build_shilla_public_view(shilla: dict[str, Any], *, now_ms: int | None = None) -> dict[str, Any]:
    """Build ranked weekly + all-time Shilla standings and crown weekly 3aweel of the Week."""
    ts = _now(now_ms)
    week_key = get_iso_week_key(ts)
    members = shilla.get("members") if isinstance(shilla.get("members"), dict) else {}
    rows: list[dict[str, Any]] = []
    for mid, m in members.items():
        if not isinstance(m, dict):
            continue
        wb = (m.get("weekly") or {}).get(week_key) or {}
        d_pts = int(m.get("dailyPoints", 0))
        k_pts = int(m.get("khomasyPoints", 0))
        w_pts = int(wb.get("points", 0))
        rows.append({
            "id": str(m.get("id") or mid),
            "name": str(m.get("name") or "Manager"),
            "weeklyPoints": w_pts,
            "weeklyDailyPoints": int(wb.get("dailyPoints", 0)),
            "weeklyKhomasyPoints": int(wb.get("khomasyPoints", 0)),
            "weeklyPlayed": int(wb.get("played", 0)),
            "weeklyWins": int(wb.get("wins", 0)),
            "weeklyLosses": int(wb.get("losses", 0)),
            "totalPoints": d_pts + k_pts,
            "dailyPoints": d_pts,
            "khomasyPoints": k_pts,
            "dailyPlayed": int(m.get("dailyPlayed", 0)),
            "khomasyPlayed": int(m.get("khomasyPlayed", 0)),
            "wins": int(m.get("wins", 0)),
            "losses": int(m.get("losses", 0)),
        })

    rows.sort(
        key=lambda r: (
            -r["weeklyPoints"],
            -r["totalPoints"],
            -r["weeklyWins"],
            r["weeklyLosses"],
            r["name"].lower(),
        )
    )
    for idx, r in enumerate(rows):
        r["rank"] = idx + 1

    leader = rows[0] if rows else None
    aweel: dict[str, Any] | None = None
    if len(rows) >= 2:
        # Prefer the lowest-scoring member who played this week if >= 2 played, else bottom of the table
        active_week = [r for r in rows if r["weeklyPlayed"] > 0]
        bottom = active_week[-1] if len(active_week) >= 2 else rows[-1]
        roast_seed = hashlib.sha256(f"{shilla.get('code', '')}:{week_key}:{bottom['id']}".encode("utf-8")).digest()[0]
        en_tpl, ar_tpl = _SHILLA_ROASTS[roast_seed % len(_SHILLA_ROASTS)]
        aweel = {
            "id": bottom["id"],
            "name": bottom["name"],
            "weeklyPoints": bottom["weeklyPoints"],
            "weeklyPlayed": bottom["weeklyPlayed"],
            "weeklyLosses": bottom["weeklyLosses"],
            "roastEn": en_tpl.format(name=bottom["name"]),
            "roastAr": ar_tpl.format(name=bottom["name"]),
        }

    return {
        "exists": True,
        "code": str(shilla.get("code") or ""),
        "name": str(shilla.get("name") or "Cairo Shilla"),
        "weekKey": week_key,
        "memberCount": len(rows),
        "standings": rows,
        "leader": leader,
        "aweel": aweel,
        "recentFeed": list(shilla.get("feed") or [])[:12],
        "updatedAt": int(shilla.get("updatedAt") or ts),
    }


