// Draw every tank from above with the models from Stoke Games' GameData. The game
// has no such pictures. Hull and turret become two pictures, so that the map can
// turn them apart. Also writes src/tops.ts with their outlines.
// Needs a folder with "three" installed. It is not part of this project.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { format } from "prettier";
import { vehicles } from "./vehicles.mjs";
const [from, library] = process.argv.slice(2);
if (!from || !library)
  throw Error("Name a copy of GameData and a folder with three installed");
const to = "public/stoke/tops";
const span = 20; // Metres across each picture, with the tank in the middle.
const size = 400;
mkdirSync(to, { recursive: true });

// Runs in the browser.
async function draw([model, span, size]) {
  const THREE = await import("/node_modules/three/build/three.module.js");
  const { GLTFLoader } =
    await import("/node_modules/three/examples/jsm/loaders/GLTFLoader.js");
  const bytes = Uint8Array.from(atob(model), (c) => c.charCodeAt(0));
  const { scene: root } = await new GLTFLoader().parseAsync(bytes.buffer, "");
  const scene = new THREE.Scene();
  scene.add(root, new THREE.HemisphereLight(0xffffff, 0x8090a0, 2.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, 10, -4);
  scene.add(sun);
  root.updateMatrixWorld(true);
  const turret = root.getObjectByName("jnt_turret");
  const moving = new Set();
  turret.traverse((bone) => moving.add(bone));
  // Triangles that follow the turret, and all others.
  const parts = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { index, attributes } = mesh.geometry;
    const { skinIndex, skinWeight } = attributes;
    const loose = mesh.skeleton.bones.map((bone) => moving.has(bone));
    const split = { hull: [], gun: [] };
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(i + k));
      let weight = 0;
      for (const v of corners)
        for (let j = 0; j < 4; j++)
          if (loose[skinIndex.getComponent(v, j)])
            weight += skinWeight.getComponent(v, j);
      split[weight > 1.5 ? "gun" : "hull"].push(...corners);
    }
    parts.push([mesh, split]);
  });
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(size, size);
  const half = span / 2;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 1, 200);
  camera.position.set(0, 100, 0);
  // The front points right and the right side points down, as on the map.
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);

  function outline(paint) {
    const { data } = paint.getImageData(0, 0, size, size);
    const solid = (x, y) =>
      x >= 0 &&
      y >= 0 &&
      x < size &&
      y < size &&
      data[4 * (y * size + x) + 3] > 90;
    // The largest connected area. Loose specks have no outline.
    const seen = new Uint8Array(size * size);
    let area = [];
    for (let i = 0; i < seen.length; i++) {
      if (seen[i] || !solid(i % size, Math.floor(i / size))) continue;
      const found = [i];
      seen[i] = 1;
      for (const at of found) {
        const [x, y] = [at % size, Math.floor(at / size)];
        for (const [a, b] of [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ])
          if (solid(a, b) && !seen[b * size + a]) {
            seen[b * size + a] = 1;
            found.push(b * size + a);
          }
      }
      if (found.length > area.length) area = found;
    }
    const inside = new Set(area);
    const has = (x, y) => x >= 0 && x < size && inside.has(y * size + x);
    // Walk along pixel edges with the area on the right.
    const begin = Math.min(...area);
    let [x, y] = [begin % size, Math.floor(begin / size)];
    const [x0, y0] = [x, y];
    let d = 0;
    const steps = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    // Pixels ahead on the left and right of the current corner.
    const ahead = [
      [
        [0, -1],
        [0, 0],
      ],
      [
        [0, 0],
        [-1, 0],
      ],
      [
        [-1, 0],
        [-1, -1],
      ],
      [
        [-1, -1],
        [0, -1],
      ],
    ];
    const points = [];
    do {
      points.push([x, y]);
      const [left, right] = ahead[d];
      if (has(x + left[0], y + left[1])) d = (d + 3) % 4;
      else if (!has(x + right[0], y + right[1])) {
        d = (d + 1) % 4;
        continue;
      }
      x += steps[d][0];
      y += steps[d][1];
    } while (x !== x0 || y !== y0 || points.length < 3);
    // Drop corners that change the shape by less than a tenth of a metre.
    const simple = (list) => {
      const [a, b] = [list[0], list.at(-1)];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let [far, at] = [0, 0];
      list.forEach((p, i) => {
        const off =
          long === 1
            ? Math.hypot(p[0] - a[0], p[1] - a[1])
            : Math.abs(
                (b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1]),
              ) / long;
        if (off > far) [far, at] = [off, i];
      });
      return far > 2
        ? [
            ...simple(list.slice(0, at + 1)).slice(0, -1),
            ...simple(list.slice(at)),
          ]
        : [a, b];
    };
    const middle = Math.floor(points.length / 2);
    const kept = [
      ...simple(points.slice(0, middle + 1)).slice(0, -1),
      ...simple([...points.slice(middle), points[0]]).slice(0, -1),
    ];
    return kept.map((p) =>
      p.map((n) => +((n * span) / size - span / 2).toFixed(1)),
    );
  }

  const pictures = {};
  const outlines = {};
  for (const part of ["hull", "gun"]) {
    for (const [mesh, split] of parts) mesh.geometry.setIndex(split[part]);
    renderer.render(scene, camera);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const paint = canvas.getContext("2d", { willReadFrequently: true });
    paint.drawImage(renderer.domElement, 0, 0);
    pictures[part] = canvas.toDataURL("image/webp", 0.8);
    outlines[part] = outline(paint);
  }
  const pivot = turret.getWorldPosition(new THREE.Vector3());
  return { pictures, outlines, pivot: [pivot.x, pivot.z] };
}

