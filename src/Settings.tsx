import { useState } from "react";
import { LogOut } from "lucide-react";
import { msg } from "./messages";
import type { Insights } from "./hooks/useInsights";
import { InsightList } from "./InsightList";
import { PlayerChoice } from "./PlayerChoice";
import { signOut } from "./signOut";
import { Button } from "./ui/Button";
import s from "./settings.module.css";
type Props = {
  // The player whose matches are on screen. Unknown while the server is away.
  name?: string;
  insights: Insights;
};
/** Use when a player changes who they are here, or leaves. */
export function Settings({ name, insights }: Props) {
  const [changing, change] = useState(false);
  return (
    <section className={s.page} aria-label={msg.settings}>
      <h2>{msg.settings}</h2>
      <section className={s.card}>
        <h3>{msg.player}</h3>
        <p className={s.name}>{name ?? msg.dash}</p>
        <p>{msg.aboutPlayer}</p>
        {changing ? (
          <PlayerChoice />
        ) : (
          <Button action={() => change(true)}>{msg.changePlayer}</Button>
        )}
      </section>
      <section className={s.card}>
        <h3>{msg.yourInsights}</h3>
        <InsightList insights={insights} />
      </section>
      <section className={s.card}>
        <h3>{msg.account}</h3>
        <p>{msg.aboutAccount}</p>
        <Button action={signOut}>
          <LogOut size={16} />
          {msg.signOut}
        </Button>
      </section>
    </section>
  );
}
