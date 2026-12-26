import { Layers, Square, SquareCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  const [key, explain] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) =>
      box.current?.contains(e.target as Element) || turn(false);
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [open]);
  const rows = [
    [msg.ground, ground.shown, () => ground.show(!ground.shown)],
    [
      msg.routes,
      shown.routes,
      () => change({ ...shown, routes: !shown.routes }),
    ],
    [
      msg.deaths,
      shown.deaths,
      () => change({ ...shown, deaths: !shown.deaths }),
    ],
    [msg.key, key, () => explain(!key)],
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
          {rows.map(([name, on, press]) => (
            <Button key={name} variant="dense" pressed={on} action={press}>
              {on ? <SquareCheck size={18} /> : <Square size={18} />}
              {name}
            </Button>
          ))}
          {ground.shown && (
            <p>
              <span className={b.gain}>{msg.goodGround}</span>
              {msg.separator}
              <span className={b.harm}>{msg.badGround}</span>
              {msg.separator + msg.evidence(ground.matches)}
            </p>
          )}
          {key && <p>{msg.symbols}</p>}
        </section>
      )}
    </div>
  );
}
