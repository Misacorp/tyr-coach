import { CircleHelp, LogOut, ShieldX, Trophy } from "lucide-react";
import type { Brief } from "./brief";
import { bannerOf } from "./banners";
import { endingOf } from "./ending";
import { mapName, msg, when } from "./messages";
import { TankIcon } from "./TankIcon";
import s from "./home.module.css";
type Props = {
  b: Brief;
  note?: string;
  // Next to a list that has the date already.
  undated?: boolean;
};
/** Use when a match should show at a glance how it ended. */
export function Result({ b, note, undated }: Props) {
  const banner = bannerOf(b.map);
  const { title, look, guess } = endingOf(b);
  const Icon = guess
    ? LogOut
    : look === "won"
      ? Trophy
      : look
        ? ShieldX
        : CircleHelp;
  return (
    <header
      className={[s.result, look && s[look], guess && s.guessed]
        .filter(Boolean)
        .join(" ")}
    >
      {banner && <img src={banner} alt="" className={s.banner} />}
      {look && (
        <svg
          className={s.bands}
          viewBox="0 0 400 100"
          preserveAspectRatio="xMaxYMid slice"
          aria-hidden="true"
        >
          <path d="M250 0H400V100H200Z" opacity=".12" />
          <path d="M310 0H400V100H260Z" opacity=".16" />
          <path d="M370 0H400V100H320Z" opacity=".3" />
        </svg>
      )}
      {b.tank && <TankIcon tank={b.tank} large />}
      <div>
        <p className={s.verdict}>
          <Icon size={24} />
          {title}
        </p>
        <h2>{msg.drove(b.tank ?? msg.unknownTank, mapName(b.map))}</h2>
        <small>
          {[note, !undated && when(b), !look && !guess && msg.noWinner]
            .filter(Boolean)
            .join(msg.separator)}
          {guess && (
            <>
              {msg.separator}
              <strong className={look && s[look]}>{guess}</strong>
            </>
          )}
        </small>
      </div>
    </header>
  );
}
