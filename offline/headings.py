"""Where hulls and guns point, for drawing tanks the right way round."""
from collections import defaultdict

TURRET = ("BPC_TurretBaseComponent_C", "ReplicatedPitchAndYaw")
STEP = 4  # degrees a hull or gun must turn before it counts


class Track(list):
    """Thin a track so the decoder's per-tank limit cannot cut it short.

    The decoder stops at 5,000 samples, under three minutes at the raw rate.
    Keep about eight samples a second and halve the detail when nearly full.
    """
    limit = 4_990

    def __init__(self):
        super().__init__()
        self.step = 0.12

    def append(self, sample):
        if self and 0 <= sample[0] - self[-1][0] < self.step:
            return
        super().append(sample)
        if len(self) >= self.limit:
            self[:] = self[::2]
            self.step *= 2


class Turrets(defaultdict):
    """Raw turret updates by tank. Counts as one entry a tank for the decoder's limit."""

    def __init__(self):
        super().__init__(Track)

    def append(self, row):
        t, _, actor, bits, payload = row
        if bits == 24:
            self[actor].append((t, payload))


def wrap(angle):
    return (angle + 180) % 360 - 180


def read_turrets(module, state):
    """Direction of each turret in degrees from its hull, positive to the right."""
    return {actor: [(t, module.BitReader(payload, 24).read_bits_int(12) * 360 / 4096 - 180)
                    for t, payload in track]
            for actor, track in (state.raw_prop_samples.get(TURRET) or {}).items()}


def headings(hulls, turrets):
    """Every clear turn of one tank. Without turret updates the gun points ahead."""
    events = sorted([(t, 0, yaw) for t, yaw in hulls] + [(t, 1, yaw) for t, yaw in turrets])
    result, hull, gun = [], None, 0
    for t, kind, yaw in events:
        if kind:
            gun = yaw
        else:
            hull = yaw
        if hull is None:
            continue
        row = {"t": t, "hull": round(wrap(hull)), "gun": round(wrap(hull + gun))}
        last = result[-1] if result else None
        if not last or any(abs(wrap(row[key] - last[key])) >= STEP for key in ("hull", "gun")):
            result.append(row)
    return result
