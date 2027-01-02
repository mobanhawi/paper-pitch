#!/usr/bin/env python3
"""Offline-first Catalog Builder for El Gasoos (الجاسوس).

Reads `scripts/data/gasoos_celebrities.json`, validates schema, uniqueness,
Arabic script presence, pack minimums, and strict hint non-leakage, then writes:
  1. `public/games/gasoos/celebrities.min.json` (minified client catalog)
  2. `src/gasoos_catalog.py` (typed Python module exporting GASOOS_PACKS and
     GASOOS_CELEBRITIES)
"""

from __future__ import annotations

import json
import pprint
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SOURCE_PATH = ROOT / "scripts" / "data" / "gasoos_celebrities.json"
MIN_JSON_PATH = ROOT / "public" / "games" / "gasoos" / "celebrities.min.json"
PY_MODULE_PATH = ROOT / "src" / "gasoos_catalog.py"

PACK_KEYS = {"id", "titleEn", "titleAr", "accent", "icon"}
CELEB_KEYS = {
    "id",
    "name",
    "nameAr",
    "aliases",
    "pack",
    "era",
    "hintEn",
    "hintAr",
    "vibeTagEn",
    "vibeTagAr",
    "difficulty",
}
OPTIONAL_CELEB_KEYS = {"photo"}
VALID_ERAS = {"classic", "90s", "2000s", "2010s", "modern"}
PACK_MINIMUMS: dict[str, int] = {
    "cinema_classic": 60,
    "cinema_new": 65,
    "tv": 55,
    "singers": 65,
    "rappers": 45,
    "musicians": 45,
    "youtubers": 48,
    "social_icons": 55,
    "iconic_roles": 45,
}

ARABIC_RE = re.compile(r"[\u0600-\u06FF]")
SNAKE_CASE_RE = re.compile(r"^[a-z0-9]+(?:_[a-z0-9]+)*$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")

COMMON_FIRST_TOKENS_EN = {
    "ahmed",
    "mohamed",
    "mohammed",
    "muhammed",
    "mahmoud",
    "amr",
    "omar",
    "ali",
    "adel",
    "amir",
    "karim",
    "kareem",
    "tarek",
    "tamer",
    "hany",
    "hani",
    "sherif",
    "shady",
    "hassan",
    "hussein",
    "youssef",
    "ibrahim",
    "mostafa",
    "mustafa",
    "moustafa",
    "khaled",
    "ramy",
    "saeed",
    "said",
    "sayed",
    "samir",
    "salah",
    "kamal",
    "farid",
    "fouad",
    "faten",
    "mona",
    "mai",
    "laila",
    "hend",
    "dina",
    "huda",
    "nour",
    "noor",
    "mina",
    "maged",
    "marwan",
    "eslam",
    "islam",
    "walaa",
    "heba",
    "nadia",
    "amira",
    "amina",
    "yasmine",
    "yasmin",
    "donia",
    "shereen",
    "sherine",
    "mervat",
    "asmaa",
    "tara",
    "el",
    "al",
    "abdel",
    "abdul",
    "abu",
    "abo",
    "chef",
    "big",
    "the",
    "black",
    "disco",
    "misr",
    "masr",
    "west",
    "wust",
    "balad",
    "gaming",
    "online",
    "droos",
    "school",
    "web",
    "film",
    "gamed",
    "comedy",
    "english",
}

COMMON_FIRST_TOKENS_AR = {
    "احمد",
    "محمد",
    "محمود",
    "عمرو",
    "عمر",
    "علي",
    "عادل",
    "امير",
    "كريم",
    "طارق",
    "تامر",
    "هاني",
    "شريف",
    "شادي",
    "حسن",
    "حسين",
    "يوسف",
    "ابراهيم",
    "مصطفي",
    "خالد",
    "رامي",
    "سعيد",
    "سيد",
    "سمير",
    "صلاح",
    "كمال",
    "فريد",
    "فواد",
    "فاتن",
    "مني",
    "مي",
    "ليلي",
    "هند",
    "دينا",
    "هدي",
    "نور",
    "مينا",
    "ماجد",
    "مروان",
    "اسلام",
    "ولاء",
    "هبه",
    "ناديه",
    "اميره",
    "امينه",
    "ياسمين",
    "دنيا",
    "شيرين",
    "ميرفت",
    "اسماء",
    "تارا",
    "عبد",
    "ابو",
    "الشيف",
    "شيف",
    "باسم",
    "علي",
    "في",
    "من",
    "مصر",
    "وسط",
    "البلد",
    "اونلاين",
    "فيلم",
    "دروس",
}


