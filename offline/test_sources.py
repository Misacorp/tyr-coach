import unittest

from sources import label


def loss(t, amount=300, shooter=None):
    return dict(t=t, victim="p1", amount=amount, shooter=shooter)


class TestSources(unittest.TestCase):
    def sources(self, hits, impacts=(), crashes=()):
        return [h["source"] for h in label(hits, {"p1": list(impacts)}, {"p1": list(crashes)})]

    def test_known_shooter_is_a_shell(self):
        self.assertEqual(self.sources([loss(5, shooter="p2")]), ["shell"])

    def test_impact_just_before_the_loss_is_an_unseen_shell(self):
        self.assertEqual(self.sources([loss(5)], [4.8]), ["shell"])
        self.assertEqual(self.sources([loss(5)], [4.2, 5.4]), [None])

    def test_crash_needs_the_same_moment_and_no_shell(self):
        self.assertEqual(self.sources([loss(5)], [], [5]), ["crash"])
        self.assertEqual(self.sources([loss(5)], [4.8], [5]), ["shell"])
        self.assertEqual(self.sources([loss(5)], [], [4.6]), [None])

    def test_fire_needs_repeated_ticks(self):
        self.assertEqual(self.sources([loss(5, 20), loss(6, 20)]), ["fire", "fire"])
        self.assertEqual(self.sources([loss(5, 20), loss(8, 20)]), [None, None])

    def test_other_tanks_do_not_explain_a_loss(self):
        self.assertIsNone(label([loss(5)], {"p2": [5]}, {"p2": [5]})[0]["source"])
