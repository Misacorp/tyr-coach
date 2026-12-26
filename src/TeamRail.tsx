import { Skull } from "lucide-react";
import { healthAt } from "./combat";
import { ourSide } from "./data";
import { spottedAt } from "./exposure";
import { HealthBar } from "./HealthBar";
import { clock, count, msg } from "./messages";
import type { Report } from "./report";
import { roleOf } from "./role";
import { TankIcon } from "./TankIcon";
import { model } from "./tanks";
import { Button } from "./ui/Button";
import b from "./board.module.css";
import s from "./replay.module.css";
type Props = {
  m: Report;
  team: number;
  time: number;
  // The tank that the rest of the page is about.
  chosen: string;
  select: (id: string) => void;
};
/** Use when one team should show at a glance who is left and how well. */
export function TeamRail({ m, team, time, chosen, select }: Props) {
  const host = m.squadSuggestion.host;
  const ours = team === ourSide(m);
  const players = m.players
    .filter((p) => p.team === team)
    .sort((a, b) => Number(b.id === host) - Number(a.id === host))
    .map(({ id }) => ({
      id,
      tank: model(m, id),
      name: id === host ? msg.you : (m.roster?.[id].name ?? id),
      loss: m.deaths.find((d) => d.victim === id && d.t <= time),
      health: healthAt(m, id, time),
    }));
  const title = ours ? msg.yourTeam : msg.rivals;
  return (
    <section
      className={[s.rail, ours ? s.us : s.them].join(" ")}
      aria-label={title}
    >
      <header className={ours ? b.friendly : b.opponent}>
        <b>{players.filter((p) => !p.loss).length}</b>
        <span className={b.name}>{msg.tanksLeft}</span>
        <h2>{title}</h2>
      </header>
      <div>
        {players.map(({ id, tank, name, loss, health }) => (
          <div
            key={id}
            className={[
              roleOf(m, id),
              loss && s.gone,
              !loss && spottedAt(m, id, time) === false && s.unseen,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <Button
              variant="unit"
              label={[
                tank ?? msg.unknownTank,
                name,
                loss
                  ? msg.lostAt(clock(loss.t))
                  : health && msg.healthLeft(count(health.hp)),
              ]
                .filter(Boolean)
                .join(msg.separator)}
              pressed={chosen === id}
              action={() => select(chosen === id ? "" : id)}
            >
              {tank && <TankIcon tank={tank} />}
              {loss && <Skull size={16} />}
              <span>{id === host ? msg.you : (tank ?? name)}</span>
              <HealthBar share={loss || !health ? 0 : health.hp / health.max} />
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
