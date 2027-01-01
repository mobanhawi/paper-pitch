"""Unit tests for the offline-first Egyptian player ETL pipeline."""

from __future__ import annotations

import gzip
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
    pack_catalog_v2,
    unpack_catalog_json,
)


def load_disk_catalog() -> list[dict]:
    raw = json.loads((ROOT / "public" / "players.min.json").read_text(encoding="utf-8"))
    return unpack_catalog_json(raw)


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
        self.assertGreaterEqual(len(players), 2620)

        # Low-minute prospect from CSV must be excluded
        ids = {p["id"] for p in players}
        self.assertNotIn("youth_bench_prospect", ids)

        # All 5 required eras covered
        eras = {p.get("era") for p in players}
        for required_era in ("classic", "90s", "2000s", "2010s", "modern"):
            self.assertIn(required_era, eras)

        # Every player carries calibrated ovr, att, def, scope, preferredStyle, stats, aliases, and 6 extended sim stats
        valid_styles = {"high_press", "counter_attack", "all_out_attack", "park_the_bus", "balanced"}
        for p in players:
            self.assertIn("ovr", p)
            self.assertIn("att", p)
            self.assertIn("def", p)
            self.assertIn("scope", p)
            self.assertIn(p.get("preferredStyle"), valid_styles)
            self.assertIn("stats", p)
            self.assertEqual(set(p["stats"].keys()), {"g", "a", "apps"})
            self.assertIsInstance(p["aliases"], list)
            for ext_key in ("sta", "cmp", "set", "aer", "vis", "wrk"):
                self.assertIn(ext_key, p, f"Player {p['name']} missing extended stat {ext_key}")
                self.assertGreaterEqual(p[ext_key], 30, f"{p['name']} {ext_key}={p[ext_key]} < 30")
                self.assertLessEqual(p[ext_key], 99, f"{p['name']} {ext_key}={p[ext_key]} > 99")

        # Built artifact on disk matches valid packed v2 JSON and is byte-for-byte idempotent
        catalog_path = ROOT / "public" / "players.min.json"
        raw_bytes = catalog_path.read_bytes()
        gz_bytes = gzip.compress(raw_bytes, compresslevel=9)
        self.assertLess(len(raw_bytes), 450 * 1024, f"packed players.min.json too large: {len(raw_bytes)} bytes")
        self.assertLess(len(gz_bytes), 160 * 1024, f"gzipped players.min.json too large: {len(gz_bytes)} bytes")
        expected_compact = json.dumps(pack_catalog_v2(players), ensure_ascii=False, separators=(",", ":"))
        self.assertEqual(raw_bytes.decode("utf-8"), expected_compact)

        disk_raw = json.loads(raw_bytes.decode("utf-8"))
        self.assertEqual(disk_raw.get("v"), 2)
        disk_players = unpack_catalog_json(disk_raw)
        self.assertEqual(len(disk_players), len(players))
        by_name = {p["name"]: p for p in disk_players}
        for star in (
            "Mohamed Salah",
            "Mohamed Aboutrika",
            "Ahmed Sayed Zizo",
            "Emam Ashour",
            "Mahmoud El-Khatib",
            "Juninho Pernambucano",
            "Yassine Bounou",
            "Salem Al-Dawsari",
            "Franco Mastantuono",
        ):
            self.assertIn(star, by_name)
        self.assertEqual(by_name["Juninho Pernambucano"]["set"], 99)
        self.assertGreaterEqual(by_name["Lionel Messi"]["vis"], 98)

        # Foreign club icons present & nationality fixes applied
        for foreign_icon in (
            "Gilberto",
            "Flávio Amado",
            "Ferjani Sassi",
            "Emmanuel Amuneke",
            "Felix Aboagye",
            "Junior Ajayi",
            "Walid Azaro",
            "Aliou Dieng",
            "Badr Benoun",
            "Percy Tau",
            "Reda Slim",
            "Yahya Attiyat Allah",
            "Mohamed Ali Ben Romdhane",
            "Seifeddine Jaziri",
            "Hamza Mathlouthi",
        ):
            self.assertIn(foreign_icon, by_name, f"Missing foreign icon: {foreign_icon}")
        self.assertEqual(by_name["Achraf Dari"]["nation"], "Morocco")

        # Classic legends no longer mis-tagged as 2000s
        for classic_legend in (
            "Hassan El-Shazly",
            "Mokhtar El-Tetsh",
            "Rifaat El-Fanagily",
            "Hamada Emam",
            "Ali Abou Greisha",
            "Ibrahim Youssef",
            "Taher Abouzeid",
            "Pelé",
            "Diego Maradona",
            "Johan Cruyff",
        ):
            self.assertEqual(by_name[classic_legend]["era"], "classic", f"{classic_legend} should be classic")

        # Calibrated OVR scale checks
        self.assertEqual(by_name["Mohamed Salah"]["ovr"], 91)
        self.assertEqual(by_name["Mahmoud El-Khatib"]["ovr"], 91)
        self.assertEqual(by_name["Mohamed Aboutrika"]["ovr"], 90)
        self.assertEqual(by_name["Omar Marmoush"]["ovr"], 86)
        self.assertIn(by_name["Ahmed Sayed Zizo"]["ovr"], (84, 85))
        self.assertIn(by_name["Emam Ashour"]["ovr"], (84, 85))
        self.assertLessEqual(by_name["Mahmoud Kahraba"]["ovr"], 81)

    def test_no_duplicates_and_balanced_egypt_eras(self) -> None:
        from collections import Counter
        import unicodedata

        def norm_en(text: str) -> str:
            decomposed = unicodedata.normalize("NFD", text)
            stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
            return re.sub(r"[^a-z0-9]+", " ", stripped.lower()).strip()

        disk_players = load_disk_catalog()

        id_counts = Counter(p["id"] for p in disk_players)
        dup_ids = [k for k, v in id_counts.items() if v > 1]
        self.assertEqual(dup_ids, [], f"Duplicate player IDs found: {dup_ids}")

        name_counts = Counter(norm_en(p["name"]) for p in disk_players)
        dup_names = [k for k, v in name_counts.items() if v > 1]
        self.assertEqual(dup_names, [], f"Duplicate normalized names found: {dup_names}")

        # Strict Egypt NT / Al Ahly / Zamalek pool
        egypt_pool = [
            p
            for p in disk_players
            if p["nation"] == "Egypt"
            or "al ahly" in p["club"].lower()
            or "zamalek" in p["club"].lower()
        ]
        self.assertGreaterEqual(len(egypt_pool), 220, f"Egypt/Ahly/Zamalek pool too small: {len(egypt_pool)}")

        era_counts = Counter(p["era"] for p in egypt_pool)
        for era in ("classic", "90s", "2000s", "2010s", "modern"):
            self.assertGreaterEqual(era_counts[era], 20, f"Era '{era}' has only {era_counts[era]} players (< 20)")

    def test_all_players_have_arabic_name_ar(self) -> None:
        ar_re = re.compile(r"[\u0600-\u06ff]")
        disk_players = load_disk_catalog()
        self.assertGreaterEqual(len(disk_players), 2000)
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

    def test_multi_era_variants_share_wiki_and_stay_compact(self) -> None:
        from collections import Counter

        catalog_path = ROOT / "public" / "players.min.json"
        raw_bytes = catalog_path.read_bytes()
        self.assertLess(len(raw_bytes), 450 * 1024, f"players.min.json too large: {len(raw_bytes)} bytes")

        disk_players = unpack_catalog_json(json.loads(raw_bytes.decode("utf-8")))
        id_counts = Counter(p["id"] for p in disk_players)
        dup_ids = [k for k, v in id_counts.items() if v > 1]
        self.assertEqual(dup_ids, [], f"Duplicate player IDs found: {dup_ids}")

        by_id = {p["id"]: p for p in disk_players}
        valid_eras = {"classic", "90s", "2000s", "2010s", "modern"}
        for p in disk_players:
            self.assertIn(p["era"], valid_eras)

        groups = {
            "Lionel Messi": ("Lionel_Messi", ("messi", "messi_barca_2012", "messi_wc_2022")),
            "Cristiano Ronaldo": ("Cristiano_Ronaldo", ("ronaldo", "ronaldo_rm_2017", "ronaldo_utd_2008")),
            "Mohamed Salah": ("Mohamed_Salah", ("salah", "salah_roma_2016")),
            "Hossam Hassan": ("Hossam_Hassan", ("hossam_hassan", "hossam_ahly_90s", "hossam_zamalek_00s")),
        }
        for label, (expected_wiki, variant_ids) in groups.items():
            cards = [by_id[vid] for vid in variant_ids]
            self.assertEqual(len({c["id"] for c in cards}), len(variant_ids), f"{label} variant IDs must be distinct")
            self.assertTrue(
                all(c.get("wiki") == expected_wiki for c in cards),
                f"{label} variants must share wiki={expected_wiki}: {[(c['id'], c.get('wiki')) for c in cards]}",
            )
            self.assertEqual(len({c["club"] for c in cards}), len(variant_ids), f"{label} variants must differ by club")
            self.assertGreaterEqual(len({c["era"] for c in cards}), 2, f"{label} variants must span multiple eras")
            self.assertGreaterEqual(len({c["ovr"] for c in cards}), 2, f"{label} variants must have distinct OVRs")

        # Spot-check all curated era variants loaded with matching wiki keys and distinct ratings
        variants_src = json.loads((ROOT / "scripts" / "data" / "era_variants.json").read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(variants_src), 28)
        for v in variants_src:
            self.assertIn(v["id"], by_id, f"Era variant missing from catalog: {v['id']}")
            self.assertEqual(by_id[v["id"]].get("wiki"), v["wiki"])
            self.assertEqual(by_id[v["id"]]["ovr"], v["ovr"])
            self.assertEqual(by_id[v["id"]]["era"], v["era"])
            self.assertEqual(by_id[v["id"]]["club"], v["club"])


if __name__ == "__main__":
    unittest.main()
