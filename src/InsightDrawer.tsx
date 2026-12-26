import { useEffect, useState } from "react";
import type { Brief } from "./brief";
import { InsightForm } from "./InsightForm";
import type { Insights } from "./hooks/useInsights";
import { msg } from "./messages";
import { Drawer } from "./ui/Drawer";
import s from "./insight.module.css";
/** What somebody wants to write about, and the moment on screen. */
export type Topic = { b: Brief; about?: string; t?: number };
type Props = {
  topic: Topic | undefined;
  insights: Insights;
  close: () => void;
};
/** Use when a player writes about a match without leaving it. */
export function InsightDrawer({ topic, insights, close }: Props) {
  // Stays while the drawer closes.
  const [last, keep] = useState(topic);
  if (topic && topic !== last) keep(topic);
  useEffect(() => {
    if (topic) insights.load();
  }, [topic]);
  const said = last && insights.on(last.b.number);
  return (
    <Drawer
      title={msg.yourInsight}
      shut={msg.close}
      open={!!topic}
      close={close}
    >
      <div className={s.talk}>
        <p className={s.why}>{msg.whyTell}</p>
        {last && said ? (
          <InsightForm
            topic={last}
            said={said}
            tell={(about, words) => insights.tell(last.b.number, about, words)}
          />
        ) : (
          <p role={insights.failed ? "alert" : "status"}>
            {insights.failed ? msg.notNow : msg.loadingInsights}
          </p>
        )}
      </div>
    </Drawer>
  );
}
