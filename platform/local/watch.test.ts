import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { example } from "../../src/example.ts";
import type { Report } from "../../src/report.ts";
import { match as recording } from "../../tests/recording.ts";
import { known, landed, Library, save, signature, take } from "./library.ts";
import { NameUnknown, type Reader, readRecording, several } from "./read.ts";

let root: string;
before(() => (root = mkdtempSync(join(tmpdir(), "watch-"))));
after(() => rmSync(root, { recursive: true }));
const place = () => mkdtempSync(join(root, "x"));
const drop = (
  folder: string,
  name: string,
  data: string | Uint8Array = "x",
) => {
  writeFileSync(join(folder, name), data);
  return join(folder, name);
};
const played = (hour: number, name = "Finch", more = {}): Report => {
  const m = structuredClone(example);
  m.roster![m.squadSuggestion.host].name = name;
  const stamp = "2026-01-01T" + String(hour).padStart(2, "0") + ":00:00";
  return { ...m, number: 1, played: stamp, ...more };
};
const gives =
  (match: Report, account = "a"): Reader =>
  async () => ({ account, match });
const never: Reader = () => assert.fail("Read again");
/** A library with its log. */
function start(folder: string, code = "a") {
  const library = new Library(join(folder, "matches"), code);
  const said: string[] = [];
  const failed = new Map<string, string>();
  const run = (paths: string[], read: Reader) =>
    take(library, paths, "finch", failed, { read, say: (x) => said.push(x) });
  const list = () => library.newest().map((m) => [m.played!, m.number]);
  return { library, said, run, list };
}

test("a file counts once its copy is complete", () => {
  const folder = place();
  const path = drop(folder, "Demo1.replay");
  drop(folder, "notes.txt");
  symlinkSync(path, join(folder, "Link2.replay"));
  const first = landed(folder, new Map());
  assert.deepEqual(first.ready, []);
  drop(folder, "Demo1.replay", "longer");
  const second = landed(folder, first.now);
  assert.deepEqual(second.ready, []);
  assert.deepEqual(landed(folder, second.now).ready, [path]);
});
test("a reused file name keeps both matches", async () => {
  const folder = place();
  const { run, list } = start(folder);
  const path = drop(folder, "Demo3.replay");
  assert.equal(await run([path], gives(played(10))), true);
  // Nothing new, so nothing is read again.
  assert.equal(await run([path], never), false);
  drop(folder, "Demo3.replay", "another match");
  await run([path], gives(played(9)));
  assert.deepEqual(list(), [
    ["2026-01-01T09:00:00", 4],
    ["2026-01-01T10:00:00", 3],
  ]);
});
test("uploads without a number get the next one", async () => {
  const folder = place();
  const { run, list } = start(folder);
  // The digits of a hash are not a number.
  await run([drop(folder, "ab12-upload.replay")], gives(played(10)));
  await run([drop(folder, "cd34-upload.replay")], gives(played(11)));
  assert.deepEqual(
    list().map(([, n]) => n),
    [1, 2],
  );
});
test("the same match again replaces its earlier half", async () => {
  const folder = place();
  const { library, run } = start(folder);
  const path = drop(folder, "Demo3.replay", "half");
  await run([path], gives(played(10, "Finch", { durationS: 60 })));
  drop(folder, "Demo3.replay", "whole file");
  await run([path], gives(played(10, "Finch", { durationS: 90 })));
  assert.deepEqual(
    library.newest().map((m) => [m.number, m.durationS]),
    [[3, 90]],
  );
});
test("a failure is named once and never stops the others", async () => {
  const folder = place();
  const { said, run } = start(folder);
  const good = drop(folder, "Demo1.replay");
  const bad = drop(folder, "Demo2.replay");
  const read: Reader = async (path) => {
    if (path === bad) throw Error("Broken");
    return { account: "a", match: played(10) };
  };
  assert.equal(await run([good, bad], read), true);
  assert.deepEqual(said, ["Skipped one recording (Broken).", "Added 1 match."]);
  assert.equal(await run([good, bad], never), false);
  drop(folder, "Demo2.replay", "complete now");
  assert.equal(await run([good, bad], gives(played(11))), true);
});
test("a name shared by two accounts stops everything", async () => {
  const folder = place();
  const { library, run } = start(folder);
  const paths = ["Demo1.replay", "Demo2.replay"].map((x) => drop(folder, x));
  const read: Reader = async (path) => ({ account: path, match: played(10) });
  await assert.rejects(run(paths, read), /different accounts/);
  assert.equal(library.size, 0);
});
test("a recording without a date is skipped", async () => {
  const folder = place();
  const { played: _, ...undated } = played(10);
  const { said, run } = start(folder);
  assert.equal(
    await run([drop(folder, "Demo1.replay")], gives(undated)),
    false,
  );
  assert.match(said[0], /no date/);
});
test("a wrong name is explained", async () => {
  const folder = place();
  const { said, run } = start(folder);
  await run([drop(folder, "Demo1.replay")], async () => {
    throw new NameUnknown("Name not found");
  });
  assert.match(said.at(-1)!, /--host/);
});
test("the library survives a restart and a new converter", async () => {
  const folder = place();
  const path = drop(folder, "Demo1.replay");
  await start(folder).run([path], gives(played(10)));
  const { library } = start(folder);
  assert.equal(library.host(), "finch");
  assert.equal(library.knows(signature(path)), true);
  const next = start(folder, "b").library;
  assert.equal(next.knows(signature(path)), false);
  // A match stays when its recording is gone.
  assert.equal(next.newest().length, 1);
});
test("the name comes from the latest export that has only one", () => {
  const folder = place();
  assert.equal(known(folder), undefined);
  const export_ = (name: string, age: number, ...people: string[]) => {
    const matches = people.map((person) => played(10, person));
    const text = people.length ? JSON.stringify({ matches }) : "broken";
    utimesSync(drop(folder, name, text), age, age);
  };
  export_("Roster.tyr.json", 0, "Old");
  export_("Roster 2.tyr.json", 1, "Finch");
  export_("Roster 3.tyr.json", 2, "Finch", "Rowan");
  export_("Roster 4.tyr.json", 9);
  assert.equal(known(folder), "finch");
});
test("saved files are private and replaced in one step", () => {
  const folder = place();
  const path = join(folder, "x.json");
  save(path, "1");
  save(path, "2");
  assert.equal(readFileSync(path, "utf8"), "2");
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(folder), ["x.json"]);
});
test("a recording is read in its own thread", async () => {
  const folder = place();
  const path = drop(folder, "Demo1.replay", recording());
  const { account, match } = await readRecording(path, "bea");
  assert.equal(match.roster![match.squadSuggestion.host].name, "Bea");
  assert.ok(!JSON.stringify(match).includes(account));
  await assert.rejects(readRecording(path, "nobody"), NameUnknown);
  const other = drop(folder, "Demo2.replay", "something else");
  await assert.rejects(readRecording(other, "bea"), (error: Error) => {
    assert.ok(!error.message.includes(folder));
    return true;
  });
});
test("results keep the order of their files", async () => {
  const slow = async (n: number) => {
    await new Promise((done) => setTimeout(done, 5 * (n % 3)));
    return n;
  };
  const list = Array.from({ length: 11 }, (_, i) => i);
  assert.deepEqual(await several(list, slow), list);
});

