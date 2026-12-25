import { useMemo, useState } from "react";
import { ThumbsUp, TrendingUp } from "lucide-react";
import { advice, type FindingKind } from "./advice";
import { clock, count, msg } from "./messages";
import type { Report } from "./report";
import { sceneOf } from "./scenes";
import { Button } from "./ui/Button";
import s from "./board.module.css";
import c from "./matches.module.css";
type Props = {
  m: Report;
  // Whoever comes from a tip finds it open.
  start: number;
  time: number;
  seek: (t: number) => void;
};
/** Use when the player's own lessons stay in view, whichever tank is open. */
export function Coach({ m, start, time, seek }: Props) {
  const host = m.squadSuggestion.host;
  const tips = useMemo(
    () =>
      advice(m, host)
        .sort((a, z) => Number(a.good) - Number(z.good))
        .map((f) => ({ f, scene: sceneOf(m, host, f) })),
    [m, host],
  );
  const [open, choose] = useState<FindingKind | undefined>(
    () =>
      tips.find(
        ({ f }) =>
          start && f.t !== null && Math.floor(f.t) === Math.floor(start),
      )?.f.kind,
  );
  if (!tips.length) return;
  return (
    <section className={c.coach} aria-label={msg.lessons}>
      <h2>{msg.lessons}</h2>
      {tips.map(({ f, scene }) => {
        const { title, detail } = msg.advice[f.kind](
          count(f.amount),
          count(f.of),
        );
        const Icon = f.good ? ThumbsUp : TrendingUp;
        const now = scene && time >= scene.start && time <= scene.end;
        return (
          <div
            key={f.kind}
            className={[f.good ? s.keep : s.change, now && c.now]
              .filter(Boolean)
              .join(" ")}
          >
            <Button
              variant="dense"
              pressed={open === f.kind}
              action={() => {
                // Press an open one again to go back to its moment, and once
                // more to close it.
                const done = open === f.kind && (now || f.t === null);
                choose(done ? undefined : f.kind);
                if (f.t !== null && !done) seek(f.t);
              }}
            >
              <Icon
                size={14}
                role="img"
                aria-label={f.good ? msg.keep : msg.change}
              />
              <span className={c.grow}>{title}</span>
              {f.t !== null && <span className={s.mono}>{clock(f.t)}</span>}
            </Button>
            {open === f.kind && <p>{detail}</p>}
          </div>
        );
      })}
    </section>
  );
}
