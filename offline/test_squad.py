import json
from types import SimpleNamespace
import unittest

from squad import suggest_squad


class SquadTests(unittest.TestCase):
    def setUp(self):
        self.rows = [dict(name=f"private-{i}", team=int(i == 3)) for i in range(4)]
        self.state = SimpleNamespace(player_identity={
            i: dict(name=row["name"], steam_id=f"account-{i}", clan="[Demo]",
                    **{"class": "BP_TyrPlayerState_C"})
            for i, row in enumerate(self.rows)})
        self.party = "11111111-2222-3333-4444-555555555555"

    def suggest(self):
        return suggest_squad(self.state, self.rows, "account-0")

    def test_inferred_clan_without_visible_tag(self):
        self.state.player_identity[1]["clan"] = "demo"
        self.assertEqual(self.suggest(), dict(host="p1", members=["p1", "p2", "p3"],
                                              source="clan", needsReview=True))

    def test_party_includes_guest_excludes_other_party_and_opponent(self):
        for i in (0, 1, 3):
            self.rows[i]["partyId"] = self.party
        self.rows[2]["partyId"] = "22222222-2222-3333-4444-555555555555"
        self.state.player_identity[1]["clan"] = None
        result = self.suggest()
        self.assertEqual(result["members"], ["p1", "p2"])
        self.assertTrue(result["needsReview"])
        for sensitive in ("account-", "private-", "Demo", self.party):
            self.assertNotIn(sensitive, json.dumps(result))

    def test_missing_and_conflicting_identity(self):
        self.assertIsNone(suggest_squad(self.state, self.rows, None))
        self.state.player_identity[1]["steam_id"] = "account-0"
        self.assertIsNone(self.suggest())

    def test_invalid_party_and_absent_clan_never_group_strangers(self):
        for row in self.rows:
            row["partyId"] = "0" * 32
        self.state.player_identity[0]["clan"] = None
        self.assertEqual(self.suggest()["members"], ["p1"])

    def test_outcome_has_no_effect(self):
        expected = self.suggest()
        self.rows[1]["damage"] = 2000
        self.state.death_events = [{"victim": "private-0"}]
        self.assertEqual(expected, self.suggest())
