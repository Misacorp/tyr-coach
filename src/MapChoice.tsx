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
/** Use when a page is about one side of one map. One press in the list chooses both, and the button beside it goes to the other side. */
export function MapChoice({ map, from, maps, change }: Props) {
  const other = from === "north" ? "south" : "north";
  return (
    <>
      <Popup label={msg.filters.map} value={map}>
        {(close) => (
          <Steps label={msg.filters.map} across>
            <div className={s.maps}>
              {maps.map((name) => (
                <div key={name}>
                  <MapPicture map={name} />
                  <b>{name}</b>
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
    </>
  );
}
