import { ChevronRight, Play } from "lucide-react";
import { bannerOf } from "./banners";
import { kindIcons, toldOf } from "./kinds";
import { Logo } from "./Logo";
import { msg } from "./messages";
import { hrefOf } from "./routes";
import type { Award, Proof } from "./session";
import { TankIcon } from "./TankIcon";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import s from "./poster.module.css";
type Props = {
  award: Award;
  // The match that shows it best.
  proof: Proof;
  // What a press does instead of opening that match.
  open?: () => void;
};
/** Use when a friend gets a card for what they are known for. */
export function Poster({ award, proof, open }: Props) {
  const { kind } = award;
  const told = toldOf(award);
  const [figure, unit] = msg.posters[kind](told, proof, !!open);
  const banner = bannerOf(proof.map);
  const Icon = kindIcons[kind];
  const { number: match, at } = proof;
  return (
    <div
      className={[s.card, open && s.low].filter(Boolean).join(" ")}
      data-card
    >
      <div className={s.front}>
        {banner && <img src={banner} alt="" className={s.map} />}
        <h3>
          <Icon size={16} aria-hidden="true" />
          <span>{msg.awards[kind]}</span>
        </h3>
        {proof.tank && (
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
        {open ? (
          <Button
            variant="cover"
            action={open}
            label={msg.openSession(msg.awards[kind], told.who)}
            tip=""
          >
            <ChevronRight size={16} className={s.watch} />
          </Button>
        ) : (
          <Link
            variant="cover"
            href={hrefOf({ page: "replay", match, at })}
            label={msg.watchBest(msg.awards[kind])}
          >
            <Play size={16} className={s.watch} />
          </Link>
        )}
      </div>
      <div className={s.back} aria-hidden="true">
        <Logo size={40} />
      </div>
    </div>
  );
}
