import { Mark } from "./Mark";
import { MatchCard } from "./MatchCard";
import { mapName, msg, when } from "./messages";
import { hrefOf } from "./routes";
import type { Brief } from "./brief";
import { endingName } from "./ending";
import { firstThree, places } from "./stories";
import { Story } from "./Story";
import { Link } from "./ui/Link";
import { Steps } from "./ui/Steps";
import s from "./patterns.module.css";
type Props = { matches: Brief[] };
const text = msg.stories.fall;
// More would not fit above their place.
const longest = 60;
// What fits above one place in the narrowest graph, for each size of the marks.
const room = { large: 14, small: 33 };
/** Use when asking how early the player falls, next to their own team. */
export function FallGraph({ matches }: Props) {
  const rows = places(matches);
  const seen = rows.slice(-longest);
  const highest = Math.max(
    ...rows.map(({ place }) => seen.filter((r) => r.place === place).length),
  );
  const { early, of, chance } = firstThree(rows);
  return (
    <Story
      name={text.name}
      finding={of >= 5 ? text.first(early, of) : undefined}
      note={text.note(
        String(Math.round(chance)),
        rows.length > longest ? longest : undefined,
      )}
      keys={[
        [msg.win, "won"],
        [msg.loss, "lost"],
        [msg.noOutcome, "unknown"],
      ]}
    >
      <Steps across label={text.name}>
        <ol
          className={[
            s.fall,
            highest > room.small ? s.most : highest > room.large && s.many,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {Array.from({ length: 8 }, (_, i) => i + 1).map((place) => (
            <li key={place} className={place <= 3 ? s.early : undefined}>
              <div>
                {seen
                  .filter((r) => r.place === place)
                  .map(({ m }) => (
                    <Link
                      key={m.number}
                      variant="mark"
                      href={hrefOf({ page: "match", match: m.number })}
                      label={[m.tank, mapName(m.map), when(m), endingName(m)]
                        .filter(Boolean)
                        .join(", ")}
                      tip={
                        <MatchCard
                          b={m}
                          rows={[
                            { label: text.fell, value: text.place(place) },
                          ]}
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
      </Steps>
    </Story>
  );
}
