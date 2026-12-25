// Build the uploader. With a Windows node.exe as argument it becomes one .exe.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "vite";

const folder = resolve(import.meta.dirname, "../build/uploader");
rmSync(folder, { recursive: true, force: true });
await build({
  configFile: false,
  logLevel: "error",
  build: {
    ssr: "platform/local/upload.ts",
    outDir: folder,
    rollupOptions: { output: { format: "cjs", entryFileNames: "upload.cjs" } },
  },
});
const bundle = join(folder, "upload.cjs");
console.log(bundle);
const node = process.argv[2];
if (node) {
  const windows = readFileSync(node).subarray(0, 2).toString() === "MZ";
  const output = join(
    folder,
    "Tyr Coach Uploader" + (windows ? ".exe" : ""),
  );
  const config = join(folder, "sea.json");
  writeFileSync(
    config,
    JSON.stringify({
      main: bundle,
      output,
      executable: resolve(node),
      disableExperimentalSEAWarning: true,
      // Nothing in the player's environment changes what this program runs.
      execArgvExtension: "none",
    }),
  );
  execFileSync(process.execPath, ["--build-sea", config], { stdio: "inherit" });
  console.log(output);
}
