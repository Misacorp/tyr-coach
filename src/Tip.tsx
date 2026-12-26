import {
  ChevronRight,
  MessageSquareText,
  ThumbsUp,
  TrendingUp,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Finding } from "./advice";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import { count, msg } from "./messages";
import s from "./board.module.css";
type Props = {
  finding: Omit<Finding, "weight">;
  // Let the whole tip choose what a preview shows.
  choose?: () => void;
  chosen?: boolean;
  // Or lead to the report, where it plays.
  href?: string;
  // Asks whether the tip fits.
  tell?: () => void;
  children?: ReactNode;
};
/** Use when telling a player one thing to repeat or to try, with its moment. */
export function Tip(props: Props) {
  const { finding: f, choose, chosen, href, tell, children } = props;
  const { title, detail } = msg.advice[f.kind](count(f.amount), count(f.of));
  const Icon = f.good ? ThumbsUp : TrendingUp;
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
        ) : href ? (
          <Link variant="cover" href={href}>
            {title}
          </Link>
        ) : (
          title
        )}
        {tell && (
          <span className={s.over}>
            <Button variant="small" label={msg.ask.tip} action={tell}>
              <MessageSquareText size={16} />
            </Button>
          </span>
        )}
      </h3>
      <p>{detail}</p>
      {children}
      {(choose || href) && (
        <ChevronRight className={s.more} size={20} aria-hidden />
      )}
    </div>
  );
}
