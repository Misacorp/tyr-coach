"""Local boundary between tyr_replay.decode() and the version 1 coaching model."""
import argparse
from bisect import bisect_right
import json
import math
import re
from collections import defaultdict
from importlib import import_module
from pathlib import Path

from aim import aim, blocked
from combat import health as vehicle_health, hits, read_shots
from contact import FUSE, contact, read_charges
from headings import Track, headings, read_turrets
from modules import attribute, read_modules
from sources import CUES, label as label_sources, read_cues
from spotting import Captured, EFFECTS, read_spotting


def number(value, *, signed=False):
    if (type(value) not in (int, float) or not math.isfinite(value)
            or abs(value) > 2**53 - 1 or (not signed and value < 0)):
        raise ValueError("Invalid measurement")
    return value


def integer(value):
    if type(value) is not int:
        raise ValueError("Expected integer")
    return number(value)


def label(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 512:
        raise ValueError("Missing or invalid label")
    return value


def point(location):
    x, y, _ = location
    return {"x": number(x, signed=True) / 100, "y": number(y, signed=True) / 100}


STEP = 0.9  # seconds between filled samples, within the one second readers accept


def load_decoder():
    """Return the external decode function with full-length movement tracks."""
    module = import_module("tyr_replay.decode")
    if not issubclass(module.State, FullState):
        class State(FullState, module.State):
            pass
        module.State = State
    module.EVENT_RPC_NAMES.update({"MulticastStartVisualTrail", *EFFECTS, *CUES})
    module.CAPTURE_ALL_PROPS = True  # Captured keeps only what spotting needs.
    module.CAPTURE_PER_KEY = module.EVENT_RPC_CAP = 20_000

    def decode(path):
        info, state, frames = module.decode(path)
        state.shots = read_shots(module, state)
        state.spotting = read_spotting(module, state)
        state.modules = read_modules(module, state)
        state.turrets = read_turrets(module, state)
        pawns = {pawn for _, _, pawn in vehicle_links(state) if pawn}
        state.impacts, state.crashes = read_cues(module, state, pawns)
        return info, state, frames
    return decode


class FullState:
    def __init__(self):
        super().__init__()
        self.movement_samples = defaultdict(Track)
        self.raw_prop_samples = Captured()


def vehicle_links(state):
    """Avatar updates without shells, which briefly reference the tank they hit."""
    shells = {row.get("actorGuid") for row in getattr(state, "channel_opens", [])
              if (row.get("archetypePath") or "").startswith("Default__BP_Ammunition_")}
    return [link for link in state.avatar_links if link[1] not in shells]


def vehicle_code(path):
    match = re.fullmatch(r"Default__BP_(\w+?)(?:_Proxy|_Lowpoly)?(_Destroyed)?_C", path or "")
    return (match[1], bool(match[2])) if match else (None, False)


def wrecks(state):
    """Locate deaths from the wreck left behind. Skip anything without one clear pair."""
    opens = getattr(state, "channel_opens", [])
    owners = {r.get("actorGuid"): r.get("name") for r in state.player_identity.values()
              if r.get("class") == "BP_TyrPlayerState_C" and r.get("actorGuid")}
    codes = {row.get("actorGuid"): vehicle_code(row.get("archetypePath"))[0] for row in opens}
    driven = defaultdict(set)
    for _, actor, pawn in vehicle_links(state):
        if actor in owners and codes.get(pawn):
            driven[owners[actor]].add(codes[pawn])
    found = [(row["time"], vehicle_code(row.get("archetypePath"))[0], row["location"])
             for row in opens
             if vehicle_code(row.get("archetypePath"))[1] and row.get("location")]
    pairs = [(d, w) for d, event in enumerate(state.death_events)
             for w, (t, code, _) in enumerate(found)
             if abs(t - event["t"]) <= 1 and driven.get(event.get("victim")) == {code}]
    return {d: found[w][2] for d, w in pairs
            if sum(d == x for x, _ in pairs) == 1 and sum(w == y for _, y in pairs) == 1}


def roster(state):
    """Keep scoreboard order, then supplement with replicated team identities."""
    rows = list(state.endgame_stats or [])
    names = {label(row["name"]) for row in rows}
    if len(names) != len(rows):
        raise ValueError("Ambiguous scoreboard")
    teams = defaultdict(set)
    for rec in state.player_identity.values():
        if rec.get("class") not in {"BP_TyrPlayerState_C", "BP_PlayerRecord_C"}:
            continue
        if rec.get("name") and rec.get("team_id") is not None:
            teams[label(rec["name"])].add(integer(rec["team_id"]))
    for name, known in teams.items():
        if len(known) != 1:
            raise ValueError("Conflicting team assignments")
        if name not in names:
            rows.append({"name": name, "team": next(iter(known))})
    if not rows:
        raise ValueError("No reliable roster")
    if any(teams[row["name"]] and row["team"] not in teams[row["name"]] for row in rows):
        raise ValueError("Conflicting scoreboard team")
    if not names:
        status = "missing"
    elif len(names) < len(rows) or any(row.get("damage") is None for row in rows):
        status = "partial"
    else:
        status = "present"
    return rows, status


def tracks(state, ids):
    # A channel can be reused. Join on player-state and tank actor identifiers.
    owners = {}
    seen = set()
    for row in state.player_identity.values():
        if row.get("class") != "BP_TyrPlayerState_C":
            continue
        actor, name = row.get("actorGuid"), row.get("name")
        if not actor or not name:
            continue
        if actor in owners or name in seen:
            raise ValueError("Ambiguous player identity")
        owners[actor] = name
        seen.add(name)

    by_tank = defaultdict(set)
    by_owner = defaultdict(set)
    links = defaultdict(list)
    for t, actor, tank in vehicle_links(state):
        if actor:
            links[actor].append((number(t), tank))
        if actor and tank:
            by_tank[tank].add(actor)
            by_owner[actor].add(tank)

    results = {}
    for actor, name in owners.items():
        if name not in ids:
            continue
        # The avatar may change when a vehicle disappears and is spotted again.
        # Apply the last replicated ownership update at each sample time.
        timeline = sorted(links[actor], key=lambda link: link[0])
        times = [t for t, _ in timeline]
        samples = []
        for tank in by_owner[actor]:
            if len(by_tank[tank]) != 1:
                continue
            for t, loc, *_ in state.movement_samples.get(tank, []):
                index = bisect_right(times, number(t)) - 1
                if index >= 0 and timeline[index][1] == tank:
                    samples.append({"t": t, **point(loc)})
        results[name] = samples
    return results


def hold(track, end):
    """Fill the pauses of a tank that stood still. The game sends no updates then.

    Only for the recording team, which is always in the recording. In ten recordings
    all 257 pauses of these tanks started and ended at the same place.
    """
    result = []
    for sample, after in zip(track, track[1:] + [None]):
        result.append(sample)
        until = after["t"] if after else end
        if after and math.dist((sample["x"], sample["y"]), (after["x"], after["y"])) > 1:
            continue
        t = sample["t"] + STEP
        while t < until:
            result.append({**sample, "t": round(t, 3)})
            t += STEP
    return result


def normalize(info, state, *, host_id=None):
    """Project a decoded match onto an explicit allowlist. No persistent user IDs."""
    rows, scoreboard = roster(state)
    ids = {label(p["name"]): f"p{i}" for i, p in enumerate(rows, 1)}
    positions = tracks(state, ids)
    squad = None
    if host_id:
        from squad import suggest_squad
        squad = suggest_squad(state, rows, host_id)
        host = next((row for row in rows if ids[row["name"]] == squad["host"]), None) if squad else None
        lost = {event.get("victim"): event["t"] for event in state.death_events}
        for row in rows:
            track = positions.get(row["name"])
            if host and track and row["team"] == host["team"]:
                track.sort(key=lambda sample: sample["t"])
                positions[row["name"]] = hold(track, lost.get(row["name"], state.time))
    players = []
    for row in rows:
        name = row["name"]
        players.append({
            "id": ids[name], "team": integer(row["team"]),
            "tank": label(row["tank"]) if row.get("tank") is not None else None,
            "damage": integer(row["damage"]) if row.get("damage") is not None else None,
            **{key: integer(row[key]) if row.get(key) is not None else None
               for key in ("blocked", "assist")},
            "positions": positions.get(name, []),
        })

    readings = vehicle_health(state, ids)
    owners = {r.get("actorGuid"): ids.get(r.get("name")) for r in state.player_identity.values()
              if r.get("class") == "BP_TyrPlayerState_C"}
    pawns = {pawn: owners[actor] for _, actor, pawn in vehicle_links(state)
             if pawn and owners.get(actor)}
    deaths = []
    located = wrecks(state)
    for index, event in enumerate(state.death_events):
        if event.get("victim") not in ids:
            continue
        loc = event.get("deathLocation") or located.get(index)
        deaths.append({
            "t": number(event["t"]), "victim": ids[event["victim"]],
            "killer": ids.get(event.get("killer")),
            **(point(loc) if loc is not None else {"x": None, "y": None}),
        })

    spotted = [{"t": number(t), "player": ids[name], "seen": seen}
               for t, name, seen in getattr(state, "spotting", []) if name in ids]

    teams = {p["team"] for p in players}
    health = []
    for row in state.team_info.values():
        if row.get("teamId") in teams:
            health.extend({"t": number(t), "team": integer(row["teamId"]), "hp": number(hp)}
                          for t, hp in row.get("health", []))

    duration = number(state.time)
    for series in [health, readings, deaths, spotted] + list(positions.values()):
        series.sort(key=lambda sample: sample["t"])
        if series and series[-1]["t"] > duration + 0.001:
            raise ValueError("Sample after replay end")

    impacts, crashes = defaultdict(list), defaultdict(list)
    shells, turns = defaultdict(list), defaultdict(list)
    for t, pawn, heading in sorted(getattr(state, "impacts", [])):
        if pawn in pawns:
            impacts[pawns[pawn]].append(t)
            shells[pawns[pawn]].append((t, heading))
    for pawn, player in pawns.items():
        turns[player] += [(s[0], s[2][1]) for s in state.movement_samples.get(pawn, [])
                          if len(s) > 2 and len(s[2]) > 1]
    for samples in turns.values():
        samples.sort()
    turrets = getattr(state, "turrets", {})
    for player in players:
        rows = []
        for pawn, owner in pawns.items():
            if owner == player["id"]:
                rows += headings([(s[0], s[2][1]) for s in state.movement_samples.get(pawn, [])
                                  if len(s) > 2 and len(s[2]) > 1], turrets.get(pawn, []))
        rows.sort(key=lambda row: row["t"])
        if rows and rows[-1]["t"] > duration + 0.001:
            raise ValueError("Sample after replay end")
        player["headings"] = rows
    for t, actor in sorted(getattr(state, "crashes", [])):
        if owners.get(actor):
            crashes[owners[actor]].append(t)
    fuses = {pawns[row["actorGuid"]] for row in getattr(state, "channel_opens", [])
             if row.get("actorGuid") in pawns
             and vehicle_code(row.get("archetypePath"))[0] == FUSE}
    losses = contact(label_sources(hits(state, players, readings, pawns), impacts, crashes),
                     players, read_charges(state), fuses, deaths)
    shots = [{**shot, "player": pawns[shot["pawn"]]}
             for shot in getattr(state, "shots", []) if shot["pawn"] in pawns]
    broken = [(number(t), number(end), ids[name], module)
              for t, end, name, module in getattr(state, "modules", []) if name in ids]
    aim(losses, shells, turns, players)
    parts = attribute(broken, losses, impacts, deaths, players, shots)
    result = {
        "version": 1, "scoreboard": scoreboard, "build": integer(info["info"]["changelist"]),
        "map": label(info["header"]["levels"][0]["name"]),
        "durationS": duration, "players": players, "deaths": deaths, "teamHealth": health,
        "health": readings, "hits": losses, "spotted": spotted,
        "modules": parts,
        "blocked": blocked(shells, turns, losses, parts, readings, deaths, players, shots),
    }

    if host_id:
        result["squadSuggestion"] = squad
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("replay", type=Path)
    args = parser.parse_args()
    if args.replay.suffix.lower() != ".replay" or not args.replay.is_file():
        parser.error("Expected a finished local .replay file")
    try:
        decode = load_decoder()
    except ImportError:
        parser.error("Decoder unavailable. See docs/replays.md")
    try:
        info, state, _ = decode(str(args.replay))
        result = normalize(info, state)
    except Exception as error:
        # Keep names, identifiers and local paths out of failure messages.
        parser.error(f"Cannot read match ({type(error).__name__}). Check build and completeness.")
    print(json.dumps(result, allow_nan=False))


if __name__ == "__main__":
    main()
