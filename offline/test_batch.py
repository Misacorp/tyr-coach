import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

from batch import bundle, convert, outcome, recordings, write_review


class TestBatch(unittest.TestCase):
    def setUp(self):
        self.info = {"info": {"changelist": 1}, "header": {"levels": [{"name": "Demo"}]}}
        self.state = SimpleNamespace(
            time=10.123456, endgame_stats=[dict(name="SecretName", team=0, damage=0),
                                          dict(name="Other", team=1, damage=1)],
            player_identity={1: {"name": "SecretName", "steam_id": "private",
                                 "class": "BP_TyrPlayerState_C", "team_id": 0}},
            avatar_links=[], movement_samples={}, death_events=[],
            team_info={1: dict(teamId=0, health=[(1, 150), (5, 90)]),
                       2: dict(teamId=1, health=[(1, 150), (5, 0)])})

    def test_private_export(self):
        result = bundle([convert(self.info, self.state, 10, "secretname")])
        self.assertNotIn("secretname", json.dumps(result).casefold())
        self.assertNotIn("private", json.dumps(result))
        match, = result["matches"]
        self.assertEqual(match["number"], 10)
        self.assertEqual(match["durationS"], self.state.time)
        self.assertEqual(match["squadSuggestion"]["host"], "p1")
        self.assertEqual(match["outcome"], "win")

    def test_optional_private_roster(self):
        self.info["info"]["changelist"] = 43444
        self.state.player_identity[1]["actorGuid"] = 1
        self.state.endgame_stats[0]["tank"] = "Misleading"
        self.state.avatar_links = [(0, 1, 5)]
        self.state.channel_opens = [{"actorGuid": 5, "archetypePath": "Default__BP_Bush_C"}]
        private = convert(self.info, self.state, 10, "secretname", include_roster=True)
        result = bundle([private])
        self.assertEqual(result["version"], 2)
        self.assertNotIn("private", json.dumps(result))
        roster = result["matches"][0]["roster"]
        self.assertEqual(roster["p1"], {"name": "SecretName", "tank": "Ark"})
        self.assertEqual(roster["p2"], {"name": "Other", "tank": None})
        standard = convert(self.info, self.state, 10, "secretname")
        self.assertNotIn("roster", standard[1])
        with self.assertRaises(ValueError):
            bundle([private, standard])

    def test_date_only_in_the_private_roster(self):
        self.state.channel_opens = []
        self.info["info"]["timestampIso"] = "2026-01-02T10:00:00.123000"
        _, private = convert(self.info, self.state, 1, "secretname", include_roster=True)
        self.assertEqual(private["played"], "2026-01-02T10:00:00")
        _, standard = convert(self.info, self.state, 1, "secretname")
        self.assertNotIn("played", standard)
        self.info["info"]["timestampIso"] = None
        _, undated = convert(self.info, self.state, 1, "secretname", include_roster=True)
        self.assertNotIn("played", undated)

    def test_unknown_build_and_conflicting_tag(self):
        self.state.player_identity[1].update(actorGuid=1, vehicle_tag=15443)
        self.state.channel_opens = []
        def tank():
            _, match = convert(self.info, self.state, 1, "secretname", include_roster=True)
            return match["roster"]["p1"]["tank"]
        self.assertIsNone(tank())
        self.info["info"]["changelist"] = 43444
        self.assertEqual(tank(), "Arbalest")
        self.state.avatar_links = [(0, 1, 5)]
        self.state.channel_opens = [{"actorGuid": 5, "archetypePath": "Default__BP_Bush_C"}]
        self.assertIsNone(tank())

    def test_outcome_requires_evidence(self):
        _, match = convert(self.info, self.state, 1, "secretname")
        match["squadSuggestion"]["host"] = "p2"
        self.assertEqual(outcome(match), "loss")
        match["scoreboard"] = "missing"
        self.assertIsNone(outcome(match))
        match["scoreboard"] = "present"
        match["teamHealth"][-1]["hp"] = 20
        self.assertIsNone(outcome(match))
        match["teamHealth"] = []
        self.assertIsNone(outcome(match))

    def test_identity_conflicts(self):
        with self.assertRaises(ValueError):
            bundle([("a", {}), ("b", {})])
        with self.assertRaises(ValueError):
            convert(self.info, self.state, 1, "unknown")

    def test_order_and_no_clobber(self):
        with TemporaryDirectory() as path:
            folder = Path(path)
            for name in ("Demo10.replay", "Demo2.replay"):
                (folder / name).touch()
            self.assertEqual([x for x, _ in recordings(folder)], [2, 10])
            (folder / "Duplicate02.replay").touch()
            with self.assertRaises(ValueError):
                recordings(folder)
            write_review({"version": 1}, folder)
            with self.assertRaises(FileExistsError):
                write_review({"version": 1, "matches": []}, folder)
            self.assertEqual(json.loads((folder / "Review.tyr.json").read_text()), {"version": 1})
