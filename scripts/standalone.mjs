import {
  readFileSync,
  writeFileSync,
  realpathSync,
  statSync,
  readdirSync,
} from "node:fs";
import { dirname, join, parse } from "node:path";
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
const bundle = JSON.stringify({
  version: matches[0].roster ? 2 : 1,
  matches,
}).replaceAll("<", "\\u003c");
// Pictures by Stoke Games, which must travel with their license.
const art = {};
for (const kind of ["banners", "maps", "tanks", "tops"]) {
  const folder = join("public/stoke", kind);
  art[kind] = Object.fromEntries(
    readdirSync(folder).map((file) => [
      parse(file).name,
      "data:image/webp;base64," +
        readFileSync(join(folder, file)).toString("base64"),
    ]),
  );
}
const license = readFileSync("public/stoke/LICENSE", "utf8");
if (/<\/script/i.test(license)) throw Error("Invalid license text");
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
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; worker-src blob:; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'\"><script type=\"module\">" +
      script +
      "</script>",
  )
  .replace(/<link rel="stylesheet".*?>/, () => "<style>" + css + "</style>")
  .replace(
    "</body>",
    () =>
      '<script type="text/plain" id="stoke-license">' +
      license +
      '</script><script type="application/json" id="art">' +
      JSON.stringify(art) +
      '</script><script type="application/json" id="bundle">' +
      bundle +
      "</script></body>",
  );
const name = process.argv[3] ?? "Tyr Coach.html";
if (!/^[a-zA-Z0-9 -]+\.html$/.test(name))
  throw Error("Choose a plain HTML filename");
writeFileSync(join(dir, name), output, { mode: 0o600, flag: "wx" });
