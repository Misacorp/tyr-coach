"""Per-player health and shots. Names a shooter only when one flight path fits."""
from bisect import bisect_right
from collections import defaultdict
import math

MISS = 6          # metres between the flight path and the tank
EARLY, LATE = 0.12, 0.45  # seconds between expected arrival and the health change
FRESH = 1.2


def rpc_fields(reader, payload, bits):
    data = reader(payload, bits)
    data.read_bit()
    result = {}
    while not data.at_end():
        handle = data.int_packed()
        if not handle:
            break
        size = data.int_packed()
        result[handle - 1] = (data.read_bits_bytes(size), size)
    return result


def read_shots(module, state):
    """Decode launch point and velocity of every shot the recording contains."""
    shots = []
    for t, _, pawn, _, bits, payload in state.event_rpcs.get("MulticastStartVisualTrail", []):
        try:
            fields = rpc_fields(module.BitReader, payload, bits)
            x, y, _ = module.BitReader(*fields[0]).read_quantized_vector(1)
            vx, vy, _ = module.BitReader(*fields[1]).read_quantized_vector(1)
        except (KeyError, module.DecodeError):
            continue
        # Origin is in centimetres. Velocity carries one extra decimal digit.
        speed = math.hypot(vx, vy) / 1000
        if speed > 1:
            shots.append({"t": t, "pawn": pawn, "x": x / 100, "y": y / 100,
                          "dx": vx / 1000 / speed, "dy": vy / 1000 / speed, "speed": speed})
    return shots


def health(state, ids):
    """Vehicle health rides the player state, so it covers unseen players too."""
    owners = {r.get("actorGuid"): r.get("name") for r in state.player_identity.values()
              if r.get("class") == "BP_TyrPlayerState_C" and r.get("actorGuid")}
    channels = defaultdict(list)
    for row in getattr(state, "channel_opens", []):
        if "ch" in row:
            channels[row["ch"]].append((row["time"], row["actorGuid"]))
    result = []
    for t, channel, group, handle, field, value in getattr(state, "attr_samples", []):
        if (group, handle, field) != ("TyrAttributeSetHealth", 3, "CurrentValue"):
            continue
        # Channel numbers are reused. Take the actor that held it at this time.
        lifetimes = channels[channel]
        index = bisect_right([start for start, _ in lifetimes], t) - 1
        name = owners.get(lifetimes[index][1]) if index >= 0 else None
        if name in ids and math.isfinite(value) and value >= 0:
            result.append({"t": t, "player": ids[name], "hp": round(value)})
    return sorted(result, key=lambda row: row["t"])


def nearest(track, times, t):
    index = bisect_right(times, t)
    near = min(track[max(0, index - 1):index + 1], key=lambda p: abs(p["t"] - t), default=None)
    return near if near and abs(near["t"] - t) < FRESH else None


def shooter(shots, target, t):
    fits = {}
    for shot in shots:
        x, y = target["x"] - shot["x"], target["y"] - shot["y"]
        along = x * shot["dx"] + y * shot["dy"]
        miss = abs(x * shot["dy"] - y * shot["dx"])
        delay = t - (shot["t"] + along / shot["speed"])
        if along >= 0 and miss < MISS and -EARLY < delay < LATE:
            score = miss / MISS + abs(delay)
            if shot["player"] not in fits or score < fits[shot["player"]][0]:
                fits[shot["player"]] = (score, shot)
    return next(iter(fits.values()))[1] if len(fits) == 1 else None


def hits(state, players, readings, pawns):
    """One row per health loss. Shooter and launch point stay null when unclear."""
    team = {p["id"]: p["team"] for p in players}
    tracks = {p["id"]: p["positions"] for p in players}
    times = {key: [s["t"] for s in track] for key, track in tracks.items()}
    shots = [{**shot, "player": pawns[shot["pawn"]]}
             for shot in getattr(state, "shots", []) if shot["pawn"] in pawns]
    last, result = {}, []
    for row in readings:
        victim, t = row["player"], row["t"]
        loss = last.get(victim, row["hp"]) - row["hp"]
        last[victim] = row["hp"]
        if loss <= 0:
            continue
        target = nearest(tracks[victim], times[victim], t)
        shot = target and shooter(
            [s for s in shots if team[s["player"]] != team[victim] and -0.3 < t - s["t"] < 2],
            target, t)
        result.append({"t": t, "victim": victim, "amount": loss,
                       "shooter": shot["player"] if shot else None,
                       "x": shot["x"] if shot else None, "y": shot["y"] if shot else None,
                       "fired": shot["t"] if shot else None})
    return result
