import json
import os
from pathlib import Path
import stat
from tempfile import TemporaryDirectory
import unittest

from watch import Library, known, landed, save, signature, take


def match(played, number=1, name="Finch", **more):
    return {"number": number, "played": played, "squadSuggestion": {"host": "p1"},
            "roster": {"p1": {"name": name, "tank": None}}, **more}


class TestWatch(unittest.TestCase):
    def setUp(self):
        place = TemporaryDirectory()
        self.addCleanup(place.cleanup)
        self.folder = Path(place.name)
        self.said = []

    def library(self, code="a"):
        return Library(self.folder / "matches", code)

    def drop(self, name, text="x"):
        path = self.folder / name
        path.write_text(text)
        return path

    def run_take(self, library, paths, read, failed=None):
        return take(library, paths, "finch", {} if failed is None else failed,
                    read, self.said.append)

    def test_waits_until_a_copy_is_complete(self):
        path = self.drop("Demo1.replay")
        self.drop("notes.txt")
        os.symlink(path, self.folder / "Link2.replay")
        ready, seen = landed(self.folder, {})
        self.assertEqual(ready, [])
        path.write_text("longer")
        ready, seen = landed(self.folder, seen)
        self.assertEqual(ready, [])
        ready, _ = landed(self.folder, seen)
        self.assertEqual(ready, [path])

    def test_reused_file_name_keeps_both_matches(self):
        library = self.library()
        path = self.drop("Demo3.replay")
        self.assertTrue(self.run_take(library, [path], lambda job: (
            "a", match("2026-01-01T10:00:00", job[0]))))
        # Nothing new, so nothing is read again.
        self.assertFalse(self.run_take(library, [path], self.fail))
        path.write_text("another match")
        self.run_take(library, [path], lambda job: ("a", match("2026-01-01T09:00:00", job[0])))
        self.assertEqual([(m["played"][11:13], m["number"]) for m in library.newest()],
                         [("09", 4), ("10", 3)])

    def test_uploads_without_a_number_get_the_next_one(self):
        library = self.library()
        for hour in ("10", "11"):
            library.add(match(f"2026-01-02T{hour}:00:00", 0), [hour, 1, 1])
        self.assertEqual([m["number"] for m in library.newest()], [1, 2])

    def test_same_match_again_replaces_it(self):
        library = self.library()
        path = self.drop("Demo3.replay", "half")
        self.run_take(library, [path], lambda job: ("a", match("2026-01-01T10:00:00", 3, part=1)))
        path.write_text("whole file")
        self.run_take(library, [path], lambda job: ("a", match("2026-01-01T10:00:00", 3, part=2)))
        only, = library.newest()
        self.assertEqual((only["number"], only["part"]), (3, 2))

    def test_failure_is_named_once_and_never_stops_the_others(self):
        library, failed = self.library(), {}
        good, bad = self.drop("Demo1.replay"), self.drop("Demo2.replay")

        def read(job):
            if job[1] == bad:
                raise RuntimeError("private name")
            return "a", match("2026-01-01T10:00:00")
        self.assertTrue(self.run_take(library, [good, bad], read, failed))
        self.assertIn("RuntimeError", " ".join(self.said))
        self.assertNotIn("private", " ".join(self.said))
        self.assertFalse(self.run_take(library, [good, bad], self.fail, failed))
        bad.write_text("complete now")
        self.assertTrue(self.run_take(library, [good, bad], lambda job: (
            "a", match("2026-01-01T11:00:00", 2)), failed))

    def test_name_shared_by_two_accounts_stops(self):
        paths = [self.drop("Demo1.replay"), self.drop("Demo2.replay")]
        library = self.library()
        with self.assertRaises(ValueError):
            self.run_take(library, paths, lambda job: (
                job[0], match(f"2026-01-01T1{job[0]}:00:00", job[0])))
        self.assertEqual(library.newest(), [])

    def test_undated_recording_is_skipped(self):
        path = self.drop("Demo1.replay")
        row = match("2026-01-01T10:00:00")
        del row["played"]
        self.assertFalse(self.run_take(self.library(), [path], lambda job: ("a", row)))

    def test_library_survives_a_restart_and_a_new_converter(self):
        path = self.drop("Demo1.replay")
        self.run_take(self.library(), [path], lambda job: ("a", match("2026-01-01T10:00:00")))
        again = self.library()
        self.assertEqual(again.host(), "finch")
        self.assertTrue(again.knows(signature(path)))
        self.assertFalse(self.library("b").knows(signature(path)))
        # A match whose recording is gone stays.
        self.assertEqual(len(self.library("b").newest()), 1)

    def test_name_comes_from_the_latest_export(self):
        self.assertIsNone(known(self.folder))
        for age, (name, *people) in enumerate([("Roster.tyr.json", "Old"), ("Roster 2.tyr.json", "Finch"),
                                               ("Roster 3.tyr.json", "Finch", "Rowan")]):
            path = self.drop(name, json.dumps({"matches": [match("x", name=p) for p in people]}))
            os.utime(path, (age, age))
        os.utime(self.drop("Roster 4.tyr.json", "broken"), (9, 9))
        # The broken one and the one with two names are passed over.
        self.assertEqual(known(self.folder), "finch")

    def test_wrong_name_is_explained(self):
        def read(job):
            raise ValueError("private name")
        self.assertFalse(self.run_take(self.library(), [self.drop("Demo1.replay")], read))
        self.assertIn("--host", self.said[-1])

    def test_files_are_private(self):
        path = self.folder / "x.json"
        save(path, json.dumps(1))
        save(path, json.dumps(2))
        self.assertEqual(path.read_text(), "2")
        self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        self.assertEqual([p.name for p in self.folder.iterdir()], ["x.json"])


if __name__ == "__main__":
    unittest.main()
