import { useState, useEffect } from "react";
import { ScanLine, ChartNoAxesCombined } from "lucide-react";
import { example } from "./example";
import { parseReports, reportByteLimit, type Report } from "./report";
import { matchLabel } from "./data";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { Picker } from "./ui/Picker";
import { Import } from "./ui/Import";
import { Board } from "./Board";
import { Compare } from "./Compare";
import s from "./board.module.css";
export function App() {
  const [reports, update] = useState([example]),
    [m, choose] = useState(example);
  const [compare, show] = useState(false),
    [opening, interval] = useState(false);
  const [changes, edit] = useState<Record<number, string[]>>({});
  const [busy, load] = useState(!!document.getElementById("bundle")),
    [error, fail] = useState("");
  const [revision, bump] = useState(0);
  function pick(item: Report, early = false) {
    choose(item);
    interval(early);
    show(false);
  }
  function receive(text: string) {
    const list = parseReports(text);
    update(list);
    edit({});
    pick(list.find((r) => r.outcome === "loss") ?? list[0]);
    bump((n) => n + 1);
  }
  useEffect(() => {
    const bundle = document.getElementById("bundle");
    if (!bundle) return;
    try {
      receive(bundle.textContent ?? "");
    } catch {
      fail(msg.bad);
    } finally {
      bundle.remove();
      load(false);
    }
  }, []);
  async function open(file: File) {
    load(true);
    fail("");
    try {
      if (!file.size) {
        fail(msg.empty);
        return;
      }
      if (file.size > reportByteLimit) throw Error();
      receive(await file.text());
    } catch {
      fail(msg.bad);
    } finally {
      load(false);
    }
  }
  return (
    <main className={s.app}>
      <header className={s.bar}>
        <h1 className={s.brand}>
          <ScanLine size={23} />
          {msg.title}
        </h1>
        <small>{m === example ? msg.demo : msg.local}</small>
        <Import
          disabled={busy}
          label={busy ? msg.loading : msg.open}
          open={open}
        />
      </header>
      {error && <p role="alert">{error}</p>}
      {!busy && (
        <>
          <div className={s.toolbar}>
            <Picker
              label={msg.choose}
              value={String(m.number)}
              choose={(id) =>
                pick(reports.find((r) => String(r.number) === id)!)
              }
              options={reports.map((item) => ({
                label: matchLabel(item),
                value: String(item.number),
              }))}
            />
            <div className={s.row}>
              {!compare && (
                <Button
                  pressed={opening}
                  variant="quiet"
                  disabled={m.durationS < 90}
                  action={() => interval(!opening)}
                >
                  {opening ? msg.swing : msg.start}
                </Button>
              )}
              <Button pressed={compare} action={() => show(!compare)}>
                <ChartNoAxesCombined size={17} />
                {compare ? msg.back : msg.history}
              </Button>
            </div>
          </div>
          {compare ? (
            <Compare reports={reports} choose={(r) => pick(r, true)} />
          ) : (
            <Board
              key={[revision, m.number, opening].join("-")}
              m={m}
              opening={opening}
              members={changes[m.number] ?? m.squadSuggestion.members}
              edit={(ids) => edit({ ...changes, [m.number]: ids })}
            />
          )}
        </>
      )}
    </main>
  );
}
