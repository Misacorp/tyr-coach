import { msg } from "./messages";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
import s from "./settings.module.css";
type Props = { name: string };
/** Use when the server has no match of this player. */
export function NoMatches({ name }: Props) {
  return (
    <section className={s.page} aria-label={msg.noMatches}>
      <div className={s.card}>
        <h2>{msg.noMatches}</h2>
        <p>{msg.whyNone(name)}</p>
        <Link variant="small" href={hrefOf({ page: "settings" })}>
          {msg.changePlayer}
        </Link>
      </div>
    </section>
  );
}
