import { useEffect, useMemo, useRef, useState } from "react";
import { useClock } from "./hooks/useClock";
import { moveOff, ourSide, projection } from "./data";
import { position } from "./analysis";
import { briefOf } from "./brief";
import { magnify } from "./camera";
import { useCamera } from "./hooks/useCamera";
import type { Matches } from "./hooks/useMatches";
import { useGround } from "./hooks/useGround";
import { useSpaceKey } from "./hooks/useSpaceKey";
import { useSpotlight } from "./hooks/useSpotlight";
import type { Interaction } from "./interactions";
import { ZoomControls } from "./ZoomControls";
import type { Report } from "./report";
import { still } from "./still";
import { ReportLink } from "./ReportLink";
import { Plot } from "./Plot";
import { Playback } from "./Playback";
import { FightList } from "./FightList";
import { MapMenu, type Shown } from "./MapMenu";
import { type Moment, momentsOf } from "./moments";
import { PlayerCard } from "./PlayerCard";
import { Result } from "./Result";
import { gunsAt } from "./scenes";
import { Subtitle } from "./Subtitle";
import { TeamRail } from "./TeamRail";
import s from "./replay.module.css";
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
  const first = useMemo(() => moveOff(m), [m]);
  const timer = useClock(m.durationS, Math.min(m.durationS, start), {
    first,
    playing: !still(),
  });
  useSpaceKey(timer.toggle);
  useEffect(() => keep(timer.time), [timer.time]);
  const [shown, show] = useState<Shown>({ routes: false, deaths: true });
  const [focus, select] = useState(m.squadSuggestion.host);
  const side = ourSide(m);
  const brief = briefOf(m);
  const ground = useGround(matches, m);
  const moments = useMemo(() => momentsOf(m), [m]);
  const guns = moments
    .map(({ scene }) => gunsAt(scene, timer.time))
    .find(Boolean);
  const full = useMemo(() => projection(m), [m]);
  function place(t: number, id = focus || m.squadSuggestion.host) {
    const track = m.players.find((p) => p.id === id)!.positions;
    const at = position(track, t) ?? track.findLast((p) => p.t <= t);
    return at && { x: full.x(at.x), y: full.y(at.y) };
  }
  const map = useRef<HTMLDivElement>(null);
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
    // On a phone the list is below the map.
    map.current?.scrollIntoView({ block: "nearest" });
  }
  // The player's own lesson is about their own tank.
  function teach(t: number) {
    const host = m.squadSuggestion.host;
    select(host);
    timer.seek(t);
    const at = place(t, host);
    if (at) camera.look(at);
  }
  // The whole moment decides, so the words do not jump while it plays.
  function covered({ scene }: Moment) {
    const at = place(scene.start, m.squadSuggestion.host);
    return zoom === 1 && !!at && at.y > 520;
  }
  const { toggle, clear, ...rest } = useSpotlight(timer.time, timer.playing);
  const light: Light = {
    ...rest,
    choose(id, row) {
      if (!toggle(id, row)) return;
      timer.pause();
      jump(row.t);
    },
  };
  // A press anywhere else lets go of the chosen exchange. On the empty map it
  // does only that. The next one returns to the player's own tank.
  const released = useRef(false);
  const id = focus || m.squadSuggestion.host;
  const rail = (team: number) => (
    <TeamRail m={m} team={team} time={timer.time} chosen={id} select={select} />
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
      <div className={s.column}>
        <Result b={brief} slim>
          <ReportLink b={brief} small />
        </Result>
        <PlayerCard m={m} id={id} time={timer.time} />
        <FightList m={m} id={id} time={timer.time} seek={jump} light={light} />
      </div>
      {rail(side)}
      <div ref={map} className={s.map}>
        <Plot
          m={m}
          time={timer.time}
          speed={timer.speed}
          focus={id}
          select={(id) => (id || !released.current) && select(id)}
          spot={light.spot}
          view={view}
          drag={camera.drag}
          pannable={zoom > 1}
          routes={shown.routes}
          deaths={shown.deaths}
          cells={ground.cells}
          guns={guns}
        />
        <ZoomControls camera={camera} />
        <Subtitle moments={moments} time={timer.time} above={covered} />
      </div>
      {rail(1 - side)}
      <Playback
        m={m}
        moments={moments}
        timer={timer}
        teach={teach}
        tell={
          tell &&
          (() => {
            timer.pause();
            tell(undefined, timer.time);
          })
        }
      >
        <MapMenu shown={shown} change={show} ground={ground} />
      </Playback>
    </div>
  );
}
