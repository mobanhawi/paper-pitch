"""Shared pure-Python platform helpers for the multi-game Cloudflare Worker.

Kept strictly free of Cloudflare runtime imports so it can be unit-tested with
standard `python3 -m unittest` and reused across `room_logic`, `gasoos_logic`,
`game_registry`, and `entry.py`.
"""

from __future__ import annotations

import html
import re
import secrets
import time
import unicodedata
from typing import Any
from urllib.parse import urlsplit, urlunsplit

ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
ROOM_CODE_RE = re.compile(r"^[A-Z2-9]{4,10}$")

CANONICAL_HOST = "eltashkeela.com"
REDIRECT_LEGACY_HOSTS = frozenset({
    "www.eltashkeela.com",
    "paper-pitch.mobanhawi.com",
})

GASOOS_CANONICAL_HOST = "gasoos.mobanhawi.com"
GASOOS_REDIRECT_HOSTS = frozenset({
    "www.gasoos.mobanhawi.com",
})

ALLOWED_TELEMETRY_EVENTS = frozenset({
    # Existing & PR #22-#62 El Tashkeela events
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
    # Multi-game hub & El Gasoos events
    "game_opened",
    "gasoos_room_created",
    "gasoos_room_joined",
    "gasoos_passplay_started",
    "gasoos_round_started",
    "gasoos_round_completed",
    "gasoos_spy_escaped",
    "gasoos_spy_caught",
    "gasoos_spy_stole_win",
    "gasoos_passplay_completed",
    "gasoos_receipt_shared",
})

ALLOWED_TELEMETRY_MODES = frozenset({
    # Existing & PR #22-#62 El Tashkeela modes
    "1v1",
    "solo",
    "league",
    "ghost",
    "daily",
    "demo",
    "manual",
    "home",
    "about",
    "faq",
    "privacy",
    "guide",
    "report",
    "shilla",
    # Multi-game hub & El Gasoos modes
    "gasoos",
    "gasoos_pass",
    "hub",
})

ALLOWED_TELEMETRY_FORMATS = frozenset({"5v5", "11v11"})
ALLOWED_SHARE_CHANNELS = frozenset({"link", "whatsapp", "png"})

DATE_KEY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

_ARABIC_DIACRITICS_RE = re.compile(r"[\u064b-\u065f\u0670\u0640]")
_ARABIC_CHAR_MAP = str.maketrans({
    "أ": "ا",
    "إ": "ا",
    "آ": "ا",
    "ٱ": "ا",
    "ى": "ي",
    "ة": "ه",
    "ؤ": "و",
    "ئ": "ي",
})
_FRANCO_DIGRAPH_MAP = (
    ("3'", "gh"),
    ("3’", "gh"),
    ("7'", "kh"),
    ("7’", "kh"),
    ("6'", "z"),
    ("6’", "z"),
    ("9'", "d"),
    ("9’", "d"),
)
_FRANCO_DIGIT_MAP = str.maketrans({
    "2": "a",
    "3": "a",
    "5": "kh",
    "7": "h",
    "8": "gh",
    "9": "s",
})


def get_canonical_redirect_url(url: str) -> str | None:
    """Return canonical HTTPS redirect URL for www/legacy hosts or plain HTTP."""
    parts = urlsplit(str(url or ""))
    scheme = (parts.scheme or "").lower()
    host = (parts.hostname or "").lower()
    if host in REDIRECT_LEGACY_HOSTS or (host == CANONICAL_HOST and scheme == "http"):
        return urlunsplit(("https", CANONICAL_HOST, parts.path or "/", parts.query, ""))
    if host in GASOOS_REDIRECT_HOSTS or (host == GASOOS_CANONICAL_HOST and scheme == "http"):
        return urlunsplit(("https", GASOOS_CANONICAL_HOST, parts.path or "/", parts.query, ""))
    return None


def _is_static_file_path(route: str) -> bool:
    last_segment = route.rsplit("/", 1)[-1]
    return "." in last_segment


