"""Unit tests for the El Gasoos (الجاسوس) Egyptian pop-culture catalog."""

from __future__ import annotations

import json
import re
import sys
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "src"))

from build_gasoos_catalog import (  # noqa: E402
    CELEB_KEYS,
    MIN_JSON_PATH,
    OPTIONAL_CELEB_KEYS,
    PACK_KEYS,
    PACK_MINIMUMS,
    SOURCE_PATH,
    VALID_ERAS,
    check_non_leakage,
    normalize_ar,
    normalize_en,
)
from gasoos_catalog import GASOOS_CELEBRITIES, GASOOS_PACKS  # noqa: E402

ARABIC_RE = re.compile(r"[\u0600-\u06FF]")
SNAKE_CASE_RE = re.compile(r"^[a-z0-9]+(?:_[a-z0-9]+)*$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


class GasoosCatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.source_data = json.loads(SOURCE_PATH.read_text(encoding="utf-8"))
        cls.min_raw = MIN_JSON_PATH.read_text(encoding="utf-8")
        cls.min_data = json.loads(cls.min_raw)

    def test_total_count_and_pack_minimums(self) -> None:
        self.assertGreaterEqual(len(GASOOS_CELEBRITIES), 500)
        self.assertEqual(len(GASOOS_PACKS), 9)
        counts = Counter(entry["pack"] for entry in GASOOS_CELEBRITIES)
        self.assertEqual(set(counts.keys()), set(PACK_MINIMUMS.keys()))
        for pack_id, minimum in PACK_MINIMUMS.items():
            with self.subTest(pack=pack_id):
                self.assertGreaterEqual(counts[pack_id], minimum)

    def test_pack_schema_and_distinct_visuals(self) -> None:
        seen_ids: set[str] = set()
        seen_accents: set[str] = set()
        seen_icons: set[str] = set()
        for pack in GASOOS_PACKS:
            self.assertEqual(set(pack.keys()), PACK_KEYS)
            for key in PACK_KEYS:
                self.assertIsInstance(pack[key], str)
                self.assertTrue(pack[key].strip())
            self.assertRegex(pack["accent"], HEX_COLOR_RE)
            self.assertRegex(pack["titleAr"], ARABIC_RE)
            self.assertNotIn(pack["id"], seen_ids)
            self.assertNotIn(pack["accent"].lower(), seen_accents)
            self.assertNotIn(pack["icon"], seen_icons)
            seen_ids.add(pack["id"])
            seen_accents.add(pack["accent"].lower())
            seen_icons.add(pack["icon"])

    def test_celebrity_schema_types_and_arabic_fields(self) -> None:
        valid_packs = set(PACK_MINIMUMS.keys())
        for entry in GASOOS_CELEBRITIES:
            cid = entry.get("id")
            with self.subTest(id=cid):
                self.assertEqual(set(entry.keys()) - OPTIONAL_CELEB_KEYS, CELEB_KEYS)
                self.assertIsInstance(cid, str)
                self.assertRegex(cid, SNAKE_CASE_RE)

                if "photo" in entry:
                    photo = entry["photo"]
                    self.assertIsInstance(photo, str)
                    self.assertTrue(photo.startswith("/assets/gasoos/stars/"), photo)
                    self.assertTrue(photo.endswith(".webp"), photo)
                    photo_path = ROOT / "public" / photo.lstrip("/")
                    self.assertTrue(photo_path.is_file(), f"Missing photo file: {photo_path}")
                    self.assertGreater(photo_path.stat().st_size, 0, f"Empty photo file: {photo_path}")

                for str_key in ("name", "nameAr", "pack", "era", "hintEn", "hintAr", "vibeTagEn", "vibeTagAr"):
                    self.assertIsInstance(entry[str_key], str)
                    self.assertTrue(entry[str_key].strip())

                for ar_key in ("nameAr", "hintAr", "vibeTagAr"):
                    self.assertRegex(entry[ar_key], ARABIC_RE)

                aliases = entry["aliases"]
                self.assertIsInstance(aliases, list)
                self.assertGreaterEqual(len(aliases), 1)
                for alias in aliases:
                    self.assertIsInstance(alias, str)
                    self.assertTrue(alias.strip())

                self.assertIn(entry["pack"], valid_packs)
                self.assertIn(entry["era"], VALID_ERAS)
                self.assertIs(type(entry["difficulty"]), int)
                self.assertIn(entry["difficulty"], (1, 2, 3))

                # Concise 3-8 word hints & short tags
                self.assertTrue(3 <= len(entry["hintEn"].split()) <= 8, entry["hintEn"])
                self.assertTrue(3 <= len(entry["hintAr"].split()) <= 8, entry["hintAr"])
                self.assertLessEqual(len(entry["vibeTagEn"].split()), 3, entry["vibeTagEn"])
                self.assertLessEqual(len(entry["vibeTagAr"].split()), 3, entry["vibeTagAr"])

    def test_no_duplicate_ids_names_or_arabic_names(self) -> None:
        ids = [entry["id"] for entry in GASOOS_CELEBRITIES]
        names = [normalize_en(entry["name"]) for entry in GASOOS_CELEBRITIES]
        names_ar = [normalize_ar(entry["nameAr"]) for entry in GASOOS_CELEBRITIES]

        self.assertEqual(len(ids), len(set(ids)), "Duplicate celebrity IDs found")
        self.assertEqual(len(names), len(set(names)), "Duplicate English names found")
        self.assertEqual(len(names_ar), len(set(names_ar)), "Duplicate Arabic names found")

    def test_hints_do_not_leak_names_or_distinctive_tokens(self) -> None:
        leak_errors: list[str] = []
        for entry in GASOOS_CELEBRITIES:
            leak_errors.extend(check_non_leakage(entry))
        self.assertEqual(leak_errors, [], "\n".join(leak_errors))

    def test_outputs_are_in_exact_sync_and_minified(self) -> None:
        self.assertNotIn("\n", self.min_raw, "celebrities.min.json must be minified")
        self.assertEqual(self.min_data, self.source_data)
        self.assertEqual(GASOOS_PACKS, self.min_data["packs"])
        self.assertEqual(GASOOS_CELEBRITIES, self.min_data["celebrities"])
        self.assertEqual(GASOOS_PACKS, self.source_data["packs"])
        self.assertEqual(GASOOS_CELEBRITIES, self.source_data["celebrities"])


if __name__ == "__main__":
    unittest.main()
