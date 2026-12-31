import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { BushGraph } from "./BushGraph";
import { type Chances, span } from "./chances";
import type { Bush } from "./hides";
import { clock, count, msg, share } from "./messages";
import { loudWithin } from "./sight";
import type { Tank } from "./tanks";
import { Button } from "./ui/Button";
import { Info } from "./ui/Info";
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
  const { chances, squad, starts } = bush;
  const [from, to] = chances.busy;
  const box = useRef<HTMLElement>(null);
  // On a phone it is below the map.
  useEffect(() => {
    // Newer browsers return a promise, which is no way to end an effect.
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const title = msg.ofStarts(share(bush.share));
  return (
    <section
      ref={box}
      className={s.side}
      aria-label={msg.bushOf(share(bush.share))}
    >
      <header>
        <h3 className={s.theirs}>{title}</h3>
        <Info label={msg.explain(msg.bushes)}>{msg.aboutBushes(starts)}</Info>
        <Button variant="quiet" label={msg.close} action={close}>
          <X size={18} />
        </Button>
      </header>
      <p className={s.facts}>
        {msg.mostly(clock(from), clock(Math.min(to, span)))}
        {squad > 0 && msg.separator + msg.bySquad(squad)}
      </p>
      {tank && (
        <p className={s.hint}>{msg.safeFrom(tank, count(loudWithin(tank)))}</p>
      )}
      <BushGraph chances={chances} time={time} seek={seek} />
    </section>
  );
}
