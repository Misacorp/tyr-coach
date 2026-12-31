import { useEffect, useRef } from "react";
import { BushGraph } from "./BushGraph";
import type { Chances } from "./chances";
import type { Bush } from "./hides";
import { count, msg, share } from "./messages";
import { SideHead } from "./SideHead";
import { loudWithin } from "./sight";
import type { Tank } from "./tanks";
import s from "./openings.module.css";
type Props = {
  bush: Bush & { chances: Chances };
  time: number;
  seek: (t: number) => void;
  // What the player drives here, when that is known.
  tank?: Tank;
  close: () => void;
};
/** Use when one bush of the other team is open beside the map: how often, when and in which tanks they use it. */
export function BushPanel({ bush, time, seek, tank, close }: Props) {
  const box = useRef<HTMLElement>(null);
  // On a phone it is below the map.
  useEffect(() => {
    // Newer browsers return a promise, which is no way to end an effect.
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const title = msg.hideHere(share(bush.share));
  return (
    <section ref={box} className={s.side} aria-label={title}>
      <SideHead
        title={title}
        about={
          msg.aboutBushes(bush.starts) +
          (tank ? " " + msg.safeFrom(tank, count(loudWithin(tank))) : "")
        }
        close={close}
      />
      <BushGraph chances={bush.chances} time={time} seek={seek} tank={tank} />
    </section>
  );
}
