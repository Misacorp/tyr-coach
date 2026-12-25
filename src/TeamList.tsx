import { Skull } from "lucide-react";
import { healthAt } from "./combat";
import { model } from "./tanks";
import { roleOf } from "./role";
import { spottedAt } from "./exposure";
import { HitLog } from "./HitLog";
import { PlayerSummary } from "./PlayerSummary";
import { TankIcon } from "./TankIcon";
import { Button } from "./ui/Button";
import type { Light } from "./Board";
import type { Report } from "./report";
import { clock, count, msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  team: number;
  title: string;
  time: number;
  focus: string;
  select: (id: string) => void;
  seek: (t: number) => void;
  light: Light;
};
/** Use when listing one team with health, losses and the hits a tank took. */
export function TeamList({
  m,
  team,
  title,
  time,
  focus,
  select,
  seek,
  light,
}: Props) {
  const host = m.squadSuggestion.host;
  const pool = m.teamHealth.findLast((h) => h.team === team && h.t <= time);
  const players = m.players
    .filter((p) => p.team === team)
    .sort((a, b) => Number(b.id === host) - Number(a.id === host));
  return (
    <section className={s.team} aria-label={title}>
      {/* Names the column once. A lost tank swaps its health for a skull. */}
      <header className={s.head}>
        <h2>{title}</h2>
        <p className={s.stack}>
          <small>{msg.health}</small>
          <b className={s.hp}>{pool ? count(pool.hp) : msg.dash}</b>
        </p>
      </header>
      {players.map((p) => {
        const tank = model(m, p.id);
        const loss = m.deaths.find((d) => d.victim === p.id);
        const lost = loss && loss.t <= time;
        const health = healthAt(m, p.id, time);
        const active = focus === p.id;
        return (
          <div
            key={p.id}
            className={[roleOf(m, p.id), active && s.open]
              .filter(Boolean)
              .join(" ")}
          >
            <Button
              variant="row"
              pressed={active}
              action={() => select(active ? "" : p.id)}
            >
              <span
                className={
                  lost
                    ? s.lost
                    : spottedAt(m, p.id, time) === false
                      ? s.unseen
                      : s.portrait
                }
              >
                {tank && <TankIcon tank={tank} />}
              </span>
              <span className={s.who}>
                <b>{tank ?? msg.unknownTank}</b>
                <small>
                  {p.id === host ? msg.you : (m.roster?.[p.id].name ?? p.id)}
                </small>
              </span>
              <span className={lost ? s.stack : s.hp}>
                {lost && <Skull size={14} aria-label={msg.destroyed} />}
                {lost ? clock(loss.t) : health ? count(health.hp) : msg.dash}
              </span>
            </Button>
            <svg
              viewBox="0 0 100 3"
              preserveAspectRatio="none"
              className={s.life}
              aria-hidden="true"
            >
              <rect width="100" height="3" fill="currentColor" opacity=".2" />
              {health && !lost && (
                <rect
                  width={(100 * health.hp) / health.max}
                  height="3"
                  fill="currentColor"
                />
              )}
            </svg>
            {active && (
              <div className={s.hits}>
                <PlayerSummary
                  m={m}
                  id={p.id}
                  seek={seek}
                  lit={
                    light.spot?.row.kind === "taken"
                      ? light.spot.row.t
                      : undefined
                  }
                />
                <HitLog m={m} id={p.id} time={time} light={light} />
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
