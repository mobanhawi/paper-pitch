#!/usr/bin/env python3
"""Fetch real free-license Wikimedia Commons portraits for El Gasoos (الجاسوس).

Queries ar.wikipedia.org first, then en.wikipedia.org for misses, using batched
MediaWiki API calls with strict license, dimension, aspect ratio, disambiguation,
description, and duplicate-hash filters. Skips fictional entries in `iconic_roles`.

Outputs:
  - 200×200 top-weighted WebP portraits in `public/assets/gasoos/stars/<id>.webp`
  - Updates `"photo": "/assets/gasoos/stars/<id>.webp"` on matched celebrities in
    `scripts/data/gasoos_celebrities.json`
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE_PATH = ROOT / "scripts" / "data" / "gasoos_celebrities.json"
STARS_DIR = ROOT / "public" / "assets" / "gasoos" / "stars"

USER_AGENT = "ElGasoosCatalogBuilder/1.0 (https://gasoos.mobanhawi.com)"
BATCH_SIZE = 40
API_DELAY_SEC = 0.18
DOWNLOAD_DELAY_SEC = 0.08
REQUEST_TIMEOUT_SEC = 20
TARGET_SIZE = 200
WEBP_QUALITY = 74
WEBP_METHOD = 6

ALLOWED_HOSTS = {"upload.wikimedia.org", "thumb.wikimedia.org"}
ALLOWED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

BANNED_FILENAME_SUBSTRINGS = (
    "commons-logo",
    "commons_logo",
    "flag_of_",
    "flag-of-",
    "question_book",
    "no_image",
    "no-image",
    "noimage",
    "nophoto",
    "no_photo",
    "no_free_image",
    "replace_this_image",
    "portrait_missing",
    "edit-",
    "edit_",
    "blank",
    "silhouette",
    "placeholder",
    "signature",
    "autograph",
    "coat_of_arms",
    "emblem",
    "wordmark",
    "gravestone",
    "headstone",
    "grave_of",
    "tomb_of",
    "burial",
    "plaque",
    "ambox",
    "padlock",
    "disambig",
    "symbol",
    "seal_of",
    "book_cover",
    "album_cover",
    "dvd_cover",
    "cd_cover",
    "diagram",
    "wikimedia",
    "pictogram",
    "escudo",
    "blason",
    "wappen",
    "caricature",
    "cartoon",
    "wiki.png",
    "folder_hexagonal",
    "nuvola",
    "crystal_clear",
    "gnome-",
    "tango-",
    "احتفال",
    "celebrat",
)

BANNED_FILENAME_TOKEN_RE = re.compile(
    r"(?:^|[_\-\s./])(?:logo|logos|flag|flags|map|maps|icon|icons|stamp|stamps|banner|medal|trophy|poster|crest|chart|graph|tomb|grave|statue|monument)(?:$|[_\-\s./0-9])",
    re.IGNORECASE,
)

BAD_DESC_KEYWORDS = (
    "disambiguation",
    "توضيح",
    "wikimedia",
    "ويكيميديا",
    "list of ",
    "قائمة ",
    "panamanian",
    "wrestler",
    "مصارع",
    "وزير",
    "وزيرة",
    "خليفة",
    "سلطان",
    "ملك ",
    "فاطمي",
    "عباسي",
    "مملوكي",
    "عثماني",
    "رئيس ",
    "إمبراطور",
    "television series",
    "tv series",
    "sitcom",
    "miniseries",
    "soap opera",
    "video game",
    "software",
    "mobile app",
    "village in",
    "town in",
    "city in",
    "municipality",
    "district in",
    "governorate",
    "province in",
    "county in",
    "commune in",
    "river in",
    "mountain in",
    "lake in",
    "island in",
    "street in",
    "square in",
    "neighborhood in",
    "suburb of",
    "genus of",
    "species of",
    "asteroid",
    "football club",
    "sports club",
    "political party",
    "mosque in",
    "church in",
    "railway station",
    "metro station",
    "airport in",
    "hotel in",
    "museum in",
    "bridge in",
    "battle of",
    "war of",
    "treaty of",
    "fictional character",
    "comic character",
    "single by",
    "album by",
    "song by",
    "novel by",
    "book by",
    "film by",
    "movie by",
    "extended play",
    "soundtrack album",
    "قرية في",
    "مدينة في",
    "محافظة ",
    "مركز ",
    "حي في",
    "نهر ",
    "جبل ",
    "شارع ",
    "ميدان ",
    "نادي ",
    "حزب ",
    "مسجد ",
    "كنيسة ",
    "محطة ",
    "مطار ",
    "فندق ",
    "متحف ",
    "معركة ",
    "شخصية خيالية",
    "كويكب",
    "نوع من",
    "جنس من",
    "فيلم مصري",
    "مسلسل مصري",
    "مسلسل تلفزيوني",
    "أغنية ل",
    "اغنية ل",
    "ألبوم ل",
    "البوم ل",
    "رواية ل",
    "كتاب ل",
    "مسرحية ل",
    "مسرحية مصرية",
    "برنامج تلفزيوني",
    "برنامج مصري",
    "صحيفة مصرية",
    "جريدة مصرية",
    "شركة مصرية",
    "مهرجان سينمائي",
)

BAD_STANDALONE_WORK_DESC_RE = re.compile(
    r"^(?:\d{4}\s+)?(?:[a-z]+\s+){0,2}(?:film|movie|album|song|single|novel|book|poem|play|magazine|newspaper|website|company|corporation|airline|building|festival|award|prize|episode|season|town|village|city|district|province|river|mountain|street|square|فيلم|مسلسل|أغنية|اغنية|ألبوم|البوم|رواية|كتاب|مسرحية|برنامج|شركة|جريدة|صحيفة|مهرجان|جائزة|قرية|مدينة)$",
    re.IGNORECASE,
)

UNRELATED_NATIONALITIES = (
    "brazilian",
    "portuguese",
    "spanish",
    "argentine",
    "mexican",
    "colombian",
    "chilean",
    "peruvian",
    "uruguayan",
    "venezuelan",
    "japanese",
    "korean",
    "chinese",
    "indian",
    "pakistani",
    "bangladeshi",
    "indonesian",
    "malaysian",
    "thai",
    "vietnamese",
    "filipino",
    "russian",
    "ukrainian",
    "polish",
    "czech",
    "hungarian",
    "romanian",
    "bulgarian",
    "serbian",
    "croatian",
    "swedish",
    "norwegian",
    "danish",
    "finnish",
    "dutch",
    "belgian",
    "german",
    "austrian",
    "swiss",
    "italian",
    "greek",
    "iranian",
    "australian",
    "new zealand",
    "nigerian",
    "ghanaian",
    "senegalese",
    "cameroonian",
    "south african",
    "kenyan",
    "ethiopian",
    "northern irish",
    "irish",
    "scottish",
    "welsh",
    "برازيلي",
    "برتغالي",
    "إسباني",
    "أرجنتيني",
    "مكسيكي",
    "كولومبي",
    "ياباني",
    "كوري",
    "صيني",
    "هندي",
    "باكستاني",
    "إندونيسي",
    "روسي",
    "أوكراني",
    "بولندي",
    "تشيكي",
    "سويدي",
    "نرويجي",
    "دنماركي",
    "فنلندي",
    "هولندي",
    "بلجيكي",
    "ألماني",
    "نمساوي",
    "سويسري",
    "إيطالي",
    "يوناني",
    "إيراني",
    "أسترالي",
    "نيجيري",
    "غاني",
    "سنغالي",
    "كاميروني",
    "فنزويلي",
    "بيروفي",
)

PACK_SUFFIXES_AR: dict[str, tuple[str, ...]] = {
    "cinema_classic": ("(ممثل)", "(ممثلة)", "(مخرج)", "(فنان)"),
    "cinema_new": ("(ممثل)", "(ممثلة)", "(مخرج)"),
    "tv": ("(ممثل)", "(ممثلة)", "(مخرج)", "(إعلامي)", "(إعلامية)"),
    "singers": ("(مغني)", "(مغنية)", "(مطرب)", "(مطربة)", "(مغني شعبي)"),
    "rappers": ("(مغني)", "(رابر)", "(مغني راب)", "(ممثل)"),
    "musicians": ("(موسيقار)", "(ملحن)", "(فرقة موسيقية)", "(فرقة)", "(مغني)", "(عازف)"),
    "youtubers": ("(يوتيوبر)", "(صانع محتوى)", "(مقدم برامج)", "(مؤلف)"),
    "social_icons": (
        "(لاعب كرة قدم)",
        "(إعلامي)",
        "(إعلامية)",
        "(مقدم برامج)",
        "(مذيع)",
        "(مذيعة)",
        "(ممثل)",
        "(ممثلة)",
        "(يوتيوبر)",
    ),
}

PACK_SUFFIXES_EN: dict[str, tuple[str, ...]] = {
    "cinema_classic": ("(actor)", "(actress)", "(Egyptian actor)", "(Egyptian actress)", "(film director)"),
    "cinema_new": ("(actor)", "(actress)", "(Egyptian actor)", "(Egyptian actress)", "(director)"),
    "tv": ("(actor)", "(actress)", "(Egyptian actor)", "(Egyptian actress)", "(television presenter)"),
    "singers": ("(singer)", "(Egyptian singer)", "(musician)"),
    "rappers": ("(rapper)", "(Egyptian rapper)", "(singer)", "(musician)"),
    "musicians": ("(band)", "(Egyptian band)", "(musician)", "(composer)", "(musical group)"),
    "youtubers": ("(YouTuber)", "(content creator)", "(Egyptian YouTuber)"),
    "social_icons": (
        "(footballer)",
        "(Egyptian footballer)",
        "(actor)",
        "(actress)",
        "(television presenter)",
        "(comedian)",
        "(host)",
    ),
}

VALID_ROLE_HINTS_AR = (
    "ممثل",
    "ممثلة",
    "مغني",
    "مغنية",
    "مغن",
    "مطرب",
    "مطربة",
    "رابر",
    "راب",
    "موسيق",
    "ملحن",
    "مؤلف",
    "موزع",
    "عازف",
    "فرقة",
    "مخرج",
    "يوتيوبر",
    "صانع محتوى",
    "مقدم",
    "مقدمة",
    "إعلامي",
    "إعلامية",
    "مذيع",
    "مذيعة",
    "صحفي",
    "صحفية",
    "كاتب",
    "كاتبة",
    "أديب",
    "شاعر",
    "رسام",
    "كاريكاتير",
    "كوميد",
    "فنان",
    "فنانة",
    "شخصية",
    "دمية",
    "راقص",
    "راقصة",
    "لاعب",
    "سباح",
    "سباحة",
    "مدرب",
    "شيف",
    "طاه",
    "مهرجانات",
    "مدون",
    "ناشط",
    "مؤثر",
    "انفلونسر",
    "بودكاست",
    "مصور",
    "عارضة",
    "منتج",
    "رياضي",
    "معلق",
    "عالم",
    "كيميائي",
    "فيزيائي",
    "جراح",
    "طبيب",
    "بروفيسور",
    "مفكر",
    "فيلسوف",
    "كمال أجسام",
)

VALID_ROLE_HINTS_EN = (
    "actor",
    "actress",
    "singer",
    "vocalist",
    "rapper",
    "musician",
    "composer",
    "songwriter",
    "producer",
    "band",
    "group",
    "duo",
    "trio",
    "director",
    "filmmaker",
    "writer",
    "screenwriter",
    "author",
    "poet",
    "scientist",
    "chemist",
    "physicist",
    "surgeon",
    "physician",
    "doctor",
    "professor",
    "egyptologist",
    "bodybuilder",
    "swimmer",
    "youtuber",
    "creator",
    "influencer",
    "presenter",
    "host",
    "journalist",
    "broadcaster",
    "anchor",
    "comedian",
    "comic",
    "satirist",
    "artist",
    "performer",
    "entertainer",
    "puppet",
    "dancer",
    "model",
    "footballer",
    "soccer",
    "athlete",
    "coach",
    "chef",
    "cook",
    "blogger",
    "podcaster",
    "commentator",
)

FRANCO_RE = re.compile(r"[2356789]")
ARABIC_RE = re.compile(r"[\u0600-\u06FF]")
PAREN_RE = re.compile(r"\s*\([^)]*\)\s*")


def normalize_ar(text: str) -> str:
    cleaned = re.sub(r"[\u064B-\u065F\u0670\u0640]", "", text)
    cleaned = re.sub(r"[إأآٱ]", "ا", cleaned)
    cleaned = cleaned.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    cleaned = re.sub(r"[^\u0600-\u06FF0-9\s]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def normalize_en(text: str) -> str:
    lowered = text.lower()
    lowered = re.sub(r"[^a-z0-9\s]", " ", lowered)
    return re.sub(r"\s+", " ", lowered).strip()


def http_get_json(url: str, retries: int = 3) -> dict[str, Any]:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    for attempt in range(retries):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT_SEC) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                retry_after = exc.headers.get("Retry-After")
                wait = float(retry_after) if retry_after and retry_after.isdigit() else (1.5 * (attempt + 1))
                time.sleep(min(wait, 10.0))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt < retries - 1:
                time.sleep(1.2 * (attempt + 1))
                continue
            raise
    return {}


def http_get_bytes(url: str, retries: int = 3) -> bytes:
    headers = {"User-Agent": USER_AGENT}
    for attempt in range(retries):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT_SEC) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                retry_after = exc.headers.get("Retry-After")
                wait = float(retry_after) if retry_after and retry_after.isdigit() else (1.5 * (attempt + 1))
                time.sleep(min(wait, 10.0))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt < retries - 1:
                time.sleep(1.0 * (attempt + 1))
                continue
            raise
    return b""


def query_wiki_batch(lang: str, titles: list[str]) -> tuple[dict[str, dict[str, Any]], dict[str, str], dict[str, str]]:
    """Return (pages_by_title, normalized_map, redirect_map)."""
    unique_titles = list(dict.fromkeys(t.strip() for t in titles if t.strip()))
    if not unique_titles:
        return {}, {}, {}

    params = {
        "action": "query",
        "format": "json",
        "redirects": "1",
        "prop": "pageimages|pageprops|pageterms",
        "piprop": "thumbnail",
        "pithumbsize": "320",
        "pilicense": "free",
        "ppprop": "disambiguation",
        "wbptterms": "description",
        "titles": "|".join(unique_titles),
    }
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
    data = http_get_json(url)
    query = data.get("query", {})
    norm_map = {item["from"]: item["to"] for item in query.get("normalized", [])}
    redir_map = {item["from"]: item["to"] for item in query.get("redirects", [])}
    pages_by_title: dict[str, dict[str, Any]] = {}
    for page in query.get("pages", {}).values():
        if "title" in page and "missing" not in page:
            pages_by_title[page["title"]] = page
    return pages_by_title, norm_map, redir_map


def resolve_title(raw: str, norm_map: dict[str, str], redir_map: dict[str, str]) -> str:
    cur = raw
    for _ in range(5):
        nxt = norm_map.get(cur) or redir_map.get(cur)
        if not nxt or nxt == cur:
            break
        cur = nxt
    return cur


def canonical_commons_filename(thumb_url: str) -> str:
    parsed = urllib.parse.urlparse(thumb_url)
    fname = urllib.parse.unquote(Path(parsed.path).name)
    fname = re.sub(r"^\d+px-", "", fname)
    return fname.lower()


def is_valid_image_url(thumb: dict[str, Any]) -> tuple[bool, str]:
    source = thumb.get("source", "")
    width = int(thumb.get("width", 0) or 0)
    height = int(thumb.get("height", 0) or 0)
    if not source:
        return False, "missing source"
    parsed = urllib.parse.urlparse(source)
    if parsed.hostname not in ALLOWED_HOSTS:
        return False, f"disallowed host {parsed.hostname}"
    if not parsed.path.startswith("/wikipedia/commons/"):
        return False, f"non-commons path {parsed.path[:40]}"
    ext = Path(parsed.path).suffix.lower()
    if ext not in ALLOWED_EXTS:
        return False, f"disallowed ext {ext}"
    if width < 100 or height < 100:
        return False, f"too small {width}x{height}"
    ratio = max(width / height, height / width)
    if ratio > 2.2:
        return False, f"extreme ratio {ratio:.2f}"

    decoded_path = urllib.parse.unquote(parsed.path).lower()
    fname = canonical_commons_filename(source)
    for bad in BANNED_FILENAME_SUBSTRINGS:
        if bad in decoded_path:
            return False, f"banned substring {bad}"
    token_match = BANNED_FILENAME_TOKEN_RE.search(fname)
    if token_match:
        tok_low = token_match.group(0).lower()
        if not ("portrait" in fname and any(w in tok_low for w in ("medal", "trophy"))):
            return False, f"banned token in {fname}"
    return True, "ok"


def _filename_matches_celeb(celeb: dict[str, Any], fname: str) -> bool:
    """Return True if a Commons filename clearly references this celebrity's name."""
    norm_fn = re.sub(r"[^a-z0-9]", "", fname.lower())
    name_tokens = [t for t in normalize_en(celeb["name"]).split() if len(t) >= 4]
    if not name_tokens:
        return False
    # Check full surname prefix (>=5 chars) or at least 2 name tokens present
    hits = 0
    for tok in name_tokens:
        if tok in norm_fn or (len(tok) >= 5 and tok[:5] in norm_fn):
            hits += 1
    if len(name_tokens) >= 2:
        return hits >= 2 or (len(name_tokens[-1]) >= 6 and name_tokens[-1][:5] in norm_fn)
    return name_tokens[0] in norm_fn


