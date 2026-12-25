import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import { bannerOf } from "../src/banners.ts";
import { mapFrame } from "../src/maps.ts";
import { mapName } from "../src/messages.ts";

const folder = "public/stoke/";
test("every map picture is used, small and next to its license", () => {
  const files = readdirSync(folder + "banners");
  assert.ok(files.length >= 10);
  for (const file of files) {
    assert.equal(bannerOf(file.split(".")[0]), "/stoke/banners/" + file);
    assert.ok(statSync(folder + "banners/" + file).size < 25_000, file);
  }
  // Stoke Games allows the pictures only together with this text.
  assert.ok(existsSync(folder + "LICENSE"));
});
test("the map itself has a picture too, and a new map has none", () => {
  for (const file of readdirSync(folder + "maps")) {
    const { picture } = mapFrame("Map_" + file.split(".")[0])!;
    assert.equal(picture, "/stoke/maps/" + file);
  }
  assert.equal(mapFrame("Map_Dunes")?.picture, undefined);
});
test("a map is found by its name in the game, and a new one has no picture", () => {
  assert.equal(
    bannerOf("/Game/Maps/Map_WindValley"),
    "/stoke/banners/windvalley.webp",
  );
  assert.equal(bannerOf("Map_Brandnew"), undefined);
  // A revised map keeps its name and pictures.
  const revised = "/TyrMapCore/Maps/Map_Core_V2";
  assert.equal(mapName(revised), "Core");
  assert.equal(bannerOf(revised), "/stoke/banners/core.webp");
  assert.equal(mapFrame(revised)?.picture, "/stoke/maps/core.webp");
});
