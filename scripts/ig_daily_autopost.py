#!/usr/bin/env python3
"""Daily @eltashkeela Instagram content generator & Meta Graph API publisher.

Supports:
  --dry-run   Generate today's graphic + caption + metadata under --out-dir without posting.
  (default)   Publish via Meta Graph API when IG_ACCESS_TOKEN & IG_USER_ID are set,
              otherwise save ready-to-post assets and print a clear setup note.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

CAIRO_TZ = ZoneInfo("Africa/Cairo")
REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = REPO_ROOT / "public" / "players.min.json"

POOL_LABELS = {
    "all": ("All Stars", "كل النجوم"),
    "egypt": ("Egyptian Players", "لعيبة مصر"),
    "legends": ("Legends", "الأساطير"),
    "premier_league": ("Premier League", "الدوري الإنجليزي"),
    "champions_league": ("Champions League", "دوري الأبطال"),
    "la_liga": ("La Liga", "الدوري الإسباني"),
    "modern": ("Current Stars", "نجوم دلوقتي"),
}
BUDGET_CAPS = [100, 120, 135, 150]
DAILY_THEMES = [
    ("Nile Legends XI", "تشكيلة أساطير النيل"),
    ("Mediterranean Derby XI", "ديربي البحر المتوسط"),
    ("World Cup Icons XI", "أيقونات كأس العالم"),
    ("Champions League Nights XI", "ليالي دوري الأبطال"),
    ("Premier League Classics XI", "كلاسيكيات البريميرليج"),
    ("El Clásico Rivals XI", "نجوم الكلاسيكو"),
]

# Format rotation by Cairo weekday (0=Mon .. 6=Sun)
WEEKDAY_FORMAT = {
    0: "post",   # Mon: Trump card / FAQ guide
    1: "reel",   # Tue: UCL night / matchweek reel
    2: "post",   # Wed: Chemistry cheat sheet + banter
    3: "reel",   # Thu: Weekend Khomasy 5v5 reel
    4: "story",  # Fri: 3aweel to El3alamy streak reminder
    5: "post",   # Sat: Weekend PL banter + Daily XI
    6: "story",  # Sun: Super Sunday poll + Daily XI
}

EVERGREEN_BANTER = [
    {
        "headline_en": "Ahwa Debate of the Day: Prime Henry or Prime Salah?",
        "headline_ar": "خناقة القهوة النهارده: هنري في عزه ولا صلاح في عزه؟",
        "tag": "banter",
    },
    {
        "headline_en": "Pick Park the Bus against High Press and watch the chaos unfold!",
        "headline_ar": "العب ركن أتوبيس قدام ضغط عالي واتفرّج على الفوضى!",
        "tag": "tactics",
    },
    {
        "headline_en": "One Club + Country link gives +7 Chem. Build smart, win louder!",
        "headline_ar": "لاعبين من نفس النادي والمنتخب؟ تاخد +٧ كيمستري مرة واحدة!",
        "tag": "guide",
    },
    {
        "headline_en": "Nothing ruins a group chat like Wooden Spoon relegation in Khomasy 5v5.",
        "headline_ar": "مفيش أوجع في جروب الصحاب من كارت هبوط للدرجة التانية في حجز خماسي.",
        "tag": "khomasy",
    },
]

TRUMP_TIPS = [
    ("Daght El Gomhoor", "ضغط الجمهور", "Ban their #1 target before they lock it in!"),
    ("Khatf fel 90", "خطف في الـ ٩٠", "Steal any star right off their pitch late in the pick."),
    ("El Hakam Ma3ana", "الحكم معانا", "Swap your bench piece for their centerpiece mid-match."),
    ("Sack the Coach", "إقالة المدرب", "Drop a mismatched manager onto their locker room bench."),
    ("Neutral Ground", "ملعب محايد", "Erase their stadium chemistry bonus instantly."),
    ("Spy on Tactics", "تجسس على الخطة", "Leak their hidden playstyle, coach, and stadium early."),
    ("Give the Armband", "اسحب الشارة", "Force the Captain (C) armband onto their lowest-rated player."),
    ("A3sabo Fel Talaga", "أعصابه في التلاجة", "Drop a low-OVR trap player into their next open slot."),
]

# Cairo Matchday Print palette
CREAM = (252, 249, 242)
INK = (18, 20, 23)
SLATE = (82, 88, 97)
TURF = (14, 99, 52)
GOLD = (234, 179, 8)
RED = (200, 29, 37)
BLUE = (27, 73, 155)
GOLD_SOFT = (254, 249, 231)


def clean_no_emdash(text: str) -> str:
    return text.replace("\u2014", " - ").replace("&mdash;", " - ")


def deterministic_daily_brief(date_str: str) -> dict:
    digest = hashlib.sha256(f"eltashkeela:{date_str}".encode("utf-8")).digest()
    pool_keys = list(POOL_LABELS.keys())
    pool_key = pool_keys[digest[0] % len(pool_keys)]
    budget_cap = BUDGET_CAPS[digest[1] % len(BUDGET_CAPS)]
    theme_en, theme_ar = DAILY_THEMES[digest[2] % len(DAILY_THEMES)]
    trump_en, trump_ar, trump_tip = TRUMP_TIPS[digest[3] % len(TRUMP_TIPS)]

    # Read a few sample stars from players.min.json matching theme/pool
    sample_stars: list[str] = []
    if CATALOG_PATH.exists():
        try:
            raw = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
            rows = raw.get("rows", [])
            # Prefer high-OVR stars deterministically
            pool_slice = rows[:60]
            picks = []
            for i in range(3):
                idx = digest[4 + i] % max(1, len(pool_slice))
                name = str(pool_slice[idx][1]).split("(")[0].strip()
                if name not in picks:
                    picks.append(name)
            sample_stars = picks
        except Exception:
            sample_stars = []

    return {
        "date": date_str,
        "pool_key": pool_key,
        "pool_en": POOL_LABELS[pool_key][0],
        "pool_ar": POOL_LABELS[pool_key][1],
        "budget_cap": budget_cap,
        "theme_en": theme_en,
        "theme_ar": theme_ar,
        "trump_en": trump_en,
        "trump_ar": trump_ar,
        "trump_tip": trump_tip,
        "sample_stars": sample_stars or ["Mohamed Salah", "Cristiano Ronaldo", "Lionel Messi"],
    }


def fetch_daily_football_news(timeout: int = 6) -> dict:
    """Best-effort fetch from public ESPN soccer scoreboard JSON; falls back cleanly."""
    url = "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "ElTashkeelaBot/1.0 (+https://eltashkeela.com)"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        events = data.get("events") or []
        if events:
            ev = events[0]
            name = clean_no_emdash(str(ev.get("name") or "")).strip()
            status = str((ev.get("status") or {}).get("type", {}).get("shortDetail") or "").strip()
            if name:
                return {
                    "headline_en": f"Matchday Buzz: {name} ({status or 'Upcoming'}). Build your counter XI!",
                    "headline_ar": f"سخونة الماتشات: {name} ({status or 'قريب'}). ورّينا تشكيلتك!",
                    "tag": "live_fixture",
                    "source": "espn_pl",
                }
    except Exception:
        pass

    day_idx = dt.datetime.now(CAIRO_TZ).toordinal() % len(EVERGREEN_BANTER)
    item = dict(EVERGREEN_BANTER[day_idx])
    item["source"] = "evergreen_fallback"
    return item


def choose_format(now_cairo: dt.datetime, news: dict, force_format: str | None) -> tuple[str, str]:
    if force_format in ("post", "story", "reel"):
        return force_format, "Forced via CLI flag."
    weekday = now_cairo.weekday()
    if weekday == 3:
        return "reel", "Thursday night Khomasy 5v5 peak window in Egypt."
    if news.get("tag") == "live_fixture" and weekday in (1, 2):
        return "reel", "Midweek big fixture night favors a snappy 15s Reel."
    fmt = WEEKDAY_FORMAT.get(weekday, "post")
    return fmt, f"Scheduled {now_cairo.strftime('%A')} Cairo rotation."


def load_font(size: int, bold: bool = False):
    from PIL import ImageFont

    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def wrap_lines(draw, text: str, font, max_w: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        test = f"{cur} {w}".strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_w or not cur:
            cur = test
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def render_branded_card(out_path: Path, fmt: str, daily: dict, news: dict) -> Path:
    from PIL import Image, ImageDraw

    w, h = (1080, 1920) if fmt in ("story", "reel") else (1080, 1350)
    im = Image.new("RGB", (w, h), CREAM)
    draw = ImageDraw.Draw(im)

    # Top pitch stripe banner
    header_h = 210 if fmt == "post" else 280
    draw.rectangle([0, 0, w, header_h], fill=TURF)
    draw.rectangle([0, header_h, w, header_h + 12], fill=INK)
    draw.rectangle([0, header_h + 12, w, header_h + 24], fill=GOLD)

    # Brand mark (paste logo if present, otherwise clean geometric emblem)
    logo_path = REPO_ROOT / "public" / "assets" / "logo.webp"
    if not logo_path.exists():
        logo_path = REPO_ROOT / "public" / "assets" / "logo.png"
    text_x = 64
    if logo_path.exists():
        try:
            logo = Image.open(logo_path).convert("RGBA").resize((120, 120))
            im.paste(logo, (60, header_h // 2 - 60), logo)
            text_x = 204
        except Exception:
            pass

    f_kicker = load_font(28, bold=True)
    f_title = load_font(56, bold=True)
    f_sub = load_font(31, bold=False)
    f_card_h = load_font(44, bold=True)
    f_body = load_font(32, bold=False)
    f_mono = load_font(30, bold=True)

    draw.text((text_x, header_h // 2 - 50), "EL TASHKEELA · @eltashkeela", fill=GOLD, font=f_kicker)
    draw.text((text_x, header_h // 2 - 10), "DAILY TASHKEELA", fill=CREAM, font=f_title)

    # Date & format pill
    pill_y = header_h + 48
    draw.rounded_rectangle([60, pill_y, w - 60, pill_y + 84], radius=16, fill=INK)
    pill_txt = f"{daily['date']}  ·  {daily['pool_en'].upper()}  ·  {daily['budget_cap']}M CAP"
    draw.text((92, pill_y + 24), pill_txt, fill=GOLD, font=f_mono)

    # Main Challenge Card (hard offset ink shadow)
    inner_w = w - 196
    c_top = pill_y + 124
    c_bot = c_top + (390 if fmt == "post" else 390)
    draw.rounded_rectangle([68, c_top + 8, w - 52, c_bot + 8], radius=24, fill=INK)
    draw.rounded_rectangle([60, c_top, w - 60, c_bot], radius=24, fill=GOLD_SOFT, outline=INK, width=5)

    draw.text((98, c_top + 34), "TODAY'S OPPONENT THEME", fill=RED, font=f_kicker)
    y = c_top + 82
    for line in wrap_lines(draw, daily["theme_en"], f_title, inner_w)[:2]:
        draw.text((98, y), line, fill=INK, font=f_title)
        y += 66
    y += 14
    stars_txt = "Stars: " + " · ".join(daily["sample_stars"][:3])
    for line in wrap_lines(draw, stars_txt, f_sub, inner_w)[:2]:
        draw.text((98, y), line, fill=SLATE, font=f_sub)
        y += 42
    y += 10
    tip_txt = "Tip: Pick your Captain (C) and link Club + Country (+7 Chem)."
    for line in wrap_lines(draw, tip_txt, f_body, inner_w)[:2]:
        draw.text((98, y), line, fill=TURF, font=f_body)
        y += 42

    # News & Banter Card
    n_top = c_bot + 40
    n_bot = n_top + 245
    draw.rounded_rectangle([68, n_top + 8, w - 52, n_bot + 8], radius=24, fill=INK)
    draw.rounded_rectangle([60, n_top, w - 60, n_bot], radius=24, fill=CREAM, outline=INK, width=5)
    draw.text((98, n_top + 30), "AHWA MATCHDAY BANTER", fill=BLUE, font=f_kicker)
    ny = n_top + 78
    for line in wrap_lines(draw, news["headline_en"], f_body, inner_w)[:3]:
        draw.text((98, ny), line, fill=INK, font=f_body)
        ny += 44

    # War of Nerves Tip Strip
    t_top = n_bot + 40
    t_bot = t_top + 195
    draw.rounded_rectangle([68, t_top + 8, w - 52, t_bot + 8], radius=18, fill=INK)
    draw.rounded_rectangle([60, t_top, w - 60, t_bot], radius=18, fill=RED, outline=INK, width=5)
    draw.text((94, t_top + 24), f"CARD SPOTLIGHT: {daily['trump_en'].upper()}", fill=GOLD, font=f_kicker)
    ty = t_top + 70
    for line in wrap_lines(draw, daily["trump_tip"], f_sub, inner_w)[:2]:
        draw.text((94, ty), line, fill=CREAM, font=f_sub)
        ty += 42

    # Tall 9:16 vintage pitch motif strip filling lower breathing space cleanly
    if fmt in ("story", "reel"):
        p_top = t_bot + 44
        p_bot = h - 250
        if p_bot - p_top > 180:
            draw.rounded_rectangle([60, p_top, w - 60, p_bot], radius=24, fill=TURF, outline=INK, width=5)
            mid_y = (p_top + p_bot) // 2
            mid_x = w // 2
            draw.line([60, mid_y, w - 60, mid_y], fill=CREAM, width=4)
            draw.ellipse([mid_x - 34, mid_y - 34, mid_x + 34, mid_y + 34], fill=TURF, outline=CREAM, width=4)
            draw.ellipse([mid_x - 7, mid_y - 7, mid_x + 7, mid_y + 7], fill=GOLD)
            t1 = "AHWA · DAILY · 1v1 · KHOMASY"
            b1 = draw.textbbox((0, 0), t1, font=f_kicker)
            draw.text(((w - (b1[2] - b1[0])) // 2, p_top + 26), t1, fill=GOLD, font=f_kicker)
            t2 = "TAG YOUR CREW & PLAY NOW"
            b2 = draw.textbbox((0, 0), t2, font=f_kicker)
            draw.text(((w - (b2[2] - b2[0])) // 2, p_bot - 58), t2, fill=CREAM, font=f_kicker)

    # Stacked Footer CTA bar (zero horizontal collision)
    foot_h = 152 if fmt == "post" else 208
    draw.rectangle([0, h - foot_h, w, h], fill=INK)
    cta_top = h - foot_h + (30 if fmt == "post" else 42)
    cta_txt = "Play free at eltashkeela.com"
    cb = draw.textbbox((0, 0), cta_txt, font=f_card_h)
    draw.text(((w - (cb[2] - cb[0])) // 2, cta_top), cta_txt, fill=GOLD, font=f_card_h)
    sub_txt = "Settle the ahwa debate today · @eltashkeela"
    sb = draw.textbbox((0, 0), sub_txt, font=f_sub)
    draw.text(((w - (sb[2] - sb[0])) // 2, cta_top + 62), sub_txt, fill=CREAM, font=f_sub)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path, "JPEG", quality=92)
    return out_path


def build_caption(daily: dict, news: dict, fmt: str) -> str:
    caption = (
        f"تشكيلة النهارده نزلت ({daily['date']})!\n"
        f"الدوري: {daily['pool_ar']} · الميزانية: {daily['budget_cap']} مليون · التحدي: {daily['theme_ar']}\n\n"
        f"{news['headline_ar']}\n\n"
        f"تلميحة اليوم: كارت {daily['trump_ar']} ({daily['trump_en']}) يقلب الطاولة في القعدة!\n"
        f"اختار التشكيلة، ظبّط الكيمستري (+٣ للنادي، +٣ للمنتخب، +٧ للاثنين)، وماتنساش تختار الكابتن (C).\n\n"
        f"Daily Tashkeela is live ({daily['pool_en']}, {daily['budget_cap']}M cap, {daily['theme_en']}).\n"
        f"Format: {fmt.upper()} · Play free at https://eltashkeela.com\n\n"
        f"#التشكيلة #ElTashkeela #كورة #حجز_خماسي #فانتازي #مصري #دوري_الأبطال #بريميرليج #كرة_قدم"
    )
    return clean_no_emdash(caption)


def publish_to_instagram(image_url: str, caption: str, fmt: str) -> dict:
    token = os.environ.get("IG_ACCESS_TOKEN", "").strip()
    user_id = os.environ.get("IG_USER_ID", "").strip()
    if not token or not user_id:
        return {"published": False, "reason": "IG_ACCESS_TOKEN or IG_USER_ID not configured."}

    base = f"https://graph.facebook.com/v21.0/{urllib.parse.quote(user_id)}"
    params = {"image_url": image_url, "caption": caption, "access_token": token}
    if fmt == "story":
        params["media_type"] = "STORIES"
    data = urllib.parse.urlencode(params).encode("utf-8")
    req = urllib.request.Request(f"{base}/media", data=data, method="POST")
    with urllib.request.urlopen(req, timeout=20) as resp:
        created = json.loads(resp.read().decode("utf-8"))
    creation_id = created.get("id")
    if not creation_id:
        raise RuntimeError(f"Unexpected IG container response: {created}")

    pub_data = urllib.parse.urlencode({"creation_id": creation_id, "access_token": token}).encode("utf-8")
    pub_req = urllib.request.Request(f"{base}/media_publish", data=pub_data, method="POST")
    with urllib.request.urlopen(pub_req, timeout=20) as resp:
        published = json.loads(resp.read().decode("utf-8"))
    return {"published": True, "media_id": published.get("id"), "container_id": creation_id}


def main() -> int:
    parser = argparse.ArgumentParser(description="El Tashkeela daily Instagram autopost script")
    parser.add_argument("--dry-run", action="store_true", help="Render assets & print summary without publishing")
    parser.add_argument("--format", choices=["post", "story", "reel"], default=None, help="Override daily format")
    parser.add_argument("--date", default=None, help="Override YYYY-MM-DD (defaults to today in Africa/Cairo)")
    parser.add_argument("--out-dir", default="out/ig_daily", help="Directory for generated assets")
    parser.add_argument("--public-image-url", default="", help="Public HTTPS URL of rendered image for Meta Graph API")
    args = parser.parse_args()

    now_cairo = dt.datetime.now(CAIRO_TZ)
    date_str = args.date or now_cairo.strftime("%Y-%m-%d")
    daily = deterministic_daily_brief(date_str)
    news = fetch_daily_football_news()
    fmt, reason = choose_format(now_cairo, news, args.format)

    out_dir = Path(args.out_dir) / date_str
    img_path = render_branded_card(out_dir / f"eltashkeela-{date_str}-{fmt}.jpg", fmt, daily, news)
    caption = build_caption(daily, news, fmt)
    cap_path = out_dir / "caption.txt"
    cap_path.write_text(caption, encoding="utf-8")

    manifest = {
        "date": date_str,
        "format": fmt,
        "format_reason": reason,
        "daily": daily,
        "news": news,
        "image_path": str(img_path),
        "caption_path": str(cap_path),
    }

    if args.dry_run:
        manifest["publish_result"] = {"published": False, "reason": "dry_run"}
    elif args.public_image_url:
        try:
            manifest["publish_result"] = publish_to_instagram(args.public_image_url, caption, fmt)
        except urllib.error.URLError as exc:
            manifest["publish_result"] = {"published": False, "reason": str(exc)}
    else:
        manifest["publish_result"] = {
            "published": False,
            "reason": "Assets staged locally; set --public-image-url plus IG_ACCESS_TOKEN and IG_USER_ID to publish live.",
        }

    meta_path = out_dir / "manifest.json"
    meta_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