def is_valid_page(
    celeb: dict[str, Any],
    lang: str,
    page: dict[str, Any],
    exact_query: bool,
    all_other_names_en: set[str] | None = None,
) -> tuple[bool, str]:
    if page.get("ns", 0) != 0:
        return False, "non-article namespace"
    pageprops = page.get("pageprops") or {}
    if "disambiguation" in pageprops:
        return False, "disambiguation pageprop"

    title = page.get("title", "")
    base_title = PAREN_RE.sub(" ", title).strip()
    desc_list = (page.get("terms") or {}).get("description") or []
    desc = " ".join(str(x) for x in desc_list).strip()
    desc_low = desc.lower()

    if desc_low:
        if BAD_STANDALONE_WORK_DESC_RE.match(desc_low):
            return False, f"standalone work desc '{desc}'"
        for bad in BAD_DESC_KEYWORDS:
            if bad in desc_low:
                return False, f"bad desc '{desc}'"
        # Reject clearly unrelated non-MENA nationalities unless Egypt/Arab also mentioned
        if not any(k in desc_low for k in ("egypt", "arab", "مصر", "عرب")):
            for nat in UNRELATED_NATIONALITIES:
                if nat in desc_low:
                    return False, f"unrelated nationality '{desc}'"
        # Reject footballers accidentally matched for non-social_icons packs
        if celeb["pack"] != "social_icons" and any(k in desc_low for k in ("footballer", "soccer player", "لاعب كرة")):
            if not any(k in desc_low for k in ("actor", "actress", "singer", "ممثل", "مغني")):
                return False, f"footballer mismatch '{desc}'"
        # Reject politicians / generals / clerics matched for entertainers unless also entertainer
        if any(k in desc_low for k in ("politician", "military", "football", "سياسي", "عسكري")):
            if not any(k in desc_low for k in ("actor", "actress", "singer", "rapper", "musician", "comedian", "ممثل", "مغني", "رابر", "فنان", "موسيق")):
                if celeb["pack"] != "social_icons":
                    return False, f"role mismatch '{desc}'"
        # Prevent rappers from matching actor-only entries (e.g. MC Amin vs Ahmed Amin)
        if celeb["pack"] == "rappers" and any(k in desc_low for k in ("actor", "actress", "ممثل", "ممثلة")):
            if not any(k in desc_low for k in ("rapper", "hip hop", "hip-hop", "singer", "musician", "رابر", "راب", "مغني", "موسيق")):
                return False, f"rapper/actor mismatch '{desc}'"

    thumb = page.get("thumbnail")
    if not thumb:
        return False, "no thumbnail"
    ok_url, reason = is_valid_image_url(thumb)
    if not ok_url:
        return False, reason
    fname = canonical_commons_filename(thumb["source"])

    # Check title similarity so bad redirects don't sneak through
    if lang in ("ar", "arz"):
        target_norm = normalize_ar(celeb["nameAr"])
        page_norm = normalize_ar(base_title)
        target_compact = target_norm.replace(" ", "")
        page_compact = page_norm.replace(" ", "")
        target_tokens = [t for t in target_norm.split() if len(t) >= 2]
        page_tokens = set(page_norm.split())
        if target_tokens:
            overlap = sum(1 for t in target_tokens if t in page_tokens)
            # Single-word names must match tightly AND have a valid entertainment/Egypt description
            if len(target_tokens) == 1:
                if page_norm != target_norm and target_norm not in page_norm:
                    return False, f"{lang} single-word mismatch '{base_title}'"
                if not desc_low or not any(h in desc_low for h in VALID_ROLE_HINTS_AR):
                    return False, f"{lang} unverified single-word desc '{desc}'"
            elif overlap == 0 and target_compact != page_compact and target_compact not in page_compact:
                return False, f"{lang} title mismatch '{base_title}'"
            elif overlap == 1 and target_compact != page_compact and len(target_tokens) >= 2 and not exact_query:
                if not desc_low or not any(h in desc_low for h in VALID_ROLE_HINTS_AR):
                    return False, f"{lang} weak fallback match '{base_title}' / '{desc}'"
            if desc_low:
                if not any(h in desc_low for h in VALID_ROLE_HINTS_AR):
                    return False, f"{lang} non-entertainment desc '{desc}'"
            else:
                # Empty description: require Commons filename to clearly reference this celebrity
                if not _filename_matches_celeb(celeb, fname):
                    return False, f"{lang} empty desc & filename mismatch '{fname}'"
        if lang == "arz" and len(target_tokens) < 2:
            return False, "arz skips single-word titles"
        if lang == "arz" and not _filename_matches_celeb(celeb, fname):
            return False, f"arz filename mismatch '{fname}'"
    else:
        page_norm = normalize_en(base_title)
        if all_other_names_en and page_norm in all_other_names_en:
            return False, f"en matches another celebrity '{base_title}'"
        candidates_en = [normalize_en(celeb["name"])]
        for alias in celeb.get("aliases", []):
            if not ARABIC_RE.search(alias) and not FRANCO_RE.search(alias):
                na = normalize_en(alias)
                if all_other_names_en and na in all_other_names_en:
                    continue
                if len(na.split()) >= 2:
                    candidates_en.append(na)
        page_tokens = set(page_norm.split())
        matched_any = False
        best_single = False
        for cand in candidates_en:
            ctoks = [t for t in cand.split() if len(t) >= 2]
            if not ctoks:
                continue
            if len(ctoks) == 1:
                if page_norm == cand:
                    matched_any = True
                    best_single = True
                    break
            else:
                if sum(1 for t in ctoks if t in page_tokens) >= min(2, len(ctoks)):
                    matched_any = True
                    break
                if ctoks[-1] in page_tokens and len(ctoks[-1]) >= 5 and exact_query:
                    matched_any = True
                    break
        if not matched_any:
            return False, f"en title mismatch '{base_title}'"
        if desc_low:
            if not any(h in desc_low for h in VALID_ROLE_HINTS_EN):
                return False, f"en non-entertainment desc '{desc}'"
        else:
            if best_single or not _filename_matches_celeb(celeb, fname):
                return False, f"en empty desc unverified '{base_title}' / '{fname}'"

    return True, "ok"


