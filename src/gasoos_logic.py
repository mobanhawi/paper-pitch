"""Pure-Python El Gasoos (الجاسوس) multiplayer party-game state machine.

Kept strictly free of Cloudflare runtime imports so it can be unit-tested with
standard `python3 -m unittest` and run inside the generic `GameRoom` SQLite
Durable Object.
"""

from __future__ import annotations

import hashlib
import re
import secrets
import time
from typing import Any

from platform_core import (
    clamp_int,
    normalize_search_key,
    phonetic_search_skeleton,
)

try:
    from gasoos_catalog import GASOOS_CELEBRITIES as _RAW_CELEBRITIES  # type: ignore[import-not-found]
    from gasoos_catalog import GASOOS_PACKS as _RAW_PACKS  # type: ignore[import-not-found]
except ImportError:
    _RAW_PACKS = [
        {"id": "cinema_classic", "titleEn": "Classic Cinema", "titleAr": "سينما زمان", "accent": "#8b5e34", "icon": "🎞️"},
        {"id": "cinema_new", "titleEn": "Modern Cinema", "titleAr": "سينما دلوقتي", "accent": "#c81d25", "icon": "🎬"},
        {"id": "tv", "titleEn": "TV & Ramadan", "titleAr": "مسلسلات وتلفزيون", "accent": "#b45309", "icon": "📺"},
        {"id": "singers", "titleEn": "Singers & Shaabi", "titleAr": "مطربين وشعبي", "accent": "#7c3aed", "icon": "🎤"},
        {"id": "rappers", "titleEn": "Egyptian Rap", "titleAr": "راب مصري", "accent": "#1b499b", "icon": "🎧"},
        {"id": "musicians", "titleEn": "Bands & Musicians", "titleAr": "باندات ومزيكا", "accent": "#0e6334", "icon": "🎸"},
        {"id": "youtubers", "titleEn": "YouTubers", "titleAr": "يوتيوبرز", "accent": "#b91c1c", "icon": "▶️"},
        {"id": "social_icons", "titleEn": "Social Media & Icons", "titleAr": "سوشيال ومشاهير", "accent": "#0f766e", "icon": "📱"},
        {"id": "iconic_roles", "titleEn": "Iconic Characters", "titleAr": "شخصيات خالدة", "accent": "#be123c", "icon": "🎭"},
    ]
    _RAW_CELEBRITIES = [
        {
            "id": "adel_imam",
            "name": "Adel Imam",
            "nameAr": "عادل إمام",
            "pack": "cinema_classic",
            "era": "classic",
            "vibeTagEn": "Stage Boss",
            "vibeTagAr": "ملك المسرح",
            "hintEn": "Six decades commanding every comedy stage.",
            "hintAr": "ستين سنة متصدر المسرح والسينما بالضحك.",
            "aliases": ["El Za3eem", "3adel Emam", "الزعيم"],
        },
        {
            "id": "mohamed_henedy",
            "name": "Mohamed Henedy",
            "nameAr": "محمد هنيدي",
            "pack": "cinema_new",
            "era": "2000s",
            "vibeTagEn": "Punchline King",
            "vibeTagAr": "ملك الإفيهات",
            "hintEn": "Started the late-90s Cairo comedy wave.",
            "hintAr": "فجّر موجة الكوميديا الجديدة آخر التسعينات.",
            "aliases": ["Henedy", "هنيدي", "Sa3eedy"],
        },
        {
            "id": "ahmed_helmy",
            "name": "Ahmed Helmy",
            "nameAr": "أحمد حلمي",
            "pack": "cinema_new",
            "era": "2000s-2020s",
            "vibeTagEn": "Smart Laughs",
            "vibeTagAr": "كوميديا ذكية",
            "hintEn": "Starred in iconic 2000s Egyptian comedies.",
            "hintAr": "بطل أشهر أفلام الكوميديا في الألفينات.",
            "aliases": ["Helmy", "حلمي", "A7med 7elmy"],
        },
        {
            "id": "mona_zaki",
            "name": "Mona Zaki",
            "nameAr": "منى زكي",
            "pack": "tv",
            "era": "2000s-2020s",
            "vibeTagEn": "Drama Lead",
            "vibeTagAr": "نجمة دراما",
            "hintEn": "Acclaimed lead actress across cinema and Ramadan TV.",
            "hintAr": "نجمة صف أول في السينما ودراما رمضان.",
            "aliases": ["Mona Zaky", "مني زكي"],
        },
        {
            "id": "amr_diab",
            "name": "Amr Diab",
            "nameAr": "عمرو دياب",
            "pack": "singers",
            "era": "Legend",
            "vibeTagEn": "Summer Icon",
            "vibeTagAr": "الهضبة",
            "hintEn": "Decades of Sahel summer anthems.",
            "hintAr": "أغاني الصيف والساحل بقالها عشرات السنين.",
            "aliases": ["El Hadaba", "الهضبة", "3amr Diab", "3amro Diab"],
        },
        {
            "id": "sherine",
            "name": "Sherine Abdel Wahab",
            "nameAr": "شيرين عبدالوهاب",
            "pack": "singers",
            "era": "2000s-2020s",
            "vibeTagEn": "Pure Emotion",
            "vibeTagAr": "صوت الإحساس",
            "hintEn": "Every car ride cry session starts here.",
            "hintAr": "أشهر صوت في لحظات النكد والشجن.",
            "aliases": ["Sherine", "شيرين", "Sherin"],
        },
        {
            "id": "wegz",
            "name": "Wegz",
            "nameAr": "ويجز",
            "pack": "rappers",
            "era": "Gen Z",
            "vibeTagEn": "Alex Trap Wave",
            "vibeTagAr": "تراب إسكندراني",
            "hintEn": "Turned Egyptian trap into stadium choruses.",
            "hintAr": "خلّى التراب المصري في كل عربية وكل حفلة.",
            "aliases": ["Wigs", "El Bakhit"],
        },
        {
            "id": "marwan_pablo",
            "name": "Marwan Pablo",
            "nameAr": "مروان بابلو",
            "pack": "rappers",
            "era": "Gen Z",
            "vibeTagEn": "Free-Style Icon",
            "vibeTagAr": "بابلو إسكندرية",
            "hintEn": "Disappeared, returned, and broke YouTube trending.",
            "hintAr": "اختفى ورجع كسّر التريند في يوم.",
            "aliases": ["Pablo", "بابلو"],
        },
        {
            "id": "cairokee",
            "name": "Cairokee",
            "nameAr": "كايروكي",
            "pack": "musicians",
            "era": "2010s-2020s",
            "vibeTagEn": "Indie Rock",
            "vibeTagAr": "روك مصري",
            "hintEn": "Anthemic Egyptian band filling arenas.",
            "hintAr": "أشهر باند روك مصري بتملأ الاستادات.",
            "aliases": ["Amir Eid", "كايروكي"],
        },
        {
            "id": "hamza_namira",
            "name": "Hamza Namira",
            "nameAr": "حمزة نمرة",
            "pack": "musicians",
            "era": "2010s-2020s",
            "vibeTagEn": "Acoustic Soul",
            "vibeTagAr": "طرب شبابي",
            "hintEn": "Modern acoustic ballads blending folk and pop.",
            "hintAr": "مزيكا هادية بتمزج الفلكلور بالمودرن.",
            "aliases": ["Namira", "نمرة"],
        },
        {
            "id": "el_daheeh",
            "name": "Ahmed El-Ghandour",
            "nameAr": "أحمد الغندور",
            "pack": "youtubers",
            "era": "Gen Z",
            "vibeTagEn": "Science Memes",
            "vibeTagAr": "الدحيح",
            "hintEn": "Turns history and science into meme episodes.",
            "hintAr": "بيحكي العلوم والتاريخ بأسلوب قهوة وميمز.",
            "aliases": ["El Daheeh", "Daheeh", "الدحيح", "El Da7ee7", "Ghandour"],
        },
        {
            "id": "ahmad_younis",
            "name": "Ahmed Younis",
            "nameAr": "أحمد يونس",
            "pack": "social_icons",
            "era": "2010s-2020s",
            "vibeTagEn": "Late-Night Radio",
            "vibeTagAr": "كلام معلمين",
            "hintEn": "Midnight horror stories on Egyptian radio.",
            "hintAr": "حكايات رعب وأسرار بعد نص الليل في الراديو.",
            "aliases": ["Younis", "يونس"],
        },
        {
            "id": "youssef_chahine",
            "name": "Youssef Chahine",
            "nameAr": "يوسف شاهين",
            "pack": "social_icons",
            "era": "classic",
            "vibeTagEn": "Cannes Auteur",
            "vibeTagAr": "أيقونة السينما",
            "hintEn": "Fiery auteur behind Alexandria epics.",
            "hintAr": "مخرج عالمي أبدع في باب الحديد وإسكندرية.",
            "aliases": ["Chahine", "Joe", "شاهين"],
        },
        {
            "id": "el_lemby",
            "name": "El-Lemby",
            "nameAr": "اللمبي",
            "pack": "iconic_roles",
            "era": "2000s",
            "vibeTagEn": "Slurred Legend",
            "vibeTagAr": "أيقونة الإفيهات",
            "hintEn": "Unforgettable loud alley goofball character.",
            "hintAr": "شخصية شعبية كوميدية إفيهاتها في كل بيت.",
            "aliases": ["Lemby", "اللمبي"],
        },
        {
            "id": "samir_ghanem",
            "name": "Samir Ghanem",
            "nameAr": "سمير غانم",
            "pack": "cinema_classic",
            "era": "classic",
            "vibeTagEn": "Improvised Joy",
            "vibeTagAr": "فنان الارتجال",
            "hintEn": "Tiny green suit, giant shoes, pure improvisation.",
            "hintAr": "بدلة خضرا وجزمة كبيرة وارتجال بيضحك الحجر.",
            "aliases": ["Fatouta", "فطوطة"],
        },
        {
            "id": "tamer_hosny",
            "name": "Tamer Hosny",
            "nameAr": "تامر حسني",
            "pack": "singers",
            "era": "2000s-2020s",
            "vibeTagEn": "Star of Gen",
            "vibeTagAr": "نجم الجيل",
            "hintEn": "Sings, acts, directs, and fills arenas.",
            "hintAr": "بيغني ويمثل ويخرج وكل حفلاته زحمة.",
            "aliases": ["Tamer", "تامر", "Negm El Geel"],
        },
    ]

