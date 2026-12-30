import { type Bush, opening } from "./hides";
import { clock, msg, share } from "./messages";
import { TankIcon } from "./TankIcon";
import { Button } from "./ui/Button";
import s from "./openings.module.css";
type Props = {
  bush: Bush;
  time: number;
  chosen: boolean;
  choose: () => void;
};
// As many pictures as fit beside the words.
const most = 3;
/** Use when a list says how often, when and in which tanks a team uses a bush. */
export function BushRow({ bush, time, chosen, choose }: Props) {
  const { from, to, tanks, squad } = bush;
  // Some stay longer than the opening lasts.
  const part = (t: number) => (100 * Math.min(t, opening)) / opening;
  return (
    <Button variant="row" pressed={chosen} action={choose}>
      <span className={s.words}>
        <b>{msg.ofStarts(share(bush.share))}</b>
        <small>
          {msg.around(clock(from), clock(to))}
          {squad > 0 && msg.separator + msg.bySquad(squad)}
        </small>
        <span className={s.tanks}>
          {tanks.slice(0, most).map((tank) => (
            <TankIcon key={tank} tank={tank} large named />
          ))}
        </span>
        <svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
          <rect className={s.rail} width="100" height="4" />
          <rect
            className={s.when}
            x={part(from)}
            width={Math.max(2, part(to) - part(from))}
            height="4"
          />
          {time <= opening && (
            <rect className={s.hand} x={part(time)} width="0.6" height="4" />
          )}
        </svg>
      </span>
    </Button>
  );
}
