import type { Brief } from "./brief";
import { TradeBar } from "./TradeBar";
import { Info } from "./ui/Info";
import { count, msg } from "./messages";
import s from "./home.module.css";
type Sums = { dealt: number; taken: number };
type Props = { b: Brief; usual?: Sums };
/** Use when comparing damage dealt with damage taken at a glance. */
export function Duel({ b, usual }: Props) {
  // What the recording holds. It misses some of the hits a player deals. The
  // scoreboard has them all, when the recording reached it.
  const { total, sums: found, tank } = b;
  const sums = found ?? { dealt: 0, taken: 0 };
  const shown = { ...sums, dealt: total ?? sums.dealt };
  // The usual amount comes from recordings, so it stands beside the one in the replay.
  const below = (key: keyof Sums) =>
    shown[key] !== sums[key]
      ? msg.inReplayOf(count(sums[key]), usual && count(usual[key]))
      : usual && msg.usually(count(usual[key]), tank ?? "");
  return (
    <div className={s.duel}>
      <dl>
        {(["dealt", "taken"] as const).map((key) => (
          <div key={key}>
            <dt>
              {msg[key]}
              {shown[key] !== sums[key] && (
                <Info label={msg.explain(msg[key])}>{msg.aboutDealt}</Info>
              )}
            </dt>
            <dd>
              <b>{count(shown[key])}</b>
              {/* Keeps its line, so that nothing moves when it arrives. */}
              <small>{below(key) ?? "\u00a0"}</small>
            </dd>
          </div>
        ))}
      </dl>
      <TradeBar dealt={shown.dealt} taken={shown.taken} />
    </div>
  );
}
