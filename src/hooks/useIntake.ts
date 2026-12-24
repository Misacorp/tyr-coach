import { useRef, useState } from "react";
import { example } from "../example";
import { newest } from "../history";
import { include, playerOf } from "../intake";
import { msg } from "../messages";
import { readReplay } from "../readReplay";
import { parseReports, reportByteLimit, type Report } from "../report";
/** The private offline page carries its matches with it. */
function carried() {
  const bundle = document.getElementById("bundle");
  if (!bundle) return { reports: [example], error: "" };
  bundle.remove();
  try {
    return {
      reports: newest(parseReports(bundle.textContent ?? "")),
      error: "",
    };
  } catch {
    return { reports: [example], error: msg.bad };
  }
}
/** Use when an app holds matches that arrive as replays or saved reports. */
export function useIntake(arrived: (m: Report, last: boolean) => void) {
  const [first] = useState(carried);
  const [reports, update] = useState(first.reports),
    [reading, read] = useState(false),
    [error, fail] = useState(first.error);
  // Files that wait until the player says who they are.
  const [asking, ask] = useState<{ names: string[]; files: File[] }>();
  const player = useRef<string>(undefined);
  function load(text: string) {
    const list = newest(parseReports(text));
    update(list);
    return list;
  }
  async function open(files: File[]) {
    if (reading) return;
    read(true);
    fail("");
    ask(undefined);
    let list = reports.filter((m) => m !== example);
    let last: Report | undefined;
    try {
      for (const [i, file] of files.entries()) {
        if (!/\.replay$/i.test(file.name)) {
          if (file.size > reportByteLimit) throw Error("Too large");
          list = load(await file.text());
          last = list[0];
          continue;
        }
        const found = await readReplay(file, player.current ?? playerOf(list));
        if ("names" in found) {
          ask({ names: found.names, files: files.slice(i) });
          break;
        }
        const next = include(list, found.match);
        list = next.reports;
        last = next.added;
        update(list);
      }
    } catch {
      fail(msg.bad);
    } finally {
      read(false);
      if (files.length > 1) last &&= list[0];
      if (last) arrived(last, last === list[0]);
    }
  }
  function answer(name?: string) {
    const files = asking?.files ?? [];
    ask(undefined);
    if (!name) return;
    player.current = name;
    open(files);
  }
  return { reports, reading, error, asking, open, answer };
}
