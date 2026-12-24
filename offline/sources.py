"""Say what caused a health loss when no shooter is known. Unclear losses stay null."""
from bisect import bisect_left
import math

from combat import rpc_fields

CUES = {"NetMulticast_InvokeGameplayCueExecuted_WithParams", "field25"}
SHELL, CRASH = "GameplayCue.Vehicle.ShellImpact.", "GameplayCue.Vehicle.Impact"
# Bits between the hit result's vectors and the struck actor, by optional fields.
ACTOR_OFFSETS = (48, 43, 50, 52, 8, 37)
# The impact is logged up to half a second before the health change.
BEFORE, AFTER = 0.5, 0.15
BURN, BURN_GAP = 20, 1.6


def struck(reader, payload, bits, pawns):
    """Find the tank named in a shell impact's effect context, and the shell's direction."""
    data = reader(payload, bits)
    data.read_bits_int(14 + 1 + 8)
    if data.read_bits_int(7) & 0b0100011 != 0b0100011:
        return None  # Needs an instigator, a causer and a hit result.
    data.int_packed(), data.int_packed()
    flags = data.read_bits_int(8)
    data.read_bits_int(32)
    data.read_quantized_vector(1)
    data.read_bits_int(48)
    if not flags & 4:
        data.read_quantized_vector(1)
    if not flags & 8:
        data.read_bits_int(48)
    (ax, ay, _), (bx, by, _) = data.read_quantized_vector(1), data.read_quantized_vector(1)
    heading = math.degrees(math.atan2(by - ay, bx - ax))
    if not flags & 64:
        data.read_bits_int(32)
    start = data.pos
    for offset in ACTOR_OFFSETS:
        data.pos = start + offset
        try:
            actor = data.int_packed()
        except ValueError:
            continue
        if actor in pawns:
            return actor, heading
    return None


def read_cues(module, state, pawns):
    """Return shell impacts as (time, struck pawn, direction) and crashes as (time, player state)."""
    names = next((group["fields"] for path, group in getattr(state, "groups_by_path", {}).items()
                  if path.endswith("NetworkGameplayTagNodeIndex")), {})
    impacts, crashes = [], []
    for name in CUES:
        for t, _, actor, group, bits, payload in state.event_rpcs.get(name, []):
            if not group.endswith("AbilitySystemComponent"):
                continue
            try:
                fields = rpc_fields(module.BitReader, payload, bits)
                tag = module.BitReader(*fields[0])
                tag.read_bit()
                cue = names.get(tag.int_packed()) or ""
                if cue == CRASH:
                    crashes.append((t, actor))
                elif cue.startswith(SHELL):
                    found = struck(module.BitReader, *fields[2], pawns)
                    if found:
                        impacts.append((t, *found))
            except (KeyError, ValueError, module.DecodeError):
                continue
    return impacts, crashes


def near(times, t, before=BEFORE, after=AFTER):
    index = bisect_left(times, t - before)
    return index < len(times) and times[index] <= t + after


def label(hits, impacts, crashes):
    """Add a source to each hit. Both inputs map a player id to sorted times."""
    burns = {}
    for hit in hits:
        if hit["amount"] == BURN and not hit["shooter"]:
            burns.setdefault(hit["victim"], []).append(hit["t"])
    for hit in hits:
        t, victim = hit["t"], hit["victim"]
        ticks = burns.get(victim, [])
        if hit["shooter"]:
            hit["source"] = "shell"
        elif t in ticks and any(0 < abs(t - other) < BURN_GAP for other in ticks):
            hit["source"] = "fire"
        elif near(impacts.get(victim, []), t):
            hit["source"] = "shell"
        elif near(crashes.get(victim, []), t, AFTER):
            hit["source"] = "crash"
        else:
            hit["source"] = None
    return hits