def build_ar_variants(celeb: dict[str, Any]) -> list[str]:
    base = celeb["nameAr"].strip()
    variants: list[str] = []
    # Spelling variants for Arabic Wikipedia
    if "عبد " in base:
        variants.append(base.replace("عبد ", "عبد"))
    elif "عبد" in base and "عبد " not in base:
        variants.append(re.sub(r"عبد([^\s])", r"عبد \1", base))
    if base.endswith("ي"):
        variants.append(base[:-1] + "ى")
    elif base.endswith("ى"):
        variants.append(base[:-1] + "ي")
    if "إسماعيل ياسين" in base:
        variants.append("إسماعيل يس")
    # Clean Arabic aliases (skip nicknames/phrases)
    for alias in celeb.get("aliases", []):
        if ARABIC_RE.search(alias):
            a = alias.strip()
            if a != base and len(a.split()) >= 2:
                variants.append(a)
    # Disambiguation suffixes
    for suf in PACK_SUFFIXES_AR.get(celeb["pack"], ()):
        variants.append(f"{base} {suf}")
    return list(dict.fromkeys(v for v in variants if v != base))


def build_en_primary(celeb: dict[str, Any]) -> list[str]:
    name = celeb["name"].strip()
    titles = [name]
    if "-" in name:
        titles.append(name.replace("-", " "))
    return list(dict.fromkeys(titles))


