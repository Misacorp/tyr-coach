"""Turn every new recording in a folder into feedback, seconds after it lands."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import webbrowser

from batch import bundle, read_one

REPO = Path(__file__).resolve().parents[1]
PAUSE = 2
LIMIT = 50
PAGE = "Tyr Coach.html"


def version():
    """Changes with the converter, so that older results are converted again."""
    code = hashlib.sha256()
    for path in sorted(Path(__file__).parent.glob("*.py")):
        if not path.name.startswith("test_") and path.name != "watch.py":
            code.update(path.read_bytes())
    return code.hexdigest()[:12]


def signature(path):
    stat = path.stat()
    return [path.name, stat.st_size, stat.st_mtime_ns]


def landed(folder, before):
    """Recordings that did not change since the last look, and all as seen now."""
    now = {}
    for path in sorted(folder.iterdir()):
        if path.suffix.lower() == ".replay" and path.is_file() and not path.is_symlink():
            now[path] = signature(path)
    return [path for path, seen in now.items() if before.get(path) == seen], now


def named(match):
    """The recording player's own display name in a private match."""
    return match["roster"][match["squadSuggestion"]["host"]]["name"].strip().casefold()


def known(folder):
    """The name in the latest private export here, if all its matches agree."""
    exports = sorted(folder.glob("Roster*.tyr.json"), key=lambda path: path.stat().st_mtime)
    for path in reversed(exports):
        try:
            names = {named(match) for match in json.loads(path.read_text())["matches"]}
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
        if len(names) == 1:
            return names.pop()


class Library:
    """One private file per match. A match is known by the moment it began."""

    def __init__(self, folder, code):
        self.folder, self.code = folder, code
        folder.mkdir(mode=0o700, exist_ok=True)
        self.items = {path: json.loads(path.read_text())
                      for path in sorted(folder.glob("*.match.json"))}

    def host(self):
        """The player of the newest match, so the name is only asked once."""
        for item in reversed(self.items.values()):
            return named(item["match"])

    def knows(self, seen):
        return any(item["source"] == seen and item["code"] == self.code
                   for item in self.items.values())

    def add(self, match, seen):
        """Save one match. A recording copied again replaces its earlier half."""
        if "played" not in match:
            raise ValueError("Recording has no date")
        path = self.folder / (re.sub(r"\D", "", match["played"]) + ".match.json")
        taken = {item["match"]["number"] for other, item in self.items.items() if other != path}
        old = self.items.get(path)
        if old:
            match["number"] = old["match"]["number"]
        elif not match["number"] or match["number"] in taken:
            # The game reuses its file names, and an upload has no number at all.
            match["number"] = max(taken, default=0) + 1
        self.items[path] = {"code": self.code, "source": seen, "match": match}
        save(path, json.dumps(self.items[path], separators=(",", ":"), allow_nan=False))

    def newest(self):
        order = sorted(self.items.values(), key=lambda item: item["match"]["played"])
        return [item["match"] for item in order[-LIMIT:]]


def save(path, text):
    """Replace a private file in one step, so no reader ever sees half of it."""
    temp = path.with_name("." + path.name)
    temp.unlink(missing_ok=True)
    with open(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
        file.write(text)
    os.replace(temp, path)


def publish(folder, matches):
    """Write the private page and return its path."""
    data = folder / "Roster.tyr.json"
    save(data, json.dumps({"version": 2, "matches": matches},
                          separators=(",", ":"), allow_nan=False))
    fresh = folder / "Next.html"
    fresh.unlink(missing_ok=True)
    subprocess.run(["node", "scripts/standalone.mjs", str(data), fresh.name], cwd=REPO, check=True)
    os.replace(fresh, folder / PAGE)
    # What all matches so far say about each tip. For whoever tunes the rules.
    subprocess.run(["node", "scripts/evidence.mjs", str(data), "--save"], cwd=REPO, check=True)
    return folder / PAGE


def convert(paths, host, read=read_one):
    """Matches by path. A recording that cannot be read gives its error's name."""
    jobs = []
    for path in paths:
        suffix = re.search(r"(\d{1,9})\.replay$", path.name, re.IGNORECASE)
        jobs.append((int(suffix[1]) if suffix else 0, path, host, True))
    if len(jobs) == 1 or read is not read_one:
        return {path: attempt(read, job) for path, job in zip(paths, jobs)}
    with ProcessPoolExecutor(max_workers=4) as pool:
        waiting = {path: pool.submit(attempt, read, job) for path, job in zip(paths, jobs)}
        return {path: task.result() for path, task in waiting.items()}


def attempt(read, job):
    try:
        return read(job)
    except Exception as error:
        # Keep names, identifiers and local paths out of failure messages.
        return type(error).__name__


def take(library, paths, host, failed, read=read_one, say=print):
    """Add recordings that are new or changed. Returns whether anything did."""
    fresh = [path for path in paths
             if not library.knows(signature(path)) and failed.get(path) != signature(path)]
    if not fresh:
        return False
    seen = {path: signature(path) for path in fresh}
    results = convert(fresh, host, read)
    good = {path: result for path, result in results.items() if not isinstance(result, str)}
    if good:
        bundle(good.values())  # Stops when the name belongs to different accounts.
    added = 0
    for path, result in results.items():
        try:
            if isinstance(result, str):
                raise ValueError(result)
            library.add(result[1], seen[path])
            added += 1
        except ValueError as error:
            # Try again only once the file changes, for example after a slow copy.
            failed[path] = seen[path]
            say(f"Skipped one recording ({error}).")
    if not added and all(result == "ValueError" for result in results.values()):
        say("Nothing matched. Check the in-game name, or pass it with --host.")
    if added:
        say(f"Added {added} match{'' if added == 1 else 'es'}.")
    return added > 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Where new recordings arrive.")
    parser.add_argument("--host", help="Confirmed display name. Asked once if left out.")
    parser.add_argument("--once", action="store_true", help="Handle what is there, then stop.")
    parser.add_argument("--quiet", action="store_true", help="Do not open the page.")
    args = parser.parse_args()
    try:
        folder = args.folder.resolve(strict=True)
    except OSError:
        parser.error("Folder not found")
    if REPO in (folder, *folder.parents):
        parser.error("Keep recordings outside this checkout")
    home = folder / "Feedback"
    home.mkdir(mode=0o700, exist_ok=True)
    library = Library(home / "matches", version())
    try:
        host = (args.host or library.host() or known(folder)
                or getpass.getpass("Your in-game name (typing stays hidden): ")).strip().casefold()
    except (KeyboardInterrupt, EOFError):
        sys.exit("\nStopped. No name given.")
    if not host:
        parser.error("A confirmed display name is required")
    failed = {}
    _, before = landed(folder, {})
    if not library.items:
        print("Converting what is already here. This can take some seconds.", flush=True)
    if not args.once:
        print("Waiting for recordings. Press Ctrl+C to stop.")
    try:
        while True:
            time.sleep(PAUSE)
            ready, before = landed(folder, before)
            if take(library, ready, host, failed) or (args.once and library.items):
                page = publish(home, library.newest())
                if not args.quiet:
                    webbrowser.open(page.as_uri())
            if args.once:
                return
    except KeyboardInterrupt:
        pass
    except Exception as error:
        sys.exit(f"Stopped ({type(error).__name__}). See docs/replays.md.")


if __name__ == "__main__":
    main()
