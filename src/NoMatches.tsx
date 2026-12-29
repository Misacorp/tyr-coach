import { Heading } from "./Heading";
import { msg } from "./messages";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
import b from "./board.module.css";
import s from "./settings.module.css";
type Props = { name: string };
/** Use when the server has no match of this player. */
export function NoMatches({ name }: Props) {
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.noMatches}>
      <Heading title={msg.noMatches} />
      <div className={s.card}>
        <p>{msg.whyNone(name)}</p>
        <Link variant="small" href={hrefOf({ page: "settings" })}>
          {msg.changePlayer}
        </Link>
      </div>
    </section>
  );
}
