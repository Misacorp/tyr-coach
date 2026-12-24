"""Spotted status for every player, hidden opponents included."""
from collections import defaultdict

from headings import TURRET, Turrets

TAGS = {"handle66", "MinimalReplicationTags"}
EFFECTS = ("ActiveGameplayEffects", "field7")
ABILITIES = "AbilitySystemComponent"
SEEN, HIDDEN = "Gameplay.Vision.Spotted", "Gameplay.Vision.UnSpotted"
LIMIT = 200


class Captured(dict):
    """Keep only status tags and turrets when the decoder records raw values."""
    class Ignore(list):
        def append(self, _):
            pass

    def __missing__(self, key):
        wanted = key[0].endswith(ABILITIES) and key[1] in TAGS
        self[key] = Turrets() if key == TURRET else [] if wanted else self.Ignore()
        return self[key]


def tag_list(reader, payload, bits):
    data = reader(payload, bits)
    result = set()
    for _ in range(data.read_bits_int(5)):
        data.read_bit()
        result.add(data.int_packed())
    if data.bits_left():
        raise ValueError("Unexpected tag list")
    return result


def effect_changes(reader, payload, bits):
    """Read one update of the recording player's effect list: removed ids, added id to effect."""
    data = reader(payload, bits)
    data.read_bit()
    _, _, removed, changed = (data.read_bits_int(32) for _ in range(4))
    if removed > LIMIT or changed > LIMIT:
        raise ValueError("Unexpected effect list")
    gone = [data.read_bits_int(32) for _ in range(removed)]
    added = {}
    for _ in range(changed):
        key, effect = data.read_bits_int(32), None
        while handle := data.int_packed():
            size = data.int_packed()
            value = reader(data.read_bits_bytes(size), size)
            if handle == 27:
                effect = value.int_packed()
        added[key] = effect
    if data.bits_left():
        raise ValueError("Unexpected effect list")
    return gone, added


def from_tags(module, state, owners):
    names = next((group["fields"] for path, group in getattr(state, "groups_by_path", {}).items()
                  if path.endswith("NetworkGameplayTagNodeIndex")), {})
    index = {name: key for key, name in names.items()}
    result = defaultdict(list)
    for key, rows in state.raw_prop_samples.items():
        if not (key[0].endswith(ABILITIES) and key[1] in TAGS):
            continue
        for t, _, actor, bits, payload in rows:
            if actor not in owners:
                continue
            tags = tag_list(module.BitReader, payload, bits)
            seen, hidden = index.get(SEEN) in tags, index.get(HIDDEN) in tags
            result[owners[actor]].append((t, seen if seen != hidden else None))
    return result


def from_effects(module, state, owners):
    paths = {key: (path or "").rsplit("/", 1)[-1] for key, path in state.guid_paths.items()}
    updates = defaultdict(list)
    for name in EFFECTS:
        for t, _, actor, group, bits, payload in state.event_rpcs.get(name, []):
            if group.endswith(ABILITIES) and actor in owners and bits > 128:
                updates[owners[actor]].append((t, bits, payload))
    result = {}
    for player, rows in updates.items():
        live, timeline = {}, []
        try:
            for t, bits, payload in sorted(rows, key=lambda row: row[0]):
                gone, added = effect_changes(module.BitReader, payload, bits)
                for key in gone:
                    live.pop(key, None)
                for key, effect in added.items():
                    if effect is not None or key not in live:
                        live[key] = paths.get(effect, "")
                seen = any("GE_Spotted" in name for name in live.values())
                hidden = any("GE_UnSpotted" in name for name in live.values())
                timeline.append((t, seen if seen != hidden else None))
        except (ValueError, module.DecodeError):
            continue  # One lost update makes the rest unreliable.
        result[player] = timeline
    return result


def read_spotting(module, state):
    """Return status changes by player name. None means the recording is unclear."""
    owners = {r.get("actorGuid"): r.get("name") for r in state.player_identity.values()
              if r.get("class") == "BP_TyrPlayerState_C" and r.get("actorGuid")}
    try:
        tagged = from_tags(module, state, owners)
    except (ValueError, module.DecodeError):
        tagged = {}
    result = []
    # Other players carry tags. Only the recording player has the full effect list.
    for player, rows in {**from_effects(module, state, owners), **tagged}.items():
        last = None
        for t, seen in sorted(rows, key=lambda row: row[0]):
            if seen != last:
                result.append((t, player, seen))
            last = seen
    return sorted(result, key=lambda row: row[0])
