import json
import unittest
from types import SimpleNamespace

from headings import Track
from replay import normalize


class TestReplay(unittest.TestCase):
    def setUp(self):
        self.info = {"info": {"changelist": 42}, "header": {
            "levels": [{"name": "Demo"}], "guid": "private-guid"}}
        self.state = SimpleNamespace(
            time=90,
            endgame_stats=[
                dict(name="private-a", team=0, tank="Bush", damage=43, blocked=12, partyId="private-party"),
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

    def test_directions_of_hull_and_gun(self):
        self.state.movement_samples[99] = [(1, (100, 0, 0), (0, 40, 0)), (10, (200, -30, 0), (0, 90, 0))]
        self.state.turrets = {99: [(5, -20)]}
        match = normalize(self.info, self.state)
        self.assertEqual([p["headings"] for p in match["players"]], [[
            dict(t=1, hull=40, gun=40), dict(t=5, hull=40, gun=20), dict(t=10, hull=90, gun=70)], []])

    def test_scoreboard_totals_are_kept_or_unknown(self):
        first, second = normalize(self.info, self.state)["players"]
        self.assertEqual((first["blocked"], first["assist"]), (12, None))
        self.assertEqual((second["blocked"], second["assist"]), (None, None))

    def test_unknowns_stay_unknown(self):
        self.state.avatar_links.append((8, 44, 99))
        self.state.death_events = [dict(t=18, victim="private-b")]
        match = normalize(self.info, self.state)
        self.assertEqual(match["players"][0]["positions"], [])
        self.assertEqual(match["deaths"], [dict(t=18, victim="p2", killer=None, x=None, y=None)])

    def test_long_track_reaches_the_end(self):
        track = Track()
        for i in range(60_000):
            track.append((i / 30, (i, 0, 0)))
        self.assertLess(len(track), 5000)
        self.assertEqual(track[0][0], 0)
        self.assertGreater(track[-1][0], 1999)
        self.assertEqual(track, sorted(track))

    def test_shell_does_not_hide_the_tank_it_hits(self):
        self.state.avatar_links.append((8, 44, 99))
        self.state.channel_opens = [
            {"actorGuid": 44, "archetypePath": "Default__BP_Ammunition_Leech_C"}]
        match = normalize(self.info, self.state)
        self.assertEqual(len(match["players"][0]["positions"]), 2)

    def test_wreck_locates_a_death(self):
        def location(*wrecks):
            self.state.death_events = [dict(t=20, victim="private-a")]
            self.state.channel_opens = [
                {"actorGuid": 99, "archetypePath": "Default__BP_Vanguard_Proxy_C"},
                *({"actorGuid": 200 + i, "time": t, "location": (700, 100, 0),
                   "archetypePath": f"Default__BP_{code}_Destroyed_C"}
                  for i, (t, code) in enumerate(wrecks))]
            death, = normalize(self.info, self.state)["deaths"]
            return death["x"], death["y"]
        self.assertEqual(location((19.6, "Vanguard")), (7, 1))
        self.assertEqual(location((19.6, "Bush")), (None, None))
        self.assertEqual(location((25, "Vanguard")), (None, None))
        self.assertEqual(location((19.6, "Vanguard"), (20, "Vanguard")), (None, None))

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
