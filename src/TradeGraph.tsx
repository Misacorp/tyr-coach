import { Mark } from "./Mark";
import { MatchCard } from "./MatchCard";
import { count, mapName, msg, when } from "./messages";
import { useMedia } from "./hooks/useMedia";
import { hrefOf } from "./routes";
import { Story } from "./Story";
import { tradeStory, trades } from "./stories";
import type { Brief } from "./brief";
import { endingName } from "./ending";
import { Link } from "./ui/Link";
import { Steps } from "./ui/Steps";
import s from "./patterns.module.css";
type Props = { matches: Brief[] };
const text = msg.stories.trade;
const percent = (n: number) => n.toFixed(2) + "%";
/** Use when asking if each match brought more than it cost. */
export function TradeGraph({ matches }: Props) {
  // More would leave no room between the bars, or for a finger on one.
  const longest = useMedia("(max-width: 600px)") ? 15 : 30;
  const all = trades(matches);
  const { ahead, of, open } = tradeStory(all);
  const rows = all.slice(-longest);
  const top = Math.max(
    1,
    ...rows.flatMap((r) => [r.total ?? r.dealt, r.taken]),
  );
  const step = top > 3000 ? 2000 : top > 1500 ? 1000 : 500;
  const lines = [-2, -1, 0, 1, 2]
    .map((n) => n * step)
    .filter((n) => Math.abs(n) <= top);
  const y = (n: number) => 50 - (48 * n) / top;
  const wide = Math.min(60 / rows.length, 4);
  const bar = (i: number, from: number, to: number) => ({
    x: percent((100 * (i + 0.5)) / rows.length - wide / 2),
    width: percent(wide),
    y: percent(y(to)),
    height: percent(y(from) - y(to)),
  });
  return (
    <Story
      wide
      name={text.name}
      finding={of ? text.ahead(ahead, of, open) : undefined}
      note={text.note(rows.filter((r) => r.total === null).length)}
      keys={[
        [msg.dealt, "dealt"],
        [text.total, "total"],
        [msg.taken, "taken"],
      ]}
    >
      <div className={s.trade}>
        <svg className={s.scale} aria-hidden="true">
          {lines.map((n) => (
            <text key={n} x="100%" y={percent(y(n))} dy=".35em">
              {count(Math.abs(n))}
            </text>
          ))}
        </svg>
        <div className={s.field}>
          <svg aria-hidden="true">
            {lines.map((n) => (
              <line
                key={n}
                x2="100%"
                y1={percent(y(n))}
                y2={percent(y(n))}
                className={n ? s.grid : s.zero}
              />
            ))}
            {rows.map((r, i) => (
              <g key={i}>
                {r.total !== null && (
                  <rect className={s.total} {...bar(i, 0, r.total)} />
                )}
                <rect className={s.dealt} {...bar(i, 0, r.dealt)} />
                <rect className={s.taken} {...bar(i, -r.taken, 0)} />
              </g>
            ))}
          </svg>
          <div className={s.columns}>
            <Steps across label={text.name}>
              {rows.map(({ m, dealt, taken, total }) => (
                <Link
                  key={m.number}
                  variant="column"
                  href={hrefOf({ page: "match", match: m.number })}
                  label={[
                    m.tank,
                    mapName(m.map),
                    when(m),
                    endingName(m),
                    msg.dealt + " " + count(total ?? dealt),
                    msg.taken + " " + count(taken),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  tip={
                    <MatchCard
                      b={m}
                      rows={[
                        {
                          label: msg.dealt,
                          value: count(total ?? dealt),
                          look: "dealt",
                        },
                        ...(total !== null && total > dealt
                          ? [
                              {
                                label: msg.inReplay,
                                value: count(dealt),
                                look: "part" as const,
                              },
                            ]
                          : []),
                        {
                          label: msg.taken,
                          value: count(taken),
                          look: "taken",
                        },
                      ]}
                    />
                  }
                >
                  <Mark b={m} />
                </Link>
              ))}
            </Steps>
          </div>
        </div>
      </div>
      <p className={s.ends} aria-hidden="true">
        <span>{text.first(all.length > longest ? longest : undefined)}</span>
        <span>{text.last}</span>
      </p>
    </Story>
  );
}
