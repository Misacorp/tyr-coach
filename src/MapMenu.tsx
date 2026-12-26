import { Layers, Spline, Square, SquareCheck, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import type { useGround } from "./hooks/useGround";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import b from "./board.module.css";
import s from "./replay.module.css";
export type Shown = { routes: boolean; deaths: boolean };
type Props = {
  shown: Shown;
  change: (shown: Shown) => void;
  ground: Pick<ReturnType<typeof useGround>, "shown" | "show" | "matches">;
};
/** Use when a player decides what else the map shows. */
export function MapMenu({ shown, change, ground }: Props) {
  const [open, turn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) =>
      box.current?.contains(e.target as Element) || turn(false);
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [open]);
  const { routes, deaths } = shown;
  // Each with a sample of what it draws.
  const rows = [
    [
      msg.ground,
      ground.shown,
      () => ground.show(!ground.shown),
      <Square className={b.gain} fill="currentColor" />,
      <Square className={b.harm} fill="currentColor" />,
    ],
    [
      msg.routes,
      routes,
      () => change({ ...shown, routes: !routes }),
      <Spline className={s.us} />,
      <Spline className={s.them} />,
    ],
    [
      msg.deaths,
      deaths,
      () => change({ ...shown, deaths: !deaths }),
      <X className={s.us} />,
      <X className={s.them} />,
    ],
  ] as const;
  return (
    <div
      ref={box}
      className={s.layers}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        turn(false);
        box.current?.querySelector("button")?.focus();
      }}
    >
      <Button
        variant="quiet"
        label={msg.onMap}
        open={open}
        action={() => turn(!open)}
      >
        <Layers size={18} />
      </Button>
      {open && (
        <section aria-label={msg.onMap}>
          <h3>{msg.onMap}</h3>
          {rows.map(([name, on, press, first, second]) => (
            <Fragment key={name}>
              <Button
                variant="dense"
                tip={
                  name === msg.ground ? msg.evidence(ground.matches) : undefined
                }
                pressed={on}
                action={press}
              >
                {on ? <SquareCheck size={18} /> : <Square size={18} />}
                {name}
                <span className={s.sample} aria-hidden="true">
                  {first}
                  {second}
                </span>
              </Button>
              {on && name === msg.ground && (
                <p>
                  <span className={b.gain}>{msg.goodGround}</span>
                  {msg.separator}
                  <span className={b.harm}>{msg.badGround}</span>
                </p>
              )}
            </Fragment>
          ))}
        </section>
      )}
    </div>
  );
}
