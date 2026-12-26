import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class CalibrationCaptureTest(unittest.TestCase):
    def test_incomplete_capture_preserves_existing_report(self):
        script = Path(__file__).with_name("measure-reference-calibration.py")
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            report = folder / "pitch-results.csv"
            report.write_text("previous measurements\n")

            for count in (0, 1):
                with self.subTest(count=count):
                    if count:
                        (folder / "one.json").write_text("{}")
                    result = subprocess.run(
                        [sys.executable, script, folder], capture_output=True, text=True
                    )
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(f"found {count}", result.stderr)
                    self.assertEqual(report.read_text(), "previous measurements\n")