const browser = await chromium.launch({
  channel: process.platform === "darwin" ? "chrome" : undefined,
});
const rows = [];
try {
  const context = await browser.newContext();
  await context.route("**/*", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/node_modules/three/") && !pathname.includes(".."))
      return route.fulfill({ path: join(library, pathname) });
    if (pathname !== "/") return route.abort();
    const imports = { three: "/node_modules/three/build/three.module.js" };
    const map = JSON.stringify({ imports });
    return route.fulfill({
      contentType: "text/html",
      body: '<script type="importmap">' + map + "</script>",
    });
  });
  for (const [code, name] of Object.entries(vehicles)) {
    const page = await context.newPage();
    await page.goto("http://tops.localhost/");
    const file = join(from, "assets/models/vehicles", code + "-visual.glb");
    const model = readFileSync(file).toString("base64");
    const top = await page.evaluate(draw, [model, span, size]);
    await page.close();
    for (const [part, picture] of Object.entries(top.pictures))
      writeFileSync(
        join(to, name + "-" + part + ".webp"),
        Buffer.from(picture.split(",")[1], "base64"),
      );
    const path = (points) =>
      "M" + points.map((p) => p.join(" ")).join("L") + "Z";
    const bounds = [0, 1].map((axis) =>
      Math.max(...top.outlines.hull.map((p) => Math.abs(p[axis]))),
    );
    rows.push([
      name,
      {
        pivot: +top.pivot[0].toFixed(2),
        reach: bounds,
        hull: path(top.outlines.hull),
        gun: path(top.outlines.gun),
      },
    ]);
  }
} finally {
  await browser.close();
}
rows.sort(([a], [b]) => a.localeCompare(b));
const text = `// Written by scripts/tops.mjs. Tanks from above in metres, front to the right.
import type { Tank } from "./tanks.ts";
type Top = {
  /** How far ahead of the middle the turret turns. */
  pivot: number;
  /** From the middle to the end and to the side of the hull. */
  reach: number[];
  hull: string;
  gun: string;
};
/** Metres across each picture. */
export const span = ${span};
export const tops: Record<Tank, Top> = ${JSON.stringify(Object.fromEntries(rows))};
`;
writeFileSync("src/tops.ts", await format(text, { parser: "typescript" }));