def resolve_asset_rewrite(host: str, path: str) -> str | None:
    """Resolve host- and path-aware static HTML rewrites for the multi-game platform.

    Returns the asset path to fetch (e.g. '/gasoos.html', '/games.html'), or None
    to let default static asset handling serve the request unchanged.
    """
    clean_host = (host or "").strip().lower().split(":")[0]
    raw_path = urlsplit(str(path or "/")).path or "/"
    trimmed = raw_path.rstrip("/") or "/"
    low = trimmed.lower()

    if clean_host == GASOOS_CANONICAL_HOST:
        if low == "/games":
            return "/games.html"
        if low in {"/", "/gasoos", "/room"}:
            return "/gasoos.html"
        if (low.startswith("/gasoos/") or low.startswith("/room/")) and not _is_static_file_path(trimmed):
            return "/gasoos.html"
        return None

    if low == "/games":
        return "/games.html"
    if low == "/gasoos":
        return "/gasoos.html"
    if low.startswith("/gasoos/") and not _is_static_file_path(trimmed):
        return "/gasoos.html"
    return None


def generate_room_code(length: int = 6) -> str:
    return "".join(secrets.choice(ROOM_ALPHABET) for _ in range(length))


def normalize_room_code(raw: str) -> str | None:
    clean = str(raw or "").strip().upper()
    return clean if ROOM_CODE_RE.match(clean) else None


def normalize_key(text: str) -> str:
    """Standard diacritic-stripped comparison key (matches room_logic.normalize_key)."""
    decomposed = unicodedata.normalize("NFD", str(text or ""))
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    lowered = stripped.lower()
    cleaned = re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", lowered)
    return cleaned.strip()


def normalize_arabic_franco(text: str) -> str:
    """Normalize Arabic letters/diacritics and Egyptian Franco-Arabic digits."""
    s = str(text or "")
    s = _ARABIC_DIACRITICS_RE.sub("", s)
    s = s.translate(_ARABIC_CHAR_MAP)
    decomposed = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    s = s.lower()
    for src, dst in _FRANCO_DIGRAPH_MAP:
        s = s.replace(src, dst)
    s = s.translate(_FRANCO_DIGIT_MAP)
    s = re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def normalize_search_key(text: str) -> str:
    """Alias for Arabic + Franco fuzzy matching key."""
    return normalize_arabic_franco(text)


def phonetic_search_skeleton(text: str) -> str:
    """Compact phonetic skeleton for tolerant Franco-vs-English name matching.

    For example, '3adel emam' -> 'aadel emam' -> 'adil imam' matches 'Adel Imam'.
    """
    base = normalize_arabic_franco(text)
    if not base:
        return ""
    # Only apply Latin vowel folding when the token uses ASCII letters.
    folded = base.translate(str.maketrans({"e": "i", "o": "u"}))
    collapsed = re.sub(r"(.)\1+", r"\1", folded)
    return re.sub(r"\s+", " ", collapsed).strip()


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


def normalize_telemetry_path(path: str) -> str:
    """Bucket request paths to low-cardinality routes without room codes or query strings."""
    clean = urlsplit(str(path or "")).path.strip().lower()
    if not clean or clean == "/":
        return "/"
    if len(clean) > 1 and clean.endswith("/"):
        clean = clean.rstrip("/")
    if clean in {"/about", "/faq", "/privacy", "/guide", "/games"}:
        return clean
    if clean == "/room" or clean.startswith("/room/"):
        return "/room"
    if clean == "/league" or clean.startswith("/league/"):
        return "/league"
    if clean == "/r" or clean.startswith("/r/"):
        return "/r"
    if clean == "/shilla" or clean.startswith("/shilla/"):
        return "/shilla"
    if clean == "/gasoos" or clean.startswith("/gasoos/"):
        return "/gasoos"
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
    if (
        not host
        or host == CANONICAL_HOST
        or host in REDIRECT_LEGACY_HOSTS
        or host == GASOOS_CANONICAL_HOST
        or host in GASOOS_REDIRECT_HOSTS
    ):
        return "direct"
    sanitized = re.sub(r"[^a-z0-9.-]+", "", host)[:40]
    return sanitized or "direct"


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
    return out