MIN_PLAYERS = 3
MAX_PLAYERS = 8

REVEAL_DURATION_MS = 15_000
CLUE_DURATION_MS = 25_000
VOICE_CLUE_DURATION_MS = 120_000
VOTE_DURATION_MS = 25_000
SPY_GUESS_DURATION_MS = 20_000

VALID_HINT_MODES = frozenset({"pack", "vibe"})
VALID_CLUE_MODES = frozenset({"text", "voice"})
VALID_TOTAL_ROUNDS = frozenset({1, 3, 5})
VALID_DIFFICULTIES = frozenset({"popular", "mixed", "all"})
DIFFICULTY_CEILINGS: dict[str, int] = {
    "popular": 1,
    "mixed": 2,
    "all": 3,
}

ROUND_TWISTS: dict[str, dict[str, str]] = {
    "double_points": {
        "id": "double_points",
        "titleEn": "Double Points",
        "titleAr": "الدبل!",
        "descEn": "All points earned this round are doubled (×2)!",
        "descAr": "كل نقاط الجولة دي مضروبة في ٢!",
    },
    "blind_spy": {
        "id": "blind_spy",
        "titleEn": "Blind Spy",
        "titleAr": "جاسوس على عماه!",
        "descEn": "No pack & no hint for the Spy (+2 bonus if they survive!).",
        "descAr": "الجاسوس من غير فئة ولا تلميح (+٢ بونص لو خلع أو سرق!)",
    },
    "one_word": {
        "id": "one_word",
        "titleEn": "One-Word Only",
        "titleAr": "كلمة واحدة بس!",
        "descEn": "Text clues must be a single word.",
        "descAr": "التلميح لازم يبقى كلمة واحدة بس!",
    },
}

_COMMON_NAME_TOKENS = frozenset(
    normalize_search_key(tok)
    for tok in (
        "ahmed",
        "mohamed",
        "mahmoud",
        "amr",
        "ali",
        "hassan",
        "omar",
        "khaled",
        "tarek",
        "karim",
        "youssef",
        "ibrahim",
        "abdel",
        "abou",
        "أحمد",
        "محمد",
        "محمود",
        "عمرو",
        "علي",
        "حسن",
        "عمر",
        "خالد",
        "طارق",
        "كريم",
        "يوسف",
        "إبراهيم",
    )
)

_ARABIC_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")

ALLOWED_REACTIONS: dict[str, tuple[str, str]] = {
    "👀": ("Sus!", "فيها إنّ!"),
    "😂": ("Dead!", "متت!"),
    "🔥": ("Fire!", "ولّعت!"),
    "🧢": ("Cap!", "هبد!"),
    "🕵️": ("Detective!", "كرومبو!"),
    "😱": ("Exposed!", "اتقفش!"),
    "👏": ("Genius!", "برنس!"),
    "🇪🇬": ("Masr!", "مصر!"),
}

SEAT_COLORS: list[str] = [
    "#c81d25",
    "#1b499b",
    "#0e6334",
    "#d97706",
    "#7c3aed",
    "#0284c7",
    "#be185d",
    "#374151",
]


def _normalize_packs(raw_packs: Any) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    items: list[dict[str, Any]] = []
    if isinstance(raw_packs, dict):
        for pid, val in raw_packs.items():
            if isinstance(val, dict):
                pid_str = str(val.get("id") or pid)
                title_en = str(val.get("titleEn") or val.get("labelEn") or val.get("nameEn") or val.get("name") or pid_str)
                title_ar = str(val.get("titleAr") or val.get("labelAr") or val.get("nameAr") or val.get("name") or pid_str)
                icon = str(val.get("icon") or val.get("emoji") or "🎭")
                accent = str(val.get("accent") or "#c81d25")
                items.append({
                    "id": pid_str,
                    "titleEn": title_en,
                    "titleAr": title_ar,
                    "labelEn": title_en,
                    "labelAr": title_ar,
                    "icon": icon,
                    "emoji": icon,
                    "accent": accent,
                })
    elif isinstance(raw_packs, (list, tuple)):
        for val in raw_packs:
            if isinstance(val, dict) and val.get("id"):
                pid_str = str(val["id"])
                title_en = str(val.get("titleEn") or val.get("labelEn") or val.get("nameEn") or val.get("name") or pid_str)
                title_ar = str(val.get("titleAr") or val.get("labelAr") or val.get("nameAr") or val.get("name") or pid_str)
                icon = str(val.get("icon") or val.get("emoji") or "🎭")
                accent = str(val.get("accent") or "#c81d25")
                items.append({
                    "id": pid_str,
                    "titleEn": title_en,
                    "titleAr": title_ar,
                    "labelEn": title_en,
                    "labelAr": title_ar,
                    "icon": icon,
                    "emoji": icon,
                    "accent": accent,
                })
    by_id = {p["id"]: p for p in items}
    return items, by_id


def _normalize_celebrities(raw_celebs: Any) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for c in raw_celebs or []:
        if not isinstance(c, dict):
            continue
        cid = str(c.get("id") or "").strip()
        name = str(c.get("name") or "").strip()
        name_ar = str(c.get("nameAr") or name).strip()
        pack = str(c.get("pack") or "cinema").strip()
        if not cid or not name:
            continue
        raw_aliases = c.get("aliases") or []
        aliases = [str(a).strip() for a in raw_aliases if isinstance(a, str) and a.strip()]
        entry: dict[str, Any] = {
            "id": cid,
            "name": name,
            "nameAr": name_ar,
            "pack": pack,
            "era": str(c.get("era") or "Icon").strip(),
            "vibeTagEn": str(c.get("vibeTagEn") or c.get("vibeEn") or "").strip(),
            "vibeTagAr": str(c.get("vibeTagAr") or c.get("vibeAr") or "").strip(),
            "hintEn": str(c.get("hintEn") or c.get("vibeTagEn") or "Egyptian icon.").strip(),
            "hintAr": str(c.get("hintAr") or c.get("vibeTagAr") or "شخصية مصرية معروفة.").strip(),
            "aliases": aliases,
            "difficulty": clamp_int(c.get("difficulty"), 1, 3, 1),
        }
        photo = str(c.get("photo") or "").strip()
        if photo:
            entry["photo"] = photo
        out.append(entry)
    return out


GASOOS_PACKS, PACK_BY_ID = _normalize_packs(_RAW_PACKS)
GASOOS_CELEBRITIES = _normalize_celebrities(_RAW_CELEBRITIES)
_CELEB_BY_ID: dict[str, dict[str, Any]] = {c["id"]: c for c in GASOOS_CELEBRITIES}

