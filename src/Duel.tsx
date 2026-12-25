import { Info } from "./ui/Info";
import { count, msg } from "./messages";
import s from "./home.module.css";
type Sums = { dealt: number; taken: number };
type Props = {
  // What the recording holds. It misses some of the hits a player deals.
  sums: Sums;
  // What the scoreboard counted as dealt, when the recording reached it.
  total: number | null;
  usual?: Sums;
  tank: string;
};
/** Use when comparing damage dealt with damage taken at a glance. */
export function Duel({ sums, total, usual, tank }: Props) {
  const shown = { ...sums, dealt: total ?? sums.dealt };
  const all = shown.dealt + shown.taken;
  // The usual amount comes from recordings, so it stands beside the one in the replay.
  const below = (key: keyof Sums) =>
    shown[key] !== sums[key]
      ? msg.inReplayOf(count(sums[key]), usual && count(usual[key]))
      : usual && msg.usually(count(usual[key]), tank);
  // The slanted edge needs room on both sides.
  const x = all ? Math.min(98, Math.max(2, (100 * shown.dealt) / all)) : 50;
  return (
    <div className={s.duel}>
      <dl>
        {(["dealt", "taken"] as const).map((key) => (
          <div key={key}>
            <dt>
              {msg[key]}
              {shown[key] !== sums[key] && (
                <Info label={msg.explain(msg[key])}>{msg.aboutDealt}</Info>
              )}
            </dt>
            <dd>
              <b>{count(shown[key])}</b>
              <small>{below(key)}</small>
            </dd>
          </div>
        ))}
      </dl>
      {/* The mark in the middle is an even trade. */}
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
        <path className={s.dealt} d={`M0 0H${x + 1}L${x - 1.4} 10H0Z`} />
        <path className={s.taken} d={`M${x + 1.6} 0H100V10H${x - 0.8}Z`} />
        <rect className={s.even} x="49.8" width=".4" height="10" />
      </svg>
    </div>
  );
}
