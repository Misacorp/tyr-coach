import assert from "node:assert/strict";
import { test } from "node:test";
import { copies, helpersOf } from "./copies.mjs";

const sum = (name, list, total) => `
/** Adds up what each player lost. The rest is not said here. */
export function ${name}(${list}, wanted) {
  const ${total} = new Map();
  for (const row of ${list}) {
    if (!wanted.includes(row.player) || row.amount <= 0) continue;
    const before = ${total}.get(row.player) ?? 0;
    ${total}.set(row.player, before + Math.round(row.amount * 10) / 10);
  }
  return [...${total}].sort((a, b) => b[1] - a[1]).slice(0, 5);
}`;

test("finds a copy, also with other names", () => {
  const same = copies({
    "a.ts": sum("one", "list", "sums"),
    "b.ts": sum("one", "list", "sums"),
  });
  assert.deepEqual(
    same.map((c) => [c.kind, c.file, c.of]),
    [["same", "b.ts", "a.ts:3"]],
  );
  const [renamed, ...more] = copies({
    "a.ts": sum("one", "list", "sums"),
    "b.ts": sum("lost", "hits", "byPlayer"),
  });
  assert.deepEqual([renamed.kind, renamed.of, more], ["renamed", "a.ts:3", []]);
});
test("leaves imports, tables and code that only looks alike", () => {
  const names = Array.from({ length: 60 }, (_, i) => "name" + i).join(", ");
  const imports = `import { ${names} } from "./x";`;
  assert.deepEqual(copies({ "a.ts": imports, "b.ts": imports }), []);
  const table = (n) =>
    "const rows = [" +
    Array.from({ length: 40 }, (_, i) => `[${i * n}, "x${i}"]`) +
    "];";
  assert.deepEqual(copies({ "a.ts": table(2), "b.ts": table(3) }), []);
  // Two that begin alike and then do something else.
  const short = (rest) =>
    `export function pick(list) { const found = []; for (const row of list) if (row.good) ${rest} }`;
  const [a, b] = [
    "found.push(row.name); return found;",
    "found.unshift(row); return found.length;",
  ].map(short);
  assert.deepEqual(copies({ "a.ts": a, "b.ts": b }), []);
});
test("lists what can be used again, with its first sentence", () => {
  const page = helpersOf({
    "src/a.ts":
      sum("lost", "hits", "sums") +
      "\nfunction own() {}\nexport const two = () => 2;",
  });
  assert.match(
    page,
    /## src\/a\.ts\n\n- `lost`: Adds up what each player lost\.\n- `two`\n$/,
  );
});
