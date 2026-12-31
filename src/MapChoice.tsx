import { Compass } from "./Compass";
import { MapPicture } from "./MapPicture";
import { msg } from "./messages";
import { type Spawn, spawns } from "./spawn";
import { Button } from "./ui/Button";
import { Popup } from "./ui/Popup";
import { Steps } from "./ui/Steps";
import s from "./choices.module.css";
type Props = {
  map: string;
  from: Spawn;
  maps: string[];
  change: (map: string, from: Spawn) => void;
};
// Where somebody goes who only chose a map.
const usual: Spawn = "south";
/** Use when a page is about one side of one map. Both are one control, on the page and in each row of the list. */
export function MapChoice({ map, from, maps, change }: Props) {
  const other = from === "north" ? "south" : "north";
  return (
    <div className={s.joined}>
      <Popup
        label={msg.filters.map}
        value={map}
        mark={<MapPicture map={map} />}
      >
        {(close) => (
          <Steps label={msg.filters.map} across>
            <div className={s.maps}>
              {maps.map((name) => (
                <div key={name} className={name === map ? s.chosen : undefined}>
                  <Button
                    variant="tile"
                    action={() => {
                      change(name, usual);
                      close();
                    }}
                  >
                    <MapPicture map={name} />
                    <span>{name}</span>
                  </Button>
                  {spawns.map((side) => (
                    <Button
                      key={side}
                      label={msg.sideOf(name, msg.spawns[side])}
                      tip=""
                      pressed={name === map && side === from}
                      action={() => {
                        change(name, side);
                        close();
                      }}
                    >
                      <Compass side={side} />
                    </Button>
                  ))}
                </div>
              ))}
            </div>
          </Steps>
        )}
      </Popup>
      <Button
        label={msg.spawns[from] + msg.separator + msg.switchTo(other)}
        tip={msg.switchTo(other)}
        action={() => change(map, other)}
      >
        <Compass side={from} />
      </Button>
    </div>
  );
}
