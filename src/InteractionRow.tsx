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
import { isAhead, isNow, type Interaction } from "./interactions";
import type { Light } from "./Board";
import type { Report } from "./report";
import { model } from "./tanks";
import { roleOf } from "./role";
import { TankIcon } from "./TankIcon";
import { ModuleIcon } from "./ModuleIcon";
import { Button } from "./ui/Button";
import { clock, count, msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  row: Interaction;
  next: boolean;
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
/** Use when showing one exchange. This tank is on the left, the other on the right. */
export function InteractionRow({ m, id, row, next, time, light }: Props) {
  const taken = row.kind === "taken";
  const [Cause, cause, note] = causes[row.source ?? "unknown"];
  const tank = row.other && model(m, row.other);
  const name = row.other
    ? [tank ?? msg.unknownTank, m.roster?.[row.other].name]
        .filter(Boolean)
        .join(msg.separator)
    : cause;
  const dealer = taken ? row.other : id;
  const Arrow = taken ? MoveLeft : MoveRight;
  const facts = [
    row.range !== undefined && msg.distance(count(row.range)),
    ...row.modules.map((x) => msg.broke(msg.modules[x])),
    (row.source === "ram" || row.source === "glom") && cause,
    row.blocked ? msg.blocked : !row.amount && msg.noLoss,
    row.view && msg.views[row.view],
    row.side && msg.hitSide(msg.sides[row.side]),
    row.lethal && msg.destroyed,
    clock(row.t),
  ].filter(Boolean);
  return (
    <div
      data-row=""
      onPointerEnter={() => light.peek(id, row)}
      onPointerLeave={() => light.peek(id, null)}
      className={[
        isNow(row, time) && s.now,
        isAhead(row, time) && s.ahead,
        next && s.next,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Button
        variant="dense"
        tip={(row.other ? name : note) + "\n" + facts.join(msg.separator)}
        pressed={light.holds(id, row)}
        action={() => light.choose(id, row)}
      >
        <span className={s.flow + " " + (dealer ? roleOf(m, dealer) : "")}>
          <span className={s.payload}>
            {row.view === "hidden" && (
              <EyeOff size={15} aria-label={msg.views.hidden} />
            )}
            {row.view === "revealed" && (
              <span className={s.broken}>
                <Eye size={15} aria-label={msg.views.revealed} />
              </span>
            )}
            {row.source === "ram" && (
              <Hammer size={15} role="img" aria-label={msg.rammed} />
            )}
            {row.source === "glom" && (
              <Bomb size={15} role="img" aria-label={msg.glom} />
            )}
            {row.lethal && <Skull size={15} aria-label={msg.destroyed} />}
            {row.modules.map((x) => (
              <span
                key={x}
                className={s.broken}
                role="img"
                aria-label={msg.broke(msg.modules[x])}
              >
                <ModuleIcon name={x} size={20} />
              </span>
            ))}
            {row.blocked && <Shield size={16} aria-label={msg.blocked} />}
            {row.amount > 0 && <b>{count(row.amount)}</b>}
          </span>
          <Arrow size={18} aria-label={taken ? msg.damagedBy : msg.damaged} />
          {tank ? (
            <span role="img" aria-label={name} className={s.portrait}>
              <TankIcon tank={tank} />
            </span>
          ) : (
            <span className={s.cause}>
              {!row.other && <Cause size={18} />}
              {name}
            </span>
          )}
        </span>
      </Button>
    </div>
  );
}
