import { useMemo, useState } from "react";
import { advice } from "./advice";
import type { Brief } from "./brief";
import { moveOff } from "./data";
import { Duel } from "./Duel";
import { Habit } from "./Habit";
import { habit, usual } from "./history";
import { useAlike } from "./hooks/useAlike";
import type { Matches } from "./hooks/useMatches";
import { MatchSteps } from "./MatchSteps";
import { swingMoment } from "./moments";
import { OpeningsLink } from "./OpeningsLink";
import { Preview } from "./Preview";
import { Question } from "./Question";
import { ReplayLink } from "./ReplayLink";
import { Result } from "./Result";
import { sceneOf, type Scene } from "./scenes";
import { SquadTip } from "./SquadTip";
import { Tip } from "./Tip";
import type { Report } from "./report";
import { msg } from "./messages";
import s from "./board.module.css";
import h from "./home.module.css";
type Props = {
  matches: Matches;
  b: Brief;
  // The whole match. The words are there before it.
  m?: Report;
  // The tip whose moment plays first.
  tip?: string;
  note?: string;
  // Opens the place to write about this match, if there is a server.
  tell?: (about?: string) => void;
};
/** Use when greeting a player with what one match says about their own play. */
export function Home({ matches, b, m, tip, note, tell }: Props) {
  const [chosen, choose] = useState(tip);
  const scenes = useMemo(() => {
    if (!m) return [];
    const host = m.squadSuggestion.host;
    const found = advice(m, host)
      .sort((x, y) => Number(x.good) - Number(y.good))
      .flatMap((f) => sceneOf(m, host, f) ?? []);
    const whole: Scene = {
      kind: null,
      good: true,
      start: moveOff(m),
      end: m.durationS,
    };
    return found.length ? found : [swingMoment(m)?.scene ?? whole];
  }, [m]);
  const scene = scenes.find((x) => x.kind === chosen) ?? scenes[0];
  // A single moment plays already, so there is nothing to choose.
  const several = b.tips.filter((f) => f.t !== null).length > 1;
  const before = useAlike(matches, b);
  const fix = b.tips.find((f) => !f.good);
  const streak = fix ? habit(before, b, fix.kind) : [];
  return (
    <div className={s.fit}>
      <section className={s.home} aria-label={msg.report}>
        <div className={s.lesson}>
          <div>
            {/* Holds still, for whoever presses it again and again. */}
            <MatchSteps matches={matches} number={b.number} />
            <div className={h.group}>
              <Result b={b} note={note} />
            </div>
          </div>
          <div className={[h.group, s.tips].join(" ")}>
            {!b.tips.length && <p className={s.advice}>{msg.nothing}</p>}
            {b.tips.map((f) => (
              <Tip
                key={f.kind}
                finding={f}
                choose={
                  several && f.t !== null ? () => choose(f.kind) : undefined
                }
                chosen={several && scene?.kind === f.kind}
                tell={tell && (() => tell(f.kind))}
              >
                {!f.good && b.tank && streak.length >= 5 && (
                  <Habit streak={streak} tank={b.tank} />
                )}
              </Tip>
            ))}
          </div>
          <div className={h.group}>
            <Duel b={b} usual={usual(before)} />
          </div>
          <SquadTip matches={matches} b={b} />
        </div>
        <div className={h.beside}>
          {m && scene ? (
            <Preview
              m={m}
              scenes={scenes}
              chosen={scenes.indexOf(scene)}
              choose={(i) => choose(scenes[i].kind ?? undefined)}
            />
          ) : (
            <div className={s.waiting} aria-busy="true" />
          )}
          <div className={h.ways}>
            <ReplayLink number={b.number} scene={scene} />
            <OpeningsLink b={b} />
          </div>
          {tell && <Question b={b} tell={tell} />}
        </div>
      </section>
    </div>
  );
}
