import { Heading } from "./Heading";
import { useSending } from "./hooks/useSending";
import { msg } from "./messages";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
import { UploadLight } from "./UploadLight";
import b from "./board.module.css";
import s from "./settings.module.css";
type Props = {
  // Nobody yet, for somebody whom no recording knows.
  name?: string;
};
/** Use when the server has no match of this player. */
export function NoMatches({ name }: Props) {
  const { link } = useSending(!name);
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.noMatches}>
      <Heading title={msg.noMatches} />
      <div className={[s.card, s.roomy].join(" ")}>
        <p>{name ? msg.whyNone(name) : link ? msg.firstSoon : msg.whyNobody}</p>
        {link && <UploadLight light={link} />}
        {/* The first replay of a sender says who they are. */}
        {!link && (
          <Link variant="small" href={hrefOf({ page: "settings" })}>
            {name ? msg.changePlayer : msg.choosePlayer}
          </Link>
        )}
      </div>
    </section>
  );
}
