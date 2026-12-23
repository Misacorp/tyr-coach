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


def convert(info, state, number, host):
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
    return account, match


def read_one(job):
    number, path, host = job
    with open(os.devnull, "w") as sink, redirect_stdout(sink), redirect_stderr(sink):
        from tyr_replay import decode
        info, state, _ = decode(str(path))
        return convert(info, state, number, host)


def bundle(results):
    accounts = set()
    matches = []
    for account, match in results:
        accounts.add(account)
        matches.append(match)
    if len(accounts) != 1:
        raise ValueError("Inconsistent host identity across recordings")
    return {"version": 1, "matches": matches}


def write_review(data, folder):
    target = folder / "Review.tyr.json"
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
    args = parser.parse_args()
    host = (args.host or getpass.getpass("Confirmed in-game display name: ")).strip().casefold()
    if not host:
        parser.error("A confirmed display name is required")
    try:
        folder = args.folder.resolve(strict=True)
        if Path(__file__).resolve().parents[1] in (folder, *folder.parents):
            parser.error("Keep review files outside this checkout")
        if (folder / "Review.tyr.json").exists():
            parser.error("Move the prior review before exporting another one")
        jobs = [(i, path, host) for i, path in recordings(folder)]
        with ProcessPoolExecutor(max_workers=3) as pool:
            result = bundle(pool.map(read_one, jobs))
        write_review(result, folder)
    except Exception as error:
        parser.error(f"Cannot create review ({type(error).__name__}). Check host and recordings.")
    print(f"Saved {len(result['matches'])} matches to Review.tyr.json")


if __name__ == "__main__":
    main()
