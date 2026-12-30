import { picture } from "./art";
import type { Tank } from "./tanks";
import s from "./board.module.css";
type Props = {
  tank: Tank;
  large?: boolean;
  // Where no text beside it says which tank it is.
  named?: boolean;
};
/** Use when a tank picture sits beside its name in text. */
export function TankIcon({ tank, large, named }: Props) {
  return (
    <img
      src={picture("tanks", tank)}
      alt={named ? tank : ""}
      className={large ? s.large : s.icon}
    />
  );
}