def normalize_en(text: str) -> str:
    lowered = text.lower()
    lowered = re.sub(r"[^a-z0-9\s]", " ", lowered)
    return re.sub(r"\s+", " ", lowered).strip()


def normalize_ar(text: str) -> str:
    # Remove tashkeel and tatweel
    cleaned = re.sub(r"[\u064B-\u065F\u0670\u0640]", "", text)
    cleaned = re.sub(r"[إأآٱ]", "ا", cleaned)
    cleaned = cleaned.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    cleaned = re.sub(r"[^\u0600-\u06FF0-9\s]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def check_non_leakage(celeb: dict[str, Any]) -> list[str]:
    """Return a list of leakage error strings for a single celebrity entry."""
    errors: list[str] = []
    cid = celeb["id"]
    name_en = normalize_en(celeb["name"])
    name_ar = normalize_ar(celeb["nameAr"])
    hint_en = normalize_en(celeb["hintEn"])
    hint_ar = normalize_ar(celeb["hintAr"])

    # Full-name checks (cross-script too)
    if name_en and name_en in hint_en:
        errors.append(f"{cid}: hintEn contains full name '{celeb['name']}'")
    if name_ar and name_ar in hint_ar:
        errors.append(f"{cid}: hintAr contains full nameAr '{celeb['nameAr']}'")
    if name_en and name_en in normalize_en(celeb["hintAr"]):
        errors.append(f"{cid}: hintAr contains English name '{celeb['name']}'")
    if name_ar and name_ar in normalize_ar(celeb["hintEn"]):
        errors.append(f"{cid}: hintEn contains Arabic nameAr '{celeb['nameAr']}'")

    # Distinctive English token checks (length >= 4, excluding generic common first names)
    hint_en_tokens = set(hint_en.split())
    for tok in name_en.split():
        if len(tok) >= 4 and tok not in COMMON_FIRST_TOKENS_EN:
            if tok in hint_en_tokens or (len(tok) >= 5 and tok in hint_en):
                errors.append(f"{cid}: hintEn leaks token '{tok}' from '{celeb['name']}'")

    # Distinctive Arabic token checks (length >= 4, excluding generic common first names)
    # Also strip leading 'ال' for root matching
    def strip_al(token: str) -> str:
        return token[2:] if token.startswith("ال") and len(token) >= 5 else token

    hint_ar_tokens = set(hint_ar.split())
    hint_ar_bare = {strip_al(t) for t in hint_ar_tokens}
    for tok in name_ar.split():
        bare = strip_al(tok)
        if len(bare) >= 4 and tok not in COMMON_FIRST_TOKENS_AR and bare not in COMMON_FIRST_TOKENS_AR:
            if tok in hint_ar_tokens or bare in hint_ar_bare:
                errors.append(f"{cid}: hintAr leaks token '{tok}' from '{celeb['nameAr']}'")

    # Exact alias leakage for single-word mononyms/handles (e.g. 'wegz', 'tul8te', 'shawar')
    for alias in celeb.get("aliases", []):
        if ARABIC_RE.search(alias):
            norm_a = normalize_ar(alias)
            if len(norm_a) >= 4 and norm_a not in COMMON_FIRST_TOKENS_AR:
                if f" {norm_a} " in f" {hint_ar} ":
                    errors.append(f"{cid}: hintAr leaks alias '{alias}'")
        else:
            norm_a = normalize_en(alias)
            if len(norm_a) >= 4 and norm_a not in COMMON_FIRST_TOKENS_EN:
                if f" {norm_a} " in f" {hint_en} ":
                    errors.append(f"{cid}: hintEn leaks alias '{alias}'")

    return errors


def validate_catalog(data: dict[str, Any]) -> None:
    if set(data.keys()) != {"packs", "celebrities"}:
        raise ValueError(f"Expected top-level keys {{'packs', 'celebrities'}}, got {set(data.keys())}")

    packs = data["packs"]
    celebs = data["celebrities"]
    if not isinstance(packs, list) or not isinstance(celebs, list):
        raise ValueError("`packs` and `celebrities` must be lists")

    pack_ids: set[str] = set()
    for pack in packs:
        if set(pack.keys()) != PACK_KEYS:
            raise ValueError(f"Pack {pack.get('id')!r} keys mismatch: {set(pack.keys())}")
        for key in ("id", "titleEn", "titleAr", "accent", "icon"):
            if not isinstance(pack[key], str) or not pack[key].strip():
                raise ValueError(f"Pack {pack.get('id')!r} field {key!r} must be a non-empty string")
        if pack["id"] in pack_ids:
            raise ValueError(f"Duplicate pack id: {pack['id']}")
        if not HEX_COLOR_RE.match(pack["accent"]):
            raise ValueError(f"Pack {pack['id']} invalid accent hex: {pack['accent']}")
        if not ARABIC_RE.search(pack["titleAr"]):
            raise ValueError(f"Pack {pack['id']} titleAr missing Arabic chars: {pack['titleAr']}")
        pack_ids.add(pack["id"])

    if pack_ids != set(PACK_MINIMUMS.keys()):
        raise ValueError(f"Pack IDs {pack_ids} do not match expected {set(PACK_MINIMUMS.keys())}")

    seen_ids: set[str] = set()
    seen_names: set[str] = set()
    seen_names_ar: set[str] = set()
    pack_counts: dict[str, int] = {pid: 0 for pid in pack_ids}
    leak_errors: list[str] = []

    for entry in celebs:
        if set(entry.keys()) - OPTIONAL_CELEB_KEYS != CELEB_KEYS:
            raise ValueError(f"Celebrity {entry.get('id')!r} keys mismatch: {set(entry.keys())}")
        cid = entry["id"]
        if not isinstance(cid, str) or not SNAKE_CASE_RE.match(cid):
            raise ValueError(f"Invalid snake_case id: {cid!r}")
        if cid in seen_ids:
            raise ValueError(f"Duplicate id: {cid}")
        seen_ids.add(cid)

        if "photo" in entry:
            photo = entry["photo"]
            if not isinstance(photo, str) or not photo.startswith("/assets/gasoos/stars/") or not photo.endswith(".webp"):
                raise ValueError(f"{cid}: invalid photo path {photo!r}")
            photo_path = ROOT / "public" / photo.lstrip("/")
            if not photo_path.is_file() or photo_path.stat().st_size == 0:
                raise ValueError(f"{cid}: photo file missing or empty: {photo_path}")

        norm_name = normalize_en(entry["name"])
        norm_name_ar = normalize_ar(entry["nameAr"])
        if norm_name in seen_names:
            raise ValueError(f"Duplicate name: {entry['name']} ({cid})")
        if norm_name_ar in seen_names_ar:
            raise ValueError(f"Duplicate nameAr: {entry['nameAr']} ({cid})")
        seen_names.add(norm_name)
        seen_names_ar.add(norm_name_ar)

        for str_key in ("name", "nameAr", "pack", "era", "hintEn", "hintAr", "vibeTagEn", "vibeTagAr"):
            if not isinstance(entry[str_key], str) or not entry[str_key].strip():
                raise ValueError(f"{cid}: field {str_key!r} must be a non-empty string")
        for ar_key in ("nameAr", "hintAr", "vibeTagAr"):
            if not ARABIC_RE.search(entry[ar_key]):
                raise ValueError(f"{cid}: field {ar_key!r} must contain Arabic characters: {entry[ar_key]!r}")

        if not isinstance(entry["aliases"], list) or not all(
            isinstance(a, str) and a.strip() for a in entry["aliases"]
        ):
            raise ValueError(f"{cid}: aliases must be a list of non-empty strings")
        if entry["pack"] not in pack_ids:
            raise ValueError(f"{cid}: unknown pack {entry['pack']!r}")
        if entry["era"] not in VALID_ERAS:
            raise ValueError(f"{cid}: invalid era {entry['era']!r}")
        if type(entry["difficulty"]) is not int or entry["difficulty"] not in (1, 2, 3):
            raise ValueError(f"{cid}: difficulty must be int 1, 2, or 3 (got {entry['difficulty']!r})")

        hint_en_words = len(entry["hintEn"].split())
        hint_ar_words = len(entry["hintAr"].split())
        if not (3 <= hint_en_words <= 10):
            raise ValueError(f"{cid}: hintEn word count {hint_en_words} out of range (3..10): {entry['hintEn']!r}")
        if not (2 <= hint_ar_words <= 10):
            raise ValueError(f"{cid}: hintAr word count {hint_ar_words} out of range (2..10): {entry['hintAr']!r}")

        pack_counts[entry["pack"]] += 1
        leak_errors.extend(check_non_leakage(entry))

    if leak_errors:
        raise ValueError("Hint leakage detected:\n  - " + "\n  - ".join(leak_errors))

    if len(celebs) < 210:
        raise ValueError(f"Expected >= 210 celebrities, got {len(celebs)}")

    for pid, minimum in PACK_MINIMUMS.items():
        if pack_counts[pid] < minimum:
            raise ValueError(f"Pack {pid} has {pack_counts[pid]} entries, minimum is {minimum}")


def format_python_module(packs: list[dict[str, str]], celebs: list[dict[str, object]]) -> str:
    packs_repr = pprint.pformat(packs, width=100, sort_dicts=False)
    celebs_repr = pprint.pformat(celebs, width=100, sort_dicts=False)
    return (
        '"""Generated Egyptian pop-culture catalog for El Gasoos (الجاسوس).\n'
        "\n"
        "DO NOT EDIT BY HAND. Generated by `scripts/build_gasoos_catalog.py` from\n"
        "`scripts/data/gasoos_celebrities.json`.\n"
        '"""\n'
        "\n"
        "from __future__ import annotations\n"
        "\n"
        f"GASOOS_PACKS: list[dict[str, str]] = {packs_repr}\n"
        "\n"
        f"GASOOS_CELEBRITIES: list[dict[str, object]] = {celebs_repr}\n"
    )


def build_catalog(
    source_path: Path = SOURCE_PATH,
    min_json_path: Path = MIN_JSON_PATH,
    py_module_path: Path = PY_MODULE_PATH,
) -> dict[str, Any]:
    raw = source_path.read_text(encoding="utf-8")
    data = json.loads(raw)
    validate_catalog(data)

    min_json_path.parent.mkdir(parents=True, exist_ok=True)
    minified = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    min_json_path.write_text(minified, encoding="utf-8")

    py_module_path.parent.mkdir(parents=True, exist_ok=True)
    py_module_path.write_text(
        format_python_module(data["packs"], data["celebrities"]),
        encoding="utf-8",
    )
    return data


def main() -> None:
    data = build_catalog()
    counts: dict[str, int] = {}
    for c in data["celebrities"]:
        counts[c["pack"]] = counts.get(c["pack"], 0) + 1
    print(f"Built El Gasoos catalog: {len(data['celebrities'])} celebrities across {len(data['packs'])} packs")
    for p in data["packs"]:
        print(f"  - {p['id']:15s} ({p['titleEn']} / {p['titleAr']}): {counts.get(p['id'], 0)}")
    print(f"Wrote: {MIN_JSON_PATH.relative_to(ROOT)} ({MIN_JSON_PATH.stat().st_size} bytes)")
    print(f"Wrote: {PY_MODULE_PATH.relative_to(ROOT)} ({PY_MODULE_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
