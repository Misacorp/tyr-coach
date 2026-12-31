import { inDiscord } from "./activity";
import { useState } from "react";
import { msg } from "./messages";
import type { Insights } from "./hooks/useInsights";
import type { Hosted } from "./hooks/useOnline";
import { Heading } from "./Heading";
import { InsightList } from "./InsightList";
import { PlayerChoice } from "./PlayerChoice";
import { SignOut } from "./SignOut";
import { Uploads } from "./Uploads";
import { Button } from "./ui/Button";
import b from "./board.module.css";
import s from "./settings.module.css";
type Props = {
  // The player whose matches are on screen. Unknown while the server is away.
  who: Pick<Hosted, "name" | "nobody">;
  insights: Insights;
};
/** Use when a player changes who they are here, or leaves. */
export function Settings({ who: { name, nobody }, insights }: Props) {
  const [changing, change] = useState(false);
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.settings}>
      <Heading title={msg.settings} />
      <section className={s.card}>
        <h3>{msg.player}</h3>
        <p className={s.name}>{name ?? (nobody ? msg.notChosen : msg.dash)}</p>
        <p>{nobody ? msg.whyNobody : msg.aboutPlayer}</p>
        {nobody ? (
          <PlayerChoice nobody />
        ) : changing ? (
          <PlayerChoice keep={() => change(false)} />
        ) : (
          <Button action={() => change(true)}>{msg.changePlayer}</Button>
        )}
      </section>
      <Uploads />
      {/* They are about matches of a player. */}
      {!nobody && (
        <section className={s.card}>
          <h3>{msg.yourInsights}</h3>
          <InsightList insights={insights} />
        </section>
      )}
      {/* Discord says who this is, and would sign the same person in again. */}
      {!inDiscord(location.search) && (
        <section className={s.card}>
          <h3>{msg.account}</h3>
          <p>{msg.aboutAccount}</p>
          <SignOut />
        </section>
      )}
    </section>
  );
}
