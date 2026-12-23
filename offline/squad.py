"""Private, per-match suggestions. Resolve the host locally before calling."""
from collections import defaultdict
from uuid import UUID


def _party(value):
    if isinstance(value, str):
        try:
            return UUID(value).int or None
        except ValueError:
            pass
    return None


def suggest_squad(state, rows, host_id):
    """Use only the confirmed host's team. Return match aliases, never identifiers."""
    if not host_id:
        return None
    accounts = defaultdict(set)
    clans = defaultdict(set)
    for record in state.player_identity.values():
        if record.get("class") not in {"BP_TyrPlayerState_C", "BP_PlayerRecord_C"}:
            continue
        name = record.get("name")
        if not name:
            continue
        if record.get("steam_id"):
            accounts[name].add(record["steam_id"])
        clan = record.get("clan")
        if isinstance(clan, str) and clan.strip(" []"):
            clans[name].add(clan.strip(" []").casefold())

    hosts = [name for name, ids in accounts.items() if host_id in ids]
    if len(hosts) != 1 or len(accounts[hosts[0]]) != 1:
        return None
    slots = {r["name"]: f"p{i}" for i, r in enumerate(rows, 1)}
    host = hosts[0]
    if host not in slots or len(slots) != len(rows):
        return None
    anchor = next(r for r in rows if r["name"] == host)
    allies = [r for r in rows if r["team"] == anchor["team"]]
    party_id = _party(anchor.get("partyId"))
    party = [r["name"] for r in allies if party_id and _party(r.get("partyId")) == party_id]
    clan = [r["name"] for r in allies if len(clans[host]) == 1 and clans[r["name"]] == clans[host]]
    if party_id:
        selected, source = party, "party"
    elif len(clan) > 1:
        selected, source = clan, "clan"
    else:
        selected, source = [host], "self"
    return {
        "host": slots[host],
        "members": [slots[name] for name in selected],
        "source": source,
        "needsReview": not party_id or bool(clan and set(clan) != set(party)),
    }
