import { useEffect } from "react";
import { Trash2 } from "lucide-react";
import { type FindingKind } from "./advice";
import type { Insight } from "./insight";
import type { Insights } from "./hooks/useInsights";
import { mapName, msg, when } from "./messages";
import { minuteOf } from "./online";
import { hrefOf } from "./routes";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import s from "./insight.module.css";
const nameOf = ({ about, tank, map }: Insight) =>
  about === "tank"
    ? tank
    : about === "map"
      ? mapName(map)
      : about === "match"
        ? msg.thisMatch
        : about === "team"
          ? msg.teammatesOn(mapName(map))
          : (msg.advice[about as FindingKind]?.("", "").title ?? about);
type Props = { insights: Insights };
/** Use when a player looks through everything they wrote. */
export function InsightList({ insights }: Props) {
  const { list, failed, load, tell } = insights;
  useEffect(() => {
    load();
  }, []);
  if (failed) return <p role="alert">{msg.notNow}</p>;
  if (!list?.length)
    return <p>{list ? msg.noInsights : msg.loadingInsights}</p>;
  return (
    <ul className={s.list}>
      {list.map((x) => {
        const number = minuteOf(x.played);
        const verdict =
          x.fits === null ? undefined : x.fits ? msg.fits : msg.fitsNot;
        return (
          <li key={x.game + x.about}>
            <div>
              <b>{[nameOf(x), verdict].filter(Boolean).join(msg.separator)}</b>
              <Link
                variant="small"
                href={hrefOf(
                  x.t === null
                    ? { page: "match", match: number }
                    : { page: "replay", match: number, at: x.t },
                )}
              >
                {when({ played: x.played, durationS: 0 })}
              </Link>
              <Button
                variant="small"
                label={msg.removeInsight}
                action={() =>
                  tell(x, x.about, { text: "", fits: null, t: null }).catch(
                    () => {},
                  )
                }
              >
                <Trash2 size={14} />
              </Button>
            </div>
            {x.text && <p>{x.text}</p>}
          </li>
        );
      })}
    </ul>
  );
}
