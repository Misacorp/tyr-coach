import unittest

from aim import aim, blocked, facing, side

PLAYERS = [{"id": f"p{n}", "team": n > 2, "positions": [{"t": i / 2, "x": 100, "y": 0} for i in range(80)]}
           for n in (1, 2, 3)]
TURNS = {"p1": [(i / 2, 180) for i in range(80)]}


def shell(player="p3", dy=0):
    # Travels 100 m along the x axis at 200 m/s and arrives at t = 10.
    return {"t": 9.5, "player": player, "x": 0, "y": 0, "dx": 1, "dy": dy, "speed": 200}


def loss(t=10.15, source="shell", shooter=None):
    return {"t": t, "victim": "p1", "amount": 90, "source": source, "shooter": shooter,
            "x": 0 if shooter else None, "y": 0 if shooter else None}


class AimTest(unittest.TestCase):
    def test_side_is_seen_from_the_driver(self):
        # The hull points at 180 degrees. A shell flying along 0 meets its front.
        self.assertEqual(side(TURNS["p1"], 10, 0), 0)
        self.assertEqual(abs(side(TURNS["p1"], 10, 180)), 180)
        self.assertEqual(side(TURNS["p1"], 10, 90), 90)
        self.assertEqual(side(TURNS["p1"], 10, -90), -90)

    def test_facing_turns_the_short_way_and_needs_fresh_samples(self):
        self.assertAlmostEqual(facing([(1, 350), (2, 10)], 1.5) % 360, 0)
        self.assertIsNone(facing([(1, 350)], 9))
        self.assertIsNone(side([], 1, 0))

    def test_uses_the_impact_before_the_loss(self):
        row, = aim([loss()], {"p1": [(3, 45), (10, 90)]}, TURNS, PLAYERS)
        self.assertEqual((row["heading"], row["side"]), (90, 90))

    def test_falls_back_to_the_launch_point(self):
        row, = aim([loss(shooter="p3")], {}, TURNS, PLAYERS)
        self.assertEqual((row["heading"], row["side"]), (0, 0))
        row, = aim([loss()], {}, TURNS, PLAYERS)
        self.assertEqual((row["heading"], row["side"]), (None, None))

    def test_fire_and_crashes_have_no_side(self):
        row, = aim([loss(source="fire")], {"p1": [(10, 90)]}, TURNS, PLAYERS)
        self.assertIsNone(row["side"])

    def stopped(self, hits=(), modules=(), readings=(), deaths=(), shots=(), impacts=((10, 0),)):
        return blocked({"p1": list(impacts)}, TURNS, hits, modules, readings, deaths, PLAYERS, shots)

    def test_impact_without_loss_is_blocked(self):
        row, = self.stopped(shots=[shell()])
        self.assertEqual((row["shooter"], row["side"], row["fired"]), ("p3", 0, 9.5))
        self.assertEqual(len(self.stopped(impacts=[(10, 0), (10.02, 0)])), 1)
        self.assertIsNone(self.stopped()[0]["shooter"])

    def test_any_effect_explains_the_impact(self):
        self.assertEqual(self.stopped(hits=[loss()]), [])
        self.assertEqual(self.stopped(modules=[{"player": "p1", "t": 10}]), [])
        self.assertEqual(self.stopped(readings=[{"player": "p1", "t": 9, "hp": 50}, {"player": "p1", "t": 10, "hp": 150}]), [])
        self.assertEqual(self.stopped(deaths=[{"victim": "p1", "t": 10}]), [])

    def test_slow_regeneration_does_not_explain_it(self):
        ticks = [{"player": "p1", "t": 9 + n / 10, "hp": 50 + 3 * n} for n in range(20)]
        self.assertEqual(len(self.stopped(readings=ticks)), 1)

    def test_later_loss_does_not_explain_it(self):
        self.assertEqual(len(self.stopped(hits=[loss(11)])), 1)

    def test_friendly_shells_are_left_out(self):
        self.assertEqual(self.stopped(shots=[shell("p2")]), [])


if __name__ == "__main__":
    unittest.main()
