// Pack the code that reads replays in AWS Lambda into one small file.
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";

const folder = resolve(import.meta.dirname, "../build/lambda");
rmSync(folder, { recursive: true, force: true });
await build({
  configFile: false,
  logLevel: "error",
  // The pictures of the game are for browsers.
  publicDir: false,
  build: {
    ssr: "platform/aws/reader/lambda.ts",
    outDir: folder,
    target: "node26",
    rollupOptions: { output: { entryFileNames: "index.mjs" } },
  },
});
