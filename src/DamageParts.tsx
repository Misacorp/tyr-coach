import { causes } from "./causes";
import { count, msg } from "./messages";
import { blockedDamage } from "./received";
import type { Report } from "./report";
import { sharesOf } from "./shares";
import { scored, shotSummary } from "./shots";
import { model } from "./tanks";
import s from "./replay.module.css";
type Props = { m: Report; id: string; kind: "dealt" | "taken" };
/** Use when someone points at an amount of damage and wants to know what is in it. */
export function DamageParts({ m, id, kind }: Props) {
  const sums = shotSummary(m, id);
  const shares = sharesOf(m, id, kind);
  const most = shares[0]?.amount;
  const blocked = blockedDamage(m, id);
  // Only what there is any of.
  const facts = (
    kind === "dealt"
      ? [
          [
            msg.notInReplay,
            (scored(m, id, sums.dealt) ?? sums.dealt) - sums.dealt,
          ],
          [msg.hiddenDealt, sums.hidden],
          [msg.rammed, sums.ram],
          [msg.glom, sums.glom],
          [msg.assist, m.players.find((p) => p.id === id)?.assist],
        ]
      : [[msg.blocked, blocked?.amount, !blocked?.exact]]
  ) as [string, number | null | undefined, boolean?][];
  const shown = facts.filter(([, amount]) => amount);
  if (!shares.length && !shown.length) return msg.noHits;
  return (
    <div className={s.parts}>
      {shares.length > 0 && (
        <dl className={s[kind]}>
          {shares.map(({ other, cause, amount }) => (
            <div key={other ?? cause}>
              <dt>
                {other
                  ? (model(m, other) ?? msg.unknownTank)
                  : causes[cause][1]}
                {other && <small>{m.roster?.[other].name}</small>}
              </dt>
              <dd>
                {count(amount)}
                <span style={{ width: (100 * amount) / most + "%" }} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {shown.length > 0 && (
        <dl>
          {shown.map(([name, amount, guess]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{(guess ? msg.about : "") + count(amount!)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
