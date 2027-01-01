#!/usr/bin/env python3
"""Offline-first Player Data ETL for El Tashkeela (`public/players.min.json`).

Merges:
  1. Existing base global/legend catalog (`public/players.min.json`)
  2. 2026/27 Egyptian Premier League stats CSV (`scripts/data/epl_2026_27.csv`)
     with a strict minutes floor (`MIN_MINUTES_FLOOR = 450`) and competition-tier
     weighting (`CAF_CL`, `CAF_CC`, `EPL_MID`, `EPL_LOW`).
  3. Curated Egyptian Legends & Abroad overlay (`scripts/data/egypt_legends.json`)
     across eras: `classic`, `90s`, `2000s`, `2010s`, `modern`.
  4. Curated multi-era variant cards (`scripts/data/era_variants.json`) sharing
     the base player's `wiki` key for 1-human-per-match clash protection.

Outputs calibrated `ovr`, `att`, `def`, `era`, `scope`, `aliases`, and headline
`stats` (`g`, `a`, `apps`) into `public/players.min.json`.
"""

from __future__ import annotations

import csv
import json
import re
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_BASE_PATH = ROOT / "public" / "players.min.json"
DEFAULT_CSV_PATH = ROOT / "scripts" / "data" / "epl_2026_27.csv"
DEFAULT_LEGENDS_PATH = ROOT / "scripts" / "data" / "egypt_legends.json"
DEFAULT_ERA_VARIANTS_PATH = ROOT / "scripts" / "data" / "era_variants.json"
DEFAULT_AR_NAMES_PATH = ROOT / "scripts" / "data" / "ar_names_map.json"
DEFAULT_TM_PATH = ROOT / "scripts" / "data" / "transfermarkt_2026.json"
DEFAULT_WORLD_ICONS_PATH = ROOT / "scripts" / "data" / "world_icons_expansion.json"

MIN_MINUTES_FLOOR = 450

COMP_TIER_WEIGHTS: dict[str, float] = {
    "UCL": 1.08,
    "PL": 1.07,
    "CAF_CL": 1.00,
    "CAF_CC": 0.98,
    "EPL_MID": 0.94,
    "EPL_LOW": 0.90,
}


CANONICAL_NAME_ALIASES: dict[str, str] = {
    "trezeguet": "mahmoud trezeguet",
    "rami rabia": "ramy rabia",
    "magdy abdelghani": "magdi abdelghani",
    "magdy abdel ghani": "magdi abdelghani",
    "magdi abdel ghani": "magdi abdelghani",
    "mahmoud el khatib": "mahmoud el khatib",
    "el shahat": "hussein el shahat",
    "abdallah el said": "abdallah el said",
    "flavio": "flavio amado",
    "ahmed el mohamady": "ahmed elmohamady",
    "ahmed el mohammadi": "ahmed elmohamady",
    "ahmed hossam mido": "mido",
    "moustafa abdou": "mostafa abdou",
    "nasser mansi": "nasser mansy",
    "alisson": "alisson becker",
    "heung min son": "son heung min",
    "neymar": "neymar jr",
    "daniel carvajal": "dani carvajal",
}

INTL_LEGEND_ERA_OVERRIDES: dict[str, str] = {
    "pele": "classic",
    "diego maradona": "classic",
    "johan cruyff": "classic",
    "alfredo di stefano": "classic",
    "franz beckenbauer": "classic",
    "ferenc puskas": "classic",
    "garrincha": "classic",
    "eusebio": "classic",
    "gerd muller": "classic",
    "lev yashin": "classic",
    "george best": "classic",
    "bobby charlton": "classic",
    "bobby moore": "classic",
    "michel platini": "classic",
    "zico": "classic",
    "socrates": "classic",
    "marco van basten": "90s",
    "ruud gullit": "90s",
    "lothar matthaus": "90s",
    "franco baresi": "90s",
    "roberto baggio": "90s",
    "romario": "90s",
    "dennis bergkamp": "90s",
    "eric cantona": "90s",
    "gabriel batistuta": "90s",
    "hristo stoichkov": "90s",
    "peter schmeichel": "90s",
    "marcel desailly": "90s",
    "rivaldo": "90s",
    "george weah": "90s",
}

CANONICAL_ID_OVERRIDES: dict[str, str] = {
    "ramirabia": "rabia",
    "magdy_abdelghani": "magdiabdelghani",
    "khatib": "el_khatib",
    "shehata": "hassanshehata",
    "saleh_selim": "salehselim",
    "farouk_gaafar": "faroukgaafar",
    "hadary": "el_hadary",
    "zidan_m": "zidan",
    "meteb": "moteab",
    "hosny_abdrabo": "hosnyabdrabo",
    "fathy_a": "ahmed_fathy",
    "shawky": "mohamedshawky",
    "moawad": "sayed_moawad",
    "tarek_hamed": "tarekhamed",
    "walid_soliman": "walidsoliman",
    "shenawy": "el_shenawy",
    "hany": "mohamedhany",
    "yasser": "yasseribrahim",
    "attia": "marwanattia",
    "emam": "emam_ashour",
    "shahat": "el_shahat",
    "abdallah_said": "abdallahelsaid",
    "a_shenawy": "ahmedelshenawy",
    "hamdy_m": "mohamedhamdy",
}


