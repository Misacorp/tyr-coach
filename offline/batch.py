"""Create one private review bundle from numbered recordings."""
import argparse
from concurrent.futures import ProcessPoolExecutor
from contextlib import redirect_stderr, redirect_stdout
import getpass
import json
import os
from pathlib import Path
import re
import tempfile

from replay import normalize


def recordings(folder):
    files = {}
    for path in folder.iterdir():
        suffix = re.search(r"(\d+)\.replay$", path.name, re.IGNORECASE)
        if suffix and path.is_file() and not path.is_symlink():
            number = int(suffix[1])
            if number in files or number > 2**53 - 1:
                raise ValueError("Invalid or repeated recording number")
            files[number] = path
    if not 1 <= len(files) <= 50:
        raise ValueError("Expected 1 to 50 numbered recordings")
    return sorted(files.items())


def outcome(match):
    if match["scoreboard"] != "present" or not match["squadSuggestion"]:
        return None
    host = match["squadSuggestion"]["host"]
    team = next(p["team"] for p in match["players"] if p["id"] == host)
    final = {s["team"]: s["hp"] for s in match["teamHealth"]}
    if set(final) != {0, 1} or team not in final or list(final.values()).count(0) != 1:
        return None
    return "loss" if final[team] == 0 else "win"


def played(info):
    """When the match began on the recording computer's clock, without a time zone."""
    stamp = info["info"].get("timestampIso")
    if not isinstance(stamp, str) or not re.match(r"20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d", stamp):
        return None
    return stamp[:19]


def convert(info, state, number, host, *, include_roster=False):
    accounts = {r["steam_id"] for r in state.player_identity.values()
                if r.get("class") in {"BP_TyrPlayerState_C", "BP_PlayerRecord_C"}
                and r.get("steam_id") and (r.get("name") or "").strip().casefold() == host}
    if len(accounts) != 1:
        raise ValueError("Ambiguous or missing host")
    account, = accounts
    match = normalize(info, state, host_id=account)
    if not match.get("squadSuggestion"):
        raise ValueError("Ambiguous squad host")
    match["number"] = number
    match["outcome"] = outcome(match)
    if include_roster:
        from private_roster import private_roster
        match["roster"] = private_roster(state, match["build"])
        if played(info):
            match["played"] = played(info)
    return account, match


def read_one(job):
    number, path, host, include_roster = job
    with open(os.devnull, "w") as sink, redirect_stdout(sink), redirect_stderr(sink):
        from replay import load_decoder
        decode = load_decoder()
        info, state, _ = decode(str(path))
        return convert(info, state, number, host, include_roster=include_roster)


def bundle(results):
    accounts = set()
    matches = []
    for account, match in results:
        accounts.add(account)
        matches.append(match)
    if len(accounts) != 1:
        raise ValueError("Inconsistent host identity across recordings")
    modes = {"roster" in match for match in matches}
    if len(modes) != 1:
        raise ValueError("Mixed privacy modes")
    return {"version": 2 if True in modes else 1, "matches": matches}


def filename(version):
    return {1: "Review.tyr.json", 2: "Roster.tyr.json"}[version]


def write_review(data, folder):
    target = folder / filename(data["version"])
    payload = json.dumps(data, separators=(",", ":"), allow_nan=False).encode()
    if len(payload) >= 60_000_000:
        raise ValueError("Review too large")
    # Same-volume hard link publishes a complete private file without overwriting.
    with tempfile.NamedTemporaryFile(dir=folder) as temp:
        temp.write(payload)
        temp.flush()
        os.link(temp.name, target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--host", help="Confirmed display name. Omit for a private prompt.")
    parser.add_argument("--private-roster", action="store_true",
                        help="Include player names in a separate private roster file.")
    args = parser.parse_args()
    target = filename(2 if args.private_roster else 1)
    host = (args.host or getpass.getpass("Confirmed in-game display name: ")).strip().casefold()
    if not host:
        parser.error("A confirmed display name is required")
    try:
        folder = args.folder.resolve(strict=True)
        if Path(__file__).resolve().parents[1] in (folder, *folder.parents):
            parser.error("Keep review files outside this checkout")
        if (folder / target).exists():
            parser.error("Move the prior review before exporting another one")
        jobs = [(i, path, host, args.private_roster) for i, path in recordings(folder)]
        with ProcessPoolExecutor(max_workers=3) as pool:
            result = bundle(pool.map(read_one, jobs))
        write_review(result, folder)
    except Exception as error:
        parser.error(f"Cannot create review ({type(error).__name__}). Check host and recordings.")
    print(f"Saved {len(result['matches'])} matches to {target}")


if __name__ == "__main__":
    main()