def build_en_variants(celeb: dict[str, Any]) -> list[str]:
    name = celeb["name"].strip()
    variants: list[str] = []
    # Clean multi-word English aliases without Franco-Arab digits
    for alias in celeb.get("aliases", []):
        if ARABIC_RE.search(alias) or FRANCO_RE.search(alias):
            continue
        a = alias.strip()
        if a.lower() != name.lower() and len(a.split()) >= 2:
            variants.append(a)
    # Also try clean El- / El / Al- / Al variants
    if "El-" in name:
        variants.append(name.replace("El-", "El "))
        variants.append(name.replace("El-", "Al-"))
        variants.append(name.replace("El-", "Al "))
    if "Mohamed" in name:
        variants.append(name.replace("Mohamed", "Muhammad"))
    if "Abdel " in name:
        variants.append(name.replace("Abdel ", "Abdel"))
    for suf in PACK_SUFFIXES_EN.get(celeb["pack"], ()):
        variants.append(f"{name} {suf}")
    return list(dict.fromkeys(v for v in variants if v.lower() != name.lower()))


def average_hash(im: Image.Image) -> str:
    gray = im.convert("L").resize((8, 8), Image.Resampling.LANCZOS)
    flat = getattr(gray, "get_flattened_data", gray.getdata)()
    pixels = list(flat)
    avg = sum(pixels) / len(pixels)
    bits = "".join("1" if p >= avg else "0" for p in pixels)
    return f"{int(bits, 2):016x}"


