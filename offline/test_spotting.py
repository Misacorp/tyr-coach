import unittest
from types import SimpleNamespace

from spotting import Captured, HIDDEN, SEEN, read_spotting


class Bits:
    """Minimal writer and reader for the packed layouts used here."""
    def __init__(self, payload=(), size=0):
        self.data, self.pos = list(payload), 0

    def fixed(self, value, width):
        self.data += [value >> i & 1 for i in range(width)]
        return self

    def packed(self, value):
        while True:
            self.fixed((value & 127) << 1 | (value > 127), 8)
            value >>= 7
            if not value:
                return self

    def read_bits_int(self, width):
        if self.pos + width > len(self.data):
            raise ValueError
        value = sum(bit << i for i, bit in enumerate(self.data[self.pos:self.pos + width]))
        self.pos += width
        return value

    def read_bit(self):
        return self.read_bits_int(1)

    def read_bits_bytes(self, width):
        self.pos += width
        return self.data[self.pos - width:self.pos]

    def int_packed(self):
        value = shift = 0
        while True:
            byte = self.read_bits_int(8)
            value |= byte >> 1 << shift
            shift += 7
            if not byte & 1:
                return value

    def bits_left(self):
        return len(self.data) - self.pos


module = SimpleNamespace(BitReader=Bits, DecodeError=ValueError)


def tags(*values):
    out = Bits().fixed(len(values), 5)
    for value in values:
        out.fixed(1, 1).packed(value)
    return out.data


def effects(removed, added):
    out = Bits().fixed(0, 1)
    for value in (2, 1, len(removed), len(added), *removed):
        out.fixed(value, 32)
    for key, effect in added.items():
        body = Bits().packed(effect).data
        out.fixed(key, 32).packed(27).packed(len(body))
        out.data += body
        out.packed(0)
    return out.data


class TestSpotting(unittest.TestCase):
    def state(self, tag_rows=(), effect_rows=()):
        raw = Captured()
        for t, data in tag_rows:
            raw["AbilitySystemComponent", "handle66"].append((t, 1, 7, len(data), data))
        raw["Other", "handle66"].append("ignored")
        return SimpleNamespace(
            raw_prop_samples=raw, guid_paths={300: "/a/GE_Spotted", 301: "/a/GE_UnSpotted"},
            groups_by_path={"NetworkGameplayTagNodeIndex": {"fields": {1966: SEEN, 1969: HIDDEN}}},
            player_identity={i: {"actorGuid": g, "name": n, "class": "BP_TyrPlayerState_C"}
                             for i, (g, n) in enumerate([(7, "a"), (8, "host")])},
            event_rpcs={"field7": [(t, 1, 8, "AbilitySystemComponent", len(d), d)
                                   for t, d in effect_rows]})

    def test_other_players_use_tags(self):
        state = self.state([(0, tags(1969, 12)), (3, tags(12, 1969)), (5, tags(1966)), (9, tags(12))])
        self.assertEqual(read_spotting(module, state),
                         [(0, "a", False), (5, "a", True), (9, "a", None)])
        self.assertEqual(state.raw_prop_samples["Other", "handle66"], [])

    def test_recording_player_uses_effects(self):
        rows = [(1, effects([], {4: 301, 5: 999})), (6, effects([4], {9: 300})),
                (8, effects([9], {10: 301}))]
        self.assertEqual(read_spotting(module, self.state(effect_rows=rows)),
                         [(1, "host", False), (6, "host", True), (8, "host", False)])

    def test_damaged_data_gives_no_status(self):
        self.assertEqual(read_spotting(module, self.state([(0, tags(1969) + [0])])), [])
        rows = [(1, effects([], {4: 301})), (2, effects([4], {9: 300})[:-9])]
        self.assertEqual(read_spotting(module, self.state(effect_rows=rows)), [])
