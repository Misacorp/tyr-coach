import json
import unittest
from types import SimpleNamespace

from replay import normalize


class TestReplay(unittest.TestCase):
    def setUp(self):
        self.info = {"info": {"changelist": 42}, "header": {
            "levels": [{"name": "Demo"}], "guid": "private-guid"}}
        self.state = SimpleNamespace(
            time=90,
            endgame_stats=[
                dict(name="private-a", team=0, tank="Bush", damage=43, partyId="private-party"),
                dict(name="private-b", team=1, tank=None, damage=None)],
            player_identity={17: {"class": "BP_TyrPlayerState_C", "actorGuid": 33,
                                  "name": "private-a", "steam_id": "private-id"}},
            avatar_links=[(0, 33, 99)],
            movement_samples={99: [(10, (200, -30, 0), (), (), False),
                                   (1, (100, 0, 0), (), (), False)]},
            death_events=[dict(t=20, victim="private-b", killer="private-a",
                               deathLocation=(350, -60, 0))],
            team_info={34: dict(teamId=0, health=[(1, 150), (17, 100)])})

    def test_projection(self):
        match = normalize(self.info, self.state)
        self.assertNotIn("private", json.dumps(match))
        self.assertEqual(match["players"][0]["positions"],
                         [dict(t=1, x=1, y=0), dict(t=10, x=2, y=-0.3)])
        self.assertEqual(match["players"][1]["positions"], [])
        self.assertEqual(match["deaths"], [dict(t=20, victim="p2", killer="p1", x=3.5, y=-0.6)])
        self.assertEqual(match["teamHealth"][-1], dict(t=17, team=0, hp=100))

    def test_unknowns_stay_unknown(self):
        self.state.avatar_links.append((8, 44, 99))
        self.state.death_events = [dict(t=18, victim="private-b")]
        match = normalize(self.info, self.state)
        self.assertEqual(match["players"][0]["positions"], [])
        self.assertEqual(match["deaths"], [dict(t=18, victim="p2", killer=None, x=None, y=None)])

    def test_scoreboard_fallback(self):
        self.state.endgame_stats = []
        self.state.player_identity[17]["team_id"] = 0
        self.state.player_identity[18] = {
            "class": "BP_PlayerRecord_C", "name": "private-b", "team_id": 1}
        self.state.player_identity[19] = {
            "class": "BP_PlayerRecord_C", "name": "private-a", "team_id": 0}
        match = normalize(self.info, self.state)
        self.assertEqual(match["scoreboard"], "missing")
        self.assertNotIn("private", json.dumps(match))
        self.assertEqual([p["team"] for p in match["players"]], [0, 1])
        self.assertTrue(all(p["damage"] is None and p["tank"] is None
                            for p in match["players"]))
        self.assertEqual(len(match["players"][0]["positions"]), 2)
        self.assertEqual(match["deaths"][0]["victim"], "p2")
        self.assertEqual(len(match["teamHealth"]), 2)

    def test_partial_scoreboard(self):
        self.state.endgame_stats.pop()
        self.state.player_identity[18] = {
            "class": "BP_PlayerRecord_C", "name": "private-b", "team_id": 1}
        self.state.death_events.append(dict(t=21, victim="private-unknown"))
        match = normalize(self.info, self.state)
        self.assertEqual(match["scoreboard"], "partial")
        self.assertEqual([p["damage"] for p in match["players"]], [43, None])
        self.assertEqual(len(match["deaths"]), 1)

    def test_reappearing_vehicle(self):
        self.state.avatar_links.extend([(5, 33, 0), (12, 33, 98)])
        self.state.movement_samples[98] = [(11, (0, 0, 0)), (13, (300, 200, 0))]
        match = normalize(self.info, self.state)
        self.assertEqual(match["players"][0]["positions"],
                         [dict(t=1, x=1, y=0), dict(t=13, x=3, y=2)])

    def test_conflicting_team(self):
        self.state.player_identity[17]["team_id"] = 1
        with self.assertRaises(ValueError):
            normalize(self.info, self.state)

    def test_bad_scoreboard(self):
        for rows in [[], self.state.endgame_stats[:1] * 2]:
            self.state.endgame_stats = rows
            with self.assertRaises(ValueError):
                normalize(self.info, self.state)

    def test_invalid_time(self):
        for t in [float("nan"), -1, 100, True]:
            self.state.death_events[0]["t"] = t
            with self.assertRaises(ValueError):
                normalize(self.info, self.state)


if __name__ == "__main__":
    unittest.main()
