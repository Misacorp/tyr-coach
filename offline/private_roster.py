"""Optional local display roster. Never copy account IDs or party metadata."""
from collections import defaultdict

from replay import roster, vehicle_links


# Only validated for this game build. Numeric tags are reassigned across builds.
# The third column is the display name. See docs/replays.md for sources.
VEHICLES = {
    "Blink": (15427, "Alecto"),
    "Brawler_Proxy": (15431, "Fortis"),
    "Burn_Lowpoly": (15435, "Pyre"),
    "Bush": (15439, "Ark"),
    "CanOpener": (15443, "Arbalest"),
    "Deadeye": (15447, "Parallax"),
    "Drone_Lowpoly": (None, "Kestrel"),
    "Healer": (15455, "Valor"),
    "Ram": (15459, "Maul"),
    "Ranger_Proxy": (15463, "Ranger"),
    "Recall": (15467, "Tempest"),
    "Seeker_Proxy": (15471, "Seeker"),
    "SentinelTank": (15475, "Tricera"),
    "SlowZone": (15479, "Helio"),
    "Sonar_Proxy": (15483, "Atlas"),
    "Stealth": (15487, "Phantom"),
    "Vanguard_Proxy": (15495, "Fuse"),
    "Vtol_Proxy": (15499, "Ikarus"),
    "Wall_Proxy": (15503, "Rook"),
}
BY_CLASS = {f"Default__BP_{code}_C": display for code, (_, display) in VEHICLES.items()}
BY_TAG = {tag: display for tag, display in VEHICLES.values() if tag is not None}


def private_roster(state, build):
    rows, _ = roster(state)
    owners = {}
    evidence = defaultdict(set)
    accounts = defaultdict(set)
    for record in state.player_identity.values():
        name = record.get("name")
        if not name or record.get("class") not in {"BP_TyrPlayerState_C", "BP_PlayerRecord_C"}:
            continue
        actor = record.get("actorGuid")
        if record["class"] == "BP_TyrPlayerState_C" and actor:
            owners[actor] = name
        if record.get("steam_id"):
            accounts[name].add(record["steam_id"])
        if record.get("vehicle_tag") is not None:
            evidence[name].add(BY_TAG.get(record["vehicle_tag"]))

    pawn_owners = defaultdict(set)
    for _, actor, pawn in vehicle_links(state):
        if pawn and actor:
            pawn_owners[pawn].add(actor)
    for row in state.channel_opens:
        actors = pawn_owners.get(row.get("actorGuid"), set())
        if len(actors) != 1 or not row.get("archetypePath"):
            continue
        actor, = actors
        if actor in owners:
            evidence[owners[actor]].add(BY_CLASS.get(row["archetypePath"]))

    result = {}
    for i, row in enumerate(rows, 1):
        name = row["name"]
        if len(accounts[name]) > 1:
            raise ValueError("Ambiguous display name")
        tank = None
        if build == 43444 and len(evidence[name]) == 1:
            tank, = evidence[name]
        result[f"p{i}"] = {"name": name, "tank": tank}
    return result
