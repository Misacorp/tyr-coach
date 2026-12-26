import { Users } from "lucide-react";
import s from "./squad.module.css";
/** Use when something is about the friends who play together. */
export function SquadMark() {
  return (
    <span className={s.mark} aria-hidden="true">
      <Users size={16} />
    </span>
  );
}
