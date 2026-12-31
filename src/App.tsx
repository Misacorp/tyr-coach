import { useEffect, useRef, useState } from "react";
import { example } from "./example";
import { mapName, msg, stamp } from "./messages";
import { AskPlayer } from "./AskPlayer";
import { Board } from "./Board";
import { type Brief, briefOf } from "./brief";
import { firstSeen } from "./data";
import { Enter } from "./Enter";
import { Home } from "./Home";
import { useFileDrop } from "./hooks/useFileDrop";
import { useIntake, type Saved } from "./hooks/useIntake";
import { useInsights } from "./hooks/useInsights";
import { useMatches } from "./hooks/useMatches";
import { useMenu } from "./hooks/useMenu";
import { useOnline, type Online } from "./hooks/useOnline";
import { useReport } from "./hooks/useReport";
import { useRoute } from "./hooks/useRoute";
import { useSought } from "./hooks/useSought";
import type { Route } from "./routes";
import { Matches } from "./Matches";
import { InsightDrawer, type Topic } from "./InsightDrawer";
import { Menu } from "./Menu";
import { NoMatches } from "./NoMatches";
import { Notices } from "./Notices";
import { Openings } from "./Openings";
import { Patterns } from "./Patterns";
import { Scenery } from "./Scenery";
import { Settings } from "./Settings";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import s from "./board.module.css";
type Props = {
  saved: Saved;
  // The server with the player's own matches, if there is one.
  online?: Online;
};
export function App({ saved, online }: Props) {
  // The match page gives feedback on one match. The replay plays it.
  const { route: wish, step, kept, go, keep } = useRoute();
  // Without a server there is nothing to set.
  const route: Route =
    wish.page === "settings" && !online ? { page: "match" } : wish;
  const hosted = useOnline(online);
  const { trouble } = hosted;
  const intake = useIntake(saved, !!online, (m) =>
    // Only the newest match of all has the address without a number.
    go({
      page: "match",
      match:
        m && !hosted.matches.some((b) => b.played! > (m.played ?? ""))
          ? undefined
          : m?.number,
    }),
  );
  const { opened, reading, error, asking, open, answer } = intake;
  const matches = useMatches(opened, hosted, online?.pool);
  const { list } = matches;
  const insights = useInsights(online?.pool);
  // What somebody is about to write about.
  const [topic, write] = useState<Topic>();
  const dropping = useFileDrop(open);
  // None yet, or the server is away.
  const latest: Brief | undefined = list[0];
  const wanted =
    route.page === "match" || route.page === "replay" ? route.match : undefined;
  const { found, seeking, missing } = useSought(matches, wanted);
  const b = found ?? latest;
  const over = route.page === "replay";
  const single = over || route.page === "match";
  const { m, gone, failed } = useReport(
    matches,
    single ? b : undefined,
    trouble,
  );
  const shown = useRef<number>(undefined);
  if (single && b) shown.current = b.number;
  const tell = (b: Brief) =>
    hosted.matches.includes(b)
      ? (about?: string, t?: number) => write({ b, about, t })
      : undefined;
  const menu = useMenu(over);
  const bar = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const title =
    route.page === "matches"
      ? msg.recent
      : route.page !== "match" && route.page !== "replay"
        ? msg[route.page]
        : (over ? msg.replayOf : "") +
          (b ? msg.drove(b.tank ?? msg.unknownTank, mapName(b.map)) : msg.home);
  useEffect(() => write(undefined), [step]);
  useEffect(() => {
    document.title = title + msg.separator + msg.title;
  }, [title]);
  return (
    <div
      className={s.app}
      onPointerDownCapture={(e) => {
        if (!bar.current?.contains(e.target as Element)) menu.close();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        menu.close();
        intake.dismiss();
      }}
    >
      <div className={s.skip}>
        <Button action={() => top.current?.focus()}>{msg.skip}</Button>
      </div>
      <Scenery />
      <div ref={bar} className={s.contents}>
        <Menu
          wide={menu.wide}
          over={over}
          toggle={menu.toggle}
          // An older match has the same page, but is not the last one.
          here={
            route.page !== "match" && route.page !== "replay"
              ? route.page
              : !over && b === latest
                ? "home"
                : undefined
          }
          open={open}
          settings={!!online}
        />
      </div>
      <main className={s.page}>
        <h1 ref={top} tabIndex={-1} className={s.name}>
          {title}
        </h1>
        <Notices
          over={over}
          list={[
            error && { text: error, alert: true, close: intake.dismiss },
            trouble && {
              text: trouble,
              alert: true,
              help: hosted.out && (
                <Enter variant="small">{msg.signInAgain}</Enter>
              ),
            },
            route.page === "match" &&
              !!hosted.missed && {
                text: msg.missed(stamp(new Date(hosted.missed))),
              },
            missing && !!latest && { text: msg.notLoaded },
            gone && { text: msg.gone, alert: true },
            failed && !trouble && { text: msg.retrying, alert: true },
            (seeking || (over && b && !m && !gone && !failed)) && {
              text: msg.loading,
            },
          ]}
        />
        {route.page === "settings" ? (
          <Settings name={hosted.name} insights={insights} />
        ) : !b ? (
          // Nothing is known while the server is away.
          hosted.name && !seeking && <NoMatches name={hosted.name} />
        ) : route.page === "matches" ? (
          <Matches
            unread={hosted.unread}
            last={shown.current}
            matches={matches}
            filter={route}
            choose={(filter) => go({ ...filter, page: "matches" }, true)}
            kept={intake.kept}
            clear={intake.clear}
          />
        ) : route.page === "patterns" ? (
          <Patterns
            matches={matches}
            filter={route}
            // A filter is a change of this page, not another page.
            choose={(filter) => go({ ...filter, page: "patterns" }, true)}
          />
        ) : route.page === "openings" ? (
          <Openings
            matches={matches}
            filter={route}
            choose={(filter) => go({ ...filter, page: "openings" }, true)}
          />
        ) : seeking ? null : !over ? (
          <Home
            // Coming back to a tip plays it again.
            key={[step, b.number].join(" ")}
            matches={matches}
            b={m ? briefOf(m) : b}
            m={m}
            tip={route.page === "match" ? route.tip : undefined}
            tell={tell(b)}
            note={m === example ? msg.demo : undefined}
          />
        ) : (
          m && (
            <Board
              key={[step, m.number].join(" ")}
              matches={matches}
              m={m}
              start={kept?.time ?? route.at ?? firstSeen(m)}
              keep={(time) => keep({ time })}
              tell={tell(b)}
            />
          )
        )}
      </main>
      <AskPlayer names={asking} answer={answer} />
      <InsightDrawer
        topic={topic}
        insights={insights}
        close={() => write(undefined)}
      />
      {(dropping || reading) && (
        <p role="status" className={s.drop}>
          {reading ? msg.reading : msg.drop}
        </p>
      )}
    </div>
  );
}
