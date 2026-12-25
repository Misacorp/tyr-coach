import { useMemo } from "react";
import { advice } from "./advice";
import { blockedDamage } from "./received";
import { scored, shotSummary } from "./shots";
import { ShellFigure } from "./ShellFigure";
import type { Report } from "./report";
import { Tip } from "./Tip";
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
  const totals: [string, string, boolean?][] = [[msg.dealt, count(dealt)]];
  // Also when nothing was recorded, or the empty hit list looks wrong.
  if (dealt !== sums.dealt)
    totals.push([msg.recorded, count(sums.dealt), true]);
  totals.push(
    ...parts
      .filter(([, amount]) => amount)
      .map(([name, amount]): [string, string, boolean] => [
        name,
        count(amount),
        true,
      ]),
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
            <div key={label} className={part ? s.part : undefined}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {tips.map((f) => (
        <Tip key={f.kind} finding={f} seek={seek} />
      ))}
    </section>
  );
}