def crop_top_weighted_square(raw_bytes: bytes, size: int = TARGET_SIZE) -> Image.Image:
    im = Image.open(io.BytesIO(raw_bytes))
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (243, 237, 224, 255))
        im = Image.alpha_composite(bg, rgba).convert("RGB")
    else:
        im = im.convert("RGB")
    # centering=(0.5, 0.15) biases vertical crop toward top ~15% so heads/faces aren't chopped
    return ImageOps.fit(
        im,
        (size, size),
        method=Image.Resampling.LANCZOS,
        centering=(0.5, 0.15),
    )


def run_batch_lookup(
    lang: str,
    candidates: list[tuple[str, str]],
    celeb_by_id: dict[str, dict[str, Any]],
    matched: dict[str, dict[str, Any]],
    used_pageids: set[tuple[str, int]],
    used_filenames: set[str],
    exact_query: bool,
    all_names_en: dict[str, str],
) -> None:
    """Query Wikipedia in batches of 40 for (celeb_id, title) pairs not yet matched."""
    pending = [(cid, t) for cid, t in candidates if cid not in matched]
    # Preserve order while deduplicating titles per batch
    title_to_cids: dict[str, list[str]] = {}
    for cid, title in pending:
        title_to_cids.setdefault(title, []).append(cid)
    unique_titles = list(title_to_cids.keys())

    for i in range(0, len(unique_titles), BATCH_SIZE):
        batch = unique_titles[i : i + BATCH_SIZE]
        # Skip whole batch if all linked celebs already matched
        if all(cid in matched for t in batch for cid in title_to_cids[t]):
            continue
        try:
            pages_by_title, norm_map, redir_map = query_wiki_batch(lang, batch)
        except Exception as exc:
            print(f"  [warn] {lang} batch {i // BATCH_SIZE + 1} failed: {exc}")
            time.sleep(1.5)
            continue

        for raw_title in batch:
            resolved = resolve_title(raw_title, norm_map, redir_map)
            page = pages_by_title.get(resolved) or pages_by_title.get(raw_title)
            if not page:
                continue
            pageid = int(page["pageid"])
            for cid in title_to_cids[raw_title]:
                if cid in matched:
                    continue
                celeb = celeb_by_id[cid]
                if (lang, pageid) in used_pageids:
                    continue
                other_names = {nm for ocid, nm in all_names_en.items() if ocid != cid}
                ok, reason = is_valid_page(
                    celeb,
                    lang,
                    page,
                    exact_query=exact_query,
                    all_other_names_en=other_names,
                )
                if not ok:
                    continue
                thumb_url = page["thumbnail"]["source"]
                cname = canonical_commons_filename(thumb_url)
                if cname in used_filenames:
                    continue
                used_pageids.add((lang, pageid))
                used_filenames.add(cname)
                matched[cid] = {
                    "lang": lang,
                    "pageid": pageid,
                    "title": page.get("title", ""),
                    "desc": " ".join((page.get("terms") or {}).get("description") or []),
                    "thumb_url": thumb_url,
                    "commons_name": cname,
                    "query": raw_title,
                }
        time.sleep(API_DELAY_SEC)


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch Wikimedia Commons portraits for El Gasoos.")
    parser.add_argument("--dry-run", action="store_true", help="Query APIs without writing files or JSON.")
    args = parser.parse_args()

    data = json.loads(SOURCE_PATH.read_text(encoding="utf-8"))
    celebs: list[dict[str, Any]] = data["celebrities"]
    celeb_by_id = {c["id"]: c for c in celebs}
    all_names_en = {c["id"]: normalize_en(c["name"]) for c in celebs}

    targets = [c for c in celebs if c["pack"] != "iconic_roles"]
    print(f"Loaded {len(celebs)} celebrities ({len(targets)} eligible after skipping iconic_roles)")

    matched: dict[str, dict[str, Any]] = {}
    used_pageids: set[tuple[str, int]] = set()
    used_filenames: set[str] = set()

    # Pass 1A: Arabic Wikipedia direct nameAr
    print("Pass 1A: ar.wikipedia.org direct nameAr...")
    run_batch_lookup(
        "ar",
        [(c["id"], c["nameAr"]) for c in targets],
        celeb_by_id,
        matched,
        used_pageids,
        used_filenames,
        exact_query=True,
        all_names_en=all_names_en,
    )
    print(f"  matched after 1A: {len(matched)}/{len(targets)}")

    # Pass 1B: Arabic Wikipedia spelling variants & disambiguation suffixes
    print("Pass 1B: ar.wikipedia.org variants & disambiguations...")
    ar_var_pairs = [
        (c["id"], v) for c in targets if c["id"] not in matched for v in build_ar_variants(c)
    ]
    run_batch_lookup(
        "ar",
        ar_var_pairs,
        celeb_by_id,
        matched,
        used_pageids,
        used_filenames,
        exact_query=False,
        all_names_en=all_names_en,
    )
    print(f"  matched after 1B: {len(matched)}/{len(targets)} (AR total)")

    ar_count_before_en = len(matched)

    # Pass 2A: English Wikipedia direct name
    print("Pass 2A: en.wikipedia.org direct name...")
    en_prim_pairs = [
        (c["id"], t) for c in targets if c["id"] not in matched for t in build_en_primary(c)
    ]
    run_batch_lookup(
        "en",
        en_prim_pairs,
        celeb_by_id,
        matched,
        used_pageids,
        used_filenames,
        exact_query=True,
        all_names_en=all_names_en,
    )
    print(f"  matched after 2A: {len(matched)}/{len(targets)}")

    # Pass 2B: English Wikipedia clean aliases & disambiguation suffixes
    print("Pass 2B: en.wikipedia.org variants & disambiguations...")
    en_var_pairs = [
        (c["id"], v) for c in targets if c["id"] not in matched for v in build_en_variants(c)
    ]
    run_batch_lookup(
        "en",
        en_var_pairs,
        celeb_by_id,
        matched,
        used_pageids,
        used_filenames,
        exact_query=False,
        all_names_en=all_names_en,
    )
    print(f"  matched after 2B: {len(matched)}/{len(targets)} (AR={ar_count_before_en}, EN={len(matched)-ar_count_before_en})")

    count_before_arz = len(matched)

    # Pass 3: Egyptian Arabic Wikipedia (arz) selective Commons-only fallback for multi-word names
    print("Pass 3: arz.wikipedia.org Commons-only fallback...")
    arz_skip_ids = {"mohamed_abd_el_rahman", "mohamed_mahmoud"}
    arz_pairs = [
        (c["id"], c["nameAr"])
        for c in targets
        if c["id"] not in matched
        and c["id"] not in arz_skip_ids
        and len(normalize_ar(c["nameAr"]).split()) >= 2
    ]
    run_batch_lookup(
        "arz",
        arz_pairs,
        celeb_by_id,
        matched,
        used_pageids,
        used_filenames,
        exact_query=True,
        all_names_en=all_names_en,
    )
    print(f"  matched after 3:  {len(matched)}/{len(targets)} (ARZ={len(matched)-count_before_arz})")

    if args.dry_run:
        print("Dry-run complete.")
        return

    STARS_DIR.mkdir(parents=True, exist_ok=True)
    # Remove any old webp files that aren't in matched
    for existing in STARS_DIR.glob("*.webp"):
        if existing.stem not in matched:
            existing.unlink()

    seen_sha256: dict[str, str] = {}
    seen_ahash: dict[str, str] = {}
    saved_ids: set[str] = set()
    saved_ar = 0
    saved_en = 0
    saved_arz = 0
    skipped_dups: list[tuple[str, str, str]] = []
    download_errors: list[tuple[str, str]] = []

    print(f"Downloading & cropping {len(matched)} portraits to {TARGET_SIZE}×{TARGET_SIZE} WebP...")
    for idx, (cid, meta) in enumerate(matched.items(), start=1):
        try:
            raw = http_get_bytes(meta["thumb_url"])
            sha = hashlib.sha256(raw).hexdigest()
            if sha in seen_sha256:
                skipped_dups.append((cid, seen_sha256[sha], "sha256"))
                continue
            cropped = crop_top_weighted_square(raw, TARGET_SIZE)
            ah = average_hash(cropped)
            if ah in seen_ahash:
                skipped_dups.append((cid, seen_ahash[ah], "ahash"))
                continue

            out_path = STARS_DIR / f"{cid}.webp"
            cropped.save(out_path, format="WEBP", quality=WEBP_QUALITY, method=WEBP_METHOD)
            seen_sha256[sha] = cid
            seen_ahash[ah] = cid
            saved_ids.add(cid)
            if meta["lang"] == "ar":
                saved_ar += 1
            elif meta["lang"] == "arz":
                saved_arz += 1
            else:
                saved_en += 1
            if idx % 50 == 0 or idx == len(matched):
                print(f"  progress: {idx}/{len(matched)} processed, {len(saved_ids)} saved")
        except Exception as exc:
            download_errors.append((cid, str(exc)))
        time.sleep(DOWNLOAD_DELAY_SEC)

    # Update source JSON cleanly
    for celeb in celebs:
        cid = celeb["id"]
        if cid in saved_ids:
            celeb["photo"] = f"/assets/gasoos/stars/{cid}.webp"
        else:
            celeb.pop("photo", None)

    SOURCE_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Stats
    files = list(STARS_DIR.glob("*.webp"))
    total_bytes = sum(f.stat().st_size for f in files)
    avg_kb = (total_bytes / len(files) / 1024) if files else 0.0
    print("\n=== SUMMARY ===")
    print(f"Attempted (non-iconic_roles): {len(targets)}")
    print(f"Matched AR wiki:  {saved_ar}")
    print(f"Matched EN wiki:  {saved_en}")
    print(f"Matched ARZ wiki: {saved_arz}")
    print(f"Total saved:      {len(saved_ids)} ({len(saved_ids)/len(targets)*100:.1f}%)")
    print(f"Skipped dups:    {len(skipped_dups)} {skipped_dups[:10]}")
    print(f"Download errors: {len(download_errors)} {download_errors[:10]}")
    print(f"Folder size:     {total_bytes / (1024 * 1024):.2f} MB ({len(files)} files, avg {avg_kb:.1f} KB)")

    print("\nBreakdown by pack:")
    pack_totals = Counter(c["pack"] for c in celebs)
    pack_saved = Counter(c["pack"] for c in celebs if "photo" in c)
    for pack in data["packs"]:
        pid = pack["id"]
        print(f"  - {pid:15s}: {pack_saved[pid]:3d} / {pack_totals[pid]:3d}")

    # Save audit log in /tmp for quick spot-checking of ambiguous matches
    audit_path = Path("/tmp/gasoos_photo_audit.json")
    audit = [
        {
            "id": cid,
            "pack": celeb_by_id[cid]["pack"],
            "name": celeb_by_id[cid]["name"],
            "nameAr": celeb_by_id[cid]["nameAr"],
            "lang": matched[cid]["lang"],
            "wiki_title": matched[cid]["title"],
            "desc": matched[cid]["desc"],
            "commons_name": matched[cid]["commons_name"],
        }
        for cid in sorted(saved_ids)
    ]
    audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nAudit log written to {audit_path}")


if __name__ == "__main__":
    main()
