import { Bomb, Eye, EyeOff, Hammer, Shield, Skull } from "lucide-react";
import { useMemo } from "react";
import { healthAt } from "./combat";
import { HealthBar } from "./HealthBar";
import { clock, count, msg } from "./messages";
import { blockedDamage } from "./received";
import type { Report } from "./report";
import { roleOf } from "./role";
import { scored, shotSummary } from "./shots";
import { TankIcon } from "./TankIcon";
import { model } from "./tanks";
import { TradeBar } from "./TradeBar";
import { Info } from "./ui/Info";
import s from "./replay.module.css";
type Props = { m: Report; id: string; time: number };
/** Use when one tank needs its health now and its damage in the whole match. */
export function PlayerCard({ m, id, time }: Props) {
  // The summary of a finished match does not change during playback.
  const { sums, blocked } = useMemo(
    () => ({ sums: shotSummary(m, id), blocked: blockedDamage(m, id) }),
    [m, id],
  );
  const tank = model(m, id);
  const loss = m.deaths.find((d) => d.victim === id && d.t <= time);
  const health = healthAt(m, id, time);
  const dealt = scored(m, id, sums.dealt) ?? sums.dealt;
  const missing = dealt - sums.dealt;
  const assist = m.players.find((p) => p.id === id)?.assist;
  // Only what there is any of.
  const facts = (
    [
      [EyeOff, msg.hiddenDealt, sums.hidden],
      [Hammer, msg.rammed, sums.ram],
      [Bomb, msg.glom, sums.glom],
      [Shield, msg.blocked, blocked?.amount, !blocked?.exact],
      [Eye, msg.assist, assist],
    ] as const
  ).filter(([, , amount]) => amount);
  return (
    <section
      className={[s.card, roleOf(m, id)].join(" ")}
      aria-label={msg.summary}
    >
      <div className={s.who}>
        {tank && <TankIcon tank={tank} large />}
        <div>
          <h2>{tank ?? msg.unknownTank}</h2>
          <p>
            {id === m.squadSuggestion.host
              ? msg.you
              : (m.roster?.[id].name ?? id)}
          </p>
          <div className={s.health}>
            <HealthBar share={loss || !health ? 0 : health.hp / health.max} />
            {loss ? (
              <span>
                <Skull size={14} role="img" aria-label={msg.destroyed} />
                {clock(loss.t)}
              </span>
            ) : (
              <span>{health ? count(health.hp) : msg.dash}</span>
            )}
          </div>
        </div>
      </div>
      <dl className={s.trade}>
        <div>
          <dt>
            {msg.dealt}
            {missing > 0 && (
              <Info label={msg.explain(msg.dealt)}>
                {msg.aboutDealt +
                  msg.dealtParts(count(sums.dealt), count(missing))}
              </Info>
            )}
          </dt>
          <dd>{count(dealt)}</dd>
        </div>
        <div>
          <dt>{msg.taken}</dt>
          <dd>{count(sums.taken)}</dd>
        </div>
      </dl>
      <TradeBar dealt={dealt} taken={sums.taken} />
      {facts.length > 0 && (
        <ul className={s.facts}>
          {facts.map(([Icon, name, amount, guess]) => (
            <li key={name}>
              <Icon size={14} aria-hidden="true" />
              <b>{(guess ? msg.about : "") + count(amount!)}</b>
              {name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
