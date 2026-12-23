"""Local boundary between tyr_replay.decode() and the version 1 coaching model."""
import argparse
from bisect import bisect_right
import json
import math
from collections import defaultdict
from pathlib import Path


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
    for t, actor, tank in state.avatar_links:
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


def normalize(info, state, *, host_id=None):
    """Project a decoded match onto an explicit allowlist. No persistent user IDs."""
    rows, scoreboard = roster(state)
    ids = {label(p["name"]): f"p{i}" for i, p in enumerate(rows, 1)}
    positions = tracks(state, ids)
    players = []
    for row in rows:
        name = row["name"]
        players.append({
            "id": ids[name], "team": integer(row["team"]),
            "tank": label(row["tank"]) if row.get("tank") is not None else None,
            "damage": integer(row["damage"]) if row.get("damage") is not None else None,
            "positions": positions.get(name, []),
        })

    deaths = []
    for event in state.death_events:
        if event.get("victim") not in ids:
            continue
        loc = event.get("deathLocation")
        deaths.append({
            "t": number(event["t"]), "victim": ids[event["victim"]],
            "killer": ids.get(event.get("killer")),
            **(point(loc) if loc is not None else {"x": None, "y": None}),
        })

    teams = {p["team"] for p in players}
    health = []
    for row in state.team_info.values():
        if row.get("teamId") in teams:
            health.extend({"t": number(t), "team": integer(row["teamId"]), "hp": number(hp)}
                          for t, hp in row.get("health", []))

    duration = number(state.time)
    for series in [health, deaths] + list(positions.values()):
        series.sort(key=lambda sample: sample["t"])
        if series and series[-1]["t"] > duration + 0.001:
            raise ValueError("Sample after replay end")

    result = {
        "version": 1, "scoreboard": scoreboard, "build": integer(info["info"]["changelist"]),
        "map": label(info["header"]["levels"][0]["name"]),
        "durationS": duration, "players": players, "deaths": deaths, "teamHealth": health,
    }

    if host_id:
        from squad import suggest_squad
        result["squadSuggestion"] = suggest_squad(state, rows, host_id)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("replay", type=Path)
    args = parser.parse_args()
    if args.replay.suffix.lower() != ".replay" or not args.replay.is_file():
        parser.error("Expected a finished local .replay file")
    try:
        from tyr_replay import decode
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
