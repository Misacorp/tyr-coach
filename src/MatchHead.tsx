import type { ReactNode } from "react";
import type { Brief } from "./brief";
import { bannerOf } from "./banners";
import { endingOf } from "./ending";
import { mapName, msg, when } from "./messages";
import { TankIcon } from "./TankIcon";
import s from "./match.module.css";
type Props = { b: Brief; children?: ReactNode };
/** Use when one match needs to be recognised in a list or a popup. */
export function MatchHead({ b, children }: Props) {
  const banner = bannerOf(b.map);
  const { word, look, guess } = endingOf(b);
  return (
    <span className={s.head}>
      {banner && <img src={banner} alt="" className={s.banner} data-banner />}
      {look && (
        <svg
          viewBox="0 0 20 64"
          preserveAspectRatio="none"
          className={[s.band, s[look], guess && s.guessed]
            .filter(Boolean)
            .join(" ")}
          aria-hidden="true"
        >
          <path d="M16 0H20V64H0Z" />
        </svg>
      )}
      {b.tank && <TankIcon tank={b.tank} />}
      <span className={s.text}>
        <b>{b.tank ? msg.drove(b.tank, mapName(b.map)) : mapName(b.map)}</b>
        <small>
          {guess && word + msg.separator}
          <strong className={look && s[look]}>{guess ?? word}</strong>
          {msg.separator}
          {when(b) ?? "#" + b.number}
        </small>
        {children}
      </span>
    </span>
  );
}
