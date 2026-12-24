import { picture } from "./art";
import type { Tank } from "./tanks";
import s from "./board.module.css";
type Props = { tank: Tank; large?: boolean };
/** Use when a tank picture sits beside its name in text. */
export function TankIcon({ tank, large }: Props) {
  return (
    <img
      src={picture("tanks", tank)}
      alt=""
      className={large ? s.large : s.icon}
    />
  );
}
