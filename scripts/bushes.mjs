// Find the bushes on the map pictures of Stoke Games, and write src/bushes.ts.
// Each picture draws them in one color of its own. See docs/replays.md#bushes.
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { format } from "prettier";
import { mapFrame } from "../src/maps.ts";

// The least and the most hue, then the least and the most of saturation and
// value. Then circles of the picture that have the same color without bushes.
const colors = {
  core: [165, 184, 0.6, 1, 0.72, 1],
  divide: [44, 160, 0.36, 1, 0.18, 0.72],
  expanse: [
    6,
    22,
    0.29,
    0.52,
    0.52,
    0.82,
    [888, 505, 170],
    [328, 425, 56],
    [328, 580, 56],
  ],
  fields: [245, 292, 0.3, 1, 0.4, 1],
  ravine: [125, 178, 0.5, 1, 0.3, 1],
  scorch: [196, 226, 0.17, 1, 0.24, 1],
  windvalley: [160, 200, 0.45, 1, 0.35, 1, [218, 118, 24]],
};
// Pixels. Smaller spots are noise, and a big bush becomes several circles.
const least = 12,
  cell = 14;

// Runs in the browser.
async function find([src, rule, least, cell]) {
  const [h0, h1, s0, s1, v0, v1, ...not] = rule;
  const image = new Image();
  image.src = src;
  await image.decode();
  const { width, height } = image;
  const canvas = new OffscreenCanvas(width, height);
  const paint = canvas.getContext("2d");
  paint.drawImage(image, 0, 0);
  const { data } = paint.getImageData(0, 0, width, height);
  const fits = (i) => {
    const [r, g, b] = data.subarray(4 * i, 4 * i + 3);
    const top = Math.max(r, g, b),
      span = top - Math.min(r, g, b);
    if (!span) return false;
    const turn =
      top === r
        ? ((g - b) / span + 6) % 6
        : top === g
          ? (b - r) / span + 2
          : (r - g) / span + 4;
    const [h, s, v] = [60 * turn, span / top, top / 255];
    const x = i % width,
      y = Math.floor(i / width);
    return (
      h >= h0 &&
      h < h1 &&
      s >= s0 &&
      s <= s1 &&
      v >= v0 &&
      v <= v1 &&
      !not.some(([a, b, r]) => Math.hypot(x - a, y - b) < r)
    );
  };
  const open = new Set();
  for (let i = 0; i < width * height; i++) if (fits(i)) open.add(i);
  const found = [];
  for (const first of open) {
    // Everything that touches it, also at a corner.
    const spot = [first];
    open.delete(first);
    for (const i of spot)
      for (const row of [-width, 0, width])
        for (const j of [i + row - 1, i + row, i + row + 1])
          if (open.delete(j)) spot.push(j);
    if (spot.length < least) continue;
    const cells = new Map();
    for (const i of spot) {
      const x = i % width,
        y = Math.floor(i / width);
      const key = Math.floor(x / cell) + " " + Math.floor(y / cell);
      const sum = cells.get(key) ?? [0, 0, 0];
      cells.set(key, [sum[0] + x, sum[1] + y, sum[2] + 1]);
    }
    for (const [x, y, n] of cells.values())
      if (n >= 6) found.push([x / n / width, y / n / width, n / width ** 2]);
  }
  return found;
}

const browser = await chromium.launch({
  channel: process.platform === "darwin" ? "chrome" : undefined,
});
const lists = {};
try {
  const page = await browser.newPage({ offline: true });
  for (const [map, rule] of Object.entries(colors)) {
    const file = readFileSync("public/stoke/maps/" + map + ".webp");
    const src = "data:image/webp;base64," + file.toString("base64");
    const found = await page.evaluate(find, [src, rule, least, cell]);
    const { x, y, size } = mapFrame(map);
    lists[map] = found.flatMap(([a, b, area]) => [
      Math.round(x + (a - 0.5) * size),
      Math.round(y + (b - 0.5) * size),
      Math.round(Math.sqrt(area / Math.PI) * size),
    ]);
    console.log(map, found.length);
  }
} finally {
  await browser.close();
}
const text = `// Written by scripts/bushes.mjs. Do not edit.
/** Every bush of a map as circles: x, y and radius in world metres, one after
 * the other. */
export const bushes: Record<string, string> = ${JSON.stringify(
  Object.fromEntries(
    Object.entries(lists).map(([map, list]) => [map, list.join(" ")]),
  ),
)};
`;
writeFileSync("src/bushes.ts", await format(text, { parser: "typescript" }));
