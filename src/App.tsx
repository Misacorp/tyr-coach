import { useEffect, useRef, useState } from "react";
import { example } from "./example";
import { mapName, msg } from "./messages";
import { Board } from "./Board";
import { Home } from "./Home";
import { useFileDrop } from "./hooks/useFileDrop";
import { useIntake, type Saved } from "./hooks/useIntake";
import { useMenu } from "./hooks/useMenu";
import { useOnline, type Online } from "./hooks/useOnline";
import { useRoute } from "./hooks/useRoute";
import { MatchDrawer } from "./MatchDrawer";
import { Menu } from "./Menu";
import { driven, newest } from "./history";
import { Patterns } from "./Patterns";
import { Scenery } from "./Scenery";
import { signOut } from "./signOut";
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
  const { route, step, kept, go, keep } = useRoute();
  const [listing, list] = useState(false);
  const { matches, trouble } = useOnline(online);
  const intake = useIntake(saved, matches, (m, last) =>
    go({ page: "match", match: last ? undefined : m?.number }),
  );
  const { reports, reading, error, asking, open, answer } = intake;
  const dropping = useFileDrop(open);
  const latest = newest(reports)[0];
  const wanted = route.page === "patterns" ? undefined : route.match;
  const found = reports.find((r) => r.number === wanted);
  const m = found ?? latest;
  const over = route.page === "replay";
  const menu = useMenu(over);
  const bar = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const title =
    route.page === "patterns"
      ? msg.patterns
      : (over ? msg.replayOf : "") +
        msg.drove(driven(m) ?? msg.unknownTank, mapName(m.map));
  useEffect(() => {
    document.title = title + msg.separator + msg.title;
  }, [title]);
  // Back must not leave a drawer over another page.
  useEffect(() => list(false), [step]);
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
            route.page === "patterns"
              ? "patterns"
              : !over && m === latest
                ? "home"
                : undefined
          }
          matches={() => {
            menu.close();
            list(true);
          }}
          open={open}
          leave={online && signOut}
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
        {wanted !== undefined && !found && (
          <p role="status" className={s.alert}>
            {msg.notLoaded}
          </p>
        )}
        {route.page === "patterns" ? (
          <Patterns
            reports={reports}
            tank={route.tank}
            map={route.map}
            // A filter is a change of this page, not another page.
            filter={(tank, map) => go({ page: "patterns", tank, map }, true)}
          />
        ) : over ? (
          <Board
            key={[step, m.number, m.played].join(" ")}
            reports={reports}
            m={m}
            start={kept?.time ?? route.at ?? 0}
            keep={(time) => keep({ time })}
          />
        ) : (
          <Home
            key={[m.number, m.played].join(" ")}
            reports={reports}
            m={m}
            note={m === example ? msg.demo : undefined}
          />
        )}
      </main>
      <MatchDrawer
        reports={reports}
        m={m}
        open={listing}
        close={() => list(false)}
        page={over ? "replay" : "match"}
        kept={intake.kept}
        clear={() => {
          list(false);
          intake.clear();
        }}
      />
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
      {(dropping || reading) && (
        <p role="status" className={s.drop}>
          {reading ? msg.reading : msg.drop}
        </p>
      )}
    </div>
  );
}
