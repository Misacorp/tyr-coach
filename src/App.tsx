import { useEffect, useRef, useState } from "react";
import { example } from "./example";
import { mapName, msg, stamp } from "./messages";
import { Board } from "./Board";
import { type Brief, briefOf } from "./brief";
import { Home } from "./Home";
import { useFileDrop } from "./hooks/useFileDrop";
import { useIntake, type Saved } from "./hooks/useIntake";
import { useInsights } from "./hooks/useInsights";
import { useMatches } from "./hooks/useMatches";
import { useMenu } from "./hooks/useMenu";
import { useOnline, type Online } from "./hooks/useOnline";
import { useReport } from "./hooks/useReport";
import { useRoute } from "./hooks/useRoute";
import type { Route } from "./routes";
import { Matches } from "./Matches";
import { InsightDrawer, type Topic } from "./InsightDrawer";
import { Menu } from "./Menu";
import { Patterns } from "./Patterns";
import { Scenery } from "./Scenery";
import { Settings } from "./Settings";
import { Button } from "./ui/Button";
import { Drawer } from "./ui/Drawer";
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
  const { list, more, older } = matches;
  const insights = useInsights(online?.pool);
  // What somebody is about to write about.
  const [topic, write] = useState<Topic>();
  const dropping = useFileDrop(open);
  const latest = list[0];
  const wanted =
    route.page === "match" || route.page === "replay" ? route.match : undefined;
  const found = list.find((b) => b.number === wanted);
  // An address may lead further back than the matches that are here.
  const [sought, seek] = useState<number>();
  const missing = wanted !== undefined && !found;
  const seeking = missing && more && sought !== wanted;
  useEffect(() => {
    if (seeking) older(wanted).then(() => seek(wanted));
  }, [seeking, wanted]);
  const b = found ?? latest;
  const over = route.page === "replay";
  const single = over || route.page === "match";
  const { m, gone } = useReport(matches, single ? b : undefined, trouble);
  const shown = useRef<number>(undefined);
  if (single) shown.current = b.number;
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
      : route.page === "patterns" || route.page === "settings"
        ? msg[route.page]
        : (over ? msg.replayOf : "") +
          msg.drove(b.tank ?? msg.unknownTank, mapName(b.map));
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
      onKeyDown={(e) => e.key === "Escape" && menu.close()}
    >
      <div className={s.skip}>
        <Button action={() => top.current?.focus()}>{msg.skip}</Button>
      </div>
      {!over && <Scenery />}
      <div ref={bar} className={s.contents}>
        <Menu
          wide={menu.wide}
          over={over}
          toggle={menu.toggle}
          // An older match has the same page, but is not the last one.
          here={
            route.page === "patterns" ||
            route.page === "settings" ||
            route.page === "matches"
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
        {(error || trouble) && (
          <p role="alert" className={s.alert}>
            {error || trouble}
          </p>
        )}
        {route.page === "match" && hosted.missed && (
          <p role="status" className={s.alert}>
            {msg.missed(stamp(new Date(hosted.missed)))}
          </p>
        )}
        {missing && !seeking && (
          <p role="status" className={s.alert}>
            {msg.notLoaded}
          </p>
        )}
        {gone && (
          <p role="alert" className={s.alert}>
            {msg.gone}
          </p>
        )}
        {route.page === "settings" ? (
          <Settings name={hosted.name} insights={insights} />
        ) : route.page === "matches" ? (
          <Matches
            unread={hosted.unread}
            last={shown.current}
            matches={matches}
            kept={intake.kept}
            clear={intake.clear}
          />
        ) : route.page === "patterns" ? (
          <Patterns
            matches={matches}
            tank={route.tank}
            map={route.map}
            // A filter is a change of this page, not another page.
            filter={(tank, map) => go({ page: "patterns", tank, map }, true)}
          />
        ) : seeking ? (
          <p role="status" className={s.alert}>
            {msg.loading}
          </p>
        ) : !over ? (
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
        ) : m ? (
          <Board
            key={[step, m.number].join(" ")}
            matches={matches}
            m={m}
            start={kept?.time ?? route.at ?? 0}
            keep={(time) => keep({ time })}
            tell={tell(b)}
          />
        ) : (
          !gone && (
            <p role="status" className={s.alert}>
              {msg.loading}
            </p>
          )
        )}
      </main>
      <Drawer
        title={msg.whoAreYou}
        shut={msg.close}
        open={!!asking}
        close={() => answer()}
      >
        {asking?.map((name) => (
          <Button key={name} variant="row" action={() => answer(name)}>
            {name}
          </Button>
        ))}
      </Drawer>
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
