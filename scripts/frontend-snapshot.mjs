import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Export the index, including partial stages. Never stash, switch or overwrite local edits.
const cwd = mkdtempSync(join(tmpdir(), "tyr-index-"));
try {
  execFileSync("git", [
    "checkout-index",
    "--all",
    "--ignore-skip-worktree-bits",
    "--prefix=" + cwd + "/",
  ]);
  const env = { ...process.env };
  for (const key of execFileSync("git", ["rev-parse", "--local-env-vars"], {
    encoding: "utf8",
  })
    .trim()
    .split("\n"))
    delete env[key];
  if (
    !readFileSync("package-lock.json").equals(
      readFileSync(join(cwd, "package-lock.json")),
    )
  )
    throw Error(
      "Stage the complete lockfile and run npm ci --ignore-scripts first.",
    );
  symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
  execFileSync("npm", ["run", "verify"], { cwd, env, stdio: "inherit" });
} finally {
  rmSync(cwd, { force: true, recursive: true });
}
