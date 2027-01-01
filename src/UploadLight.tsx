import { msg, stamp } from "./messages";
import type { Light } from "./sending";
import s from "./settings.module.css";
type Props = { light: Light };
/** Use when a player wants to know whether their replays arrive. */
export function UploadLight({ light: { name, state, at } }: Props) {
  const tone = state === "waiting" || state === "works" ? state : "problem";
  return (
    <div role="status" className={s.light} data-tone={tone}>
      <b>{msg.light[tone]}</b>
      <span>
        {state === "name"
          ? msg.lightWhy.name(name)
          : state === "works" && at
            ? msg.lastReplay(stamp(new Date(at)))
            : msg.lightWhy[state]}
      </span>
    </div>
  );
}
