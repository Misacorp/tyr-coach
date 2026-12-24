"""Which side of a tank a shell hit, and which shells its armor stopped."""
from bisect import bisect_right
from collections import defaultdict
import math

from combat import nearest, shooter

BEFORE, AFTER = 0.15, 0.55  # health follows an impact by up to half a second
LAG = 0.15   # usual delay between an impact and the health change
HEAL = 50    # a healing shell, not slow regeneration
SAME = 0.05  # several impacts of one shell
TURN = 8     # degrees between the shell and a shooter's flight path


def wrap(angle):
    return (angle + 180) % 360 - 180


def facing(samples, t):
    """Hull direction in degrees at a moment, or None without a fresh sample."""
    index = bisect_right([s[0] for s in samples], t)
    pair = [s for s in samples[max(0, index - 1):index + 1] if abs(s[0] - t) < 1]
    if not pair:
        return None
    if len(pair) == 1 or pair[1][0] == pair[0][0]:
        return pair[0][1]
    (start, yaw), (end, other) = pair
    return yaw + wrap(other - yaw) * (t - start) / (end - start)


def side(samples, t, heading):
    """Where a shell came from, seen from the driver: 0 ahead, 90 right, -90 left."""
    yaw = None if heading is None else facing(samples, t)
    return None if yaw is None else round(wrap(heading + 180 - yaw))


def aim(hits, impacts, turns, players):
    """Add shell direction and hit side to every loss caused by a shell."""
    tracks = {p["id"]: p["positions"] for p in players}
    for hit in hits:
        t, victim, heading = hit["t"], hit["victim"], None
        if hit["source"] == "shell":
            near = [i for i in impacts.get(victim, []) if -AFTER <= i[0] - t <= BEFORE]
            if near:
                heading = min(near, key=lambda i: abs(t - LAG - i[0]))[1]
            elif hit["shooter"]:
                target = nearest(tracks[victim], [s["t"] for s in tracks[victim]], t)
                if target:
                    heading = math.degrees(math.atan2(target["y"] - hit["y"], target["x"] - hit["x"]))
        hit["heading"] = None if heading is None else round(wrap(heading))
        hit["side"] = side(turns.get(victim, []), t, heading)
    return hits


def blocked(impacts, turns, hits, modules, readings, deaths, players, shots):
    """Shells that reached an enemy tank without costing health or a module."""
    team = {p["id"]: p["team"] for p in players}
    tracks = {p["id"]: p["positions"] for p in players}
    died = {d["victim"]: d["t"] for d in deaths}
    changes = defaultdict(list)  # losses, broken parts and heals all explain an impact
    for row in hits:
        changes[row["victim"]].append(row["t"])
    for row in modules:
        changes[row["player"]].append(row["t"])
    last = {}
    for row in readings:
        if row["hp"] - last.get(row["player"], row["hp"]) >= HEAL:
            changes[row["player"]].append(row["t"])
        last[row["player"]] = row["hp"]
    result = []
    for victim, rows in impacts.items():
        track, previous = tracks[victim], None
        times = [s["t"] for s in track]
        for t, heading in rows:
            if previous is not None and t - previous < SAME:
                continue
            previous = t
            if t > died.get(victim, math.inf) - BEFORE or any(-BEFORE <= c - t <= AFTER for c in changes[victim]):
                continue
            target = nearest(track, times, t)
            along = [s for s in shots if s["player"] != victim and -0.3 < t - s["t"] < 2
                     and abs(wrap(math.degrees(math.atan2(s["dy"], s["dx"])) - heading)) < TURN]
            # The flight path test expects the later health change, not the impact.
            shot, friendly = (target and shooter(
                [s for s in along if (team[s["player"]] == team[victim]) == own], target, t + LAG)
                for own in (False, True))
            if friendly and not shot:
                continue
            result.append({"t": t, "victim": victim, "shooter": shot["player"] if shot else None,
                           "x": shot["x"] if shot else None, "y": shot["y"] if shot else None,
                           "fired": shot["t"] if shot else None, "heading": round(wrap(heading)),
                           "side": side(turns.get(victim, []), t, heading)})
    return sorted(result, key=lambda row: row["t"])
