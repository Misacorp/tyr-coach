import { CircleHelp, LogOut, ShieldX, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import type { Brief } from "./brief";
import { bannerOf } from "./banners";
import { endingOf } from "./ending";
import { dated, mapName, msg, when } from "./messages";
import { TankIcon } from "./TankIcon";
import s from "./home.module.css";
type Props = {
  b: Brief;
  note?: string;
  // Next to a list that has the date already.
  undated?: boolean;
  // Above something more important, with what leads elsewhere beside it.
  slim?: boolean;
  children?: ReactNode;
};
/** Use when a match should show at a glance how it ended. */
export function Result({ b, note, undated, slim, children }: Props) {
  const banner = bannerOf(b.map);
  const { title, look, guess, left } = endingOf(b);
  const Icon = left
    ? LogOut
    : look === "won"
      ? Trophy
      : look
        ? ShieldX
        : CircleHelp;
  return (
    <header
      className={[s.result, slim && s.slim, look && s[look], guess && s.guessed]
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
      {b.tank && !slim && <TankIcon tank={b.tank} large />}
      <div>
        <p className={s.verdict}>
          <Icon size={slim ? 16 : 24} />
          {slim ? (guess ?? title) : title}
        </p>
        {!slim && (
          <h2>{msg.drove(b.tank ?? msg.unknownTank, mapName(b.map))}</h2>
        )}
        <small>
          {[
            slim ? mapName(b.map) : note,
            !undated && (slim ? dated(b) : when(b)),
            !look && !left && msg.noWinner,
          ]
            .filter(Boolean)
            .join(msg.separator)}
          {guess && !slim && (
            <>
              {msg.separator}
              <strong className={look && s[look]}>{guess}</strong>
            </>
          )}
        </small>
      </div>
      {children}
    </header>
  );
}
