import { parse } from "@typescript-eslint/typescript-estree";
import postcss from "postcss";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { basename } from "node:path";

function walk(node, visit) {
  if (!node?.type) return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (typeof value === "object") walk(value, visit);
  }
}

function category(prop) {
  if (/color|background|^(?:fill|stroke|caret|accent|stop-color)$/.test(prop))
    return "color";
  if (/radius/.test(prop)) return "radius";
  if (/shadow/.test(prop)) return "shadow";
  if (/transition|animation/.test(prop)) return "motion";
  if (prop === "font-family") return "font";
  if (prop === "font-weight") return "weight";
  if (prop === "line-height") return "leading";
  if (prop === "letter-spacing") return "space";
  if (prop === "font") return "font-shorthand";
  if (/font-size/.test(prop)) return "type";
  if (
    /margin|padding|gap|inset|outline-offset|^(top|left|bottom|right)$/.test(
      prop,
    )
  )
    return "space";
  if (/border|outline/.test(prop)) return "border";
  if (/^(min-|max-)?(width|height|inline-size|block-size)$/.test(prop))
    return "size";
}

function style(prop, value, tokens) {
  if (prop === "fill" && /^url\(#[a-zA-Z]\w*\)$/.test(value)) return true;
  if (prop.startsWith("--")) return false;
  const expected = category(prop);
  let valid = true;
  // A step back by a token is still that token.
  const plain =
    expected === "space"
      ? value.replace(/calc\(-1 \* (var\(--[\w-]+\))\)/g, "$1")
      : value;
  const rest = plain.replace(/var\(\s*--([\w-]+)\s*\)/g, (_, key) => {
    const actual = tokens[key]?.category;
    const allowed = {
      size: ["space", "size", "border"],
      border: ["color", "border"],
      "font-shorthand": ["font", "weight", "leading", "type"],
      space: ["space", ...(prop === "outline-offset" ? ["border"] : [])],
    };
    if (
      !actual ||
      (expected && !(allowed[expected] ?? [expected]).includes(actual))
    )
      valid = false;
    return "";
  });
  if (
    !valid ||
    /var\(|#[a-f\d]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab|color-mix)\(/i.test(rest)
  )
    return false;
  if (!expected) return true;
  if (expected === "size")
    return !/(?:\d|\.)(?:px|em|rem|pt|cm|in)\b/i.test(rest);
  if (
    expected === "space" &&
    /^(?:top|bottom|left|right|inset)$/.test(prop) &&
    /^-?[\d.]+%$/.test(rest)
  )
    return true;
  return !rest.replace(
    /\b(?:none|auto|currentColor|inherit|transparent|solid|dashed|dotted|inset|all|opacity|transform|color|background-color|ease|linear)\b|(?:^|\s)0(?=\s|$)|[\s,]/g,
    "",
  );
}

function literalCopy(expr) {
  if (!expr) return false;
  if (expr.type === "Literal")
    return typeof expr.value === "string" && /\p{L}/u.test(expr.value);
  if (expr.type === "TemplateLiteral")
    return expr.quasis.some((q) => /\p{L}/u.test(q.value.raw));
  if (expr.type === "ConditionalExpression")
    return literalCopy(expr.consequent) || literalCopy(expr.alternate);
  if (expr.type === "LogicalExpression" && expr.operator === "&&") return literalCopy(expr.right);
  if (expr.type === "LogicalExpression" || (expr.type === "BinaryExpression" && expr.operator === "+"))
    return literalCopy(expr.right) || literalCopy(expr.left);
  return false;
}

export function inspect(files, tokens) {
  const errors = [],
    exceptions = [],
    entries = [],
    names = new Map(),
    bodies = new Map();
  for (const [file, text] of Object.entries(files).sort(([a], [b]) =>
    a.localeCompare(b, "en"),
  )) {
    if (["src/theme.ts", "src/theme.css"].includes(file)) continue;
    const findings = [],
      comments = [];
    function report(line, rule, fix) {
      findings.push({ line, rule, fix });
    }
    const token = (line) =>
      report(line, "token", "Use a matching role from docs/tokens.md");
    const copy = (line) =>
      report(line, "copy", "Move visible text to src/messages.ts");
    if (file.endsWith(".css")) {
      if (!file.endsWith(".module.css"))
        report(1, "module", "Rename to *.module.css");
      const sheet = postcss.parse(text, { from: file });
      sheet.walkComments((c) => comments.push([c.source.end.line, c.text]));
      sheet.walkDecls((d) => {
        if (!style(d.prop, d.value, tokens)) token(d.source.start.line);
        if (d.prop === "content" && /['"].*\p{L}/u.test(d.value))
          copy(d.source.start.line);
      });
    } else {
      const ui = file.startsWith("src/ui/"),
        hook = file.startsWith("src/hooks/");
      const source = (n) => text.slice(...n.range);
      const tree = parse(text, {
        jsx: file.endsWith("x"),
        range: true,
        loc: true,
        comment: true,
      });
      tree.comments.forEach((c) =>
        comments.push([c.loc.end.line, c.value.trim()]),
      );
      if (
        (file.endsWith("tsx") || hook) &&
        text.trimEnd().split("\n").length > 220
      )
        report(221, "size", "Extract a smaller component or hook");
      walk(tree, (n) => {
        const line = n.loc.start.line;
        if (
          !ui &&
          [
            "ImportDeclaration",
            "ExportNamedDeclaration",
            "ExportAllDeclaration",
            "ImportExpression",
            "CallExpression",
          ].includes(n.type)
        ) {
          const path =
            n.source?.value ??
            (n.callee?.name === "require" && n.arguments[0]?.value);
          if (
            typeof path === "string" &&
            /^react-aria-components(\/|$)/.test(path)
          )
            report(line, "facade", "Import a wrapper from docs/catalog.md");
        }
        if (
          !ui &&
          n.type === "JSXOpeningElement" &&
          ["button", "input", "select"].includes(n.name.name)
        )
          report(
            line,
            "control",
            "Use Button, Search, Import or TimelineSlider in docs/catalog.md",
          );
        if (n.type === "JSXText" && /\p{L}/u.test(n.value)) copy(line);
        if (n.type === "JSXElement" || n.type === "JSXFragment") {
          for (const child of n.children)
            if (literalCopy(child.expression)) copy(child.loc.start.line);
        }
        if (n.type !== "JSXAttribute") return;
        const attr = n.name.name,
          expr = n.value?.expression ?? n.value;
        if (
          [
            "aria-label",
            "aria-description",
            "aria-valuetext",
            "alt",
            "placeholder",
            "title",
            "label",
            "children",
          ].includes(attr) &&
          literalCopy(expr)
        )
          copy(line);
        if (attr === "style") {
          if (expr?.type !== "ObjectExpression") return token(line);
          for (const p of expr.properties) {
            const prop = p.key?.name ?? p.key?.value;
            if (!prop || p.computed) {
              token(p.loc.start.line);
              continue;
            }
            const key = prop.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
            if (!validValue(key, p.value)) token(p.loc.start.line);
          }
        }
        if (
          [
            "fill",
            "stroke",
            "color",
            "stopColor",
            "fontSize",
            "fontFamily",
            "fontWeight",
          ].includes(attr) &&
          !validValue(
            attr.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()),
            expr,
          )
        )
          token(line);
        function validValue(key, value) {
          if (value?.type === "Literal")
            return style(key, String(value.value), tokens);
          if (value?.type === "ConditionalExpression")
            return (
              validValue(key, value.consequent) &&
              validValue(key, value.alternate)
            );
          if (
            (!category(key) || category(key) === "size") &&
            !key.startsWith("--")
          )
            return true;
          const match =
            value &&
            /^theme(?:\.([\w]+)|\[['"]([\w-]+)['"]\])$/.exec(source(value));
          return (
            match && style(key, "var(--" + (match[1] || match[2]) + ")", tokens)
          );
        }
      });
      if (ui || hook) {
        const exported = tree.body.filter(
          (d) =>
            d.type === "ExportNamedDeclaration" &&
            d.declaration?.type === "FunctionDeclaration",
        );
        const item = exported[0],
          fn = item?.declaration,
          name = fn?.id.name;
        if (
          exported.length !== 1 ||
          tree.body.some(
            (d) =>
              d.type === "ExportDefaultDeclaration" ||
              (d.type === "ExportNamedDeclaration" &&
                d.declaration?.type === "VariableDeclaration" &&
                d.declaration.declarations.some((v) =>
                  ["ArrowFunctionExpression", "FunctionExpression"].includes(
                    v.init?.type,
                  ),
                )),
          ) ||
          name !== basename(file).replace(/\.tsx?$/, "") ||
          !(hook ? /^use[A-Z]/ : /^[A-Z]/).test(name)
        )
          report(
            1,
            "export",
            "Use one same-named exported function as in docs/catalog.md",
          );
        if (fn) {
          const line = item.loc.start.line;
          const doc = tree.comments.find(
            (c) =>
              c.type === "Block" &&
              c.loc.end.line === line - 1 &&
              /^\*\s*Use when\s+\S/.test(c.value),
          );
          if (!doc)
            report(
              line,
              "guidance",
              "Add /** Use when … */ directly before the export",
            );
          const props = tree.body
            .map((d) => d.declaration ?? d)
            .find((d) => d.id?.name === "Props");
          const signature = fn.params.map(source).join(", ");
          if (
            fn.params.some((p) => !p.typeAnnotation) ||
            (ui &&
              fn.params.length &&
              (!props || !/:\s*Props\b/.test(signature)))
          )
            report(
              line,
              "contract",
              "Type hook parameters or declare a local Props type for the component",
            );
          const fingerprint = JSON.stringify(fn.body, (k, v) =>
            ["loc", "range", "raw"].includes(k) ? undefined : v,
          );
          for (const [set, key] of [
            [names, name],
            [bodies, fingerprint],
          ]) {
            if (set.has(key))
              report(
                line,
                "duplicate",
                "Reuse " + set.get(key) + " in docs/catalog.md",
              );
            set.set(key, file);
          }
          const usage = doc?.value.slice(1).trim();
          const api =
            ui && props
              ? source(props)
              : "type Signature = (" +
                signature +
                ") => ReturnType<typeof " +
                name +
                ">";
          entries.push(
            "## " +
              name +
              "\n\n" +
              usage +
              "\n\n```ts\nimport { " +
              name +
              ' } from "./' +
              file.replace(/\.tsx?$/, "") +
              '"\n' +
              api +
              "\n```",
          );
        }
      }
    }
    for (const [line, comment] of comments) {
      if (!comment.includes("frontend-ignore")) continue;
      const match = /^frontend-ignore ([a-z]+) -- (.{8,})$/.exec(comment);
      const hit = findings.findIndex(
        (f) => f.line === line + 1 && f.rule === match?.[1],
      );
      if (hit === -1)
        report(
          line,
          "exception",
          "Remove stale suppression or specify a single matching rule and reason",
        );
      else {
        findings.splice(hit, 1);
        exceptions.push(file + ":" + line + " " + comment);
      }
    }
    for (const { line, rule, fix } of findings)
      errors.push(
        file + ":" + line + " [" + rule + "] " + fix + " (AGENTS.md)",
      );
  }
  const catalog =
    "# Components and hooks\n\nGenerated by `node scripts/frontend.mjs --write`. Imports are relative to the project root.\n\n" +
    entries.join("\n\n") +
    "\n";
  return { errors, exceptions, catalog };
}

if (import.meta.main) {
  const [action, file] = process.argv.slice(2);
  if (!["--write", "check"].includes(action) || (file && action !== "check"))
    throw Error("Use check [src/file] or --write");
  const paths = readdirSync("src", { recursive: true })
    .map((p) => "src/" + p)
    .filter((p) => /\.(css|tsx?|jsx?)$/.test(p));
  if (file && !paths.includes(file))
    throw Error("Expected a source path under src/");
  const read = (path) => readFileSync(path, "utf8");
  const files = Object.fromEntries(paths.map((path) => [path, read(path)]));
  const { catalog, errors, exceptions } = inspect(
    files,
    JSON.parse(read("tokens.json")),
  );
  const path = "docs/catalog.md";
  if (file)
    errors.splice(
      0,
      errors.length,
      ...errors.filter((e) => e.startsWith(file + ":")),
    );
  else if (action === "--write" && !errors.length) writeFileSync(path, catalog);
  else if (!existsSync(path) || read(path) !== catalog)
    errors.push(
      path + ":1 [catalog] Run node scripts/frontend.mjs --write (AGENTS.md)",
    );
  for (const notice of exceptions) console.warn(notice);
  for (const message of errors) console.error(message);
  if (errors.length) process.exitCode = 1;
}
