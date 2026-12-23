"""What an export does after the game data was updated. Synthetic rows only."""
import runpy
import unittest
from pathlib import Path
from types import SimpleNamespace

M = runpy.run_path(str(Path(__file__).with_name("workbench-review-zip-stdin.py")))
notice, TABLE = M["game_update_notice"], M["MASTER"] + "Skill.json"
ROW = {"table": "Skill", "copy_of": "SK_A", "iname": "SK_A1"}


def game(digest, **rows):
    return SimpleNamespace(files={TABLE: digest}, rows={("Skill", k): v for k, v in rows.items()})


class GameUpdate(unittest.TestCase):
    pinned = {TABLE: "old"}
    before = {"Skill:SK_A": {"iname": "SK_A", "eff_val": 1}}

    def test_same_data_says_nothing(self):
        self.assertEqual(notice(self.pinned, game("old"), None, [ROW]), "")

    def test_unrelated_update_names_no_record(self):
        text = notice(self.pinned, game("new", SK_A={"iname": "SK_A", "eff_val": 1}), self.before, [ROW])
        self.assertIn("updated", text)
        self.assertNotIn("SK_A", text)

    def test_changed_source_is_named(self):
        self.assertIn("Skill SK_A", notice(self.pinned, game("new", SK_A={"iname": "SK_A", "eff_val": 2}), self.before, [ROW]))

    def test_removed_source_and_old_page_are_refused(self):
        with self.assertRaises(RuntimeError):
            notice(self.pinned, game("new"), self.before, [ROW])
        with self.assertRaises(RuntimeError):
            notice(self.pinned, game("new", SK_A={}), None, [ROW])

    def test_new_record_without_source_is_skipped(self):
        self.assertNotIn("SK_NEW", notice(self.pinned, game("new"), {}, [{"table": "Skill", "copy_of": None, "iname": "SK_NEW"}]))


if __name__ == "__main__":
    unittest.main()
