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


def build_players(
    base_path: Path = DEFAULT_BASE_PATH,
    csv_path: Path = DEFAULT_CSV_PATH,
    legends_path: Path = DEFAULT_LEGENDS_PATH,
    ar_names_path: Path = DEFAULT_AR_NAMES_PATH,
    era_variants_path: Path = DEFAULT_ERA_VARIANTS_PATH,
) -> list[dict[str, Any]]:
    base_players: list[dict[str, Any]] = json.loads(base_path.read_text(encoding="utf-8")) if base_path.exists() else []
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
        if player.get("nameAr"):
            cur["nameAr"] = player["nameAr"]
        if player.get("era"):
            cur["era"] = player["era"]
        if player.get("scope"):
            cur["scope"] = player["scope"]
        if player.get("stats"):
            cur["stats"] = player["stats"]
        if player.get("wiki") and not cur.get("wiki"):
            cur["wiki"] = player["wiki"]
        if prefer_incoming_ratings:
            if player.get("name"):
                cur["name"] = player["name"]
            for fld in ("club", "nation", "pos", "role", "ovr", "att", "pac", "sho", "pas", "dri", "def", "phy", "gk"):
                if fld in player and player[fld] is not None:
                    cur[fld] = player[fld]

    # 1. Load existing base catalog and normalize fields
    for p in base_players:
        entry = dict(p)
        era, scope = infer_era_and_scope(entry)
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

    # 5. Merge curated Arabic names map (keyed by player id or normalized English name)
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
            "stats": synthesize_stats_if_missing(p),
        }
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
    out_path.write_text(json.dumps(players, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    egypt_count = sum(1 for p in players if p["nation"] == "Egypt" or p["scope"] == "2026/27 EPL")
    print(f"Built {out_path} with {len(players)} players ({egypt_count} Egypt/EPL).")


if __name__ == "__main__":
    main()
