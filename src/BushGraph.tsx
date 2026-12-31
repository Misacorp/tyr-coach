import { type Chances, span } from "./chances";
import { clock, msg, share } from "./messages";
import { TankIcon } from "./TankIcon";
import { TimelineSlider } from "./ui/TimelineSlider";
import s from "./openings.module.css";
type Props = { chances: Chances; time: number; seek: (t: number) => void };
// As many tanks as a glance takes in, and the least that is worth a row.
const rows = 4,
  least = 0.005;
const percent = (part: number) => 100 * part + "%";
/** Use when asking how likely somebody is in a bush at each moment, and in what. The playhead has the answer for its second. */
export function BushGraph({ chances, time, seek }: Props) {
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
    return { weight, d, known: row.some((n) => n >= least) };
  });
  const there = tanks
    .map(({ tank, row }) => ({ tank, now: row[at] }))
    .filter(({ now }) => now >= least)
    .sort((a, b) => b.now - a.now);
  const over = time > span;
  return (
    <div className={s.chances}>
      <ul className={s.weights}>
        {[...areas].reverse().map(
          ({ weight, known }) =>
            known && (
              <li key={weight}>
                <span className={s[weight]} />
                {msg.weights[weight]}
              </li>
            ),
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
            {over
              ? msg.opened
              : total[at] < least
                ? msg.nobodyThere
                : msg.someoneThere(share(total[at]))}
          </b>
          {!over &&
            there.slice(0, rows).map(({ tank, now }) => (
              <div key={tank}>
                <TankIcon tank={tank} large />
                <span>{tank}</span>
                <span>{share(now)}</span>
              </div>
            ))}
          {!over && there.length > rows && (
            <small>{msg.otherTanks(there.length - rows)}</small>
          )}
        </div>
      </div>
    </div>
  );
}
