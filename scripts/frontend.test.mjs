import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { inspect } from "./frontend.mjs";

const tokens = { gap: { category: "space" }, ink: { category: "color" } };
const button = `import { Button as Control } from 'react-aria-components'
type Props = { label: string }
/** Use when performing an action. */
export function Button({ label }: Props) { return <Control>{label}</Control> }`;
const hook =
  "/** Use when playing. */\nexport function useTime(t: number) { return t }";
const good = {
  "src/ui/Button.tsx": button,
  "src/hooks/useTime.ts": hook,
  "src/Screen.tsx":
    'const view = <Button label={messages.play}><path fill={theme.ink} d="M5 5" /></Button>',
  "src/page.module.css":
    ".root { display:grid; gap:var(--gap); width:100%; color:var(--ink); margin:0 auto; top:calc(-1 * var(--gap)) }",
};
test("valid controls, geometry, hook parameter and API appear in the catalog", () => {
  const { errors, catalog } = inspect(good, tokens);
  assert.deepEqual(errors, []);
  assert.match(catalog, /label: string/);
  assert.match(catalog, /useTime.*\n.*t: number/);
});
for (const [rule, source, path = "src/Test.tsx"] of [
  ["facade", 'import {Button} from "react-aria-components"'],
  ["facade", 'const x = import("react-aria-components")'],
  ["control", "<button/>"],
  ["control", "<select/>"],
  ["control", '<input type="file"/>'],
  ["control", '<input type="range"/>'],
  ["copy", "<p>Wrong</p>"],
  ["copy", '<p>{x ? "Wrong" : label}</p>'],
  ["copy", button.replace("{label}", "Wrong"), "src/ui/Button.tsx"],
  ["copy", '<p aria-label="Wrong"/>'],
  ["token", '<svg fill="#123"/>'],
  ["token", "<p style={{margin:4}}/>"],
  ["token", ".a{height:42px}", "src/test.module.css"],
  ["token", ".a{font-weight:500}", "src/test.module.css"],
  ["token", ".a{background:red}", "src/test.module.css"],
  ["token", ".a{padding:0 12px}", "src/test.module.css"],
  ["token", ".a{--ink:red}", "src/test.module.css"],
  ["token", ".a{margin:calc(-1 * var(--ink))}", "src/test.module.css"],
  ["token", ".a{margin:calc(-1 * 4px)}", "src/test.module.css"],
  ["token", ".a{color:var(--gap)}", "src/test.module.css"],
  ["token", ".a{color:var(--other)}", "src/test.module.css"],
  ["module", ".a{}", "src/test.css"],
  ["size", "\n".repeat(220) + "<p/>"],
  ["duplicate", button, "src/ui/nested/Button.tsx"],
  [
    "duplicate",
    button.replace("function Button", "function Icon"),
    "src/ui/Icon.tsx",
  ],
  ["contract", hook.replace(": number", ""), "src/hooks/useTime.ts"],
  ["guidance", hook.split("\n")[1], "src/hooks/useTime.ts"],
  ["export", hook, "src/hooks/useOther.ts"],
  ["exception", "// frontend-ignore copy -- stale exception\n<p/>"],
  ["exception", "// frontend-ignore * -- blanket exception\n<p>Hi</p>"],
  ["exception", "// frontend-ignore copy --\n<p>Hi</p>"],
])
  test(rule + " " + source.trim().slice(-38), () => {
    const { errors } = inspect({ ...good, [path]: source }, tokens);
    assert.ok(
      errors.some(
        (e) => e.startsWith(path + ":") && e.includes("[" + rule + "]"),
      ),
      errors.join("\n"),
    );
  });
test("exception applies only to one finding on the next line and is listed", () => {
  const { errors, exceptions } = inspect(
    {
      "src/A.tsx":
        "// frontend-ignore copy -- synthetic fixture\n<button>Hi</button>",
    },
    tokens,
  );
  assert.equal(exceptions.length, 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /control/);
});
test("shell edits and a partially staged violation in a separate worktree", (t) => {
  const root = mkdtempSync(join(tmpdir(), "tyr-hook-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, "secondary");
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const git = (path, ...args) => execFileSync("git", args, { cwd: path, env });
  git(root, "init", "-q", "-b", "main");
  git(
    root,
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "-qm",
    "initial",
    "--allow-empty",
  );
  git(root, "worktree", "add", "-q", "--detach", cwd);
  const write = (file, value) => writeFileSync(join(cwd, file), value);
  const run = (script, ...args) =>
    spawnSync(
      process.execPath,
      [resolve("scripts/" + script + ".mjs"), ...args],
      { cwd, env, encoding: "utf8" },
    );
  for (const dir of ["src", "docs", "node_modules"]) mkdirSync(join(cwd, dir));
  write("tokens.json", "{}");
  write("package-lock.json", "{}");
  write(
    "package.json",
    JSON.stringify({
      scripts: {
        verify: 'node "' + resolve("scripts/frontend.mjs") + '" check',
      },
    }),
  );
  write("src/App.tsx", "<p/>");
  assert.match(run("frontend", "check").stderr, /\[catalog\]/);
  assert.equal(run("frontend", "--write").status, 0);
  execFileSync("sh", ["-c", `echo '<button/>' > src/App.tsx`], { cwd });
  assert.match(run("frontend", "check", "src/App.tsx").stderr, /\[control\]/);
  git(cwd, "add", ".");
  write("src/App.tsx", "<p/>");
  assert.equal(run("frontend", "check").status, 0);
  assert.match(run("frontend-snapshot").stderr, /\[control\]/);
  git(cwd, "add", ".");
  const pass = run("frontend-snapshot");
  assert.equal(pass.status, 0, pass.stderr);
});
test("local SVG paint servers and conditional display preserve the gate",()=>{
 assert.deepEqual(inspect({'src/X.tsx':'<svg fill="url(#grid)">{value !== "x" && label}</svg>'},tokens).errors,[])
 assert.equal(inspect({'src/X.tsx':'<svg fill="url(https://example.com)">{value && "Raw"}</svg>'},tokens).errors.length,2)
})
