import { useMemo } from "react";
import { advice } from "./advice";
import { blockedDamage } from "./received";
import { scored, shotSummary } from "./shots";
import { ShellFigure } from "./ShellFigure";
import type { Report } from "./report";
import { Tip } from "./Tip";
import { Info } from "./ui/Info";
import { count, msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  lit?: number;
  seek: (t: number) => void;
};
/** Use when summing up one player's finished match with one thing to repeat and one to try. */
export function PlayerSummary({ m, id, lit, seek }: Props) {
  // The summary of a finished match does not change during playback.
  const { sums, blocked, tips } = useMemo(
    () => ({
      sums: shotSummary(m, id),
      blocked: blockedDamage(m, id),
      tips: advice(m, id),
    }),
    [m, id],
  );
  const assist = m.players.find((p) => p.id === id)?.assist;
  const guess = blocked && !blocked.exact && blocked.amount ? msg.about : "";
  const dealt = scored(m, id, sums.dealt) ?? sums.dealt;
  // Parts of the damage dealt. Only shown when there is any.
  const parts = [
    [msg.hiddenDealt, sums.hidden ?? 0],
    [msg.rammed, sums.ram],
    [msg.glom, sums.glom],
  ] as const;
  // The hits in the replay and the rest add up to the total of the scoreboard.
  const missing = dealt - sums.dealt;
  const shown = parts.filter(([, amount]) => amount);
  const totals: [string, string, string?][] = [[msg.dealt, count(dealt)]];
  // Also when the replay holds no hit, or the empty hit list looks wrong.
  if (missing) totals.push([msg.inReplay, count(sums.dealt), s.part]);
  totals.push(
    ...shown.map(([name, amount]): [string, string, string] => [
      name,
      count(amount),
      missing ? s.deeper : s.part,
    ]),
  );
  if (missing) totals.push([msg.notInReplay, count(missing), s.part]);
  totals.push(
    [msg.taken, count(sums.taken)],
    [msg.blocked, blocked ? guess + count(blocked.amount) : msg.dash],
  );
  if (typeof assist === "number") totals.push([msg.assist, count(assist)]);
  return (
    <section className={s.summary} aria-label={msg.summary}>
      <div className={s.totals}>
        <ShellFigure m={m} id={id} lit={lit} />
        <dl>
          {totals.map(([label, value, part]) => (
            <div key={label} className={part}>
              <dt>
                {label}
                {label === msg.dealt && missing > 0 && (
                  <Info label={msg.explain(label)} beside>
                    {msg.aboutDealt + (shown.length ? msg.aboutParts : "")}
                  </Info>
                )}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {/* The player's own stand above the lists. */}
      {(id === m.squadSuggestion.host ? [] : tips).map((f) => (
        <Tip key={f.kind} finding={f} seek={seek} />
      ))}
    </section>
  );
}
