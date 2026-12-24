// Shrink pictures from a copy of Stoke Games' GameData repository. Their license
// allows compression, not changes. Only empty space around a tank is left out.
// See public/stoke/README.md for the source.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, parse } from "node:path";
import { vehicles } from "./vehicles.mjs";
const from = process.argv[2];
if (!from) throw Error("Name the folder with a copy of GameData");
const kinds = [
  { to: "banners", folder: "maps/lobby", size: 640, quality: 0.6 },
  { to: "maps", folder: "maps/minimap", size: 1024, quality: 0.7 },
  { to: "tanks", folder: "vehicles", size: 160, quality: 0.82, trim: true },
];
// A map without ordinary matches.
const unused = ["ikarus-only"];
const browser = await chromium.launch({
  channel: process.platform === "darwin" ? "chrome" : undefined,
});
try {
  const page = await browser.newPage({ offline: true });
  for (const { to, folder, size, quality, trim } of kinds) {
    mkdirSync(join("public/stoke", to), { recursive: true });
    const source = join(from, "assets/images", folder);
    for (const file of readdirSync(source)) {
      const { name, ext } = parse(file);
      if (ext !== ".png" || unused.includes(name)) continue;
      const output = await page.evaluate(
        async ([src, size, quality, trim]) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          const canvas = document.createElement("canvas");
          const paint = canvas.getContext("2d", { willReadFrequently: true });
          let [l, t, r, b] = [0, 0, image.width, image.height];
          if (trim) {
            [canvas.width, canvas.height] = [r, b];
            paint.drawImage(image, 0, 0);
            const { data, width } = paint.getImageData(0, 0, r, b);
            [l, t, r, b] = [r, b, 0, 0];
            for (let i = 3; i < data.length; i += 4)
              if (data[i] > 40) {
                const x = ((i - 3) / 4) % width,
                  y = Math.floor((i - 3) / 4 / width);
                [l, r] = [Math.min(l, x), Math.max(r, x + 1)];
                [t, b] = [Math.min(t, y), Math.max(b, y + 1)];
              }
          }
          const scale = Math.min(1, size / Math.max(r - l, b - t));
          canvas.width = Math.round((r - l) * scale);
          canvas.height = Math.round((b - t) * scale);
          const box = [l, t, r - l, b - t, 0, 0, canvas.width, canvas.height];
          paint.imageSmoothingQuality = "high";
          paint.drawImage(image, ...box);
          return canvas.toDataURL("image/webp", quality);
        },
        [
          "data:image/png;base64," +
            readFileSync(join(source, file)).toString("base64"),
          size,
          quality,
          trim,
        ],
      );
      writeFileSync(
        join(
          "public/stoke",
          to,
          (vehicles[name] ?? name.replaceAll("-", "")) + ".webp",
        ),
        Buffer.from(output.split(",")[1], "base64"),
      );
    }
  }
} finally {
  await browser.close();
}
