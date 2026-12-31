import { Spline, Square, X } from "lucide-react";
import type { useGround } from "./hooks/useGround";
import { LayerMenu } from "./LayerMenu";
import { msg } from "./messages";
import b from "./board.module.css";
import s from "./replay.module.css";
export type Shown = { routes: boolean; deaths: boolean };
type Props = {
  shown: Shown;
  change: (shown: Shown) => void;
  ground: Pick<ReturnType<typeof useGround>, "shown" | "show" | "matches">;
};
/** Use when a player decides what else the map of a replay shows. */
export function MapMenu({ shown, change, ground }: Props) {
  const { routes, deaths } = shown;
  return (
    <LayerMenu
      layers={[
        {
          name: msg.ground,
          on: ground.shown,
          press: () => ground.show(!ground.shown),
          tip: msg.evidence(ground.matches),
          sample: (
            <>
              <Square className={b.gain} fill="currentColor" />
              <Square className={b.harm} fill="currentColor" />
            </>
          ),
          more: ground.shown && (
            <>
              <span className={b.gain}>{msg.goodGround}</span>
              {msg.separator}
              <span className={b.harm}>{msg.badGround}</span>
            </>
          ),
        },
        {
          name: msg.routes,
          on: routes,
          press: () => change({ ...shown, routes: !routes }),
          sample: (
            <>
              <Spline className={s.us} />
              <Spline className={s.them} />
            </>
          ),
        },
        {
          name: msg.deaths,
          on: deaths,
          press: () => change({ ...shown, deaths: !deaths }),
          sample: (
            <>
              <X className={s.us} />
              <X className={s.them} />
            </>
          ),
        },
      ]}
    />
  );
}
