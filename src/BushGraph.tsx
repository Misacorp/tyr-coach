import { type Chances, span } from "./chances";
import { clock, count, msg, share } from "./messages";
import { loudWithin } from "./sight";
import { TankIcon } from "./TankIcon";
import type { Tank } from "./tanks";
import { TimelineSlider } from "./ui/TimelineSlider";
import s from "./openings.module.css";
type Props = {
  chances: Chances;
  time: number;
  seek: (t: number) => void;
  // What the player drives here. The yellow circle on the map is about it.
  tank?: Tank;
};
// As many tanks as a glance takes in, and the least that is worth a row.
const rows = 4,
  least = 0.005;
const over = (time: number) => time > span;
const percent = (part: number) => 100 * part + "%";
/** Use when asking how likely somebody is in a bush at each moment, and in what. The playhead has the answer for its second. */
export function BushGraph({ chances, time, seek, tank }: Props) {
  const { total, peak, weights, tanks } = chances;
  const at = Math.min(Math.floor(time), span);
  // Lines at round shares, with a little room above the peak.
  const step = [0.05, 0.1, 0.2].find((n) => peak / n <= 3) ?? 0.25;
  const top = 1.08 * peak;
  const lines = [1, 2, 3].map((n) => n * step).filter((n) => n < top);
  const y = (n: number) => 100 - (100 * n) / top;
  // Heavy tanks stand at the bottom, and each weight on the one below.
  let floor = total.map(() => 0);
  const areas = [...weights].reverse().map(({ weight, row }) => {
    const roof = row.map((n, t) => n + floor[t]);
    const d =
      "M" +
      roof.map((n, t) => t + " " + y(n)).join("L") +
      "L" +
      floor
        .map((n, t) => t + " " + y(n))
        .reverse()
        .join("L") +
      "Z";
    floor = roof;
    return { weight, d };
  });
  const there = tanks
    .map(({ tank, row }) => ({ tank, now: row[at] }))
    .filter(({ now }) => now >= least)
    .sort((a, b) => b.now - a.now);
  // The card is as high as its longest list, so nothing moves while it plays.
  const most = Math.max(
    ...total.map((_, t) => tanks.filter(({ row }) => row[t] >= least).length),
  );
  const listed = over(time) ? 0 : Math.min(there.length, rows + 1);
  return (
    <div className={s.chances}>
      <ul className={s.weights}>
        {/* All three, because one alone does not say what it means. */}
        {weights.map(({ weight }) => (
          <li key={weight}>
            <span className={s[weight]} />
            {msg.weights[weight]}
          </li>
        ))}
        {tank && (
          <li className={s.metres}>
            <span />
            {msg.metres(count(loudWithin(tank)))}
            <TankIcon tank={tank} named />
          </li>
        )}
      </ul>
      <div className={s.graph}>
        <TimelineSlider
          label={msg.bushTime}
          value={Math.min(time, span)}
          start={0}
          end={span}
          seek={seek}
        >
          <svg
            viewBox={"0 0 " + span + " 100"}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {lines.map((n) => (
              <path key={n} className={s.grid} d={"M0 " + y(n) + "H" + span} />
            ))}
            {areas.map(({ weight, d }) => (
              <path key={weight} className={s[weight]} d={d} />
            ))}
          </svg>
          {lines.map((n) => (
            <small
              key={n}
              /* frontend-ignore token -- the height of this share in the graph */
              style={{ top: y(n) + "%" }}
            >
              {share(n)}
            </small>
          ))}
        </TimelineSlider>
      </div>
      <div className={s.ticks} aria-hidden="true">
        {[0, 30, 60, 90, 120, span].map((t) => (
          <small key={t}>{clock(t)}</small>
        ))}
      </div>
      <div className={s.below}>
        <div
          className={s.card}
          style={{
            /* frontend-ignore token -- under the playhead, but not past the edges */
            left: percent(at / span),
            transform: "translateX(-" + percent(at / span) + ")",
          }}
        >
          <b>
            {over(time)
              ? msg.opened
              : total[at] < least
                ? msg.nobodyThere
                : msg.someoneThere(share(total[at]))}
          </b>
          {!over(time) &&
            there.slice(0, rows).map(({ tank, now }) => (
              <div key={tank}>
                <TankIcon tank={tank} large />
                <span>{tank}</span>
                <span>{share(now)}</span>
              </div>
            ))}
          {!over(time) && there.length > rows && (
            <small>{msg.otherTanks(there.length - rows)}</small>
          )}
          {Array.from({ length: Math.min(most, rows + 1) - listed }, (_, i) => (
            <div key={i} aria-hidden="true" />
          ))}
        </div>
      </div>
    </div>
  );
}