def build_analytics_datapoint(
    record: dict[str, Any],
    *,
    country: str = "",
    path: str = "",
    detail: str = "",
) -> dict[str, Any]:
    """Format a sanitized event into a Cloudflare Workers Analytics Engine data point."""
    raw_country = str(country or "").strip().upper()
    clean_country = raw_country if re.fullmatch(r"[A-Z]{2}", raw_country) else ""
    extra_detail = str(detail or record.get("format") or record.get("shareChannel") or "")[:40]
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
        ],
        "doubles": [
            float(record.get("numGames") or 0),
            float(record.get("matchNumber") or 0),
        ],
        "indexes": [
            f"{event}:{mode}"[:96],
        ],
    }


def clean_svg_text(value: Any, max_len: int, fallback: str = "") -> str:
    raw = re.sub(r"[\x00-\x1f\x7f]+", " ", str(value if value is not None else ""))
    compact = re.sub(r"\s+", " ", raw).strip()[:max_len]
    return html.escape(compact or fallback, quote=True)


_GASOOS_PACK_OG_META: dict[str, tuple[str, str]] = {
    "all": ("All Cairo Packs", "كل التصنيفات"),
    "cinema": ("Cinema & Drama", "سينما ودراما"),
    "cinema_classic": ("Classic Cinema", "سينما زمان"),
    "cinema_new": ("Modern Cinema", "سينما دلوقتي"),
    "music": ("Music & Mahraganat", "أغاني ومهرجانات"),
    "singers": ("Singers & Shaabi", "مطربين وشعبي"),
    "rappers": ("Egyptian Rap", "راب مصري"),
    "musicians": ("Bands & Musicians", "باندات ومزيكا"),
    "football": ("Egyptian Football", "كورة مصرية"),
    "social": ("Creators & Memes", "سوشيال وميمز"),
    "social_icons": ("Social Media & Icons", "سوشيال ومشاهير"),
    "youtubers": ("YouTubers", "يوتيوبرز"),
    "internet": ("Creators & Memes", "سوشيال وميمز"),
    "tv": ("TV & Ramadan", "مسلسلات وتلفزيون"),
    "iconic_roles": ("Iconic Characters", "شخصيات خالدة"),
    "legends": ("Icons & Legends", "رموز وأساطير"),
}


