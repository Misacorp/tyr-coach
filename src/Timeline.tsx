import { Skull } from "lucide-react";
import { useMemo } from "react";
import { ourSide } from "./data";
import { leadOf } from "./lead";
import { msg } from "./messages";
import type { Moment } from "./moments";
import type { Report } from "./report";
import { roleOf } from "./role";
import { TimelineSlider } from "./ui/TimelineSlider";
import s from "./replay.module.css";
type Props = {
  m: Report;
  moments: Moment[];
  time: number;
  seek: (t: number) => void;
};
// Without a large lead, a small one must not look like one.
const least = 1500;
/** Use when a match needs one line that says who was ahead and who fell when. */
export function Timeline({ m, moments, time, seek }: Props) {
  const end = Math.ceil(m.durationS);
  const x = (t: number) => (1000 * t) / end;
  const area = useMemo(() => {
    const steps = leadOf(m);
    if (!steps.length) return "";
    const top = Math.max(least, ...steps.map((step) => Math.abs(step.by)));
    const line = steps.map(({ t, by }) => `H${x(t)}V${30 - (28 * by) / top}`);
    return `M${x(steps[0].t)} 30${line.join("")}H1000V30Z`;
  }, [m]);
  const side = ourSide(m);
  const teamOf = (id: string) => m.players.find((p) => p.id === id)?.team;
  return (
    <div className={s.timeline}>
      <p>
        <span className={s.us}>{msg.ahead}</span>
        <span className={s.them}>{msg.behind}</span>
      </p>
      <TimelineSlider value={time} end={m.durationS} seek={seek}>
        <svg
          viewBox="0 0 1000 60"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <clipPath id="ahead">
              <rect width="1000" height="30" />
            </clipPath>
            <clipPath id="behind">
              <rect y="30" width="1000" height="30" />
            </clipPath>
            <clipPath id="passed">
              <rect width={x(time)} height="60" />
            </clipPath>
          </defs>
          {moments.map(({ f, scene }) => (
            <rect
              key={f.kind}
              className={f.good ? s.good : s.better}
              x={x(scene.start)}
              width={x(scene.end - scene.start)}
              height="60"
              fill="currentColor"
              opacity=".2"
            />
          ))}
          {/* What is still to come is quieter. */}
          {["passed", ""].map((clip) => (
            <g
              key={clip}
              clipPath={clip && `url(#${clip})`}
              opacity={clip ? 1 : 0.35}
              fill="currentColor"
            >
              <path className={s.us} d={area} clipPath="url(#ahead)" />
              <path className={s.them} d={area} clipPath="url(#behind)" />
            </g>
          ))}
          <path
            className={s.even}
            d="M0 30H1000"
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {m.deaths.map((d) => (
          <span
            key={d.victim}
            aria-hidden="true"
            className={[
              roleOf(m, d.victim),
              s.fell,
              teamOf(d.victim) === side && s.ours,
              d.t > time && s.later,
            ]
              .filter(Boolean)
              .join(" ")}
            style={{ width: (100 * d.t) / end + "%" }}
          >
            <Skull size={14} />
          </span>
        ))}
      </TimelineSlider>
    </div>
  );
}
