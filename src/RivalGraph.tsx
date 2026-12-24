import { count, msg, signed } from "./messages";
import type { Report } from "./report";
import { rivals, rivalStory } from "./stories";
import { Story } from "./Story";
import { TankIcon } from "./TankIcon";
import s from "./patterns.module.css";
type Props = { reports: Report[] };
const text = msg.stories.rivals;
const percent = (n: number) => n.toFixed(2) + "%";
/** Use when asking which opposing tanks win their fights with the player. */
export function RivalGraph({ reports }: Props) {
  const rows = rivals(reports);
  const story = rivalStory(rows);
  const top = Math.max(1, ...rows.flatMap((r) => [r.dealt, r.taken]));
  // A little air, so that marks at the ends stay whole.
  const x = (n: number) => percent(3 + (94 * n) / top);
  return (
    <Story
      name={text.name}
      finding={
        story &&
        (story.kind === "costly"
          ? text.costly(story.tank, count(story.taken), count(story.dealt))
          : text.even)
      }
      note={text.note}
      keys={[
        [msg.dealt, "dealt"],
        [msg.taken, "taken"],
      ]}
    >
      <ul className={s.rivals}>
        {rows.map(({ tank, dealt, taken, matches }) => (
          <li key={tank}>
            <TankIcon tank={tank} />
            <span>
              {tank}
              <small>{msg.evidence(matches)}</small>
            </span>
            <svg
              role="img"
              aria-label={[
                msg.dealt,
                count(dealt),
                msg.taken,
                count(taken),
              ].join(" ")}
            >
              <line x1="0" x2="100%" y1="50%" y2="50%" className={s.grid} />
              <line
                x1={x(dealt)}
                x2={x(taken)}
                y1="50%"
                y2="50%"
                className={dealt < taken ? s.behind : s.ahead}
              />
              <svg x={x(taken)} y="50%" overflow="visible">
                <rect
                  className={s.taken}
                  x="-5"
                  y="-7"
                  width="10"
                  height="14"
                />
              </svg>
              <svg x={x(dealt)} y="50%" overflow="visible">
                <rect
                  className={s.dealt}
                  x="-5"
                  y="-7"
                  width="10"
                  height="14"
                />
              </svg>
            </svg>
            <b>{signed(dealt - taken)}</b>
          </li>
        ))}
      </ul>
    </Story>
  );
}
