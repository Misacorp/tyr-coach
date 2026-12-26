import { recentHits } from "./combat";
import type { projection } from "./data";
import type { Report } from "./report";
import { damageOf, dealerOf } from "./role";
import { ModuleIcon } from "./ModuleIcon";
import { count, msg } from "./messages";
import type { Interaction } from "./interactions";
import s from "./board.module.css";
type Props = {
  m: Report;
  time: number;
  speed: number;
  view: ReturnType<typeof projection>;
  // Numbers only for what this tank dealt or took.
  about?: string;
  // Or only for the damage that these dealt.
  by?: string[];
  // Only this exchange, complete and without fading.
  only?: { victim: string | null; row: Interaction };
};
/** Use when showing shells and damage numbers over the map. */
export function Shells({ m, time, speed, view, about, by, only }: Props) {
  const lead = 0.25 * speed,
    linger = 1.6 * speed;
  const hits = recentHits(m, only?.row.t ?? time, lead, linger).filter(
    (h) =>
      !only || (h.victim && h.t === only.row.t && h.victim === only.victim),
  );
  const told = (h: (typeof hits)[number]) =>
    h.age >= 0 &&
    (by
      ? h.amount > 0 && by.includes(h.shooter ?? "")
      : !about || h.victim === about || h.shooter === about);
  return (
    <g className={s.combat}>
      {hits.map((h) => {
        const x = view.x(h.at.x),
          y = view.y(h.at.y);
        const flight = Math.min(1, (h.age + lead) / lead);
        const fade = Math.max(0, h.age) / linger;
        const from = h.from && { x: view.x(h.from.x), y: view.y(h.from.y) };
        // Stack numbers of one tank, and of tanks side by side.
        const row = hits.filter(
          (o) =>
            o.index < h.index &&
            told(o) &&
            ((h.victim && o.victim === h.victim) ||
              (Math.abs(view.x(o.at.x) - x) < 70 &&
                Math.abs(view.y(o.at.y) - y) < 40)),
        ).length;
        // Numbers pile up, or down where the upper border is near.
        const top =
          y < 130 ? Math.max(y - 34, 46) + 26 * row : y - 34 - 26 * row;
        return (
          <g key={h.index}>
            {from && (
              <g className={dealerOf(m, h)} opacity={1 - fade}>
                <path
                  d={
                    "M" +
                    [from.x, from.y] +
                    "L" +
                    [
                      from.x + (x - from.x) * flight,
                      from.y + (y - from.y) * flight,
                    ]
                  }
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeDasharray={h.unseen ? "2 8" : undefined}
                  strokeLinecap="round"
                />
                <circle
                  cx={from.x + (x - from.x) * flight}
                  cy={from.y + (y - from.y) * flight}
                  r="5"
                  fill="currentColor"
                />
              </g>
            )}
            {told(h) && (
              <g
                transform={"translate(" + [x, top - 22 * fade] + ")"}
                opacity={1 - fade * fade}
                className={h.amount ? damageOf(m, h) : undefined}
              >
                {h.crit && (
                  <g className={s.crit}>
                    <ModuleIcon name="bonus" size={26} x={-58} y={-20} />
                  </g>
                )}
                <text textAnchor="middle" className={s.popup}>
                  {h.amount
                    ? msg.minus + count(h.amount)
                    : h.broke
                      ? msg.outOfOrder[h.broke]
                      : h.victim
                        ? msg.blocked
                        : msg.miss}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
