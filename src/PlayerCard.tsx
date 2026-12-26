import { Skull } from "lucide-react";
import { useMemo } from "react";
import { healthAt } from "./combat";
import { DamageParts } from "./DamageParts";
import { HealthBar } from "./HealthBar";
import { clock, count, msg } from "./messages";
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
  const sums = useMemo(() => shotSummary(m, id), [m, id]);
  const tank = model(m, id);
  const loss = m.deaths.find((d) => d.victim === id && d.t <= time);
  const health = healthAt(m, id, time);
  const dealt = scored(m, id, sums.dealt) ?? sums.dealt;
  // The bar cannot be thinner than its slanted edge.
  const all = dealt + sums.taken;
  const part = all ? (100 * dealt) / all : 50;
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
          <dt>{msg.dealt}</dt>
          <dd>{count(dealt)}</dd>
        </div>
        <div>
          <dt>{msg.taken}</dt>
          <dd>{count(sums.taken)}</dd>
        </div>
      </dl>
      <div className={s.scale}>
        <TradeBar dealt={dealt} taken={sums.taken} />
        <span style={{ width: part + "%" }}>
          <Info label={msg.explain(msg.dealt)} over>
            <DamageParts m={m} id={id} kind="dealt" />
          </Info>
        </span>
        <span>
          <Info label={msg.explain(msg.taken)} over>
            <DamageParts m={m} id={id} kind="taken" />
          </Info>
        </span>
      </div>
    </section>
  );
}
