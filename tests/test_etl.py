"""Unit tests for the offline-first Egyptian player ETL pipeline."""

from __future__ import annotations

import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_players import (  # noqa: E402
    MIN_MINUTES_FLOOR,
    build_players,
    calibrate_epl_csv_row,
)


class PlayerETLTests(unittest.TestCase):
    def test_minutes_floor_filters_low_sample_players(self) -> None:
        low_row = {
            "id": "bench_kid",
            "name": "Bench Kid",
            "name_ar": "بديل",
            "club": "ENPPI",
            "nation": "Egypt",
            "pos": "ST",
            "comp_tier": "EPL_LOW",
            "minutes": str(MIN_MINUTES_FLOOR - 10),
            "apps": "5",
            "goals": "3",
            "assists": "0",
            "clean_sheets": "0",
            "aliases": "",
        }
        self.assertIsNone(calibrate_epl_csv_row(low_row))

    def test_competition_tier_weighting_orders_identical_stats(self) -> None:
        base = {
            "id": "p",
            "name": "Test Star",
            "name_ar": "نجم",
            "club": "Club",
            "nation": "Egypt",
            "pos": "ST",
            "minutes": "2100",
            "apps": "25",
            "goals": "14",
            "assists": "6",
            "clean_sheets": "0",
            "aliases": "Star",
        }
        caf_cl = calibrate_epl_csv_row({**base, "comp_tier": "CAF_CL"})
        epl_low = calibrate_epl_csv_row({**base, "comp_tier": "EPL_LOW"})
        assert caf_cl is not None and epl_low is not None
        self.assertGreater(caf_cl["ovr"], epl_low["ovr"])

    def test_built_catalog_has_all_eras_abroad_and_calibrated_fields(self) -> None:
        players = build_players()
        self.assertGreaterEqual(len(players), 390)

        # Low-minute prospect from CSV must be excluded
        ids = {p["id"] for p in players}
        self.assertNotIn("youth_bench_prospect", ids)

        # All 5 required eras covered
        eras = {p.get("era") for p in players}
        for required_era in ("classic", "90s", "2000s", "2010s", "modern"):
            self.assertIn(required_era, eras)

        # Every player carries calibrated ovr, att, def, scope, stats, aliases
        for p in players:
            self.assertIn("ovr", p)
            self.assertIn("att", p)
            self.assertIn("def", p)
            self.assertIn("scope", p)
            self.assertIn("stats", p)
            self.assertEqual(set(p["stats"].keys()), {"g", "a", "apps"})
            self.assertIsInstance(p["aliases"], list)

        # Built artifact on disk matches valid JSON and has Egyptian stars
        disk_players = json.loads((ROOT / "public" / "players.min.json").read_text(encoding="utf-8"))
        self.assertEqual(len(disk_players), len(players))
        names = {p["name"] for p in disk_players}
        for star in ("Mohamed Salah", "Mohamed Aboutrika", "Ahmed Sayed Zizo", "Emam Ashour", "Mahmoud El-Khatib"):
            self.assertIn(star, names)

    def test_all_players_have_arabic_name_ar(self) -> None:
        ar_re = re.compile(r"[\u0600-\u06ff]")
        disk_players = json.loads((ROOT / "public" / "players.min.json").read_text(encoding="utf-8"))
        self.assertEqual(len(disk_players), 401)
        missing = [p["id"] for p in disk_players if not str(p.get("nameAr") or "").strip()]
        self.assertEqual(missing, [], f"Players missing nameAr: {missing}")
        non_arabic = [p["id"] for p in disk_players if not ar_re.search(str(p.get("nameAr") or ""))]
        self.assertEqual(non_arabic, [], f"Players with non-Arabic nameAr: {non_arabic}")
        # Key international & Egyptian legends sanity check
        by_id = {p["id"]: p["nameAr"] for p in disk_players}
        self.assertEqual(by_id.get("maradona"), "دييجو مارادونا")
        self.assertEqual(by_id.get("ronaldo"), "كريستيانو رونالدو")
        self.assertEqual(by_id.get("di_stefano"), "ألفريدو دي ستيفانو")
        self.assertEqual(by_id.get("salah"), "محمد صلاح")


if __name__ == "__main__":
    unittest.main()
