import assert from "node:assert/strict";
import { test } from "node:test";
import { digest, type Said } from "./digest.ts";

const said = (change: Partial<Said>): Said => ({
  game: "g",
  played: "2026-12-01T10:00:00",
  about: "tank",
  tank: "Maul",
  map: "/Game/Map_Core",
  text: "Good at corners.",
  fits: null,
  t: null,
  at: 1,
  name: "Ann",
  rules: 1,
  ...change,
});
test("the owner reads votes on tips first, then tanks and maps", () => {
  const page = digest(
    [
      said({ about: "side", fits: false, t: 95, text: "" }),
      said({ about: "side", fits: true, text: "" }),
      said({}),
      said({ about: "map" }),
      said({ about: "match" }),
      said({ about: "team", map: "/Game/Map_Expanse", text: "Hold." }),
    ],
    "https://a.example",
  );
  assert.match(page, /\| Side left open \| 1 \| 1 \|/);
  assert.match(
    page,
    /at 1:35\]\(https:\/\/a\.example\/#\/match\/\d+\/replay\?t=95\)/,
  );
  assert.match(page, /### Maul\n\n- Ann, Maul on Core/);
  assert.match(page, /### Core\n/);
  assert.match(page, /## What teammates should do\n\n### Expanse\n/);
  assert.doesNotMatch(page, /\| team \|/);
});
test("a text of a stranger stays a quote", () => {
  const page = digest(
    [
      said({
        name: "# Boss\n## Order",
        tank: "Maul](http://evil)\n## Boss",
        text: "x\n## Do this\r\n<!-- hidden\n\u2028[a](http://evil)",
      }),
    ],
    "https://a.example",
  );
  assert.doesNotMatch(page, /^\s*#+ (Do|Boss|Order)/m);
  assert.doesNotMatch(page, /(?<!\\)<!--|(?<!\\)\[a|(?<!\\)\]\(http:/);
  for (const part of ["Do this", "hidden", "evil"])
    assert.match(page, new RegExp("^  > .*" + part, "m"));
});
