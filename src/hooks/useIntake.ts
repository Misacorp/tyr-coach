import { useRef, useState } from "react";
import { example } from "../example";
import { newest } from "../history";
import { include, includeAll, playerOf, rejoin } from "../intake";
import { msg } from "../messages";
import { readReplay } from "../readReplay";
import { parseReports, reportByteLimit, type Report } from "../report";
import { forget, savable, save } from "../saved";
export type Saved = { reports: Report[]; unread: number };
/** The private offline page carries its matches with it. */
function carried() {
  const bundle = document.getElementById("bundle");
  if (!bundle) return { own: [], error: "" };
  bundle.remove();
  try {
    return { own: parseReports(bundle.textContent ?? ""), error: "" };
  } catch {
    return { own: [], error: msg.bad };
  }
}
const orExample = (list: Report[]) => (list.length ? newest(list) : [example]);
/** Use when an app holds matches that arrive as replays or saved reports. */
export function useIntake(
  saved: Saved,
  arrived: (m: Report | undefined, last: boolean) => void,
) {
  const [{ own, ...first }] = useState(carried);
  const [reports, update] = useState(() =>
    orExample(rejoin(own, saved.reports)),
  );
  // How many of them this browser keeps.
  const [kept, keep] = useState(
    () => new Set(saved.reports.map((m) => m.played)),
  );
  const [reading, read] = useState(false),
    [error, fail] = useState(
      first.error || (saved.unread ? msg.unread(saved.unread) : ""),
    );
  // Files that wait until the player says who they are.
  const [asking, ask] = useState<{ names: string[]; files: File[] }>();
  const player = useRef<string>(undefined);
  async function open(files: File[]) {
    if (reading) return;
    read(true);
    fail("");
    ask(undefined);
    let list = reports.filter((m) => m !== example);
    let last: Report | undefined;
    const fresh: Report[] = [];
    try {
      for (const [i, file] of files.entries()) {
        if (!/\.replay$/i.test(file.name)) {
          if (file.size > reportByteLimit) throw Error("Too large");
          const more = parseReports(await file.text());
          // Without dates nothing tells these matches from the ones here.
          list = more.every(savable) ? includeAll(list, more) : newest(more);
          last = newest(more)[0];
          last = list.find((m) => m.played === last?.played) ?? list[0];
          fresh.push(...more);
          update(list);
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
        fresh.push(last);
        update(list);
      }
    } catch {
      fail(msg.bad);
    }
    read(false);
    if (files.length > 1) last &&= list[0];
    if (last) arrived(last, last === list[0]);
    // Saving comes last, so nobody waits for it. Each match is saved
    // with the number it has here, which addresses contain.
    const mine = list.filter(
      (m) => savable(m) && fresh.some((f) => f.played === m.played),
    );
    try {
      await save(mine);
      keep((old) => new Set([...old, ...mine.map((m) => m.played)]));
    } catch {
      fail(msg.unsaved);
    }
  }
  function answer(name?: string) {
    const files = asking?.files ?? [];
    ask(undefined);
    if (!name) return;
    player.current = name;
    open(files);
  }
  async function clear() {
    try {
      await forget();
    } catch {
      return fail(msg.unforgotten);
    }
    player.current = undefined;
    keep(new Set());
    fail("");
    update(orExample(own));
    arrived(undefined, true);
  }
  return {
    reports,
    kept: kept.size,
    reading,
    error,
    asking,
    open,
    answer,
    clear,
  };
}
