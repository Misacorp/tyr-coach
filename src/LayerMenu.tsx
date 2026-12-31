import { Layers, Square, SquareCheck } from "lucide-react";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import s from "./replay.module.css";
type Layer = {
  name: string;
  on: boolean;
  press: () => void;
  // What it draws.
  sample: ReactNode;
  tip?: string;
  // Below the name, such as what its colors mean.
  more?: ReactNode;
};
type Props = { layers: Layer[] };
/** Use when a player decides what a map shows. The same button on every map. */
export function LayerMenu({ layers }: Props) {
  const [open, turn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) =>
      box.current?.contains(e.target as Element) || turn(false);
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [open]);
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
          {layers.map(({ name, on, press, sample, tip, more }) => (
            <Fragment key={name}>
              <Button variant="dense" tip={tip} pressed={on} action={press}>
                {on ? <SquareCheck size={18} /> : <Square size={18} />}
                {name}
                <span className={s.sample} aria-hidden="true">
                  {sample}
                </span>
              </Button>
              {more && <p>{more}</p>}
            </Fragment>
          ))}
        </section>
      )}
    </div>
  );
}
