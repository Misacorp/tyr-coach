import unittest
from types import SimpleNamespace

from headings import TURRET, Track, Turrets, headings, read_turrets
from spotting import Captured


class Reader:
    """Lowest bit first, like the decoder's own reader."""
    def __init__(self, payload, bits):
        self.value = int.from_bytes(payload, "little")

    def read_bits_int(self, size):
        return self.value & ((1 << size) - 1)


class TestHeadings(unittest.TestCase):
    def test_only_clear_turns_count(self):
        self.assertEqual(headings([(1, 10), (2, 12), (3, 175), (4, 181)], []), [
            dict(t=1, hull=10, gun=10), dict(t=3, hull=175, gun=175),
            dict(t=4, hull=-179, gun=-179)])

    def test_gun_is_relative_to_the_hull_and_waits_for_it(self):
        self.assertEqual(headings([(1, 10), (2, 12)], [(0, 50), (2.5, -90)]), [
            dict(t=1, hull=10, gun=60), dict(t=2.5, hull=12, gun=-78)])
        self.assertEqual(headings([], [(0, 50)]), [])

    def test_turrets_are_thinned_by_tank_and_read(self):
        samples = Captured()
        ahead, right = 2048, 3072
        rows = [(0, 7, ahead), (0.05, 7, right), (0.05, 8, right), (1, 7, right)]
        for t, actor, value in rows:
            samples[TURRET].append((t, 1, actor, 24, value.to_bytes(3, "little")))
        samples[TURRET].append((2, 1, 7, 8, b"x"))
        self.assertEqual(len(samples[TURRET]), 2)
        state = SimpleNamespace(raw_prop_samples=samples)
        self.assertEqual(read_turrets(SimpleNamespace(BitReader=Reader), state),
                         {7: [(0, 0), (1, 90)], 8: [(0.05, 90)]})
        self.assertIsInstance(Turrets()[1], Track)


if __name__ == "__main__":
    unittest.main()
