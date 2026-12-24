import { count, msg } from "./messages";
import type { Report } from "./report";
import { ranges, rangeStory } from "./stories";
import { Story } from "./Story";
import s from "./patterns.module.css";
type Props = { reports: Report[] };
const text = msg.stories.range;
/** Use when asking at which distance the damage goes the right way. */
export function RangeGraph({ reports }: Props) {
  const found = ranges(reports);
  const story = rangeStory(found);
  const rows = [
    ...found.bands.map((b) => ({ ...b, label: text.band(b.from, b.to) })),
    { label: text.unseen, taken: found.unseen, dealt: null },
  ];
  const top = Math.max(1, ...rows.flatMap((r) => [r.taken, r.dealt ?? 0]));
  const bar = (n: number, look: string, flip = false) => (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
      <rect
        className={s[look]}
        x={flip ? 100 - (100 * n) / top : 0}
        width={(100 * n) / top}
        height="10"
      />
    </svg>
  );
  return (
    <Story
      name={text.name}
      finding={
        story &&
        (story.kind === "costly"
          ? text.costly(count(story.taken), count(story.dealt))
          : story.kind === "strong"
            ? text.strong(count(story.dealt), count(story.taken))
            : text.even)
      }
      note={text.note}
    >
      <table className={s.range} cellSpacing={0}>
        {/* Both sides need the same width, or their bars do not compare. */}
        <colgroup>
          <col className={s.sum} />
          <col className={s.side} />
          <col />
          <col className={s.side} />
          <col className={s.sum} />
        </colgroup>
        <thead>
          <tr>
            <th colSpan={2}>{msg.taken}</th>
            <th>{text.unit}</th>
            <th colSpan={2}>{msg.dealt}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, taken, dealt }) => (
            <tr key={label}>
              <td>{count(taken)}</td>
              <td>{bar(taken, "taken", true)}</td>
              <th scope="row">{label}</th>
              <td>{dealt !== null && bar(dealt, "dealt")}</td>
              <td>{dealt === null ? msg.dash : count(dealt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Story>
  );
}
