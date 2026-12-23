import { readFileSync, writeFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseReports, reportByteLimit } from "../src/report.ts";
const input = realpathSync(process.argv[2]);
const dir = dirname(input);
if (
  dir === process.cwd() ||
  dir.startsWith(process.cwd() + "/") ||
  statSync(input).size > reportByteLimit
)
  throw Error("Use an external report folder and respect the size limit.");
const matches = parseReports(readFileSync(input, "utf8"));
const bundle = JSON.stringify({ version: 1, matches }).replaceAll(
  "<",
  "\\u003c",
);
const html = readFileSync("dist/index.html", "utf8");
const script = readFileSync(
  "dist" + html.match(/src="(\/assets\/[^"]+.js)"/)[1],
  "utf8",
);
const css = readFileSync(
  "dist" + html.match(/href="(\/assets\/[^"]+.css)"/)[1],
  "utf8",
);
if (/<\/script/i.test(script) || /<\/style/i.test(css))
  throw Error("Invalid inline content");
const output = html
  .replace(
    /<script type="module".*?<\/script>/,
    () =>
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'\"><script type=\"module\">" +
      script +
      "</script>",
  )
  .replace(/<link rel="stylesheet".*?>/, () => "<style>" + css + "</style>")
  .replace(
    "</body>",
    () =>
      '<script type="application/json" id="bundle">' +
      bundle +
      "</script></body>",
  );
const name = process.argv[3] ?? "After Action.html";
if (!/^[a-zA-Z0-9 -]+\.html$/.test(name))
  throw Error("Choose a plain HTML filename");
writeFileSync(join(dir, name), output, { mode: 0o600, flag: "wx" });