def normalize_key(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", str(text or ""))
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", stripped.lower()).strip()


def canonical_name_key(text: str) -> str:
    key = normalize_key(text)
    return CANONICAL_NAME_ALIASES.get(key, key)


def canonical_id(pid: str) -> str:
    cleaned = str(pid or "").strip()
    return CANONICAL_ID_OVERRIDES.get(cleaned, cleaned)


def role_for_pos(pos: str) -> str:
    p = str(pos or "CM").upper()
    if p == "GK":
        return "GK"
    if p in {"CB", "LB", "RB", "LWB", "RWB"}:
        return "DEF"
    if p in {"ST", "CF", "LW", "RW", "LF", "RF", "SS"}:
        return "FWD"
    return "MID"


def clamp_int(val: float, lo: int = 30, hi: int = 99) -> int:
    return int(round(max(float(lo), min(float(hi), val))))


def compute_att_def_split(player: dict[str, Any]) -> tuple[int, int]:
    """Compute calibrated headline ATT and DEF split ratings (1..99)."""
    role = player.get("role") or role_for_pos(player.get("pos", "CM"))
    pac = float(player.get("pac", player.get("ovr", 80)))
    sho = float(player.get("sho", player.get("ovr", 80)))
    pas = float(player.get("pas", player.get("ovr", 80)))
    dri = float(player.get("dri", player.get("ovr", 80)))
    dfn = float(player.get("def", player.get("ovr", 70)))
    phy = float(player.get("phy", player.get("ovr", 75)))
    gk = float(player.get("gk", player.get("ovr", 80)))

    if role == "GK":
        att = clamp_int(0.50 * pas + 0.30 * pac + 0.20 * dri, 32, 75)
        defense = clamp_int(0.75 * gk + 0.15 * phy + 0.10 * dfn, 50, 99)
    else:
        att = clamp_int(0.38 * sho + 0.32 * dri + 0.20 * pas + 0.10 * pac, 35, 99)
        defense = clamp_int(0.68 * dfn + 0.22 * phy + 0.10 * pac, 32, 99)
    return att, defense


PREFERRED_STYLE_OVERRIDES: dict[str, str] = {
    # Counter Attack icons (blistering transition stars)
    "mohamed salah": "counter_attack",
    "kylian mbappe": "counter_attack",
    "vinicius junior": "counter_attack",
    "thierry henry": "counter_attack",
    "mohamed barakat": "counter_attack",
    "gareth bale": "counter_attack",
    "marcus rashford": "counter_attack",
    "sadio mane": "counter_attack",
    "son heung min": "counter_attack",
    "achraf hakimi": "counter_attack",
    "mostafa abdou": "counter_attack",
    "omar marmoush": "counter_attack",
    "mahmoud trezeguet": "counter_attack",
    "ronaldo nazario": "counter_attack",
    "samuel eto o": "counter_attack",
    "didier drogba": "counter_attack",
    "karim benzema": "counter_attack",
    "antoine griezmann": "counter_attack",
    "jamie vardy": "counter_attack",
    # All-Out Attack icons (relentless box/volume finishers & magic #10s)
    "lionel messi": "all_out_attack",
    "diego maradona": "all_out_attack",
    "pele": "all_out_attack",
    "cristiano ronaldo": "all_out_attack",
    "erling haaland": "all_out_attack",
    "mahmoud el khatib": "all_out_attack",
    "saleh selim": "all_out_attack",
    "hassan el shazly": "all_out_attack",
    "mohamed aboutrika": "all_out_attack",
    "zinedine zidane": "all_out_attack",
    "johan cruyff": "all_out_attack",
    "ronaldinho": "all_out_attack",
    "marco van basten": "all_out_attack",
    "gerd muller": "all_out_attack",
    "ferenc puskas": "all_out_attack",
    "robert lewandowski": "all_out_attack",
    "neymar": "all_out_attack",
    "taher abouzeid": "all_out_attack",
    "hazem emam": "all_out_attack",
    "hossam hassan": "high_press",
    # High Press icons (engines, tiki-taka controllers, gegenpressers)
    "n golo kante": "high_press",
    "gennaro gattuso": "high_press",
    "hossam ashour": "high_press",
    "tarek hamed": "high_press",
    "federico valverde": "high_press",
    "rodri": "high_press",
    "pedri": "high_press",
    "xavi": "high_press",
    "andres iniesta": "high_press",
    "sergio busquets": "high_press",
    "ahmed hassan": "high_press",
    "emam ashour": "high_press",
    "marwan attia": "high_press",
    "jude bellingham": "high_press",
    "kevin de bruyne": "high_press",
    "bernardo silva": "high_press",
    "declan rice": "high_press",
    "lothar matthaus": "high_press",
    "roy keane": "high_press",
    "patrick vieira": "high_press",
    "steven gerrard": "high_press",
    "edgar davids": "high_press",
    "claude makelele": "high_press",
    "clarence seedorf": "high_press",
    "joshua kimmich": "high_press",
    "gavi": "high_press",
    "bruno fernandes": "high_press",
    # Park the Bus icons (defensive walls & elite shot-stoppers)
    "paolo maldini": "park_the_bus",
    "franco baresi": "park_the_bus",
    "alessandro nesta": "park_the_bus",
    "giorgio chiellini": "park_the_bus",
    "wael gomaa": "park_the_bus",
    "hany ramzy": "park_the_bus",
    "fabio cannavaro": "park_the_bus",
    "virgil van dijk": "park_the_bus",
    "carles puyol": "park_the_bus",
    "sergio ramos": "park_the_bus",
    "ibrahim youssef": "park_the_bus",
    "ashraf kasem": "park_the_bus",
    "emad el nahhas": "park_the_bus",
    "essam el hadary": "park_the_bus",
    "gianluigi buffon": "park_the_bus",
    "jan oblak": "park_the_bus",
    "manuel neuer": "park_the_bus",
    "ahmed shobeir": "park_the_bus",
    "mohamed el shenawy": "park_the_bus",
    "thibaut courtois": "park_the_bus",
    "alisson": "park_the_bus",
    "iker casillas": "park_the_bus",
    "lev yashin": "park_the_bus",
    # Balanced icons (versatile conductors & calm orchestrators)
    "luka modric": "balanced",
    "toni kroos": "balanced",
    "philipp lahm": "balanced",
    "andrea pirlo": "balanced",
    "franz beckenbauer": "balanced",
    "hassan shehata": "balanced",
    "abdallah el said": "balanced",
    "ricardo kaka": "balanced",
    "david beckham": "balanced",
    "frank lampard": "balanced",
    "paul scholes": "balanced",
    "xabi alonso": "balanced",
    "javier zanetti": "balanced",
    "roberto carlos": "balanced",
    "cafu": "balanced",
    "dani alves": "balanced",
    "rabie yassin": "balanced",
    "ibrahim hassan": "balanced",
    "sayed moawad": "balanced",
    "ahmed fathy": "balanced",
}


def infer_preferred_style(player: dict[str, Any]) -> str:
    """Assign each player a football-authentic preferredStyle matching one of the 5 tactics."""
    existing = str(player.get("preferredStyle") or "").strip().lower()
    if existing in {"high_press", "counter_attack", "all_out_attack", "park_the_bus", "balanced"}:
        return existing

    name_raw = str(player.get("name") or "")
    # Strip era suffix in parentheses e.g. "Lionel Messi (Barça '12)" -> "lionel messi"
    base_name = re.sub(r"\s*\([^)]*\)\s*$", "", name_raw).strip()
    norm_base = normalize_key(base_name)
    norm_full = normalize_key(name_raw)
    if norm_full in PREFERRED_STYLE_OVERRIDES:
        return PREFERRED_STYLE_OVERRIDES[norm_full]
    if norm_base in PREFERRED_STYLE_OVERRIDES:
        return PREFERRED_STYLE_OVERRIDES[norm_base]

    role = str(player.get("role") or role_for_pos(player.get("pos", "CM"))).upper()
    pos = str(player.get("pos") or "CM").upper()
    pac = float(player.get("pac", player.get("ovr", 78)))
    sho = float(player.get("sho", player.get("ovr", 75)))
    pas = float(player.get("pas", player.get("ovr", 76)))
    dri = float(player.get("dri", player.get("ovr", 76)))
    dfn = float(player.get("def", player.get("ovr", 65)))
    phy = float(player.get("phy", player.get("ovr", 76)))
    gk = float(player.get("gk", 20))

    if role == "GK":
        # Modern sweeper keepers lean high_press/balanced; classic shot-stoppers lean park_the_bus
        if pas >= 76 and pac >= 54:
            return "high_press"
        if pas >= 72:
            return "balanced"
        return "park_the_bus"

    if role == "DEF":
        if pos in {"LB", "RB", "LWB", "RWB"}:
            if pac >= 83:
                return "counter_attack"
            if pas >= 78 and dri >= 75:
                return "balanced"
            return "high_press" if phy >= 80 else "park_the_bus"
        # CB
        if dfn >= 82 or phy >= 84:
            return "park_the_bus"
        if pas >= 75 and dri >= 70:
            return "balanced"
        return "park_the_bus"

    if role == "MID":
        if pos == "CAM":
            if sho >= 82 and dri >= 84:
                return "all_out_attack"
            return "balanced" if pas >= dri else "high_press"
        if pos == "CDM":
            if dfn >= 80 and phy >= 82:
                return "park_the_bus" if pas < 78 else "high_press"
            return "high_press"
        if pos in {"LM", "RM"} and pac >= 82:
            return "counter_attack"
        if (pas + dri) / 2.0 >= 81 and dfn >= 68:
            return "high_press"
        if abs(sho - dfn) <= 14 and pas >= 76:
            return "balanced"
        return "high_press" if phy >= 75 else "balanced"

    # FWD
    if pos in {"LW", "RW", "LF", "RF"} and pac >= 84 and pac >= sho + 1:
        return "counter_attack"
    if pac >= 87 and pac >= sho + 2:
        return "counter_attack"
    if sho >= 83 or dri >= 84:
        return "all_out_attack"
    if phy >= 80 and sho >= 78:
        return "all_out_attack"
    if pas >= 78 and dri >= 78:
        return "balanced"
    return "counter_attack" if pac >= 80 else "all_out_attack"


def infer_era_and_scope(player: dict[str, Any]) -> tuple[str, str]:
    """Infer era and human-readable scope badge when missing on base catalog entries."""
    era = str(player.get("era") or "").strip().lower()
    scope = str(player.get("scope") or "").strip()
    club = str(player.get("club") or "")
    nation = str(player.get("nation") or "")

    if not era:
        if "legend" in club.lower():
            era = "2000s"
        else:
            era = "modern"

    if not scope:
        if "legend" in club.lower():
            scope = f"{era.upper()} Legend" if era in {"90s", "2000s", "2010s"} else "All-Time Legend"
        elif nation.lower() == "egypt" and club.lower() not in {"al ahly", "zamalek", "pyramids fc", "al masry", "ismaily"}:
            scope = "Abroad · Egypt NT"
        else:
            scope = "2026/27 Modern"

    return era, scope


def synthesize_stats_if_missing(player: dict[str, Any]) -> dict[str, int]:
    """Provide deterministic realistic career/season headline stats when not explicitly supplied."""
    existing = player.get("stats")
    if isinstance(existing, dict) and {"g", "a", "apps"}.issubset(existing.keys()):
        return {
            "g": int(existing["g"]),
            "a": int(existing["a"]),
            "apps": int(existing["apps"]),
        }
    ovr = int(player.get("ovr", 80))
    role = player.get("role") or role_for_pos(player.get("pos", "CM"))
    is_legend = "legend" in str(player.get("club", "")).lower()
    apps = (280 + (ovr - 75) * 14) if is_legend else (24 + (ovr - 75) * 2)
    apps = max(18, apps)
    if role == "GK":
        goals, assists = 0, 1 if is_legend else 0
    elif role == "DEF":
        goals = max(1, int(round(apps * (0.04 + max(0, ovr - 80) * 0.003))))
        assists = max(1, int(round(apps * (0.08 if player.get("pos") in {"LB", "RB"} else 0.03))))
    elif role == "MID":
        goals = max(2, int(round(apps * (0.16 + max(0, ovr - 80) * 0.008))))
        assists = max(3, int(round(apps * (0.24 + max(0, ovr - 80) * 0.010))))
    else:
        goals = max(5, int(round(apps * (0.42 + max(0, ovr - 80) * 0.018))))
        assists = max(2, int(round(apps * (0.18 + max(0, ovr - 80) * 0.008))))
    return {"g": goals, "a": assists, "apps": apps}


def calibrate_epl_csv_row(row: dict[str, str]) -> dict[str, Any] | None:
    """Convert a 2026/27 EPL CSV stats row into a calibrated catalog player.

    Enforces `MIN_MINUTES_FLOOR` so tiny-sample players are filtered out.
    """
    minutes = int(row.get("minutes") or 0)
    if minutes < MIN_MINUTES_FLOOR:
        return None

    apps = max(1, int(row.get("apps") or 1))
    goals = max(0, int(row.get("goals") or 0))
    assists = max(0, int(row.get("assists") or 0))
    clean_sheets = max(0, int(row.get("clean_sheets") or 0))
    pos = str(row.get("pos") or "CM").strip().upper()
    role = role_for_pos(pos)
    tier = str(row.get("comp_tier") or "EPL_MID").strip().upper()
    tier_weight = COMP_TIER_WEIGHTS.get(tier, 0.94)

    p90 = max(minutes / 90.0, 5.0)
    g90 = goals / p90
    a90 = assists / p90
    cs_rate = clean_sheets / float(apps)
    reliability = min(1.0, minutes / 2100.0)

    # Calibrate OVR with competition-tier weighting (domestic ceiling 85 so legends/PL stars stay above)
    if role == "GK":
        raw_ovr = 72.5 + cs_rate * 10.5 + reliability * 2.5
    elif role == "DEF":
        raw_ovr = 72.5 + cs_rate * 6.0 + (g90 + a90) * 8.5 + reliability * 2.5
    elif role == "MID":
        raw_ovr = 72.5 + (g90 * 11.0 + a90 * 12.5) + cs_rate * 2.2 + reliability * 2.5
    else:
        raw_ovr = 72.5 + (g90 * 11.5 + a90 * 8.5) + reliability * 2.5

    ovr = clamp_int(raw_ovr * tier_weight, 71, 85)

    # Attribute profile derived from role + production
    if role == "GK":
        pac, sho, pas, dri, dfn, phy, gk = 54, 38, clamp_int(ovr - 10, 62, 82), 56, 52, clamp_int(ovr - 1, 74, 86), clamp_int(ovr + 2, 74, 89)
    elif role == "DEF":
        is_fb = pos in {"LB", "RB", "LWB", "RWB"}
        pac = clamp_int((ovr + 3) if is_fb else (ovr - 4), 68, 88)
        sho = clamp_int(ovr - (12 if is_fb else 24), 48, 78)
        pas = clamp_int(ovr - (1 if is_fb else 7), 66, 86)
        dri = clamp_int(ovr - (2 if is_fb else 12), 62, 84)
        dfn = clamp_int(ovr + (2 if not is_fb else -1), 73, 87)
        phy = clamp_int(ovr + (3 if not is_fb else -2), 72, 88)
        gk = 20
    elif role == "MID":
        is_cdm = pos == "CDM"
        pac = clamp_int(ovr - (4 if is_cdm else 1), 70, 86)
        sho = clamp_int(ovr - (10 if is_cdm else 2) + g90 * 10, 64, 87)
        pas = clamp_int(ovr + 1 + a90 * 8, 73, 89)
        dri = clamp_int(ovr + (0 if not is_cdm else -5), 72, 88)
        dfn = clamp_int(ovr + (3 if is_cdm else -12), 52, 86)
        phy = clamp_int(ovr + (3 if is_cdm else -4), 68, 87)
        gk = 20
    else:
        is_winger = pos in {"LW", "RW"}
        pac = clamp_int(ovr + (4 if is_winger else 1), 76, 92)
        sho = clamp_int(ovr + (2 if not is_winger else 0) + g90 * 4, 74, 89)
        pas = clamp_int(ovr - (2 if is_winger else 7) + a90 * 8, 68, 87)
        dri = clamp_int(ovr + (3 if is_winger else -1), 74, 90)
        dfn = clamp_int(44 + (8 if is_winger else 0), 38, 58)
        phy = clamp_int(ovr + (3 if not is_winger else -4), 68, 88)
        gk = 18

    raw_aliases = [a.strip() for a in str(row.get("aliases") or "").split("|") if a.strip()]
    name_ar = str(row.get("name_ar") or "").strip()
    if name_ar and name_ar not in raw_aliases:
        raw_aliases.append(name_ar)

    player: dict[str, Any] = {
        "id": str(row["id"]).strip(),
        "name": str(row["name"]).strip(),
        "nameAr": name_ar,
        "aliases": raw_aliases,
        "club": str(row["club"]).strip(),
        "nation": str(row["nation"]).strip(),
        "era": "modern",
        "scope": "2026/27 EPL",
        "pos": pos,
        "role": role,
        "ovr": ovr,
        "pac": pac,
        "sho": sho,
        "pas": pas,
        "dri": dri,
        "def": dfn,
        "phy": phy,
        "gk": gk,
        "stats": {"g": goals, "a": assists, "apps": apps},
    }
    att, defense = compute_att_def_split(player)
    player["att"] = att
    player["def"] = max(player["def"], defense) if role != "GK" else player["def"]
    player["defRating"] = defense
    return player


def merge_aliases(existing: list[str], added: list[str], name_ar: str = "") -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in list(existing or []) + list(added or []) + ([name_ar] if name_ar else []):
        val = str(item or "").strip()
        if not val:
            continue
        k = val.lower()
        if k not in seen:
            seen.add(k)
            out.append(val)
    return out


EXTENDED_STAT_KEYS = ("sta", "cmp", "set", "aer", "vis", "wrk")

# Hand-tuned specialist signatures for iconic stars already in the catalog.
# Any omitted stat falls back to the position/rating-calibrated formula.
EXTENDED_STAT_SPECIALISTS: dict[str, dict[str, int]] = {
    "lionel messi": {"sta": 82, "cmp": 98, "set": 96, "aer": 60, "vis": 99, "wrk": 72},
    "cristiano ronaldo": {"sta": 90, "cmp": 97, "set": 90, "aer": 96, "vis": 85, "wrk": 84},
    "diego maradona": {"sta": 88, "cmp": 97, "set": 95, "aer": 66, "vis": 99, "wrk": 82},
    "pele": {"sta": 91, "cmp": 97, "set": 88, "aer": 91, "vis": 95, "wrk": 86},
    "johan cruyff": {"sta": 90, "cmp": 95, "set": 86, "aer": 76, "vis": 97, "wrk": 88},
    "zinedine zidane": {"sta": 87, "cmp": 97, "set": 89, "aer": 85, "vis": 97, "wrk": 81},
    "ronaldinho": {"sta": 84, "cmp": 93, "set": 93, "aer": 70, "vis": 96, "wrk": 73},
    "ronaldo nazario": {"sta": 84, "cmp": 96, "set": 82, "aer": 82, "vis": 85, "wrk": 74},
    "david beckham": {"sta": 93, "cmp": 91, "set": 98, "aer": 76, "vis": 94, "wrk": 91},
    "roberto carlos": {"sta": 94, "cmp": 87, "set": 95, "aer": 75, "vis": 82, "wrk": 91},
    "andrea pirlo": {"sta": 87, "cmp": 96, "set": 96, "aer": 66, "vis": 98, "wrk": 80},
    "xavi": {"sta": 92, "cmp": 96, "set": 90, "aer": 64, "vis": 98, "wrk": 89},
    "andres iniesta": {"sta": 89, "cmp": 97, "set": 83, "aer": 63, "vis": 97, "wrk": 87},
    "kevin de bruyne": {"sta": 90, "cmp": 92, "set": 94, "aer": 75, "vis": 98, "wrk": 89},
    "luka modric": {"sta": 93, "cmp": 96, "set": 89, "aer": 68, "vis": 96, "wrk": 92},
    "toni kroos": {"sta": 88, "cmp": 96, "set": 94, "aer": 72, "vis": 97, "wrk": 84},
    "n golo kante": {"sta": 98, "cmp": 88, "set": 65, "aer": 73, "vis": 82, "wrk": 99},
    "claude makelele": {"sta": 95, "cmp": 89, "set": 64, "aer": 74, "vis": 80, "wrk": 97},
    "patrick vieira": {"sta": 95, "cmp": 90, "set": 74, "aer": 90, "vis": 85, "wrk": 95},
    "roy keane": {"sta": 95, "cmp": 91, "set": 72, "aer": 83, "vis": 83, "wrk": 97},
    "steven gerrard": {"sta": 94, "cmp": 92, "set": 90, "aer": 84, "vis": 91, "wrk": 94},
    "frank lampard": {"sta": 94, "cmp": 93, "set": 89, "aer": 81, "vis": 89, "wrk": 92},
    "paul scholes": {"sta": 89, "cmp": 93, "set": 86, "aer": 74, "vis": 95, "wrk": 86},
    "sergio busquets": {"sta": 88, "cmp": 96, "set": 72, "aer": 84, "vis": 92, "wrk": 85},
    "rodri": {"sta": 93, "cmp": 95, "set": 80, "aer": 89, "vis": 91, "wrk": 92},
    "jude bellingham": {"sta": 94, "cmp": 92, "set": 78, "aer": 86, "vis": 88, "wrk": 94},
    "federico valverde": {"sta": 96, "cmp": 88, "set": 82, "aer": 81, "vis": 85, "wrk": 96},
    "pedri": {"sta": 91, "cmp": 92, "set": 82, "aer": 65, "vis": 94, "wrk": 90},
    "virgil van dijk": {"sta": 88, "cmp": 93, "set": 78, "aer": 96, "vis": 82, "wrk": 84},
    "sergio ramos": {"sta": 89, "cmp": 94, "set": 84, "aer": 96, "vis": 79, "wrk": 89},
    "paolo maldini": {"sta": 92, "cmp": 96, "set": 74, "aer": 90, "vis": 84, "wrk": 90},
    "franz beckenbauer": {"sta": 91, "cmp": 97, "set": 86, "aer": 86, "vis": 94, "wrk": 88},
    "fabio cannavaro": {"sta": 90, "cmp": 93, "set": 65, "aer": 93, "vis": 76, "wrk": 92},
    "carles puyol": {"sta": 93, "cmp": 91, "set": 66, "aer": 92, "vis": 75, "wrk": 96},
    "trent alexander arnold": {"sta": 88, "cmp": 87, "set": 94, "aer": 72, "vis": 95, "wrk": 82},
    "erling haaland": {"sta": 89, "cmp": 94, "set": 76, "aer": 93, "vis": 76, "wrk": 85},
    "kylian mbappe": {"sta": 90, "cmp": 93, "set": 82, "aer": 78, "vis": 86, "wrk": 81},
    "robert lewandowski": {"sta": 88, "cmp": 95, "set": 87, "aer": 92, "vis": 83, "wrk": 85},
    "harry kane": {"sta": 88, "cmp": 95, "set": 90, "aer": 90, "vis": 91, "wrk": 86},
    "didier drogba": {"sta": 90, "cmp": 94, "set": 84, "aer": 95, "vis": 79, "wrk": 88},
    "zlatan ibrahimovic": {"sta": 84, "cmp": 94, "set": 89, "aer": 94, "vis": 87, "wrk": 76},
    "thierry henry": {"sta": 90, "cmp": 95, "set": 89, "aer": 81, "vis": 89, "wrk": 84},
    "karim benzema": {"sta": 86, "cmp": 95, "set": 83, "aer": 87, "vis": 90, "wrk": 83},
    "luis suarez": {"sta": 89, "cmp": 93, "set": 88, "aer": 84, "vis": 87, "wrk": 91},
    "mohamed salah": {"sta": 92, "cmp": 93, "set": 85, "aer": 75, "vis": 89, "wrk": 89},
    "mohamed aboutrika": {"sta": 86, "cmp": 96, "set": 91, "aer": 78, "vis": 95, "wrk": 84},
    "mahmoud el khatib": {"sta": 87, "cmp": 95, "set": 87, "aer": 84, "vis": 91, "wrk": 83},
    "shikabala": {"sta": 79, "cmp": 88, "set": 93, "aer": 65, "vis": 90, "wrk": 73},
    "abdallah el said": {"sta": 86, "cmp": 91, "set": 89, "aer": 70, "vis": 91, "wrk": 83},
    "ahmed sayed zizo": {"sta": 91, "cmp": 88, "set": 90, "aer": 73, "vis": 86, "wrk": 90},
    "emam ashour": {"sta": 91, "cmp": 84, "set": 83, "aer": 78, "vis": 84, "wrk": 91},
    "wael gomaa": {"sta": 89, "cmp": 90, "set": 62, "aer": 92, "vis": 72, "wrk": 92},
    "essam el hadary": {"sta": 88, "cmp": 94, "set": 55, "aer": 88, "vis": 76, "wrk": 85},
    "gianluigi buffon": {"sta": 86, "cmp": 96, "set": 54, "aer": 90, "vis": 79, "wrk": 82},
    "manuel neuer": {"sta": 88, "cmp": 95, "set": 62, "aer": 91, "vis": 87, "wrk": 86},
    "iker casillas": {"sta": 86, "cmp": 95, "set": 52, "aer": 87, "vis": 78, "wrk": 82},
    "lev yashin": {"sta": 88, "cmp": 96, "set": 54, "aer": 93, "vis": 80, "wrk": 84},
    "lamine yamal": {"sta": 87, "cmp": 89, "set": 84, "aer": 65, "vis": 92, "wrk": 84},
    "cole palmer": {"sta": 86, "cmp": 94, "set": 90, "aer": 70, "vis": 91, "wrk": 82},
    "bruno fernandes": {"sta": 94, "cmp": 89, "set": 91, "aer": 72, "vis": 93, "wrk": 92},
    "declan rice": {"sta": 95, "cmp": 89, "set": 87, "aer": 86, "vis": 84, "wrk": 95},
    "bukayo saka": {"sta": 91, "cmp": 90, "set": 88, "aer": 72, "vis": 88, "wrk": 90},
    "martin odegaard": {"sta": 92, "cmp": 90, "set": 90, "aer": 68, "vis": 94, "wrk": 91},
    "hakan calhanoglu": {"sta": 89, "cmp": 91, "set": 95, "aer": 70, "vis": 91, "wrk": 87},
    "james ward prowse": {"sta": 91, "cmp": 85, "set": 97, "aer": 68, "vis": 84, "wrk": 90},
}


def compute_extended_stats(p: dict[str, Any]) -> dict[str, int]:
    """Compute realistic 6-stat simulation inputs (sta, cmp, set, aer, vis, wrk) in [30, 99].

    Respects any explicit values already on `p`, applies specialist signatures for iconic stars,
    and otherwise calibrates cleanly from position, role, tactical style, and base attributes.
    """
    pos = str(p.get("pos") or "CM").upper()
    role = str(p.get("role") or role_for_pos(pos)).upper()
    style = str(p.get("preferredStyle") or "").lower()
    ovr = int(p.get("ovr", 80))
    pac = int(p.get("pac", ovr))
    sho = int(p.get("sho", ovr))
    pas = int(p.get("pas", ovr))
    dri = int(p.get("dri", ovr))
    dfn = int(p.get("def", ovr))
    phy = int(p.get("phy", ovr))
    gk = int(p.get("gk", 20))

    # 1. Stamina (STA)
    if role == "GK":
        sta = 0.45 * phy + 0.35 * gk + 0.20 * ovr - 6
    elif pos in ("RB", "LB", "RWB", "LWB", "CDM", "CM"):
        sta = 0.42 * phy + 0.33 * pac + 0.25 * ovr + 4
    elif pos in ("RW", "LW", "RM", "LM"):
        sta = 0.34 * phy + 0.40 * pac + 0.26 * ovr + 1
    elif pos == "CB":
        sta = 0.48 * phy + 0.24 * pac + 0.28 * ovr - 1
    else:
        sta = 0.38 * phy + 0.30 * pac + 0.32 * ovr - 1
    if style == "high_press":
        sta += 4
    elif style == "counter_attack":
        sta += 1

    # 2. Composure / Clutch (CMP)
    if role == "GK":
        cmp_val = 0.55 * gk + 0.35 * ovr + 0.10 * pas
    elif role == "FWD":
        cmp_val = 0.42 * sho + 0.30 * ovr + 0.18 * dri + 0.10 * pas
    elif role == "MID":
        cmp_val = 0.38 * pas + 0.34 * ovr + 0.18 * dri + 0.10 * sho
    else:
        cmp_val = 0.42 * dfn + 0.38 * ovr + 0.20 * pas

    # 3. Set Pieces / Dead-Ball (SET)
    if role == "GK":
        set_val = 0.40 * pas + 0.30 * gk - 18
    elif pos in ("CAM", "CM", "RW", "LW", "RM", "LM"):
        set_val = 0.54 * pas + 0.40 * sho + 0.06 * dri
    elif pos in ("RB", "LB", "RWB", "LWB"):
        set_val = 0.62 * pas + 0.26 * sho + 0.12 * ovr - 3
    elif role == "FWD":
        set_val = 0.50 * sho + 0.42 * pas + 0.08 * ovr - 2
    else:
        set_val = 0.45 * pas + 0.35 * sho + 0.20 * ovr - 12

    # 4. Aerial / Heading (AER)
    if role == "GK":
        aer = 0.60 * gk + 0.25 * phy + 0.15 * ovr - 2
    elif pos == "CB":
        aer = 0.52 * phy + 0.36 * dfn + 0.12 * ovr + 4
    elif pos in ("ST", "CF"):
        aer = 0.50 * phy + 0.30 * sho + 0.20 * ovr + 2
    elif pos == "CDM":
        aer = 0.52 * phy + 0.28 * dfn + 0.20 * ovr
    elif pos in ("RB", "LB", "RWB", "LWB"):
        aer = 0.46 * phy + 0.32 * dfn + 0.22 * ovr - 3
    else:
        aer = 0.48 * phy + 0.24 * ovr + 0.28 * max(sho, dfn) - 8

    # 5. Vision / Creativity (VIS)
    if role == "GK":
        vis = 0.52 * pas + 0.28 * gk + 0.20 * ovr - 8
    elif pos in ("CAM", "CM"):
        vis = 0.58 * pas + 0.26 * dri + 0.16 * ovr + 3
    elif pos in ("RW", "LW", "RM", "LM"):
        vis = 0.50 * pas + 0.34 * dri + 0.16 * ovr + 1
    elif pos == "CDM":
        vis = 0.58 * pas + 0.22 * ovr + 0.20 * dri - 1
    elif role == "FWD":
        vis = 0.50 * pas + 0.30 * dri + 0.20 * ovr - 2
    else:
        vis = 0.56 * pas + 0.24 * ovr + 0.20 * dri - 6

    # 6. Work Rate / Pressing (WRK)
    if role == "GK":
        wrk = 0.45 * gk + 0.35 * phy + 0.20 * ovr - 8
    elif pos in ("CDM", "CM", "RB", "LB", "RWB", "LWB"):
        wrk = 0.38 * dfn + 0.34 * phy + 0.28 * pac + 4
    elif pos == "CB":
        wrk = 0.44 * dfn + 0.34 * phy + 0.22 * ovr + 1
    elif pos in ("RW", "LW", "RM", "LM"):
        wrk = 0.30 * pac + 0.28 * phy + 0.24 * dfn + 0.18 * ovr + 4
    else:
        wrk = 0.34 * phy + 0.30 * pac + 0.20 * ovr + 0.16 * dfn + 2
    if style == "high_press":
        wrk += 5
    elif style == "park_the_bus":
        wrk += 2

    def _clamp(v: float, lo: int, hi: int) -> int:
        return max(lo, min(hi, int(round(v))))

    computed: dict[str, int] = {
        "sta": _clamp(sta, 35, 99),
        "cmp": _clamp(cmp_val, 35, 99),
        "set": _clamp(set_val, 30, 99),
        "aer": _clamp(aer, 32, 99),
        "vis": _clamp(vis, 35, 99),
        "wrk": _clamp(wrk, 35, 99),
    }

    # Apply specialist table (strip era variant suffix like " (Real Madrid '17)")
    base_name = re.sub(r"\s*\([^)]*\)\s*$", "", str(p.get("name") or "")).strip()
    spec = EXTENDED_STAT_SPECIALISTS.get(canonical_name_key(base_name))
    if spec:
        for k, v in spec.items():
            computed[k] = _clamp(int(v), 30, 99)

    # Respect explicit incoming overrides on the player dict
    for k in EXTENDED_STAT_KEYS:
        if k in p and p[k] is not None and int(p[k]) > 0:
            computed[k] = _clamp(int(p[k]), 30, 99)

    return computed


def unpack_catalog_json(raw: Any) -> list[dict[str, Any]]:
    """Decode either v1 JSON array or v2 dictionary-interned packed tuple JSON."""
    if isinstance(raw, list):
        return raw
    if not isinstance(raw, dict) or int(raw.get("v") or 0) != 2:
        raise ValueError("Unsupported players catalog format")

    clubs: list[str] = raw.get("c") or []
    nations: list[str] = raw.get("n") or []
    positions: list[str] = raw.get("p") or []
    roles: list[str] = raw.get("r") or []
    eras: list[str] = raw.get("e") or []
    scopes: list[str] = raw.get("sc") or []
    styles: list[str] = raw.get("st") or []

    def pick(table: list[str], idx: int, default: str = "") -> str:
        return table[idx] if 0 <= idx < len(table) else default

    out: list[dict[str, Any]] = []
    for row in raw.get("rows") or []:
        name_ar = str(row[2] or "")
        wiki = str(row[22]) if len(row) > 22 and row[22] else ""
        extra_aliases = list(row[23]) if len(row) > 23 and isinstance(row[23], list) else []
        ext_vals = list(row[24]) if len(row) > 24 and isinstance(row[24], list) and len(row[24]) >= 6 else None
        aliases = merge_aliases(extra_aliases, [], name_ar)
        rec: dict[str, Any] = {
            "id": str(row[0]),
            "name": str(row[1]),
            "aliases": aliases,
            "club": pick(clubs, int(row[3]), "World Football"),
            "nation": pick(nations, int(row[4]), "World"),
            "pos": pick(positions, int(row[5]), "CM"),
            "role": pick(roles, int(row[6]), "MID"),
            "ovr": int(row[7]),
            "att": int(row[8]),
            "pac": int(row[9]),
            "sho": int(row[10]),
            "pas": int(row[11]),
            "dri": int(row[12]),
            "def": int(row[13]),
            "phy": int(row[14]),
            "gk": int(row[15]),
            "era": pick(eras, int(row[16]), "modern"),
            "scope": pick(scopes, int(row[17]), "2026/27 Modern"),
            "preferredStyle": pick(styles, int(row[18]), "balanced"),
            "stats": {"g": int(row[19]), "a": int(row[20]), "apps": int(row[21])},
        }
        if ext_vals is not None:
            for idx_k, key_name in enumerate(EXTENDED_STAT_KEYS):
                rec[key_name] = int(ext_vals[idx_k])
        if name_ar:
            rec["nameAr"] = name_ar
        if wiki:
            rec["wiki"] = wiki
        out.append(rec)
    return out


def pack_catalog_v2(players: list[dict[str, Any]]) -> dict[str, Any]:
    """Encode players into compact dictionary-interned v2 tuple JSON."""
    def make_table(values: list[str]) -> tuple[list[str], dict[str, int]]:
        table = sorted(set(values))
        return table, {v: i for i, v in enumerate(table)}

    clubs, c_idx = make_table([str(p.get("club") or "World Football") for p in players])
    nations, n_idx = make_table([str(p.get("nation") or "World") for p in players])
    positions, p_idx = make_table([str(p.get("pos") or "CM") for p in players])
    roles, r_idx = make_table([str(p.get("role") or "MID") for p in players])
    eras, e_idx = make_table([str(p.get("era") or "modern") for p in players])
    scopes, sc_idx = make_table([str(p.get("scope") or "2026/27 Modern") for p in players])
    styles, st_idx = make_table([str(p.get("preferredStyle") or "balanced") for p in players])

    rows: list[list[Any]] = []
    for p in players:
        name_ar = str(p.get("nameAr") or "")
        name_ar_l = name_ar.lower()
        # Omit nameAr from wire aliases (unpacker re-injects it automatically)
        extra_aliases = [
            a for a in (p.get("aliases") or [])
            if str(a or "").strip() and str(a).strip().lower() != name_ar_l
        ]
        wiki = str(p.get("wiki") or "")
        stats = p.get("stats") or {}
        ext = compute_extended_stats(p)
        row: list[Any] = [
            str(p["id"]),
            str(p["name"]),
            name_ar,
            c_idx[str(p.get("club") or "World Football")],
            n_idx[str(p.get("nation") or "World")],
            p_idx[str(p.get("pos") or "CM")],
            r_idx[str(p.get("role") or "MID")],
            int(p["ovr"]),
            int(p["att"]),
            int(p["pac"]),
            int(p["sho"]),
            int(p["pas"]),
            int(p["dri"]),
            int(p["def"]),
            int(p["phy"]),
            int(p["gk"]),
            e_idx[str(p.get("era") or "modern")],
            sc_idx[str(p.get("scope") or "2026/27 Modern")],
            st_idx[str(p.get("preferredStyle") or "balanced")],
            int(stats.get("g", 0)),
            int(stats.get("a", 0)),
            int(stats.get("apps", 0)),
            wiki,
            extra_aliases,
            [ext["sta"], ext["cmp"], ext["set"], ext["aer"], ext["vis"], ext["wrk"]],
        ]
        rows.append(row)

    return {
        "v": 2,
        "c": clubs,
        "n": nations,
        "p": positions,
        "r": roles,
        "e": eras,
        "sc": scopes,
        "st": styles,
        "rows": rows,
    }


def build_players(
    base_path: Path = DEFAULT_BASE_PATH,
    csv_path: Path = DEFAULT_CSV_PATH,
    legends_path: Path = DEFAULT_LEGENDS_PATH,
    ar_names_path: Path = DEFAULT_AR_NAMES_PATH,
    era_variants_path: Path = DEFAULT_ERA_VARIANTS_PATH,
    tm_path: Path = DEFAULT_TM_PATH,
    world_icons_path: Path = DEFAULT_WORLD_ICONS_PATH,
) -> list[dict[str, Any]]:
    raw_base = json.loads(base_path.read_text(encoding="utf-8")) if base_path.exists() else []
    base_players: list[dict[str, Any]] = unpack_catalog_json(raw_base) if raw_base else []
    by_norm_name: dict[str, dict[str, Any]] = {}
    ordered_keys: list[str] = []

    def upsert(player: dict[str, Any], *, prefer_incoming_ratings: bool = False) -> None:
        key = canonical_name_key(player["name"])
        if not key:
            return
        pid = canonical_id(player["id"])
        if key not in by_norm_name:
            entry = dict(player)
            entry["id"] = pid
            by_norm_name[key] = entry
            ordered_keys.append(key)
            return

        cur = by_norm_name[key]
        cur["id"] = canonical_id(cur["id"])
        prev_name = str(cur.get("name") or "").strip()
        extra_aliases = list(player.get("aliases", []))
        if prev_name and prev_name != str(player.get("name") or "").strip():
            extra_aliases.append(prev_name)
        cur["aliases"] = merge_aliases(cur.get("aliases", []), extra_aliases, player.get("nameAr", ""))
        if player.get("nameAr") and (prefer_incoming_ratings or not cur.get("nameAr")):
            cur["nameAr"] = player["nameAr"]
        if player.get("era") and (prefer_incoming_ratings or not cur.get("era")):
            cur["era"] = player["era"]
        if player.get("scope") and (prefer_incoming_ratings or not cur.get("scope")):
            cur["scope"] = player["scope"]
        if player.get("stats") and (prefer_incoming_ratings or not cur.get("stats")):
            cur["stats"] = player["stats"]
        if player.get("wiki") and not cur.get("wiki"):
            cur["wiki"] = player["wiki"]
        if prefer_incoming_ratings:
            if player.get("name"):
                cur["name"] = player["name"]
            for fld in (
                "club", "nation", "pos", "role", "ovr", "att",
                "pac", "sho", "pas", "dri", "def", "phy", "gk",
                "preferredStyle", *EXTENDED_STAT_KEYS,
            ):
                if fld in player and player[fld] is not None:
                    cur[fld] = player[fld]

    # 1. Load existing base catalog and normalize fields
    for p in base_players:
        entry = dict(p)
        era, scope = infer_era_and_scope(entry)
        norm_k = canonical_name_key(entry.get("name", ""))
        if norm_k in INTL_LEGEND_ERA_OVERRIDES:
            era = INTL_LEGEND_ERA_OVERRIDES[norm_k]
            scope = "All-Time Legend" if era == "classic" else f"{era.upper()} Legend"
        entry["era"] = era
        entry["scope"] = scope
        entry["role"] = entry.get("role") or role_for_pos(entry.get("pos", "CM"))
        att, _ = compute_att_def_split(entry)
        entry["att"] = int(entry.get("att") or att)
        entry["stats"] = synthesize_stats_if_missing(entry)
        upsert(entry)

    # 2. Merge 2026/27 Egyptian Premier League CSV stats (with minutes floor + competition-tier weighting)
    if csv_path.exists():
        with csv_path.open("r", encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                calibrated = calibrate_epl_csv_row(row)
                if calibrated is not None:
                    upsert(calibrated, prefer_incoming_ratings=True)

    # 3. Apply curated Egypt legends & abroad overlay (classic, 90s, 2000s, 2010s, modern)
    if legends_path.exists():
        legends: list[dict[str, Any]] = json.loads(legends_path.read_text(encoding="utf-8"))
        for leg in legends:
            entry = dict(leg)
            entry["role"] = entry.get("role") or role_for_pos(entry.get("pos", "CM"))
            att, _ = compute_att_def_split(entry)
            entry["att"] = int(entry.get("att") or att)
            entry["stats"] = synthesize_stats_if_missing(entry)
            upsert(entry, prefer_incoming_ratings=True)

    # 4. Merge curated multi-era variant cards (distinct ids/names, shared wiki clash keys)
    if era_variants_path.exists():
        variants: list[dict[str, Any]] = json.loads(era_variants_path.read_text(encoding="utf-8"))
        for var in variants:
            entry = dict(var)
            entry["role"] = entry.get("role") or role_for_pos(entry.get("pos", "CM"))
            att, _ = compute_att_def_split(entry)
            entry["att"] = int(entry.get("att") or att)
            entry["stats"] = synthesize_stats_if_missing(entry)
            upsert(entry, prefer_incoming_ratings=True)

    # 5. Merge comprehensive active Transfermarkt 2025/26 catalog without overwriting curated stars
    if tm_path.exists():
        tm_players: list[dict[str, Any]] = json.loads(tm_path.read_text(encoding="utf-8"))
        for tp in tm_players:
            entry = dict(tp)
            entry["role"] = entry.get("role") or role_for_pos(entry.get("pos", "CM"))
            att, _ = compute_att_def_split(entry)
            entry["att"] = int(entry.get("att") or att)
            entry["stats"] = synthesize_stats_if_missing(entry)
            upsert(entry, prefer_incoming_ratings=False)

    # 6. Merge curated Arab/African/World icons & rising stars expansion
    if world_icons_path.exists():
        world_icons: list[dict[str, Any]] = json.loads(world_icons_path.read_text(encoding="utf-8"))
        for icon in world_icons:
            entry = dict(icon)
            entry["role"] = entry.get("role") or role_for_pos(entry.get("pos", "CM"))
            att, _ = compute_att_def_split(entry)
            entry["att"] = int(entry.get("att") or att)
            entry["stats"] = synthesize_stats_if_missing(entry)
            upsert(entry, prefer_incoming_ratings=True)

    # 7. Merge curated Arabic names map (keyed by player id or normalized English name)
    ar_by_id: dict[str, str] = {}
    ar_by_norm_name: dict[str, str] = {}
    if ar_names_path.exists():
        raw_ar_map: dict[str, str] = json.loads(ar_names_path.read_text(encoding="utf-8"))
        for raw_k, raw_v in raw_ar_map.items():
            val = str(raw_v or "").strip()
            if not val:
                continue
            k_str = str(raw_k or "").strip()
            if k_str:
                ar_by_id[k_str] = val
                ar_by_id[k_str.lower()] = val
                nk = normalize_key(k_str)
                if nk:
                    ar_by_norm_name[nk] = val

    # Finalize clean compact schema sorted by OVR desc then name
    final_list: list[dict[str, Any]] = []
    for key in ordered_keys:
        p = by_norm_name[key]
        pid = str(p["id"])
        mapped_ar = (
            ar_by_id.get(pid)
            or ar_by_id.get(pid.lower())
            or ar_by_norm_name.get(key)
            or ""
        )
        name_ar = str(p.get("nameAr") or "").strip() or mapped_ar
        att, def_split = compute_att_def_split(p)
        pref_style = str(p.get("preferredStyle") or "").strip() or infer_preferred_style(p)
        rec: dict[str, Any] = {
            "id": pid,
            "name": str(p["name"]),
            "aliases": merge_aliases(p.get("aliases", []), [], name_ar),
            "club": str(p.get("club") or "World Football"),
            "nation": str(p.get("nation") or "World"),
            "era": str(p.get("era") or "modern"),
            "scope": str(p.get("scope") or "2026/27 Modern"),
            "pos": str(p.get("pos") or "CM").upper(),
            "role": str(p.get("role") or role_for_pos(p.get("pos", "CM"))),
            "ovr": int(p.get("ovr", 80)),
            "att": int(p.get("att") or att),
            "pac": int(p.get("pac", p.get("ovr", 80))),
            "sho": int(p.get("sho", p.get("ovr", 80))),
            "pas": int(p.get("pas", p.get("ovr", 80))),
            "dri": int(p.get("dri", p.get("ovr", 80))),
            "def": int(p.get("def", def_split)),
            "phy": int(p.get("phy", p.get("ovr", 78))),
            "gk": int(p.get("gk", 20)),
            "preferredStyle": pref_style,
            "stats": synthesize_stats_if_missing(p),
        }
        ext_in = dict(rec)
        for k in EXTENDED_STAT_KEYS:
            if k in p and p[k] is not None:
                ext_in[k] = p[k]
        rec.update(compute_extended_stats(ext_in))
        if name_ar:
            rec["nameAr"] = name_ar
        if p.get("wiki"):
            rec["wiki"] = str(p["wiki"])
        final_list.append(rec)

    seen_ids: set[str] = set()
    for rec in final_list:
        if rec["id"] in seen_ids:
            raise ValueError(f"Duplicate player id detected in catalog: {rec['id']} ({rec['name']})")
        seen_ids.add(rec["id"])

    final_list.sort(key=lambda x: (-x["ovr"], x["name"], x["id"]))
    return final_list


def main() -> None:
    players = build_players()
    out_path = DEFAULT_BASE_PATH
    packed = pack_catalog_v2(players)
    out_path.write_text(json.dumps(packed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    egypt_count = sum(1 for p in players if p["nation"] == "Egypt" or p["scope"] == "2026/27 EPL")
    print(f"Built {out_path} (v2 packed) with {len(players)} players ({egypt_count} Egypt/EPL), {out_path.stat().st_size:,} bytes.")


if __name__ == "__main__":
    main()