const convert = (folder: string, ...more: string[]) =>
  spawnSync(
    process.execPath,
    ["platform/local/convert.ts", folder, "--host", "Bea", ...more],
    { encoding: "utf8" },
  );
test("an export has names only when asked, and replaces nothing", () => {
  const folder = place();
  for (const name of ["Demo10.replay", "Demo2.replay"])
    drop(folder, name, recording());
  assert.equal(convert(folder).status, 0);
  const review = readFileSync(join(folder, "Review.tyr.json"), "utf8");
  assert.doesNotMatch(review, /Bea|Straße|played|roster/);
  assert.deepEqual(
    JSON.parse(review).matches.map((m: Report) => m.number),
    [2, 10],
  );
  assert.equal(convert(folder).status, 1);
  assert.equal(readFileSync(join(folder, "Review.tyr.json"), "utf8"), review);

  assert.equal(convert(folder, "--private-roster").status, 0);
  const named = join(folder, "Roster.tyr.json");
  assert.match(readFileSync(named, "utf8"), /Bea.*played/);
  assert.match(convert(folder, "--compare", named).stdout, /2 of 2 matches/);
  const changed = readFileSync(named, "utf8").replace(
    '"durationS":61',
    '"durationS":62',
  );
  const { status, stdout } = convert(
    folder,
    "--compare",
    drop(folder, "Old.json", changed),
  );
  assert.equal(status, 1);
  assert.match(stdout, /Match 2 differs in durationS\n1 of 2/);

  drop(folder, "Copy02.replay", recording());
  rmSync(join(folder, "Review.tyr.json"));
  assert.match(convert(folder).stderr, /same number/);
  assert.equal(existsSync(join(folder, "Review.tyr.json")), false);
});
test("recordings inside the checkout are refused", () => {
  for (const tool of ["watch", "convert", "receive"])
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          ["platform/local/" + tool + ".ts", "src"],
          {
            stdio: "pipe",
          },
        ),
      /outside this checkout/,
    );
});
