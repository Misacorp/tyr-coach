import { inDiscord } from "./activity";
import { useState } from "react";
import { msg } from "./messages";
import type { Hosted } from "./hooks/useOnline";
import type { Insights } from "./hooks/useInsights";
import { Heading } from "./Heading";
import { InsightList } from "./InsightList";
import { PlayerChoice } from "./PlayerChoice";
import { SignOut } from "./SignOut";
import { Uploads } from "./Uploads";
import { Button } from "./ui/Button";
import b from "./board.module.css";
import s from "./settings.module.css";
type Props = {
  // Without a name while the server is away.
  hosted: Pick<Hosted, "name" | "recorded">;
  insights: Insights;
};
/** Use when a player changes who they are here, or leaves. */
export function Settings({ hosted, insights }: Props) {
  const [changing, change] = useState(false);
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.settings}>
      <Heading title={msg.settings} />
      <section className={s.card}>
        <h3>{msg.player}</h3>
        <p className={s.name}>{hosted.name ?? msg.dash}</p>
        <p>{msg.aboutPlayer}</p>
        {changing ? (
          <PlayerChoice keep={() => change(false)} />
        ) : (
          <Button action={() => change(true)}>{msg.changePlayer}</Button>
        )}
      </section>
      <section className={s.card}>
        <h3>{msg.uploads}</h3>
        <Uploads recorded={hosted.recorded} />
      </section>
      <section className={s.card}>
        <h3>{msg.yourInsights}</h3>
        <InsightList insights={insights} />
      </section>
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
