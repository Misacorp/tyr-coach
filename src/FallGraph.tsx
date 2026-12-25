import { Mark } from "./Mark";
import { MatchCard } from "./MatchCard";
import { mapName, msg, when } from "./messages";
import { hrefOf } from "./routes";
import type { Brief } from "./brief";
import { endingOf } from "./ending";
import { firstThree, places } from "./stories";
import { Story } from "./Story";
import { Link } from "./ui/Link";
import s from "./patterns.module.css";
type Props = { matches: Brief[] };
const text = msg.stories.fall;
/** Use when asking how early the player falls, next to their own team. */
export function FallGraph({ matches }: Props) {
  const rows = places(matches);
  const { early, of, chance } = firstThree(rows);
  return (
    <Story
      name={text.name}
      finding={of >= 5 ? text.first(early, of) : undefined}
      note={text.note(String(Math.round(chance)))}
      keys={[
        [msg.win, "won"],
        [msg.loss, "lost"],
        [msg.noOutcome, "unknown"],
      ]}
    >
      <ol className={s.fall}>
        {Array.from({ length: 8 }, (_, i) => i + 1).map((place) => (
          <li key={place} className={place <= 3 ? s.early : undefined}>
            <div>
              {rows
                .filter((r) => r.place === place)
                .map(({ m }) => (
                  <Link
                    key={m.number}
                    variant="mark"
                    href={hrefOf({ page: "match", match: m.number })}
                    label={[
                      m.tank,
                      mapName(m.map),
                      when(m),
                      endingOf(m).guess ?? endingOf(m).word,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    tip={
                      <MatchCard
                        b={m}
                        rows={[{ label: text.fell, value: text.place(place) }]}
                      />
                    }
                  >
                    <Mark b={m} />
                  </Link>
                ))}
            </div>
            <span>{text.place(place)}</span>
          </li>
        ))}
      </ol>
    </Story>
  );
}
