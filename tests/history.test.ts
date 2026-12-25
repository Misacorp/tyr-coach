import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { earlier, habit, newest, usual } from "../src/history.ts";
import { scored } from "../src/shots.ts";
import { when } from "../src/messages.ts";
import type { Report } from "../src/report.ts";

const at = (number: number, played?: string, dealt = 0): Report => ({
  ...example,
  number,
  ...(played ? { played } : {}),
  deaths: [],
  blocked: [],
  modules: [],
  hits: dealt
    ? [{ ...example.hits![0], victim: "p9", shooter: "p1", amount: dealt }]
    : [],
});
const day = (n: number) => "2026-01-0" + n + "T10:00:00";

test("the newest match leads, and file numbers do not decide", () => {
  const list = [at(9, day(1)), at(1, day(3)), at(2, day(2)), at(5), at(7)];
  assert.deepEqual(
    newest(list).map((m) => m.number),
    [1, 2, 9, 7, 5],
  );
});
test("hindsight: only matches played before this one count", () => {
  const list = [1, 2, 3, 4, 5].map((n) => at(n, day(n), 100 * n));
  assert.deepEqual(
    earlier(list, list[3]).map((m) => m.number),
    [3, 2, 1],
  );
  assert.equal(usual(list, list[3])?.dealt, 200);
  // The fifth match is later and must not change what was usual.
  assert.deepEqual(usual(list.slice(0, 4), list[3]), usual(list, list[3]));
  assert.equal(habit(list, list[1], "trade").length, 2);
});
test("usual needs three earlier matches in the same tank", () => {
  const list = [1, 2, 3].map((n) => at(n, day(n), 100));
  assert.equal(usual(list, list[2]), undefined);
  const other = structuredClone(at(4, day(4), 100));
  other.roster!.p1.tank = "Maul";
  assert.equal(usual([...list, other], other), undefined);
  const unknown = structuredClone(at(5, day(5), 100));
  unknown.roster!.p1.tank = null;
  assert.equal(usual([...list, unknown], unknown), undefined);
});
test("a habit counts only matches in the same tank", () => {
  const list = [at(1, day(1), 2000), at(2, day(2), 10), at(3, day(3), 2000)];
  list[0] = structuredClone(list[0]);
  list[0].roster!.p1.tank = "Maul";
  assert.deepEqual(habit(list, list[2], "trade"), [false, true]);
});
test("a habit marks matches with the finding, oldest first", () => {
  const list = [at(1, day(1), 2000), at(2, day(2), 10), at(3, day(3), 2000)];
  assert.deepEqual(habit(list, list[2], "trade"), [true, false, true]);
});
test("the time of a match is short when it is recent", () => {
  const m = { played: "2026-01-02T21:00:00", durationS: 300 };
  const at = (clock: string) => when(m, new Date("2026-01-" + clock));
  assert.equal(at("02T21:06:00"), "Just now");
  assert.equal(at("02T21:14:59"), "Just now");
  assert.equal(at("02T21:15:01"), "21:00");
  assert.equal(at("03T00:30:00"), "2 Jan, 21:00");
  // A clock that is ahead never makes an old match new.
  assert.equal(at("02T11:00:00"), "21:00");
  assert.equal(when({ durationS: 300 }), undefined);
});
test("the scoreboard counts damage the recording missed, when it is there", () => {
  const m = structuredClone(example);
  const id = m.squadSuggestion.host;
  const me = m.players.find((p) => p.id === id)!;
  me.damage = 900;
  assert.equal(scored({ ...m, scoreboard: "present" }, id, 700), 900);
  // A recording never holds hits that did not happen.
  assert.equal(scored({ ...m, scoreboard: "present" }, id, 950), 950);
  assert.equal(scored({ ...m, scoreboard: "missing" }, id, 700), null);
});
