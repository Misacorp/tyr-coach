"""Broken modules for every tank: when they break, when they work again, who broke them."""
from collections import defaultdict
import re

from combat import nearest, shooter
from sources import near
from spotting import ABILITIES, EFFECTS, TAGS, effect_changes, tag_list

KINDS = ("ability", "bonus", "engine", "fire", "gun", "track", "turret")
TAG = re.compile(r"Gameplay\.Module\.(\w+)\.Damaged")
EFFECT = re.compile(r"Default__GE_Module_(\w+?)_Damaged_C")
TOGETHER = 0.15  # seconds between a health change and the module it broke


def kind(pattern, name):
    match = pattern.fullmatch(name or "")
    return match[1].lower() if match and match[1].lower() in KINDS else None


def spans(timeline, end):
    """Turn (time, set of broken modules) updates into (start, end, module)."""
    live, result = {}, []
    for t, broken in sorted(timeline, key=lambda row: row[0]):
        for name in [name for name in live if name not in broken]:
            result.append((live.pop(name), t, name))
        for name in broken:
            live.setdefault(name, t)
    return result + [(start, end, name) for name, start in live.items()]


def read_modules(module, state):
    """Return (start, end, player name, module). Skip a player whose data is unclear."""
    owners = {r.get("actorGuid"): r.get("name") for r in state.player_identity.values()
              if r.get("class") == "BP_TyrPlayerState_C" and r.get("actorGuid")}
    names = next((group["fields"] for path, group in getattr(state, "groups_by_path", {}).items()
                  if path.endswith("NetworkGameplayTagNodeIndex")), {})
    paths = {key: (path or "").rsplit("/", 1)[-1] for key, path in state.guid_paths.items()}
    tagged, updates, broken = defaultdict(list), defaultdict(list), set()
    for key, rows in state.raw_prop_samples.items():
        if not (key[0].endswith(ABILITIES) and key[1] in TAGS):
            continue
        for t, _, actor, bits, payload in rows:
            if actor not in owners:
                continue
            try:
                tags = tag_list(module.BitReader, payload, bits)
            except (ValueError, module.DecodeError):
                broken.add(owners[actor])
                continue
            tagged[owners[actor]].append((t, {kind(TAG, names.get(tag)) for tag in tags} - {None}))
    # The recording player has a full effect list instead of tags.
    for name in EFFECTS:
        for t, _, actor, group, bits, payload in state.event_rpcs.get(name, []):
            if group.endswith(ABILITIES) and actor in owners and bits > 128:
                updates[owners[actor]].append((t, bits, payload))
    for player, rows in updates.items():
        if player in tagged or player in broken:
            continue
        live, timeline = {}, []
        try:
            for t, bits, payload in sorted(rows, key=lambda row: row[0]):
                gone, added = effect_changes(module.BitReader, payload, bits)
                for key in gone:
                    live.pop(key, None)
                for key, effect in added.items():
                    if effect is not None or key not in live:
                        live[key] = kind(EFFECT, paths.get(effect))
                timeline.append((t, set(live.values()) - {None}))
        except (ValueError, module.DecodeError):
            broken.add(player)
            continue
        tagged[player] = timeline
    return sorted((start, end, player, name)
                  for player, timeline in tagged.items() if player not in broken
                  for start, end, name in spans(timeline, state.time))


def attribute(rows, hits, impacts, deaths, players, shots):
    """Join each broken module to the hit that broke it. Input rows use player ids."""
    team = {p["id"]: p["team"] for p in players}
    tracks = {p["id"]: p["positions"] for p in players}
    died = {d["victim"]: d["t"] for d in deaths}
    result = []
    for start, end, player, name in rows:
        end = min(end, max(start, died.get(player, end)))
        hit = min((h for h in hits if h["victim"] == player and abs(h["t"] - start) <= TOGETHER),
                  key=lambda h: abs(h["t"] - start), default=None)
        struck = near(impacts.get(player, []), start)
        # Some tanks switch their own gun off for a moment. That is not damage.
        if name == "gun" and not hit and not struck:
            continue
        source = hit
        if not hit and struck:
            track = tracks[player]
            target = nearest(track, [s["t"] for s in track], start)
            source = target and shooter(
                [s for s in shots if team[s["player"]] != team[player] and -0.3 < start - s["t"] < 2],
                target, start)
        found = bool(source and (not hit or hit["shooter"]))
        result.append({"t": start, "end": end, "player": player, "module": name,
                       "shooter": (source["shooter"] if hit else source["player"]) if found else None,
                       "x": source["x"] if found else None, "y": source["y"] if found else None})
    return sorted(result, key=lambda row: row["t"])
