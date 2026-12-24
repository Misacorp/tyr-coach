import unittest
from types import SimpleNamespace

from contact import contact, read_charges
from replay import hold


def loss(t, amount, source=None, shooter=None):
    return dict(t=t, victim="p1", amount=amount, shooter=shooter, x=None, y=None,
                fired=None, source=source)


def track(xs, step=0.15):
    return [dict(t=round(i * step, 2), x=x, y=0) for i, x in enumerate(xs)]


def players(victim, *rivals):
    return [dict(id="p1", team=0, positions=victim)] + [
        dict(id=f"p{i}", team=1, positions=r) for i, r in enumerate(rivals, 2)]


# Ten metres a second toward a parked tank, in contact after three seconds.
PARKED = track([0] * 40)
FAST = track([max(8, 38 - 1.5 * i) for i in range(40)])


class TestRam(unittest.TestCase):
    def name(self, hit, *rivals, deaths=()):
        row, = contact([hit], players(PARKED, *rivals), [], set(), deaths)
        return row["source"], row["shooter"]

    def test_fast_contact_names_the_rammer(self):
        self.assertEqual(self.name(loss(3, 400), FAST), ("ram", "p2"))
        self.assertEqual(self.name(loss(3, 400, "crash"), FAST), ("ram", "p2"))

    def test_slow_or_distant_tanks_do_not_ram(self):
        self.assertEqual(self.name(loss(3, 400), track([8] * 40)), (None, None))
        self.assertEqual(self.name(loss(1, 400, "crash"), FAST), ("crash", None))
        self.assertEqual(self.name(loss(3, 400), []), (None, None))

    def test_two_tanks_in_contact_stay_unnamed(self):
        self.assertEqual(self.name(loss(3, 400), FAST, track([8] * 40)), (None, None))

    def test_a_shell_or_a_wreck_is_no_ram(self):
        self.assertEqual(self.name(loss(3, 400, "shell"), FAST), ("shell", None))
        self.assertEqual(self.name(loss(3, 400), FAST, deaths=[dict(t=1, victim="p2")]), (None, None))


class TestGlom(unittest.TestCase):
    charge = dict(t=3, fired=1, x=100, y=0)

    def name(self, hit, *charges, fuses=("p2",), rivals=(track([100] * 40),)):
        row, = contact([hit], players(PARKED, *rivals), charges, set(fuses), [])
        return row["source"], row["shooter"], row["fired"]

    def test_full_damage_at_the_end_of_a_charge(self):
        self.assertEqual(self.name(loss(3.3, 150), self.charge), ("glom", "p2", 1))
        self.assertEqual(self.name(loss(3.3, 300), self.charge, self.charge), ("glom", "p2", 1))

    def test_other_amounts_and_moments_are_not_glom(self):
        # A charge also ends when the tank it sticks to is destroyed.
        self.assertEqual(self.name(loss(3.3, 10), self.charge), (None, None, None))
        self.assertEqual(self.name(loss(3.3, 300), self.charge), (None, None, None))
        self.assertEqual(self.name(loss(4, 150), self.charge), (None, None, None))

    def test_the_fuse_must_be_certain(self):
        two = (track([100] * 40), track([104] * 40))
        self.assertIsNone(self.name(loss(3.3, 150), self.charge, fuses=("p2", "p3"), rivals=two)[1])
        far = (track([100] * 40), track([300] * 40))
        self.assertEqual(self.name(loss(3.3, 150), self.charge, fuses=("p2", "p3"), rivals=far)[1], "p2")
        self.assertIsNone(self.name(loss(3.3, 150), self.charge, fuses=())[1])

    def test_reads_charges_and_their_launch(self):
        def row(actor, kind, t):
            return dict(actorGuid=actor, time=t, location=(500, 100, 0),
                        archetypePath=f"Default__BP_{kind}_C")
        state = SimpleNamespace(
            channel_opens=[row(1, "AttachMissile", 1), row(2, "MissileAttached", 2),
                           row(3, "AttachMissile", 5), row(4, "MissileAttached", 9)],
            channel_closes=[dict(actorGuid=1, time=2), dict(actorGuid=2, time=4),
                            dict(actorGuid=3, time=6)])
        self.assertEqual(read_charges(state), [dict(t=4, fired=1, x=5, y=1), dict(t=6, fired=5, x=5, y=1)])


class TestHold(unittest.TestCase):
    def test_a_parked_tank_keeps_its_place(self):
        row = dict(x=5, y=5)
        held = hold([dict(row, t=0), dict(row, t=3)], 5)
        self.assertTrue(all(b["t"] - a["t"] < 1 for a, b in zip(held, held[1:])))
        self.assertEqual({(s["x"], s["y"]) for s in held}, {(5, 5)})
        self.assertLess(held[-1]["t"], 5)

    def test_a_real_gap_stays_open(self):
        moved = [dict(t=0, x=0, y=0), dict(t=3, x=20, y=0)]
        self.assertEqual(hold(moved, 3), moved)


if __name__ == "__main__":
    unittest.main()
