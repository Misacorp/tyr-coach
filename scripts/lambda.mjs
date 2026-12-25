// Pack the code that reads replays in AWS Lambda into one small zip.
import { execFileSync } from "node:child_process";
import { rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "vite";

const folder = resolve(import.meta.dirname, "../build/lambda");
rmSync(folder, { recursive: true, force: true });
await build({
  configFile: false,
  logLevel: "error",
  build: {
    ssr: "platform/lambda.ts",
    outDir: folder,
    target: "node26",
    rollupOptions: { output: { entryFileNames: "index.mjs" } },
  },
});
const zip = join(folder, "lambda.zip");
execFileSync("zip", ["-qjX", zip, join(folder, "index.mjs")]);
console.log(zip + " (" + statSync(zip).size + " bytes)");
