import { bannerOf } from "./banners";
import { kindIcons, toldOf } from "./kinds";
import { Logo } from "./Logo";
import { msg } from "./messages";
import type { Highlight, Proof } from "./session";
import { TankIcon } from "./TankIcon";
import s from "./poster.module.css";
type Props = {
  highlight: Highlight;
  // The match where it showed the most.
  proof?: Proof;
};
/** Use when a friend gets a card for what they are known for. */
export function Poster({ highlight: h, proof }: Props) {
  const told = toldOf(h);
  const [figure, unit] = msg.posters[h.kind](told);
  const banner = proof && bannerOf(proof.map);
  const Icon = kindIcons[h.kind];
  return (
    <div className={s.card} data-card>
      <div className={s.front}>
        {banner && <img src={banner} alt="" className={s.map} />}
        <h3>
          <Icon size={16} aria-hidden="true" />
          <span>{msg.awards[h.kind]}</span>
        </h3>
        {proof?.tank && (
          <span className={s.tank}>
            <TankIcon tank={proof.tank} large />
          </span>
        )}
        <div className={s.words}>
          <b className={told.you ? s.you : undefined}>{told.who}</b>
          <strong className={figure.length > 5 ? s.long : undefined}>
            {figure}
          </strong>
          <p>{unit}</p>
        </div>
      </div>
      <div className={s.back} aria-hidden="true">
        <Logo size={40} />
      </div>
    </div>
  );
}
