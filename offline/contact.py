"""Damage without a shell of its own: rams and Glom, the sticky charge of Fuse."""
import math

from combat import nearest

FUSE = "Vanguard"
LAUNCHED, STUCK = "Default__BP_AttachMissile_C", "Default__BP_MissileAttached_C"
CHARGE = 150      # damage of one Glom charge
BEFORE, AFTER = 0.1, 0.55  # seconds from a charge's end to the health change
LAUNCH = 12       # metres between a launch and the tank that made it
TOUCH = 10.5      # metres between the centres of two tanks in contact
CLOSING = 7       # metres a second, about 25 km/h, right before the contact


def read_charges(state):
    """Every charge: when it ended, and its launch if that was seen."""
    ends = {row.get("actorGuid"): row.get("time") for row in getattr(state, "channel_closes", [])}
    opens = getattr(state, "channel_opens", [])
    flights = [(ends.get(row["actorGuid"]), row["time"], row["location"]) for row in opens
               if row.get("archetypePath") == LAUNCHED and row.get("location")]
    result, landed = [], set()
    for row in opens:
        end = ends.get(row.get("actorGuid"))
        if row.get("archetypePath") != STUCK or end is None:
            continue
        launch = [f for f in flights if f[0] is not None and abs(f[0] - row["time"]) < 0.1]
        landed.update(launch)
        fired, place = (launch[0][1], launch[0][2]) if len(launch) == 1 else (None, None)
        result.append({"t": end, "fired": fired,
                       "x": place and place[0] / 100, "y": place and place[1] / 100})
    # Some charges end in flight or on impact, without a separate stuck object.
    result += [{"t": f[0], "fired": f[1], "x": f[2][0] / 100, "y": f[2][1] / 100}
               for f in flights if f[0] is not None and f not in landed]
    return sorted(result, key=lambda charge: charge["t"])


def place(track, t):
    return nearest(track, [s["t"] for s in track], t)


def gap(a, b):
    return math.dist((a["x"], a["y"]), (b["x"], b["y"])) if a and b else math.inf


def owner(charge, fuses, tracks):
    """The Fuse at the launch point, or the only one this charge can belong to."""
    if charge["fired"] is not None:
        close = [p for p in fuses if gap(charge, place(tracks[p], charge["fired"])) <= LAUNCH]
        if close:
            return close[0] if len(close) == 1 else None
        fuses = [p for p in fuses if place(tracks[p], charge["fired"]) is None]
    return fuses[0] if len(fuses) == 1 else None


def rammer(hit, rivals, tracks):
    """The one opponent that touched this tank at speed just before the loss."""
    track, t = tracks[hit["victim"]], hit["t"]
    found = []
    for rival in rivals:
        apart = [gap(place(tracks[rival], t - d), place(track, t - d))
                 for d in (0, 0.15, 0.3, 0.45, 0.6)]
        early, late = (gap(place(tracks[rival], t - d), place(track, t - d)) for d in (1.2, 0.3))
        if min(apart) <= TOUCH:
            found.append((rival, math.isfinite(early) and (early - late) / 0.9 >= CLOSING))
    return found[0][0] if len(found) == 1 and found[0][1] else None


def contact(hits, players, charges, fuses, deaths):
    """Name rams and Glom charges. Changes only losses that fit exactly one of them."""
    team = {p["id"]: p["team"] for p in players}
    tracks = {p["id"]: p["positions"] for p in players}
    died = {d["victim"]: d["t"] for d in deaths}
    for hit in hits:
        t, victim = hit["t"], hit["victim"]
        rivals = [p for p in team if team[p] != team[victim] and died.get(p, math.inf) > t - 1]
        own = [(c, owner(c, [p for p in fuses if team[p] != team[victim]], tracks))
               for c in charges if -BEFORE <= t - c["t"] <= AFTER]
        own = [(c, p) for c, p in own if p]
        # A charge also ends when its tank is destroyed, so only full damage counts.
        exact = hit["amount"] in {CHARGE * n for n in range(1, len(own) + 1)}
        if hit["source"] != "fire" and len({p for _, p in own}) == 1 and exact:
            charge, fuse = own[-1]
            hit.update(source="glom", shooter=fuse, fired=charge["fired"],
                       x=charge["x"], y=charge["y"])
        elif not hit["shooter"] and hit["source"] in (None, "crash"):
            rival = rammer(hit, rivals, tracks)
            at = rival and place(tracks[rival], t)
            if at:
                hit.update(source="ram", shooter=rival, fired=None, x=at["x"], y=at["y"])
    return hits
