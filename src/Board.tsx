import { useMemo, useState } from "react";
import { Route, Skull, ZoomIn } from "lucide-react";
import { useClock } from "./hooks/useClock";
import { ourSide } from "./data";
import type { Report } from "./report";
import { reviewWindow } from "./review";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { Plot } from "./Plot";
import { Playback } from "./Playback";
import { Inspector } from "./Inspector";
import s from "./board.module.css";
type Props = {
  m: Report;
  opening: boolean;
  members: string[];
  edit: (ids: string[]) => void;
};
export function Board({ m, opening, members, edit }: Props) {
  const window = useMemo(() => reviewWindow(m, ourSide(m)), [m]);
  const start = opening
    ? 60
    : (window?.start ?? Math.max(0, Math.floor(m.durationS - 30)));
  const end = Math.min(start + 30, m.durationS);
  const timer = useClock(m.durationS, Math.min(m.durationS, start + 15));
  const [routes, setRoutes] = useState(true),
    [zoom, setZoom] = useState(false),
    [deaths, setDeaths] = useState(false),
    [focus, select] = useState("");
  function inspect(id: string) {
    timer.seek(timer.time);
    select(id);
  }
  return (
    <div className={s.layout}>
      <div className={s.stage}>
        <div className={s.bar}>
          <div className={s.legend}>
            <span className={s.squad}>■ {msg.squad}</span>
            <span className={s.friendly}>■ {msg.team}</span>
            <span className={s.opponent}>◆ {msg.rivals}</span>
          </div>
          <div className={s.row}>
            <Button
              variant="quiet"
              pressed={zoom}
              action={() => setZoom(!zoom)}
              label={msg.zoom}
            >
              <ZoomIn size={17} />
            </Button>
            <Button
              variant="quiet"
              pressed={routes}
              action={() => setRoutes(!routes)}
              label={msg.routes}
            >
              <Route size={17} />
            </Button>
            <Button
              variant="quiet"
              pressed={deaths}
              action={() => setDeaths(!deaths)}
              label={msg.deaths}
            >
              <Skull size={17} />
            </Button>
          </div>
        </div>
        <Plot
          m={m}
          time={timer.time}
          focus={focus}
          members={members}
          zoom={zoom}
          routes={routes}
          deaths={deaths}
          select={inspect}
        />
        <div className={s.foot}>
          {deaths ? msg.atDeath : zoom ? msg.zoom : msg.mapHint}
          <span>{msg.note}</span>
        </div>
        <Playback m={m} timer={timer} start={start} end={end} />
      </div>
      <Inspector
        m={m}
        members={members}
        edit={edit}
        changed={members !== m.squadSuggestion.members}
        focus={focus}
        select={inspect}
        time={timer.time}
        start={start}
        end={end}
        seek={timer.seek}
      />
    </div>
  );
}
