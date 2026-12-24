import { ShieldX, Trophy } from "lucide-react";
import type { Report } from "./report";
import { bannerOf } from "./banners";
import { driven } from "./history";
import { mapName, msg, when } from "./messages";
import { TankIcon } from "./TankIcon";
import s from "./home.module.css";
type Props = { m: Report; note?: string };
/** Use when a match should show at a glance how it ended. */
export function Result({ m, note }: Props) {
  const tank = driven(m);
  const banner = bannerOf(m.map);
  const won = m.outcome === "win";
  return (
    <header
      className={[s.result, m.outcome && (won ? s.won : s.lost)]
        .filter(Boolean)
        .join(" ")}
    >
      {banner && <img src={banner} alt="" className={s.banner} />}
      {m.outcome && (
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
      {tank && <TankIcon tank={tank} large />}
      <div>
        {m.outcome && (
          <p className={s.verdict}>
            {won ? <Trophy size={24} /> : <ShieldX size={24} />}
            {won ? msg.victory : msg.defeat}
          </p>
        )}
        <h2>{msg.drove(tank ?? msg.unknownTank, mapName(m.map))}</h2>
        <small>
          {[note, when(m), !m.outcome && !note && msg.noResult]
            .filter(Boolean)
            .join(msg.separator)}
        </small>
      </div>
    </header>
  );
}