# Ensure every celebrity's pack exists in PACK_BY_ID even if catalog format evolves
for _c in GASOOS_CELEBRITIES:
    if _c["pack"] not in PACK_BY_ID:
        _meta = {
            "id": _c["pack"],
            "titleEn": _c["pack"].title(),
            "titleAr": _c["pack"],
            "labelEn": _c["pack"].title(),
            "labelAr": _c["pack"],
            "icon": "🎭",
            "emoji": "🎭",
            "accent": "#c81d25",
        }
        GASOOS_PACKS.append(_meta)
        PACK_BY_ID[_c["pack"]] = _meta

_PACK_COUNTS: dict[str, int] = {}
for _c in GASOOS_CELEBRITIES:
    _PACK_COUNTS[_c["pack"]] = _PACK_COUNTS.get(_c["pack"], 0) + 1


def _now(now_ms: int | None = None) -> int:
    return int(now_ms if now_ms is not None else time.time() * 1000)


def _sanitize_text(value: Any, max_len: int, fallback: str = "") -> str:
    raw = re.sub(r"[\x00-\x1f\x7f]+", " ", str(value if value is not None else ""))
    compact = re.sub(r"\s+", " ", raw).strip()[:max_len]
    return compact or fallback


def _sanitize_settings(raw: Any, existing: dict[str, Any] | None = None) -> dict[str, Any]:
    all_pack_ids = [p["id"] for p in GASOOS_PACKS]
    base = dict(existing) if isinstance(existing, dict) else {
        "packs": list(all_pack_ids),
        "spyCount": 1,
        "hintMode": "pack",
        "clueMode": "text",
        "totalRounds": 3,
        "difficulty": "mixed",
        "chaosMode": False,
    }
    base.setdefault("difficulty", "mixed")
    base.setdefault("chaosMode", False)
    if not isinstance(raw, dict):
        return base

    if "packs" in raw:
        requested = raw.get("packs")
        if isinstance(requested, (list, tuple)):
            valid = []
            seen: set[str] = set()
            for pid in requested:
                sp = str(pid or "").strip()
                if sp in PACK_BY_ID and sp not in seen:
                    valid.append(sp)
                    seen.add(sp)
            base["packs"] = valid if valid else list(all_pack_ids)
        else:
            base["packs"] = list(all_pack_ids)

    if "spyCount" in raw:
        base["spyCount"] = clamp_int(raw.get("spyCount"), 1, 2, 1)

    if "hintMode" in raw:
        hm = str(raw.get("hintMode") or "pack").strip().lower()
        base["hintMode"] = hm if hm in VALID_HINT_MODES else base["hintMode"]

    if "clueMode" in raw:
        cm = str(raw.get("clueMode") or "text").strip().lower()
        base["clueMode"] = cm if cm in VALID_CLUE_MODES else base["clueMode"]

    if "totalRounds" in raw:
        tr = clamp_int(raw.get("totalRounds"), 1, 5, base["totalRounds"])
        base["totalRounds"] = tr if tr in VALID_TOTAL_ROUNDS else 3

    if "difficulty" in raw:
        diff = str(raw.get("difficulty") or "mixed").strip().lower()
        base["difficulty"] = diff if diff in VALID_DIFFICULTIES else base["difficulty"]

    if "chaosMode" in raw:
        base["chaosMode"] = bool(raw.get("chaosMode"))

    return base


def _empty_stats() -> dict[str, int]:
    return {
        "timesSpy": 0,
        "timesEscaped": 0,
        "correctVotes": 0,
        "wrongVotes": 0,
        "clutchGuesses": 0,
    }


def _public_secret_view(secret: dict[str, Any] | None) -> dict[str, Any] | None:
    if not secret:
        return None
    view: dict[str, Any] = {
        "id": secret["id"],
        "name": secret["name"],
        "nameAr": secret["nameAr"],
        "pack": secret["pack"],
        "era": secret["era"],
        "vibeTagEn": secret["vibeTagEn"],
        "vibeTagAr": secret["vibeTagAr"],
    }
    photo = secret.get("photo")
    if photo:
        view["photo"] = photo
    return view


def _public_candidate_view(celeb: dict[str, Any]) -> dict[str, Any]:
    view: dict[str, Any] = {
        "id": celeb["id"],
        "name": celeb["name"],
        "nameAr": celeb["nameAr"],
        "pack": celeb["pack"],
        "vibeTagEn": celeb["vibeTagEn"],
        "vibeTagAr": celeb["vibeTagAr"],
    }
    photo = celeb.get("photo")
    if photo:
        view["photo"] = photo
    return view


def _pack_meta_list() -> list[dict[str, Any]]:
    return [
        {
            "id": p["id"],
            "titleEn": p["titleEn"],
            "titleAr": p["titleAr"],
            "labelEn": p["labelEn"],
            "labelAr": p["labelAr"],
            "icon": p["icon"],
            "emoji": p["emoji"],
            "accent": p["accent"],
            "count": _PACK_COUNTS.get(p["id"], 0),
        }
        for p in GASOOS_PACKS
    ]


def _pick_secret_celebrity(state: dict[str, Any], *, exclude_id: str | None = None) -> dict[str, Any]:
    selected_packs = set(state["settings"].get("packs") or [p["id"] for p in GASOOS_PACKS])
    pack_pool = [c for c in GASOOS_CELEBRITIES if c["pack"] in selected_packs] or list(GASOOS_CELEBRITIES)
    diff_key = str(state["settings"].get("difficulty") or "mixed").strip().lower()
    max_diff = DIFFICULTY_CEILINGS.get(diff_key, 2)
    diff_pool = [c for c in pack_pool if int(c.get("difficulty") or 1) <= max_diff]
    pool = diff_pool if diff_pool else pack_pool

    used_list = state.setdefault("usedCelebrityIds", [])
    used = set(used_list)
    fresh = [c for c in pool if c["id"] not in used and c["id"] != exclude_id]
    if not fresh:
        state["usedCelebrityIds"] = [exclude_id] if exclude_id else []
        used_list = state["usedCelebrityIds"]
        fresh = [c for c in pool if c["id"] != exclude_id]
        if not fresh:
            fresh = [c for c in pack_pool if c["id"] != exclude_id] or pool

    chosen = fresh[secrets.randbelow(len(fresh))]
    if chosen["id"] not in used_list:
        used_list.append(chosen["id"])
    return chosen


