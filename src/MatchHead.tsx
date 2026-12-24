import type { ReactNode } from "react";
import { bannerOf } from "./banners";
import { driven } from "./history";
import { mapName, msg, when } from "./messages";
import type { Report } from "./report";
import { TankIcon } from "./TankIcon";
import s from "./match.module.css";
type Props = {
  m: Report;
  // A popup has room for the tank's name, a list shows its picture.
  named?: boolean;
  children?: ReactNode;
};
/** Use when one match needs to be recognised in a list or a popup. */
export function MatchHead({ m, named, children }: Props) {
  const tank = driven(m);
  const banner = bannerOf(m.map);
  const look = m.outcome && (m.outcome === "win" ? s.won : s.lost);
  return (
    <span className={s.head}>
      {banner && <img src={banner} alt="" className={s.banner} />}
      {look && (
        <svg
          viewBox="0 0 20 64"
          preserveAspectRatio="none"
          className={[s.band, look].join(" ")}
          aria-hidden="true"
        >
          <path d="M16 0H20V64H0Z" />
        </svg>
      )}
      {tank && <TankIcon tank={tank} />}
      <span className={s.text}>
        <b>
          {named && tank ? msg.drove(tank, mapName(m.map)) : mapName(m.map)}
        </b>
        <small>
          {m.outcome && (
            <>
              <strong className={look ?? undefined}>{msg[m.outcome]}</strong>
              {msg.separator}
            </>
          )}
          {when(m) ?? "#" + m.number}
        </small>
        {children}
      </span>
    </span>
  );
}
