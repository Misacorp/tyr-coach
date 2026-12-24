import { ChevronRight, Play, ThumbsUp, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import type { Finding } from "./advice";
import { Button } from "./ui/Button";
import { clock, count, msg } from "./messages";
import s from "./board.module.css";
type Props = {
  finding: Finding;
  // Jump to the moment in the replay on screen.
  seek?: (t: number) => void;
  // Or let the whole tip choose what a preview shows.
  choose?: () => void;
  chosen?: boolean;
  children?: ReactNode;
};
/** Use when telling a player one thing to repeat or to try, with its moment. */
export function Tip({ finding: f, seek, choose, chosen, children }: Props) {
  const { title, detail } = msg.advice[f.kind](count(f.amount), count(f.of));
  const Icon = f.good ? ThumbsUp : TrendingUp;
  const t = f.t;
  return (
    <div
      className={[s.advice, f.good ? s.keep : s.change, chosen && s.chosenTip]
        .filter(Boolean)
        .join(" ")}
    >
      <h3>
        <Icon
          size={16}
          role="img"
          aria-label={f.good ? msg.keep : msg.change}
        />
        {choose ? (
          <Button variant="cover" pressed={chosen} action={choose}>
            {title}
          </Button>
        ) : (
          title
        )}
        {t !== null && seek && (
          <Button variant="small" tip={msg.watch} action={() => seek(t)}>
            <Play size={12} />
            {clock(t)}
          </Button>
        )}
      </h3>
      <p>{detail}</p>
      {children}
      {choose && <ChevronRight className={s.more} size={20} aria-hidden />}
    </div>
  );
}
