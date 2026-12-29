import { Play, Star } from "lucide-react";
import { endingOf } from "./ending";
import { clock, dated, msg } from "./messages";
import { hrefOf } from "./routes";
import type { Run } from "./runs";
import { TankIcon } from "./TankIcon";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import s from "./openings.module.css";
type Props = {
  run: Run;
  time: number;
  // The end of the longest run.
  most: number;
  // How it ended, or nothing while the runs still play.
  look: string;
  told: boolean;
  best: boolean;
  // The match that led to this page.
  own: boolean;
  chosen: boolean;
  choose: () => void;
};
/** Use when one of many runs needs its name, how long it lasted and the way to its replay. */
export function RunRow(props: Props) {
  const { run, time, most, look, told, best, own, chosen, choose } = props;
  const { b, end, how } = run;
  const over = time >= end;
  const { look: side, guess, word } = endingOf(b);
  const tank = b.tank ?? msg.unknownTank;
  const known = b.outcome || guess;
  return (
    <>
      <Button variant="row" pressed={chosen} action={choose}>
        {b.tank && <TankIcon tank={b.tank} large />}
        <span className={s.words}>
          <b>{tank}</b>
          <small>
            {best && told ? (
              <span className={s.best}>
                <Star size={12} fill="currentColor" />
                {how === "survived" ? msg.bestRun : msg.longest}
              </span>
            ) : own ? (
              <span className={s.own}>{msg.thisMatch}</span>
            ) : (
              dated(b)
            )}
          </small>
          <span className={s.how}>
            {over ? msg.how[how](clock(end)) : clock(time)}
            {told && known && (
              <strong className={b.outcome && side ? s[side] : undefined}>
                {guess ?? word}
              </strong>
            )}
          </span>
          <svg
            viewBox="0 0 100 4"
            preserveAspectRatio="none"
            className={look}
            aria-hidden="true"
          >
            <rect className={s.rail} width="100" height="4" />
            <rect
              width={(100 * Math.min(time, end)) / most}
              height="4"
              fill="currentColor"
            />
          </svg>
        </span>
      </Button>
      <Link
        variant="badge"
        href={hrefOf({ page: "replay", match: b.number })}
        label={msg.replayOf + [tank, dated(b)].join(msg.separator)}
        tip={msg.viewReplay}
      >
        <Play size={14} />
      </Link>
    </>
  );
}