def _shuffle_crypto(items: list[Any]) -> list[Any]:
    arr = list(items)
    for i in range(len(arr) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        arr[i], arr[j] = arr[j], arr[i]
    return arr


def _build_spy_guess_candidates(state: dict[str, Any]) -> list[dict[str, Any]]:
    secret = state.get("secretCelebrity")
    if not secret:
        return []
    seed_prefix = f"{state['code']}:R{state['roundNumber']}:{secret['id']}"

    def _det_key(c: dict[str, Any]) -> str:
        return hashlib.sha256(f"{seed_prefix}:{c['id']}".encode()).hexdigest()

    same_pack = [c for c in GASOOS_CELEBRITIES if c["pack"] == secret["pack"] and c["id"] != secret["id"]]
    other_pack = [c for c in GASOOS_CELEBRITIES if c["pack"] != secret["pack"] and c["id"] != secret["id"]]
    same_pack.sort(key=_det_key)
    other_pack.sort(key=_det_key)
    decoys = (same_pack + other_pack)[:7]
    candidates = [_public_candidate_view(secret)] + [_public_candidate_view(c) for c in decoys]
    candidates.sort(key=lambda c: hashlib.sha256(f"{seed_prefix}:order:{c['id']}".encode()).hexdigest())
    return candidates


def match_celebrity_guess(guess_text: str, secret: dict[str, Any]) -> bool:
    """Match a spy's typed celebrity guess in English, Arabic, or Franco-Arabic."""
    raw = str(guess_text or "").strip()
    if not raw or not secret:
        return False
    norm_guess = normalize_search_key(raw)
    if not norm_guess:
        return False
    skel_guess = phonetic_search_skeleton(raw)

    targets = [secret.get("name", ""), secret.get("nameAr", "")] + list(secret.get("aliases") or [])
    for target in targets:
        norm_t = normalize_search_key(target)
        if not norm_t:
            continue
        if norm_guess == norm_t:
            return True
        if len(skel_guess) >= 4:
            skel_t = phonetic_search_skeleton(target)
            if skel_t and skel_guess == skel_t:
                return True
    return False


def _to_ar_digits(value: int) -> str:
    return str(value).translate(_ARABIC_DIGITS)


def _clue_leaks_secret(clue_text: str, secret: dict[str, Any] | None) -> bool:
    """Return True if an insider's text clue leaks the secret star's name or alias."""
    raw = str(clue_text or "").strip()
    if not raw or not secret:
        return False
    if match_celebrity_guess(raw, secret):
        return True
    norm_clue = normalize_search_key(raw)
    if not norm_clue:
        return False
    padded_clue = f" {norm_clue} "
    clue_tokens = set(norm_clue.split())

    for name_field in ("name", "nameAr"):
        norm_name = normalize_search_key(secret.get(name_field, ""))
        if not norm_name:
            continue
        if f" {norm_name} " in padded_clue:
            return True
        for tok in norm_name.split():
            if len(tok) >= 4 and tok not in _COMMON_NAME_TOKENS and tok in clue_tokens:
                return True

    for alias in secret.get("aliases") or []:
        norm_alias = normalize_search_key(alias)
        if len(norm_alias) >= 4 and norm_alias not in _COMMON_NAME_TOKENS:
            if f" {norm_alias} " in padded_clue:
                return True
    return False


def create_gasoos_state(
    code: str,
    *,
    host_name: str | None = None,
    settings: dict[str, Any] | None = None,
    now_ms: int | None = None,
) -> dict[str, Any]:
    ts = _now(now_ms)
    return {
        "gameId": "gasoos",
        "code": code,
        "phase": "lobby",
        "createdAt": ts,
        "updatedAt": ts,
        "phaseDeadline": None,
        "pendingHostName": _sanitize_text(host_name, 20, "") or None,
        "settings": _sanitize_settings(settings),
        "seats": [],
        "roundNumber": 0,
        "usedCelebrityIds": [],
        "secretCelebrity": None,
        "spySeatIndices": [],
        "clueOrder": [],
        "clueTurnIdx": 0,
        "clueCycle": 1,
        "totalCycles": 1,
        "clues": [],
        "votes": {},
        "exposedSpySeatIdx": None,
        "hijacked": False,
        "rerollsLeft": 2,
        "roundTwist": None,
        "spyGuessCandidates": [],
        "lastRoundResult": None,
        "roundHistory": [],
        "awards": [],
    }


def find_gasoos_seat_by_token(state: dict[str, Any], token: str) -> int | None:
    if not token:
        return None
    for seat in state.get("seats") or []:
        if seat.get("token") == token:
            return int(seat["seatIdx"])
    return None


def assign_gasoos_seat(
    state: dict[str, Any],
    token: str,
    requested_name: str | None = None,
    *,
    now_ms: int | None = None,
) -> int | None:
    """Assign or reconnect a player token to a seat index 0..7, or None for spectator."""
    del now_ms  # kept for uniform engine signature
    existing_idx = find_gasoos_seat_by_token(state, token)
    if existing_idx is not None:
        return existing_idx

    if state.get("phase") != "lobby":
        return None

    seats = state["seats"]
    if len(seats) >= MAX_PLAYERS:
        return None

    seat_idx = len(seats)
    fallback_name = (
        state.get("pendingHostName") or "Host"
        if seat_idx == 0
        else f"Player {seat_idx + 1}"
    )
    clean_name = _sanitize_text(requested_name, 20, fallback_name)
    used_colors = {s["color"] for s in seats}
    color = next((c for c in SEAT_COLORS if c not in used_colors), SEAT_COLORS[seat_idx % len(SEAT_COLORS)])
    seats.append({
        "seatIdx": seat_idx,
        "token": token,
        "name": clean_name,
        "color": color,
        "score": 0,
        "ready": False,
        "stats": _empty_stats(),
    })
    if seat_idx == 0:
        state["pendingHostName"] = None
    return seat_idx


def _start_round(state: dict[str, Any], round_number: int, ts: int) -> None:
    n = len(state["seats"])
    secret = _pick_secret_celebrity(state)
    desired_spies = int(state["settings"].get("spyCount") or 1)
    effective_spies = 1 if n < 5 else min(desired_spies, 2)
    shuffled_indices = _shuffle_crypto(list(range(n)))
    spy_indices = sorted(shuffled_indices[:effective_spies])

    for s_idx in spy_indices:
        state["seats"][s_idx]["stats"]["timesSpy"] += 1
    for seat in state["seats"]:
        seat["ready"] = False

    clue_order = _shuffle_crypto(list(range(n)))
    spy_set = set(spy_indices)
    if n >= 3 and state["settings"].get("hintMode", "pack") == "pack" and clue_order[0] in spy_set:
        insider_pos = next((pos for pos, s_idx in enumerate(clue_order) if s_idx not in spy_set), None)
        if insider_pos is not None:
            clue_order[0], clue_order[insider_pos] = clue_order[insider_pos], clue_order[0]

    total_cycles = 2 if (state["settings"].get("clueMode") == "text" and n <= 4) else 1
    round_twist: dict[str, str] | None = None
    if bool(state["settings"].get("chaosMode")):
        total_rounds = int(state["settings"].get("totalRounds") or 3)
        if total_rounds >= 3 and round_number == total_rounds:
            round_twist = dict(ROUND_TWISTS["double_points"])
        else:
            twist_keys = [
                key for key in ROUND_TWISTS
                if not (key == "one_word" and state["settings"].get("clueMode") == "voice")
            ]
            chosen_key = twist_keys[secrets.randbelow(len(twist_keys))]
            round_twist = dict(ROUND_TWISTS[chosen_key])

    state["roundNumber"] = round_number
    state["secretCelebrity"] = secret
    state["spySeatIndices"] = spy_indices
    state["clueOrder"] = clue_order
    state["clueTurnIdx"] = 0
    state["clueCycle"] = 1
    state["totalCycles"] = total_cycles
    state["clues"] = []
    state["votes"] = {}
    state["exposedSpySeatIdx"] = None
    state["hijacked"] = False
    state["rerollsLeft"] = 2
    state["roundTwist"] = round_twist
    state["spyGuessCandidates"] = []
    state["lastRoundResult"] = None
    state["phase"] = "reveal"
    state["phaseDeadline"] = ts + REVEAL_DURATION_MS


def _enter_clues_phase(state: dict[str, Any], ts: int) -> None:
    state["phase"] = "clues"
    state["clueTurnIdx"] = 0
    state["clueCycle"] = 1
    if state["settings"].get("clueMode") == "voice":
        state["phaseDeadline"] = ts + VOICE_CLUE_DURATION_MS
    else:
        state["phaseDeadline"] = ts + CLUE_DURATION_MS


def _enter_voting_phase(state: dict[str, Any], ts: int) -> None:
    state["phase"] = "voting"
    state["votes"] = {}
    state["phaseDeadline"] = ts + VOTE_DURATION_MS


def _build_vote_tally(state: dict[str, Any]) -> dict[str, int]:
    tally: dict[str, int] = {}
    for target in (state.get("votes") or {}).values():
        key = str(target)
        tally[key] = tally.get(key, 0) + 1
    return tally


def _spy_names_text(state: dict[str, Any], *, arabic: bool = False) -> str:
    names = [state["seats"][i]["name"] for i in state["spySeatIndices"] if 0 <= i < len(state["seats"])]
    sep = " و" if arabic else " & "
    return sep.join(names)


def _record_round_over(
    state: dict[str, Any],
    *,
    outcome: str,
    verdict_en: str,
    verdict_ar: str,
    score_deltas: dict[str, int],
    vote_tally: dict[str, int],
    top_accused: list[int],
    is_tie: bool,
    spy_guess: str | None = None,
    spy_guess_en: str | None = None,
    spy_guess_ar: str | None = None,
    spy_guess_correct: bool | None = None,
    timed_out: bool = False,
) -> None:
    round_twist = state.get("roundTwist")
    result = {
        "roundNumber": state["roundNumber"],
        "outcome": outcome,
        "verdictEn": verdict_en,
        "verdictAr": verdict_ar,
        "secret": _public_secret_view(state.get("secretCelebrity")),
        "spySeatIndices": list(state["spySeatIndices"]),
        "exposedSpySeatIdx": state["exposedSpySeatIdx"],
        "hijacked": bool(state.get("hijacked")),
        "roundTwist": dict(round_twist) if isinstance(round_twist, dict) else None,
        "votes": dict(state.get("votes") or {}),
        "voteTally": vote_tally,
        "topAccusedSeatIndices": top_accused,
        "isTie": is_tie,
        "scoreDeltas": score_deltas,
        "spyGuess": spy_guess,
        "spyGuessEn": spy_guess_en,
        "spyGuessAr": spy_guess_ar,
        "spyGuessCorrect": spy_guess_correct,
        "timedOut": timed_out,
    }
    state["lastRoundResult"] = result
    state["roundHistory"].append({
        "roundNumber": state["roundNumber"],
        "outcome": outcome,
        "secretName": result["secret"]["name"] if result["secret"] else "",
        "secretNameAr": result["secret"]["nameAr"] if result["secret"] else "",
        "spySeatIndices": list(state["spySeatIndices"]),
    })
    state["spyGuessCandidates"] = []
    state["phase"] = "round_over"
    state["phaseDeadline"] = None


def _resolve_votes(state: dict[str, Any], ts: int) -> None:
    seats = state["seats"]
    spy_set = set(state["spySeatIndices"])
    votes = state.get("votes") or {}
    tally = _build_vote_tally(state)
    twist_id = (state.get("roundTwist") or {}).get("id")
    blind_bonus = 2 if twist_id == "blind_spy" else 0
    multiplier = 2 if twist_id == "double_points" else 1

    # Update voting accuracy stats for insiders who cast a ballot
    for voter_str, target_idx in votes.items():
        v_idx = int(voter_str)
        if 0 <= v_idx < len(seats) and v_idx not in spy_set:
            if target_idx in spy_set:
                seats[v_idx]["stats"]["correctVotes"] += 1
            else:
                seats[v_idx]["stats"]["wrongVotes"] += 1

    if not tally:
        max_votes = 0
        top_accused: list[int] = []
        is_tie = False
    else:
        max_votes = max(tally.values())
        top_accused = sorted(int(k) for k, v in tally.items() if v == max_votes)
        is_tie = len(top_accused) > 1

    if not top_accused or is_tie or top_accused[0] not in spy_set:
        score_deltas: dict[str, int] = {str(i): 0 for i in range(len(seats))}
        spy_base = 3 + blind_bonus
        for s_idx in spy_set:
            seats[s_idx]["stats"]["timesEscaped"] += 1
            score_deltas[str(s_idx)] += spy_base
        for voter_str, target_idx in votes.items():
            v_idx = int(voter_str)
            if 0 <= v_idx < len(seats) and v_idx not in spy_set and target_idx in spy_set:
                score_deltas[str(v_idx)] += 1
        if multiplier != 1:
            for key in score_deltas:
                score_deltas[key] *= multiplier
        for i, seat in enumerate(seats):
            seat["score"] += score_deltas[str(i)]

        spy_pts = spy_base * multiplier
        spy_pts_ar = _to_ar_digits(spy_pts)
        spy_en = _spy_names_text(state, arabic=False)
        spy_ar = _spy_names_text(state, arabic=True)
        single_spy = len(state["spySeatIndices"]) == 1
        if not top_accused:
            verdict_en = f"Nobody voted! {spy_en} walked right out the ahwa (+{spy_pts})."
            verdict_ar = (
                f"{spy_ar} خلع بالسلامة ومحدش صوّت (+{spy_pts_ar})."
                if single_spy
                else f"{spy_ar} خلعوا بالسلامة ومحدش صوّت (+{spy_pts_ar})."
            )
        elif is_tie:
            if single_spy:
                verdict_en = f"Split table! {spy_en} slipped right out (+{spy_pts})."
                verdict_ar = f"الشلة اتفرقت وتاهت! {spy_ar} خلع منكم بالسلامة (+{spy_pts_ar})."
            else:
                verdict_en = f"Split table! The shilla tied and {spy_en} slipped away (+{spy_pts})."
                verdict_ar = f"الشلة اتفرقت والأصوات اتعادلت! {spy_ar} خلعوا بالسلامة (+{spy_pts_ar})."
        else:
            accused_name = seats[top_accused[0]]["name"]
            if single_spy:
                verdict_en = f"You framed {accused_name} while {spy_en} laughed all the way out (+{spy_pts})!"
                verdict_ar = f"لبّستوا {accused_name} في الحيط و{spy_ar} قاعد بيضحك عليكم (+{spy_pts_ar})!"
            else:
                verdict_en = f"Wrong guy! You framed {accused_name} while {spy_en} laughed (+{spy_pts})."
                verdict_ar = f"لبّستوا {accused_name} في الحيط و{spy_ar} ضحكوا عليكم (+{spy_pts_ar})."

        _record_round_over(
            state,
            outcome="spies_escaped",
            verdict_en=verdict_en,
            verdict_ar=verdict_ar,
            score_deltas=score_deltas,
            vote_tally=tally,
            top_accused=top_accused,
            is_tie=is_tie,
        )
        return

    exposed = top_accused[0]
    state["exposedSpySeatIdx"] = exposed
    state["hijacked"] = False
    state["spyGuessCandidates"] = _build_spy_guess_candidates(state)
    state["phase"] = "spy_guess"
    state["phaseDeadline"] = ts + SPY_GUESS_DURATION_MS


def _finish_spy_guess(
    state: dict[str, Any],
    *,
    correct: bool,
    guess_label: str,
    spy_guess_en: str | None = None,
    spy_guess_ar: str | None = None,
    timed_out: bool = False,
) -> None:
    seats = state["seats"]
    spy_set = set(state["spySeatIndices"])
    exposed = state["exposedSpySeatIdx"]
    votes = state.get("votes") or {}
    tally = _build_vote_tally(state)
    top_accused = [exposed] if exposed is not None else []
    score_deltas: dict[str, int] = {str(i): 0 for i in range(len(seats))}
    exposed_name = seats[exposed]["name"] if exposed is not None and 0 <= exposed < len(seats) else "Spy"
    secret_en = state["secretCelebrity"]["name"] if state.get("secretCelebrity") else ""
    secret_ar = state["secretCelebrity"]["nameAr"] if state.get("secretCelebrity") else ""
    hijacked = bool(state.get("hijacked"))
    twist_id = (state.get("roundTwist") or {}).get("id")
    blind_bonus = 2 if twist_id == "blind_spy" else 0
    multiplier = 2 if twist_id == "double_points" else 1

    if correct:
        for s_idx in spy_set:
            pts = (4 if s_idx == exposed else 2) + blind_bonus
            seats[s_idx]["stats"]["timesEscaped"] += 1
            score_deltas[str(s_idx)] += pts
        if exposed is not None and 0 <= exposed < len(seats):
            seats[exposed]["stats"]["clutchGuesses"] += 1
        if multiplier != 1:
            for key in score_deltas:
                score_deltas[key] *= multiplier
        for i, seat in enumerate(seats):
            seat["score"] += score_deltas[str(i)]

        exposed_pts = score_deltas.get(str(exposed), (4 + blind_bonus) * multiplier)
        if hijacked:
            verdict_en = f"HIJACKED! {exposed_name} jumped in early, nailed {secret_en}, and stole the round (+{exposed_pts})!"
            verdict_ar = f"خطف الجيم! {exposed_name} دخل على الخط ولقط الاسم ({secret_ar}) وسرق الجولة (+{exposed_pts})!"
        else:
            verdict_en = f"Busted red-handed… and STILL stole it! {exposed_name} nailed {secret_en} (+{exposed_pts})!"
            verdict_ar = f"اتقفش وبرضه قلب الترابيزة! {exposed_name} لقط الاسم ({secret_ar}) وسرق الجيم (+{_to_ar_digits(exposed_pts)})!"
        outcome = "spy_stole_win"
    else:
        for i in range(len(seats)):
            if i not in spy_set:
                score_deltas[str(i)] += 2
                if votes.get(str(i)) in spy_set:
                    score_deltas[str(i)] += 1
        if multiplier != 1:
            for key in score_deltas:
                score_deltas[key] *= multiplier
        for i, seat in enumerate(seats):
            seat["score"] += score_deltas[str(i)]

        insider_pts = 2 * multiplier
        if hijacked:
            verdict_en = f"Hijack backfired! {exposed_name} jumped the gun and missed {secret_en}. Shilla wins (+{insider_pts})!"
            verdict_ar = f"الخطفة باظت! {exposed_name} استعجل وهبد غلط ({secret_ar}) والشلة كسبت (+{insider_pts})!"
        elif timed_out:
            verdict_en = f"Time's up! {exposed_name} froze under the spotlight. Shilla wins (+{insider_pts})!"
            verdict_ar = f"الوقت خلص! {exposed_name} اتلجم تحت النور والشلة قفشته (+{_to_ar_digits(insider_pts)})!"
        else:
            verdict_en = f"Busted! {exposed_name} guessed wrong and the shilla nailed {secret_en} (+{insider_pts})!"
            verdict_ar = f"مفضوح! {exposed_name} هبد غلط والشلة كسبت الجولة (+{_to_ar_digits(insider_pts)})!"
        outcome = "shilla_caught_spy"

    _record_round_over(
        state,
        outcome=outcome,
        verdict_en=verdict_en,
        verdict_ar=verdict_ar,
        score_deltas=score_deltas,
        vote_tally=tally,
        top_accused=top_accused,
        is_tie=False,
        spy_guess=guess_label,
        spy_guess_en=spy_guess_en,
        spy_guess_ar=spy_guess_ar,
        spy_guess_correct=correct,
        timed_out=timed_out,
    )


def _compute_awards(state: dict[str, Any]) -> list[dict[str, Any]]:
    seats = state.get("seats") or []
    if not seats:
        return []
    awards: list[dict[str, Any]] = []

    def _add(
        award_id: str,
        icon: str,
        title_en: str,
        title_ar: str,
        desc_en: str,
        desc_ar: str,
        score_fn: Any,
        value_fn: Any,
    ) -> None:
        best = max(seats, key=lambda s: (score_fn(s), -s["seatIdx"]))
        val = int(value_fn(best))
        if val <= 0:
            return
        awards.append({
            "id": award_id,
            "icon": icon,
            "titleEn": title_en,
            "titleAr": title_ar,
            "descEn": desc_en,
            "descAr": desc_ar,
            "seatIdx": best["seatIdx"],
            "name": best["name"],
            "color": best["color"],
            "value": val,
        })

    _add(
        "ahwa_fox",
        "🕶️",
        "Smooth Criminal",
        "أصيع جاسوس",
        "Escaped or stole rounds as the spy.",
        "أكتر واحد خلع أو سرق الجيم وهو جاسوس.",
        lambda s: (s["stats"]["timesEscaped"], s["stats"]["clutchGuesses"], s["score"]),
        lambda s: s["stats"]["timesEscaped"],
    )
    _add(
        "inspector_korombo",
        "🔎",
        "Inspector Korombo",
        "المفتش كرومبو",
        "Most spies nailed in the vote.",
        "أكتر واحد قفش الجاسوس في التصويت.",
        lambda s: (s["stats"]["correctVotes"], s["score"]),
        lambda s: s["stats"]["correctVotes"],
    )
    _add(
        "chief_bluffer",
        "🧢",
        "Chief Bluffer",
        "هبّيد الشلة",
        "Most innocent friends framed.",
        "أكتر واحد لبّس صحابه الغلابة في الحيط.",
        lambda s: (s["stats"]["wrongVotes"], -s["stats"]["correctVotes"]),
        lambda s: s["stats"]["wrongVotes"],
    )
    _add(
        "caught_red_handed",
        "🚨",
        "Zero Poker Face",
        "وشه مفضوح",
        "Most times busted as the spy.",
        "أكتر واحد اتقفش وهو جاسوس.",
        lambda s: (s["stats"]["timesSpy"] - s["stats"]["timesEscaped"], s["stats"]["timesSpy"]),
        lambda s: s["stats"]["timesSpy"] - s["stats"]["timesEscaped"],
    )
    return awards


def _advance_clue_turn(state: dict[str, Any], ts: int) -> None:
    state["clueTurnIdx"] += 1
    if state["clueTurnIdx"] >= len(state["clueOrder"]):
        current_cycle = int(state.get("clueCycle") or 1)
        total_cycles = int(state.get("totalCycles") or 1)
        if current_cycle < total_cycles:
            state["clueCycle"] = current_cycle + 1
            state["clueTurnIdx"] = 0
            state["phaseDeadline"] = ts + CLUE_DURATION_MS
        else:
            _enter_voting_phase(state, ts)
    else:
        state["phaseDeadline"] = ts + CLUE_DURATION_MS


def apply_gasoos_action(
    state: dict[str, Any],
    seat_idx: int | None,
    payload: Any,
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    """Validate and apply one player action to the El Gasoos room state."""
    if not isinstance(payload, dict):
        return {"kind": "error", "message": "Invalid payload"}

    ts = _now(now_ms)
    action = str(payload.get("type") or "").strip().lower()
    seats = state["seats"]
    seat = seats[seat_idx] if isinstance(seat_idx, int) and not isinstance(seat_idx, bool) and 0 <= seat_idx < len(seats) else None

    if action == "reaction":
        if seat is None:
            return {"kind": "error", "message": "Join the room to react."}
        emoji = str(payload.get("emoji") or "")
        meta = ALLOWED_REACTIONS.get(emoji)
        if not meta:
            return {"kind": "noop"}
        return {
            "kind": "reaction",
            "reaction": {
                "type": "reaction",
                "emoji": emoji,
                "labelEn": meta[0],
                "labelAr": meta[1],
                "seatIdx": seat["seatIdx"],
                "senderName": seat["name"],
                "senderColor": seat["color"],
                "ts": ts,
            },
        }

    if action == "rename":
        if seat is None:
            return {"kind": "error", "message": "Only seated players can rename."}
        new_name = _sanitize_text(payload.get("name"), 20, "")
        if not new_name:
            return {"kind": "error", "message": "Name cannot be empty."}
        seat["name"] = new_name
        return {"kind": "broadcast"}

    if action == "update_settings":
        if seat is None or seat["seatIdx"] != 0:
            return {"kind": "error", "message": "Only the host can change settings."}
        if state["phase"] != "lobby":
            return {"kind": "error", "message": "Settings can only be changed in the lobby."}
        incoming = payload.get("settings") if isinstance(payload.get("settings"), dict) else payload
        state["settings"] = _sanitize_settings(incoming, existing=state["settings"])
        return {"kind": "broadcast"}

    if action == "kick_seat":
        if seat is None or seat["seatIdx"] != 0:
            return {"kind": "error", "message": "Only the host can kick players."}
        if state["phase"] != "lobby":
            return {"kind": "error", "message": "Players can only be kicked in the lobby."}
        target = payload.get("seatIdx")
        if not isinstance(target, int) or isinstance(target, bool) or target < 1 or target >= len(seats):
            return {"kind": "error", "message": "Invalid seat to kick."}
        kicked = seats.pop(target)
        for idx, s in enumerate(seats):
            s["seatIdx"] = idx
        return {"kind": "broadcast", "kickedTokens": [kicked["token"]]}

    if action == "start_game":
        if seat is None or seat["seatIdx"] != 0:
            return {"kind": "error", "message": "Only the host can start the game."}
        if state["phase"] != "lobby":
            return {"kind": "error", "message": "Game has already started."}
        if len(seats) < MIN_PLAYERS:
            return {"kind": "error", "message": f"Need at least {MIN_PLAYERS} players to start."}
        for s in seats:
            s["score"] = 0
            s["ready"] = False
            s["stats"] = _empty_stats()
        state["usedCelebrityIds"] = []
        state["roundHistory"] = []
        state["awards"] = []
        state["lastRoundResult"] = None
        _start_round(state, 1, ts)
        return {"kind": "broadcast"}

    if action == "ready_reveal":
        if seat is None:
            return {"kind": "error", "message": "Only seated players can ready up."}
        if state["phase"] != "reveal":
            return {"kind": "error", "message": "Not in reveal phase."}
        seat["ready"] = True
        if all(s["ready"] for s in seats):
            _enter_clues_phase(state, ts)
        return {"kind": "broadcast"}

    if action == "reroll_star":
        if seat is None or seat["seatIdx"] != 0:
            return {"kind": "error", "message": "Only the host can reroll the star."}
        if state["phase"] != "reveal":
            return {"kind": "error", "message": "Can only reroll during reveal."}
        rerolls_left = int(state.get("rerollsLeft") or 0)
        if rerolls_left <= 0:
            return {"kind": "error", "message": "No rerolls left this round."}
        old_secret = state.get("secretCelebrity")
        old_id = old_secret.get("id") if isinstance(old_secret, dict) else None
        used_list = state.setdefault("usedCelebrityIds", [])
        if old_id and old_id not in used_list:
            used_list.append(old_id)
        state["rerollsLeft"] = rerolls_left - 1
        state["secretCelebrity"] = _pick_secret_celebrity(state, exclude_id=old_id)
        for s in seats:
            s["ready"] = False
        state["phaseDeadline"] = ts + REVEAL_DURATION_MS
        return {"kind": "broadcast"}

    if action == "submit_clue":
        if seat is None:
            return {"kind": "error", "message": "Only seated players can drop clues."}
        if state["phase"] != "clues":
            return {"kind": "error", "message": "Not in clue phase."}
        if state["settings"].get("clueMode") != "text":
            return {"kind": "error", "message": "Voice mode is active; talk it out and let the host start the vote."}
        order = state.get("clueOrder") or []
        turn_idx = int(state.get("clueTurnIdx") or 0)
        if turn_idx >= len(order) or order[turn_idx] != seat["seatIdx"]:
            return {"kind": "error", "message": "It is not your turn to drop a clue."}
        if bool(payload.get("skip")):
            state["clues"].append({
                "seatIdx": seat["seatIdx"],
                "cycle": state["clueCycle"],
                "text": "",
                "skipped": True,
            })
            _advance_clue_turn(state, ts)
            return {"kind": "broadcast"}
        text = _sanitize_text(payload.get("text"), 80, "")
        if not text:
            return {"kind": "error", "message": "Clue cannot be empty."}
        twist_id = (state.get("roundTwist") or {}).get("id")
        if twist_id == "one_word" and len(text.split()) > 1:
            return {"kind": "error", "message": "One-word clues only in this twist round!"}
        spy_set = set(state.get("spySeatIndices") or [])
        if seat["seatIdx"] not in spy_set and _clue_leaks_secret(text, state.get("secretCelebrity")):
            return {"kind": "error", "message": "Don't name the star — drop a sly hint!"}
        state["clues"].append({
            "seatIdx": seat["seatIdx"],
            "cycle": state["clueCycle"],
            "text": text,
            "skipped": False,
        })
        _advance_clue_turn(state, ts)
        return {"kind": "broadcast"}

    if action == "spy_hijack":
        if seat is None:
            return {"kind": "error", "message": "Only a spy can hijack the round."}
        if state["phase"] != "clues":
            return {"kind": "error", "message": "Can only hijack during clues."}
        spy_set = set(state.get("spySeatIndices") or [])
        if seat["seatIdx"] not in spy_set:
            return {"kind": "error", "message": "Only a spy can hijack the round."}
        state["exposedSpySeatIdx"] = seat["seatIdx"]
        state["hijacked"] = True
        state["spyGuessCandidates"] = _build_spy_guess_candidates(state)
        state["phase"] = "spy_guess"
        state["phaseDeadline"] = ts + SPY_GUESS_DURATION_MS
        return {"kind": "broadcast"}

    if action == "point_finger":
        if seat is None:
            return {"kind": "error", "message": "Join the room to point fingers."}
        if state["phase"] != "clues":
            return {"kind": "error", "message": "Can only point fingers during clues."}
        target = payload.get("targetSeatIdx")
        if not isinstance(target, int) or isinstance(target, bool) or target < 0 or target >= len(seats):
            return {"kind": "error", "message": "Invalid target player."}
        if target == seat["seatIdx"]:
            return {"kind": "error", "message": "You cannot point at yourself."}
        return {
            "kind": "reaction",
            "reaction": {
                "type": "point_finger",
                "fromSeatIdx": seat["seatIdx"],
                "fromName": seat["name"],
                "targetSeatIdx": target,
                "targetName": seats[target]["name"],
                "ts": ts,
            },
        }

    if action == "start_vote":
        if seat is None or seat["seatIdx"] != 0:
            return {"kind": "error", "message": "Only the host can start the vote."}
        if state["phase"] != "clues":
            return {"kind": "error", "message": "Not in clue phase."}
        _enter_voting_phase(state, ts)
        return {"kind": "broadcast"}

    if action == "cast_vote":
        if seat is None:
            return {"kind": "error", "message": "Only seated players can vote."}
        if state["phase"] != "voting":
            return {"kind": "error", "message": "Voting is not open."}
        target = payload.get("targetSeatIdx")
        if not isinstance(target, int) or isinstance(target, bool) or target < 0 or target >= len(seats):
            return {"kind": "error", "message": "Invalid vote target."}
        if target == seat["seatIdx"]:
            return {"kind": "error", "message": "You cannot vote for yourself."}
        state["votes"][str(seat["seatIdx"])] = target
        if len(state["votes"]) >= len(seats):
            _resolve_votes(state, ts)
        return {"kind": "broadcast"}

    if action == "spy_guess":
        if seat is None or state["phase"] != "spy_guess":
            return {"kind": "error", "message": "Not in spy guess phase."}
        if seat["seatIdx"] != state.get("exposedSpySeatIdx"):
            return {"kind": "error", "message": "Only the exposed spy can guess."}
        celeb_id = str(payload.get("celebrityId") or "").strip()
        guess_text = _sanitize_text(payload.get("guessText"), 48, "")
        passed = bool(payload.get("pass")) or (not celeb_id and not guess_text)
        secret = state.get("secretCelebrity") or {}
        if passed:
            _finish_spy_guess(state, correct=False, guess_label="")
            return {"kind": "broadcast"}
        correct = False
        guess_label = guess_text
        guess_en: str | None = None
        guess_ar: str | None = None
        candidates = state.get("spyGuessCandidates") or []
        if celeb_id:
            correct = celeb_id == secret.get("id")
            matched_cand = next((c for c in candidates if c["id"] == celeb_id), None)
            if matched_cand is None and celeb_id == secret.get("id"):
                matched_cand = secret
            if matched_cand is None:
                matched_cand = _CELEB_BY_ID.get(celeb_id)
            if matched_cand is not None:
                guess_en = matched_cand["name"]
                guess_ar = matched_cand["nameAr"]
                if not guess_label:
                    guess_label = matched_cand["name"]
            elif not guess_label:
                guess_label = celeb_id
        if not correct and guess_text:
            correct = match_celebrity_guess(guess_text, secret)
        if guess_en is None or guess_ar is None:
            if correct and secret:
                guess_en = secret.get("name")
                guess_ar = secret.get("nameAr")
            elif guess_text:
                for cand in candidates:
                    full = secret if cand["id"] == secret.get("id") else (_CELEB_BY_ID.get(cand["id"]) or cand)
                    if match_celebrity_guess(guess_text, full):
                        guess_en = cand["name"]
                        guess_ar = cand["nameAr"]
                        break
                if guess_en is None:
                    for celeb in GASOOS_CELEBRITIES:
                        if match_celebrity_guess(guess_text, celeb):
                            guess_en = celeb["name"]
                            guess_ar = celeb["nameAr"]
                            break
        _finish_spy_guess(
            state,
            correct=correct,
            guess_label=guess_label,
            spy_guess_en=guess_en,
            spy_guess_ar=guess_ar,
        )
        return {"kind": "broadcast"}

    if action == "next_round":
        if seat is None or seat["seatIdx"] != 0:
            return {"kind": "error", "message": "Only the host can advance to the next round."}
        if state["phase"] != "round_over":
            return {"kind": "error", "message": "Round is not over yet."}
        if state["roundNumber"] < int(state["settings"].get("totalRounds") or 3):
            _start_round(state, state["roundNumber"] + 1, ts)
        else:
            state["phase"] = "match_over"
            state["phaseDeadline"] = None
            state["awards"] = _compute_awards(state)
        return {"kind": "broadcast"}

    if action == "play_again":
        if seat is None or seat["seatIdx"] != 0:
            return {"kind": "error", "message": "Only the host can restart the room."}
        if state["phase"] != "match_over":
            return {"kind": "error", "message": "Match is not finished yet."}
        for s in seats:
            s["score"] = 0
            s["ready"] = False
            s["stats"] = _empty_stats()
        state["phase"] = "lobby"
        state["phaseDeadline"] = None
        state["roundNumber"] = 0
        state["usedCelebrityIds"] = []
        state["secretCelebrity"] = None
        state["spySeatIndices"] = []
        state["clueOrder"] = []
        state["clueTurnIdx"] = 0
        state["clueCycle"] = 1
        state["totalCycles"] = 1
        state["clues"] = []
        state["votes"] = {}
        state["exposedSpySeatIdx"] = None
        state["hijacked"] = False
        state["rerollsLeft"] = 2
        state["roundTwist"] = None
        state["spyGuessCandidates"] = []
        state["lastRoundResult"] = None
        state["roundHistory"] = []
        state["awards"] = []
        return {"kind": "broadcast"}

    return {"kind": "error", "message": f"Unknown action: {action}"}


def apply_gasoos_timeout(state: dict[str, Any], *, now_ms: int | None = None) -> bool:
    """Advance El Gasoos phase deterministically when `phaseDeadline` expires."""
    deadline = state.get("phaseDeadline")
    if deadline is None:
        return False
    ts = _now(now_ms)
    if ts < int(deadline):
        return False

    phase = state.get("phase")
    if phase == "reveal":
        _enter_clues_phase(state, ts)
        return True
    if phase == "clues":
        if state["settings"].get("clueMode") == "text":
            order = state.get("clueOrder") or []
            turn_idx = int(state.get("clueTurnIdx") or 0)
            if turn_idx < len(order):
                state["clues"].append({
                    "seatIdx": order[turn_idx],
                    "cycle": state["clueCycle"],
                    "text": "",
                    "skipped": True,
                })
                _advance_clue_turn(state, ts)
            else:
                _enter_voting_phase(state, ts)
        else:
            _enter_voting_phase(state, ts)
        return True
    if phase == "voting":
        _resolve_votes(state, ts)
        return True
    if phase == "spy_guess":
        _finish_spy_guess(state, correct=False, guess_label="", timed_out=True)
        return True
    return False


def build_gasoos_public_info(
    state: dict[str, Any] | None,
    online_seat_indices: set[int] | None = None,
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    del now_ms
    if state is None:
        return {"exists": False}
    online = online_seat_indices or set()
    settings = state["settings"]
    return {
        "exists": True,
        "gameId": "gasoos",
        "code": state["code"],
        "phase": state["phase"],
        "playerCount": len(state["seats"]),
        "onlineCount": len(online),
        "minPlayers": MIN_PLAYERS,
        "maxPlayers": MAX_PLAYERS,
        "roundNumber": state["roundNumber"],
        "totalRounds": settings["totalRounds"],
        "clueMode": settings["clueMode"],
        "hintMode": settings["hintMode"],
        "difficulty": settings.get("difficulty", "mixed"),
        "chaosMode": bool(settings.get("chaosMode", False)),
        "packs": list(settings["packs"]),
        "updatedAt": state["updatedAt"],
    }


def build_gasoos_snapshot(
    state: dict[str, Any],
    viewer_seat_idx: int | None,
    online_seat_indices: set[int] | None = None,
    spectators: int = 0,
    *,
    now_ms: int | None = None,
) -> dict[str, Any]:
    """Build a strictly secret-isolated snapshot personalized for one viewer."""
    ts = _now(now_ms)
    online = online_seat_indices or set()
    phase = state["phase"]
    revealed = phase in {"round_over", "match_over"}
    seats = state["seats"]
    spy_indices = list(state.get("spySeatIndices") or [])
    spy_set = set(spy_indices)
    secret = state.get("secretCelebrity")
    settings = state["settings"]
    votes = state.get("votes") or {}
    round_twist = state.get("roundTwist")
    twist_dict = dict(round_twist) if isinstance(round_twist, dict) else None
    is_blind_spy = bool(twist_dict and twist_dict.get("id") == "blind_spy")

    pack_meta = PACK_BY_ID.get(secret["pack"]) if secret else None

    # Build viewer-specific roleView with strict secret isolation
    if phase == "lobby":
        role_view: dict[str, Any] = {"role": "lobby", "pack": None, "secret": None}
    elif viewer_seat_idx is None or viewer_seat_idx < 0 or viewer_seat_idx >= len(seats):
        role_view = {
            "role": "spectator",
            "pack": dict(pack_meta) if pack_meta else None,
            "secret": None,
        }
    elif viewer_seat_idx in spy_set:
        hint_mode = settings.get("hintMode", "pack")
        fellow = [
            {
                "seatIdx": idx,
                "name": seats[idx]["name"],
                "color": seats[idx]["color"],
            }
            for idx in spy_indices
            if idx != viewer_seat_idx and 0 <= idx < len(seats)
        ]
        role_view = {
            "role": "spy",
            "pack": None if is_blind_spy else (dict(pack_meta) if pack_meta else None),
            "secret": None,
            "hintEn": None if is_blind_spy else (secret.get("vibeTagEn") if (secret and hint_mode == "vibe") else None),
            "hintAr": None if is_blind_spy else (secret.get("vibeTagAr") if (secret and hint_mode == "vibe") else None),
            "fellowSpies": fellow,
        }
    else:
        role_view = {
            "role": "insider",
            "pack": dict(pack_meta) if pack_meta else None,
            "secret": _public_secret_view(secret),
        }

    # Build seat titles from top earned award at match_over
    seat_titles: dict[int, tuple[str, str]] = {}
    if phase == "match_over":
        for aw in state.get("awards") or []:
            s_idx = aw.get("seatIdx")
            if isinstance(s_idx, int) and s_idx not in seat_titles:
                seat_titles[s_idx] = (aw.get("titleEn", ""), aw.get("titleAr", ""))

    # Build seat list (NEVER include tokens; NEVER include isSpy/wasSpy before round_over)
    seats_out: list[dict[str, Any]] = []
    for s in seats:
        idx = int(s["seatIdx"])
        entry: dict[str, Any] = {
            "seatIdx": idx,
            "name": s["name"],
            "color": s["color"],
            "score": int(s["score"]),
            "ready": bool(s["ready"]),
            "online": idx in online,
            "isHost": idx == 0,
            "hasVoted": (str(idx) in votes) if phase == "voting" else False,
        }
        if revealed:
            entry["wasSpy"] = idx in spy_set
            entry["stats"] = dict(s["stats"])
        if phase == "match_over":
            title_en, title_ar = seat_titles.get(idx, ("Quiet Observer", "بيراقب في صمت"))
            entry["titleEn"] = title_en
            entry["titleAr"] = title_ar
        seats_out.append(entry)

    # Voting commit-reveal protection
    vote_progress: dict[str, Any] | None = None
    if phase == "voting":
        my_target = votes.get(str(viewer_seat_idx)) if viewer_seat_idx is not None else None
        vote_progress = {
            "submittedCount": len(votes),
            "totalCount": len(seats),
            "myVoteTarget": my_target,
        }

    vote_tally: dict[str, int] | None = None
    if revealed and isinstance(state.get("lastRoundResult"), dict):
        vote_tally = dict(state["lastRoundResult"].get("voteTally") or {})

    order = list(state.get("clueOrder") or [])
    turn_idx = int(state.get("clueTurnIdx") or 0)
    active_clue_seat = order[turn_idx] if (phase == "clues" and turn_idx < len(order)) else None

    candidates_out = (
        [_public_candidate_view(c) for c in (state.get("spyGuessCandidates") or [])]
        if phase == "spy_guess"
        else []
    )

    exposed_out = (
        state.get("exposedSpySeatIdx")
        if phase in {"spy_guess", "round_over", "match_over"}
        else None
    )

    return {
        "gameId": "gasoos",
        "code": state["code"],
        "phase": phase,
        "serverNowMs": ts,
        "phaseDeadline": state.get("phaseDeadline"),
        "roundNumber": state["roundNumber"],
        "settings": {
            "packs": list(settings["packs"]),
            "spyCount": int(settings["spyCount"]),
            "hintMode": settings["hintMode"],
            "clueMode": settings["clueMode"],
            "totalRounds": int(settings["totalRounds"]),
            "difficulty": settings.get("difficulty", "mixed"),
            "chaosMode": bool(settings.get("chaosMode", False)),
        },
        "packs": _pack_meta_list(),
        "allowedReactions": [
            {"emoji": emoji, "labelEn": labels[0], "labelAr": labels[1]}
            for emoji, labels in ALLOWED_REACTIONS.items()
        ],
        "minPlayers": MIN_PLAYERS,
        "maxPlayers": MAX_PLAYERS,
        "you": {
            "seatIdx": viewer_seat_idx,
            "isHost": viewer_seat_idx == 0,
            "isSpectator": viewer_seat_idx is None,
        },
        "seats": seats_out,
        "spectatorCount": spectators,
        "roleView": role_view,
        "clueOrder": order if phase != "lobby" else [],
        "clueTurnIdx": turn_idx if phase == "clues" else 0,
        "clueCycle": state["clueCycle"],
        "totalCycles": int(state.get("totalCycles") or 1),
        "activeClueSeatIdx": active_clue_seat,
        "clues": list(state.get("clues") or []),
        "voteProgress": vote_progress,
        "voteTally": vote_tally,
        "exposedSpySeatIdx": exposed_out,
        "hijacked": bool(state.get("hijacked")) if phase in {"spy_guess", "round_over", "match_over"} else False,
        "rerollsLeft": int(state.get("rerollsLeft") or 0),
        "roundTwist": twist_dict,
        "spyGuessCandidates": candidates_out,
        "lastRoundResult": state.get("lastRoundResult") if revealed else None,
        "roundHistory": list(state.get("roundHistory") or []),
        "awards": list(state.get("awards") or []) if phase == "match_over" else [],
    }
