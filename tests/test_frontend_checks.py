import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class FrontendQualityGatesTests(unittest.TestCase):
    """Runs scripts/check_frontend.py as part of unittest discovery / make test."""

    def test_frontend_i18n_es2018_assets_and_copy_gates(self) -> None:
        res = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "check_frontend.py")],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        self.assertEqual(
            res.returncode,
            0,
            f"Frontend quality gates failed:\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}",
        )


if __name__ == "__main__":
    unittest.main()
