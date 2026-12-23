"""Local ZIP round trips against real Launcher rows; files stay in a temporary folder."""
import io
import json
import os
import runpy
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

SCRIPTS = Path(__file__).parent
MODULE = runpy.run_path(str(SCRIPTS / "package-wotv-edit-pack.py"))



class PackageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        FIXTURE = runpy.run_path(str(SCRIPTS / "test-wotv-edit-pack.py"))["Checker"]
        FIXTURE.setUpClass()
        cls.fixture = FIXTURE()
        cls.baseline = FIXTURE.b
        cls.expected = FIXTURE.b.fingerprint

    def test_real_pack_zip_has_one_exact_json(self):
        pack = self.fixture.tifa()
        raw = json.dumps(pack, indent=2).encode()
        result, errors = MODULE["build"](raw, self.baseline, self.expected)
        self.assertEqual(errors, [])
        with zipfile.ZipFile(io.BytesIO(result)) as archive:
            self.assertEqual(archive.namelist(), ["edit-pack.json"])
            self.assertEqual(archive.read("edit-pack.json"), raw)
            self.assertEqual(MODULE["CHECKER"]["validate"](json.loads(archive.read("edit-pack.json")), self.baseline), [])
        self.assertEqual(self.baseline.rows["Skill", "SK_FF7_TIFA_M_2"]["range_l"], 1)

    def test_fail_closed(self):
        pack = self.fixture.tifa()
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            MODULE["build"](json.dumps(pack).encode(), self.baseline, "0" * 64)
        result, errors = MODULE["build"](json.dumps(self.fixture.empty()).encode(), self.baseline, self.expected)
        self.assertIsNone(result)
        self.assertTrue(errors)
        pack["changes"] = [dict(table="Unit", iname="UN_PRS5_P_JOKT", field="/status/0/hp", before=0, after=100)]
        pack["new_rows"].append(dict(table="Shop", iname="SHOP_TEST", copy_of="SHOP_A"))
        result, errors = MODULE["build"](json.dumps(pack).encode(), self.baseline, self.expected)
        self.assertIsNone(result)
        self.assertIn("new_row", {e["code"] for e in errors})
        self.assertIn("stale_before", {e["code"] for e in errors})

    def test_cli_does_not_overwrite(self):
        launcher = os.environ["WOTV_CHECKER_LAUNCHER"]
        english = os.environ.get("WOTV_CHECKER_ENGLISH")
        with tempfile.TemporaryDirectory(prefix="workbench-handoff-qa-") as tmp:
            root = Path(tmp)
            pack = root / "fixture.json"
            pack.write_text(json.dumps(self.fixture.tifa()), encoding="utf-8")
            out = root / "fixture.zip"
            cmd = [sys.executable, str(SCRIPTS / "package-wotv-edit-pack.py"),
                   "--launcher", launcher, "--expect-baseline", self.expected]
            if english:
                cmd += ["--english", english]
            def run(output):
                return subprocess.run(cmd+[str(pack),str(output)],capture_output=True,text=True)
            protected = Path(launcher) / "workbench-qa-must-not-exist.zip"
            r = run(protected)
            self.assertEqual(r.returncode, 2, r.stdout)
            self.assertIn("outside Tactician Launcher", r.stdout)
            r = run(out)
            self.assertEqual(r.returncode, 0, r.stdout)
            original = out.read_bytes()
            r = run(out)
            self.assertEqual(r.returncode, 2, r.stdout)
            self.assertEqual(out.read_bytes(), original)


if __name__ == "__main__":
    unittest.main(verbosity=2)