def render_gasoos_og_svg(params: dict[str, Any]) -> str:
    """Render a pure-SVG 1200x630 Cairo Noir Print OG preview card for El Gasoos.

    Strictly HTML/XML-escaped with zero external fonts, scripts, or images.
    """
    p = params if isinstance(params, dict) else {}
    lang = "ar" if str(p.get("lang") or "en").strip().lower() == "ar" else "en"
    is_ar = lang == "ar"

    default_title = "مين الجاسوس وسط الشلة؟" if is_ar else "Who Is the Spy?"
    title = clean_svg_text(p.get("title"), 38, default_title)
    players_raw = str(p.get("players") or "").strip()
    if players_raw:
        players_val = clamp_int(players_raw, 3, 8, 6)
        players_label = f"{players_val} لعيبة" if is_ar else f"{players_val} PLAYERS"
    else:
        players_label = "٣–٨ لعيبة" if is_ar else "3-8 PLAYERS"

    raw_pack = str(p.get("pack") or "all").strip()
    pack_key = raw_pack.lower()
    if pack_key in _GASOOS_PACK_OG_META:
        pack_en, pack_ar = _GASOOS_PACK_OG_META[pack_key]
        pack_label = html.escape(pack_ar if is_ar else pack_en, quote=True)
    else:
        pack_label = clean_svg_text(raw_pack, 24, "كل التصنيفات" if is_ar else "All Cairo Packs")

    title_dir = 'direction="rtl" unicode-bidi="plaintext"' if is_ar else ""
    pack_dir = 'direction="rtl" unicode-bidi="plaintext"' if is_ar else ""
    kicker = "ملف سري · الجاسوس" if is_ar else "CAIRO NOIR PRINT"
    stamp = "سري للغاية" if is_ar else "TOP SECRET"
    pack_heading = "الفئة" if is_ar else "CATEGORY"
    players_heading = "الشلة" if is_ar else "SQUAD"
    modes_heading = "اللعب" if is_ar else "MODES"
    modes_label = "أونلاين / ع القهوة" if is_ar else "ONLINE &amp; PASS"
    cta = "Catch the Spy · اقفش الجاسوس"

    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="El Gasoos Preview">'
        # Noir backdrop
        '<rect x="0" y="0" width="1200" height="630" fill="#121417"/>'
        # Subtle halftone dossier grid lines
        '<line x1="0" y1="90" x2="1200" y2="90" stroke="#1f242c" stroke-width="1"/>'
        '<line x1="0" y1="210" x2="1200" y2="210" stroke="#1f242c" stroke-width="1"/>'
        '<line x1="0" y1="330" x2="1200" y2="330" stroke="#1f242c" stroke-width="1"/>'
        '<line x1="0" y1="450" x2="1200" y2="450" stroke="#1f242c" stroke-width="1"/>'
        '<line x1="0" y1="570" x2="1200" y2="570" stroke="#1f242c" stroke-width="1"/>'
        # Offset hard-ink shadow + warm newsprint dossier card
        '<rect x="44" y="42" width="1120" height="552" rx="12" fill="#c81d25"/>'
        '<rect x="34" y="32" width="1120" height="552" rx="12" fill="#fcf9f2" stroke="#121417" stroke-width="4"/>'
        # Double editorial masthead rule
        '<line x1="68" y1="128" x2="1120" y2="128" stroke="#121417" stroke-width="3.5"/>'
        '<line x1="68" y1="136" x2="1120" y2="136" stroke="#cfc5b0" stroke-width="2"/>'
        # Masthead spy emblem
        '<rect x="68" y="54" width="54" height="54" rx="8" fill="#121417" stroke="#121417" stroke-width="3"/>'
        '<circle cx="85" cy="83" r="8" fill="none" stroke="#eab308" stroke-width="2.5"/>'
        '<circle cx="105" cy="83" r="8" fill="none" stroke="#eab308" stroke-width="2.5"/>'
        '<line x1="93" y1="83" x2="97" y2="83" stroke="#eab308" stroke-width="2.5"/>'
        '<path d="M77 73 L113 73 L106 62 L84 62 Z" fill="#c81d25"/>'
        '<text x="138" y="84" font-family="Georgia, system-ui, sans-serif" font-size="31" font-weight="900" letter-spacing="1" fill="#121417">EL GASOOS · الجاسوس</text>'
        f'<text x="138" y="109" font-family="system-ui, sans-serif" font-size="14" font-weight="800" letter-spacing="1.8" fill="#666c75">{kicker}</text>'
        # Crimson classified stamp
        '<g transform="translate(918, 56) rotate(-2)">'
        '<rect x="0" y="0" width="200" height="46" rx="6" fill="none" stroke="#c81d25" stroke-width="3.5"/>'
        f'<text x="100" y="30" text-anchor="middle" font-family="monospace, system-ui, sans-serif" font-size="18" font-weight="900" letter-spacing="1.6" fill="#c81d25">{stamp}</text>'
        '</g>'
        # Left column: Dossier body
        '<rect x="68" y="162" width="676" height="390" rx="10" fill="#f3ede0" stroke="#121417" stroke-width="2.5"/>'
        # Pack pill
        '<g transform="translate(94, 188)">'
        '<rect x="0" y="0" width="248" height="38" rx="6" fill="#c81d25" stroke="#121417" stroke-width="2.5"/>'
        f'<text x="124" y="25" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="#fcf9f2" {pack_dir}>{pack_label}</text>'
        '</g>'
        # Headline
        f'<text x="94" y="294" font-family="Georgia, system-ui, sans-serif" font-size="44" font-weight="900" fill="#121417" {title_dir}>{title}</text>'
        # Redacted dossier bars for editorial noir texture
        '<rect x="94" y="316" width="186" height="12" rx="3" fill="#121417"/>'
        '<rect x="292" y="316" width="96" height="12" rx="3" fill="#cfc5b0"/>'
        '<rect x="400" y="316" width="142" height="12" rx="3" fill="#121417" fill-opacity="0.75"/>'
        # 3 Meta boxes
        '<g transform="translate(94, 356)">'
        '<rect x="4" y="4" width="194" height="94" rx="8" fill="#121417"/>'
        '<rect x="0" y="0" width="194" height="94" rx="8" fill="#fef3c7" stroke="#121417" stroke-width="3"/>'
        f'<text x="97" y="29" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" letter-spacing="1.2" fill="#3b4048">{players_heading}</text>'
        f'<text x="97" y="69" text-anchor="middle" font-family="monospace, system-ui, sans-serif" font-size="23" font-weight="900" fill="#121417">{players_label}</text>'
        '</g>'
        '<g transform="translate(310, 356)">'
        '<rect x="4" y="4" width="194" height="94" rx="8" fill="#121417"/>'
        '<rect x="0" y="0" width="194" height="94" rx="8" fill="#fce8e9" stroke="#121417" stroke-width="3"/>'
        f'<text x="97" y="29" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" letter-spacing="1.2" fill="#c81d25">{pack_heading}</text>'
        f'<text x="97" y="68" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="900" fill="#121417" {pack_dir}>{pack_label}</text>'
        '</g>'
        '<g transform="translate(526, 356)">'
        '<rect x="4" y="4" width="194" height="94" rx="8" fill="#121417"/>'
        '<rect x="0" y="0" width="194" height="94" rx="8" fill="#e6eefc" stroke="#121417" stroke-width="3"/>'
        f'<text x="97" y="29" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" letter-spacing="1.2" fill="#1b499b">{modes_heading}</text>'
        f'<text x="97" y="68" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="900" fill="#121417">{modes_label}</text>'
        '</g>'
        # Bottom CTA bar
        '<rect x="94" y="476" width="626" height="52" rx="8" fill="#121417"/>'
        f'<text x="407" y="510" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="800" fill="#eab308">{cta}</text>'
        # Right column: Pure SVG Noir Spy Dossier Poster
        '<g transform="translate(772, 162)">'
        '<rect x="6" y="6" width="348" height="390" rx="10" fill="#121417"/>'
        '<rect x="0" y="0" width="348" height="390" rx="10" fill="#121417" stroke="#121417" stroke-width="3"/>'
        # Spotlight cone
        '<polygon points="174,16 32,370 316,370" fill="#eab308" fill-opacity="0.14"/>'
        '<circle cx="174" cy="182" r="118" fill="#1b2029" stroke="#eab308" stroke-width="3" stroke-dasharray="10 7"/>'
        # Spy fedora & trench silhouette
        '<path d="M98 158 L250 158 L234 150 L216 96 L174 106 L132 96 L114 150 Z" fill="#fcf9f2" stroke="#121417" stroke-width="3"/>'
        '<rect x="116" y="138" width="116" height="14" rx="2" fill="#c81d25"/>'
        '<rect x="86" y="156" width="176" height="14" rx="7" fill="#fcf9f2" stroke="#121417" stroke-width="3"/>'
        # Glasses
        '<circle cx="144" cy="196" r="22" fill="#121417" stroke="#eab308" stroke-width="4"/>'
        '<circle cx="204" cy="196" r="22" fill="#121417" stroke="#eab308" stroke-width="4"/>'
        '<line x1="166" y1="196" x2="182" y2="196" stroke="#eab308" stroke-width="4"/>'
        '<circle cx="137" cy="190" r="4" fill="#fcf9f2" fill-opacity="0.7"/>'
        '<circle cx="197" cy="190" r="4" fill="#fcf9f2" fill-opacity="0.7"/>'
        # Collar / tie
        '<path d="M108 268 L174 236 L240 268 L266 350 L82 350 Z" fill="#fcf9f2" stroke="#121417" stroke-width="3"/>'
        '<polygon points="174,244 190,268 174,332 158,268" fill="#c81d25"/>'
        # Evidence magnifier badge
        '<g transform="translate(242, 268)">'
        '<circle cx="32" cy="32" r="28" fill="#eab308" stroke="#121417" stroke-width="4"/>'
        '<text x="32" y="42" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="900" fill="#121417">?</text>'
        '</g>'
        '<text x="174" y="376" text-anchor="middle" font-family="monospace, system-ui, sans-serif" font-size="14" font-weight="800" letter-spacing="2" fill="#eab308">GASOOS.MOBANHAWI.COM</text>'
        '</g>'
        '</svg>'
    )
