import unittest
from types import SimpleNamespace

from modules import attribute, read_modules, spans
from spotting import Captured
from test_spotting import Bits, module

NAMES = {5: "Gameplay.Module.Track.Damaged", 6: "Gameplay.Module.Gun.Damaged",
         7: "Gameplay.Module.Track.Cooldown", 8: "Gameplay.Module.Later.Damaged"}


def tags(*keys):
    data = Bits().fixed(len(keys), 5)
    for key in keys:
        data.fixed(0, 1).packed(key)
    return len(data.data), data.data


def state(*rows):
    samples = Captured()
    for t, (bits, payload) in rows:
        samples["AbilitySystemComponent", "handle66"].append((t, 1, 9, bits, payload))
    return SimpleNamespace(
        raw_prop_samples=samples, event_rpcs={}, guid_paths={}, time=60,
        groups_by_path={"/Net/NetworkGameplayTagNodeIndex": {"fields": NAMES}},
        player_identity={1: {"class": "BP_TyrPlayerState_C", "actorGuid": 9, "name": "Ada"}})


PLAYERS = [{"id": "p1", "team": 0, "positions": [{"t": n / 2, "x": 100, "y": 0} for n in range(80)]},
           {"id": "p2", "team": 1, "positions": []}]
SHOT = {"t": 9.5, "player": "p2", "x": 0, "y": 0, "dx": 1, "dy": 0, "speed": 200}


def loss(t, by="p2"):
    return {"t": t, "victim": "p1", "amount": 90, "shooter": by,
            "x": 0 if by else None, "y": 0 if by else None}


class ModuleTest(unittest.TestCase):
    def test_reads_start_and_repair(self):
        rows = read_modules(module, state((3, tags(5, 7)), (8, tags(7)), (20, tags(5, 6))))
        self.assertEqual(rows, [(3, 8, "Ada", "track"), (20, 60, "Ada", "gun"), (20, 60, "Ada", "track")])

    def test_ignores_unknown_modules_and_unreadable_players(self):
        self.assertEqual(read_modules(module, state((3, tags(7, 8)))), [])
        self.assertEqual(read_modules(module, state((3, tags(5)), (4, (3, [1, 1, 1])))), [])

    def test_clear_tags_win_over_unreadable_effects(self):
        match = state((3, tags(5)))
        match.event_rpcs = {"field7": [(4, 1, 9, "AbilitySystemComponent", 200, [1] * 200)]}
        self.assertEqual(read_modules(module, match), [(3, 60, "Ada", "track")])
        match.raw_prop_samples = Captured()
        self.assertEqual(read_modules(module, match), [])

    def test_repeated_status_is_one_break(self):
        self.assertEqual(spans([(1, {"track"}), (2, {"track"}), (3, set())], 9), [(1, 3, "track")])

    def test_takes_the_shooter_from_the_hit(self):
        row, = attribute([(10, 15, "p1", "track")], [loss(10.05)], {}, [], PLAYERS, [])
        self.assertEqual((row["shooter"], row["x"], row["end"]), ("p2", 0, 15))
        row, = attribute([(10, 15, "p1", "track")], [loss(10, None)], {}, [], PLAYERS, [SHOT])
        self.assertIsNone(row["shooter"])

    def test_absorbed_shot_uses_the_flight_path_after_an_impact(self):
        row, = attribute([(10, 15, "p1", "track")], [], {"p1": [9.9]}, [], PLAYERS, [SHOT])
        self.assertEqual(row["shooter"], "p2")
        row, = attribute([(10, 15, "p1", "track")], [], {}, [], PLAYERS, [SHOT])
        self.assertIsNone(row["shooter"])

    def test_drops_a_gun_nobody_hit(self):
        self.assertEqual(attribute([(10, 12, "p1", "gun")], [loss(13)], {}, [], PLAYERS, []), [])
        self.assertEqual(len(attribute([(10, 12, "p1", "gun")], [loss(10)], {}, [], PLAYERS, [])), 1)

    def test_ends_with_the_tank(self):
        row, = attribute([(10, 60, "p1", "engine")], [], {}, [{"victim": "p1", "t": 12}], PLAYERS, [])
        self.assertEqual(row["end"], 12)


if __name__ == "__main__":
    unittest.main()
