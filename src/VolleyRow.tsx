import {
  Bomb,
  CircleHelp,
  Eye,
  EyeOff,
  Flame,
  Hammer,
  MoveLeft,
  MoveRight,
  Shield,
  Skull,
  TriangleAlert,
} from "lucide-react";
import type { Light } from "./Board";
import { landed, sum, type Volley } from "./fights";
import { isAhead, isNow, type Interaction } from "./interactions";
import { clock, count, msg } from "./messages";
import { ModuleIcon } from "./ModuleIcon";
import type { Report } from "./report";
import { model } from "./tanks";
import { Button } from "./ui/Button";
import s from "./replay.module.css";
type Props = {
  m: Report;
  id: string;
  volley: Volley;
  time: number;
  light: Light;
};
const causes = {
  shell: [EyeOff, msg.unseen, msg.unseenNote],
  ram: [Hammer, msg.rammed, msg.rammed],
  glom: [Bomb, msg.glom, msg.glom],
  fire: [Flame, msg.fire, msg.fireNote],
  crash: [TriangleAlert, msg.crash, msg.crashNote],
  unknown: [CircleHelp, msg.unknownSource, msg.unknownNote],
} as const;
/** Everything that is known about one hit, for whoever points at it. */
const factsOf = (row: Interaction) =>
  [
    clock(row.t),
    row.amount ? count(row.amount) : row.blocked ? msg.blocked : msg.noLoss,
    row.range !== undefined && msg.distance(count(row.range)),
    row.side && msg.hitSide(msg.sides[row.side]),
    ...row.modules.map((x) => msg.broke(msg.modules[x])),
    row.view && msg.views[row.view],
    row.lethal && msg.destroyed,
  ]
    .filter(Boolean)
    .join(msg.separator);
/** Use when showing what one tank did to another, or the other to it. */
export function VolleyRow({ m, id, volley, time, light }: Props) {
  const rows = landed(volley, time);
  const [first] = volley;
  const taken = first.kind === "taken";
  const [Cause, cause, note] = causes[first.source ?? "unknown"];
  const Arrow = taken ? MoveLeft : MoveRight;
  const amount = sum(rows);
  const name = first.other ? (model(m, first.other) ?? msg.unknownTank) : cause;
  const who = first.other
    ? [name, m.roster?.[first.other].name].filter(Boolean).join(msg.separator)
    : note;
  const hits = rows.filter((r) => !r.blocked).length;
  const modules = [...new Set(rows.flatMap((r) => r.modules))];
  // Pointing at the row shows the hit at the playhead, if there is one.
  const near = volley.findLast((r) => isNow(r, time)) ?? first;
  const held = volley.find((r) => light.holds(id, r));
  return (
    <div
      data-row=""
      className={[
        taken ? s.taken : s.dealt,
        isAhead(first, time) && s.ahead,
        volley.some((r) => isNow(r, time)) && s.now,
      ]
        .filter(Boolean)
        .join(" ")}
      onPointerEnter={() => light.peek(id, near)}
      onPointerLeave={() => light.peek(id, null)}
    >
      <Button
        variant="dense"
        tip={[who, ...volley.map(factsOf)].join("\n")}
        pressed={!!held}
        action={() => light.choose(id, held ?? first)}
      >
        <span className={s.volley}>
          <b>
            {rows.every((r) => r.blocked) ? (
              <Shield size={16} aria-label={msg.blocked} />
            ) : (
              count(amount)
            )}
          </b>
          <Arrow size={16} aria-label={taken ? msg.damagedBy : msg.damaged} />
          <span>
            {!first.other && <Cause size={14} aria-hidden="true" />}
            {name}
            {hits > 1 && <small>{msg.hits(hits)}</small>}
          </span>
          <span className={s.marks}>
            {first.view === "hidden" && (
              <EyeOff size={15} aria-label={msg.views.hidden} />
            )}
            {first.view === "revealed" && (
              <span className={s.warn}>
                <Eye size={15} aria-label={msg.views.revealed} />
              </span>
            )}
            {first.other && first.source === "ram" && (
              <Hammer size={15} role="img" aria-label={msg.rammed} />
            )}
            {first.other && first.source === "glom" && (
              <Bomb size={15} role="img" aria-label={msg.glom} />
            )}
            {hits > 0 && hits < rows.length && (
              <Shield size={15} aria-label={msg.blocked} />
            )}
            {modules.map((x) => (
              <span
                key={x}
                className={s.warn}
                role="img"
                aria-label={msg.broke(msg.modules[x])}
              >
                <ModuleIcon name={x} size={18} />
              </span>
            ))}
            {rows.some((r) => r.lethal) && (
              <Skull size={15} aria-label={msg.destroyed} />
            )}
          </span>
        </span>
      </Button>
    </div>
  );
}
