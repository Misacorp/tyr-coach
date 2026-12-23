import { useState } from "react";
import { msg, count } from "./messages";
import { compareHealth } from "./review";
import { openingSpacing } from "./analysis";
import { ourSide, matchLabel } from "./data";
import type { Report } from "./report";
import { Button } from "./ui/Button";
import s from "./board.module.css";
type Props = { reports: Report[]; choose: (m: Report) => void };
export function Compare({ reports, choose }: Props) {
  const [personal, set] = useState(false);
  const rows = reports.map((m) => ({
    m,
    w: compareHealth(m, ourSide(m), 60, 90),
    gap: openingSpacing(m, m.squadSuggestion.host),
  }));
  const max = Math.max(
    1,
    ...rows.map(({ w }) => Math.abs(w?.relativeLoss ?? 0)),
  );
  return (
    <section className={s.stack}>
      <div className={s.toolbar}>
        <h2>
          {msg.compare} · {msg.early}
        </h2>
        <div className={s.row}>
          <Button pressed={!personal} action={() => set(false)}>
            {msg.pool}
          </Button>
          <Button pressed={personal} action={() => set(true)}>
            {msg.spacing}
          </Button>
        </div>
      </div>
      <span>
        {personal
          ? msg.isolated + msg.separator + msg.observations
          : msg.diff + msg.separator + msg.heal}
      </span>
      {rows.map(({ m, w, gap }) => {
        const loss = w?.relativeLoss ?? 0;
        const length = personal
          ? (100 * gap.far) / 30
          : (50 * Math.abs(loss)) / max;
        return (
          <div className={s.comparison} key={m.number}>
            <Button disabled={m.durationS < 90} action={() => choose(m)}>
              {matchLabel(m)}
            </Button>
            <svg viewBox="0 0 100 3" className={s.spark} aria-hidden="true">
              {personal ? (
                <rect
                  width={(100 * gap.known) / 30}
                  height="3"
                  className={s.friendly}
                  fill="currentColor"
                  opacity=".35"
                />
              ) : (
                <path d="M50 0V3" stroke="currentColor" />
              )}
              <rect
                x={personal ? 0 : loss >= 0 ? 50 : 50 - length}
                width={length}
                height="3"
                className={
                  personal ? s.window : loss > 0 ? s.opponent : s.squad
                }
                fill="currentColor"
              />
            </svg>
            <b>
              {personal
                ? gap.known
                  ? gap.far + " / " + gap.known
                  : msg.dash
                : !w
                  ? msg.dash
                  : loss === 0
                    ? msg.same
                    : count(Math.abs(loss)) +
                      " " +
                      (loss > 0 ? msg.more : msg.fewer)}
            </b>
          </div>
        );
      })}
      <small>{personal ? msg.unknownSpacing : msg.openingNote}</small>
    </section>
  );
}
