import unittest
from types import SimpleNamespace

from combat import health, hits


class TestCombat(unittest.TestCase):
    def setUp(self):
        still = lambda x, y: [dict(t=t, x=x, y=y) for t in range(20)]
        self.players = [dict(id="p1", team=0, positions=still(0, 0)),
                        dict(id="p2", team=1, positions=still(90, 0)),
                        dict(id="p3", team=0, positions=still(0, 50))]
        self.readings = [dict(t=0, player="p2", hp=1000), dict(t=10.1, player="p2", hp=700)]
        self.pawns = {51: "p1", 52: "p2", 53: "p3"}

    def shot(self, pawn=51, t=10, x=0, y=0, dx=1, dy=0):
        return dict(pawn=pawn, t=t, x=x, y=y, dx=dx, dy=dy, speed=900)

    def named(self, *shots):
        row, = hits(SimpleNamespace(shots=shots), self.players, self.readings, self.pawns)
        self.assertEqual((row["victim"], row["amount"]), ("p2", 300))
        return row["shooter"]

    def test_flight_path_names_the_shooter(self):
        self.assertEqual(self.named(self.shot()), "p1")

    def test_unclear_shots_stay_unnamed(self):
        self.assertIsNone(self.named())
        self.assertIsNone(self.named(self.shot(t=9)))
        self.assertIsNone(self.named(self.shot(dx=-1)))
        self.assertIsNone(self.named(self.shot(y=10)))
        self.assertIsNone(self.named(self.shot(pawn=52)))
        self.assertIsNone(self.named(self.shot(), self.shot(pawn=53, y=1)))

    def test_hidden_target_and_healing(self):
        self.players[1]["positions"] = []
        self.assertIsNone(self.named(self.shot()))
        self.readings.append(dict(t=12, player="p2", hp=800))
        self.assertEqual(len(hits(SimpleNamespace(), self.players, self.readings, {})), 1)

    def test_reused_channel_keeps_players_apart(self):
        state = SimpleNamespace(
            player_identity={1: dict(actorGuid=7, name="a", **{"class": "BP_TyrPlayerState_C"})},
            channel_opens=[dict(ch=3, time=0, actorGuid=7), dict(ch=3, time=5, actorGuid=8)],
            attr_samples=[(t, 3, "TyrAttributeSetHealth", h, "CurrentValue", 900.0)
                          for t, h in ((1, 3), (2, 1), (6, 3))])
        self.assertEqual(health(state, {"a": "p1"}), [dict(t=1, player="p1", hp=900)])
