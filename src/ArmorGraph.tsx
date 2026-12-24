import { msg, share } from "./messages";
import type { Report } from "./report";
import { armor, armorStory } from "./stories";
import { Story } from "./Story";
import s from "./patterns.module.css";
type Props = { reports: Report[] };
const text = msg.stories.armor;
const hole = 26,
  rim = 112;
const point = (r: number, degrees: number) => {
  const a = (Math.PI * (degrees - 90)) / 180;
  return [r * Math.cos(a), r * Math.sin(a)].map((n) => n.toFixed(1)).join(" ");
};
/** A slice of a ring, with a small gap to its neighbours. */
const slice = (from: number, to: number, middle: number, half: number) =>
  `M${point(from, middle - half)}A${from} ${from} 0 0 1 ${point(from, middle + half)}` +
  `L${point(to, middle + half)}A${to} ${to} 0 0 0 ${point(to, middle - half)}Z`;
/** Use when asking which side of the tank meets the shells, and which holds. */
export function ArmorGraph({ reports }: Props) {
  const found = armor(reports);
  const { sides, front, rest, tanks, partial } = found;
  const story = armorStory(found);
  const width = 360 / sides.length;
  const top = Math.max(1, ...sides.map((x) => x.hit + x.stopped));
  // The area counts the shells, not the length.
  const reach = (n: number) =>
    Math.sqrt(hole ** 2 + ((rim ** 2 - hole ** 2) * n) / top);
  const parts = [
    [text.facing, front],
    [text.rest, rest],
  ] as const;
  return (
    <Story
      name={text.name}
      finding={
        story &&
        (story.kind === "front"
          ? text.front(share(story.front), share(story.rest))
          : story.kind === "none"
            ? text.none(story.of)
            : text.some(story.stopped, story.of))
      }
      note={
        text.note + (partial && tanks.length ? text.only(tanks.join(", ")) : "")
      }
      keys={[
        [text.through, "taken"],
        [msg.blocked, "stopped"],
      ]}
    >
      <div className={s.armor}>
        <svg viewBox="-116 -116 232 232" aria-hidden="true">
          <circle r={rim} className={s.rim} />
          <path className={s.facing} d={slice(hole, rim, 0, 60)} />
          {sides.map(({ hit, stopped }, i) => (
            <g key={i}>
              {hit > 0 && (
                <path
                  className={s.taken}
                  d={slice(hole, reach(hit), width * i, width / 2 - 1.5)}
                />
              )}
              {stopped > 0 && (
                <path
                  className={s.stopped}
                  d={slice(
                    reach(hit),
                    reach(hit + stopped),
                    width * i,
                    width / 2 - 1.5,
                  )}
                />
              )}
            </g>
          ))}
          <path className={s.hull} d="M-9 14V-7L0 -17L9 -7V14Z" />
        </svg>
        <dl>
          {parts.map(([label, { hit, stopped }]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <b>
                  {hit + stopped ? share(stopped / (hit + stopped)) : msg.dash}
                </b>
                <small>{text.count(stopped, hit + stopped)}</small>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Story>
  );
}
