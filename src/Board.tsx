import { useEffect, useMemo, useRef, useState } from "react";
import { useClock } from "./hooks/useClock";
import { ourSide, projection } from "./data";
import { position } from "./analysis";
import { briefOf } from "./brief";
import { magnify } from "./camera";
import { endingOf } from "./ending";
import { useCamera } from "./hooks/useCamera";
import type { Matches } from "./hooks/useMatches";
import { useGround } from "./hooks/useGround";
import { useSpaceKey } from "./hooks/useSpaceKey";
import { useSpotlight } from "./hooks/useSpotlight";
import type { Interaction } from "./interactions";
import { ZoomControls } from "./ZoomControls";
import { GroundPanel } from "./GroundPanel";
import type { Report } from "./report";
import { mapName, msg, when } from "./messages";
import { ReportLink } from "./ReportLink";
import { Coach } from "./Coach";
import { MatchSteps } from "./MatchSteps";
import { Plot } from "./Plot";
import { Playback } from "./Playback";
import { TeamList } from "./TeamList";
import s from "./board.module.css";
export type Light = Omit<
  ReturnType<typeof useSpotlight>,
  "toggle" | "clear"
> & { choose: (id: string, row: Interaction) => void };
type Props = {
  matches: Matches;
  m: Report;
  start: number;
  // Remembers the playhead, for whoever comes back to this replay.
  keep: (time: number) => void;
  // Opens the place to write about a moment, if there is a server.
  tell?: (about: string | undefined, t: number) => void;
};
export function Board({ matches, m, start, keep, tell }: Props) {
  const timer = useClock(m.durationS, Math.min(m.durationS, start));
  useSpaceKey(timer.toggle);
  useEffect(() => keep(timer.time), [timer.time]);
  const [layers, setLayers] = useState({
    routes: false,
    deaths: true,
    key: false,
  });
  const [focus, select] = useState(m.squadSuggestion.host);
  const side = ourSide(m);
  const brief = briefOf(m);
  const ending = endingOf(brief);
  const heat = useGround(matches, m);
  const full = useMemo(() => projection(m), [m]);
  function place(t: number, id = focus || m.squadSuggestion.host) {
    const track = m.players.find((p) => p.id === id)!.positions;
    const at = position(track, t) ?? track.findLast((p) => p.t <= t);
    return at && { x: full.x(at.x), y: full.y(at.y) };
  }
  const camera = useCamera(place(timer.time));
  const { zoom, center } = camera;
  const view = useMemo(
    () => magnify(full, zoom, { x: center.x, y: center.y }),
    [full, zoom, center.x, center.y],
  );
  // A chosen exchange must be on screen, also when the map is magnified.
  function jump(t: number) {
    timer.seek(t);
    const at = place(t);
    if (at) camera.look(at);
  }
  // The player's own lesson is about their own tank.
  function teach(t: number) {
    const host = m.squadSuggestion.host;
    select(host);
    timer.seek(t);
    const at = place(t, host);
    if (at) camera.look(at);
  }
  const { toggle, clear, ...shown } = useSpotlight(timer.time, timer.playing);
  const light: Light = {
    ...shown,
    choose(id, row) {
      if (!toggle(id, row)) return;
      timer.pause();
      jump(row.t);
    },
  };
  // A press anywhere else lets go of the chosen exchange. On the empty map it
  // does only that, so the tank and its list stay open.
  const released = useRef(false);
  const list = (team: number) => (
    <TeamList
      m={m}
      team={team}
      title={team === side ? msg.yourTeam : msg.rivals}
      time={timer.time}
      focus={focus}
      select={select}
      seek={jump}
      light={light}
    />
  );
  return (
    <div
      className={s.layout}
      onPointerDownCapture={(e) => {
        const away = !(e.target as Element).closest("[data-row]");
        released.current = away && !!light.spot?.held;
        if (away) clear();
      }}
      onKeyDown={(e) => e.key === "Escape" && clear()}
    >
      <div className={s.ours}>
        <div className={s.title}>
          <ReportLink b={brief} />
          <MatchSteps matches={matches} number={m.number} page="replay" />
        </div>
        <Coach m={m} start={start} time={timer.time} seek={teach} />
        {list(side)}
      </div>
      <div className={s.map}>
        <Plot
          m={m}
          time={timer.time}
          speed={timer.speed}
          focus={focus}
          select={(id) => (id || !released.current) && select(id)}
          spot={light.spot}
          view={view}
          drag={camera.drag}
          pannable={zoom > 1}
          routes={layers.routes}
          deaths={layers.deaths}
          cells={heat.cells}
        />
        <ZoomControls camera={camera} />
        <GroundPanel {...heat} />
        {layers.key && <p className={s.legend}>{msg.timelineKey}</p>}
      </div>
      <div className={s.rivals}>
        <p className={s.title}>
          {[mapName(m.map), ending.guess ?? ending.word, when(m)]
            .filter(Boolean)
            .join(msg.separator)}
        </p>
        {list(1 - side)}
      </div>
      <Playback
        m={m}
        timer={timer}
        layers={layers}
        change={setLayers}
        tell={
          tell &&
          (() => {
            timer.pause();
            tell(undefined, timer.time);
          })
        }
      />
    </div>
  );
}
