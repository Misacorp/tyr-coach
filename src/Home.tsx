import { useMemo, useState } from "react";
import { advice } from "./advice";
import { Duel } from "./Duel";
import { Habit } from "./Habit";
import { habit, usual } from "./history";
import { MatchSteps } from "./MatchSteps";
import { Preview } from "./Preview";
import { ReplayLink } from "./ReplayLink";
import { Result } from "./Result";
import { sceneOf, type Scene } from "./scenes";
import { scored, shotSummary } from "./shots";
import { model } from "./tanks";
import { Tip } from "./Tip";
import type { Report } from "./report";
import { msg } from "./messages";
import s from "./board.module.css";
import h from "./home.module.css";
type Props = {
  reports: Report[];
  m: Report;
  note?: string;
};
/** Use when greeting a player with what one match says about their own play. */
export function Home({ reports, m, note }: Props) {
  const host = m.squadSuggestion.host;
  const tank = model(m, host);
  const [chosen, choose] = useState(0);
  const { tips, scenes, sums, before, streak } = useMemo(() => {
    const tips = advice(m, host).sort(
      (a, b) => Number(a.good) - Number(b.good),
    );
    const fix = tips.find((f) => !f.good);
    const found = tips.flatMap((f) => sceneOf(m, host, f) ?? []);
    const whole: Scene = { kind: null, good: true, start: 0, end: m.durationS };
    return {
      tips,
      scenes: found.length ? found : [whole],
      sums: shotSummary(m, host),
      before: usual(reports, m),
      streak: fix ? habit(reports, m, fix.kind) : [],
    };
  }, [reports, m, host]);
  return (
    <section className={s.home} aria-label={msg.feedback}>
      <div className={s.lesson}>
        <div>
          {/* Holds still, for whoever presses it again and again. */}
          <MatchSteps reports={reports} m={m} />
          <div className={h.group}>
            <Result m={m} note={note} />
          </div>
        </div>
        <div className={[h.group, s.tips].join(" ")}>
          {!tips.length && <p className={s.advice}>{msg.nothing}</p>}
          {tips.map((f) => {
            const scene = scenes.findIndex((x) => x.kind === f.kind);
            return (
              <Tip
                key={f.kind}
                finding={f}
                choose={scene < 0 ? undefined : () => choose(scene)}
                chosen={scene === chosen}
              >
                {!f.good && tank && streak.length >= 5 && (
                  <Habit streak={streak} tank={tank} />
                )}
              </Tip>
            );
          })}
        </div>
        <div className={h.group}>
          <Duel
            sums={sums}
            total={scored(m, host, sums.dealt)}
            usual={before}
            tank={tank ?? ""}
          />
        </div>
        <div className={[h.group, h.wide].join(" ")}>
          <ReplayLink m={m} scene={scenes[chosen]} />
        </div>
      </div>
      <Preview m={m} scenes={scenes} chosen={chosen} choose={choose} />
    </section>
  );
}
