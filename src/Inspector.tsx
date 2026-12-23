import { Crosshair, ChevronRight } from "lucide-react";
import { msg, count, clock } from "./messages";
import { position, spacing, openingSpacing } from "./analysis";
import { ourSide, playerLabel } from "./data";
import type { Report } from "./report";
import { compareHealth } from "./review";
import { Button } from "./ui/Button";
import { Picker } from "./ui/Picker";
import s from "./board.module.css";
type Props = {
  m: Report;
  focus: string;
  select: (id: string) => void;
  time: number;
  start: number;
  end: number;
  seek: (t: number) => void;
  members: string[];
  edit: (ids: string[]) => void;
  changed: boolean;
};
export function Inspector({
  m,
  focus,
  select,
  time,
  start,
  end,
  seek,
  members,
  edit,
  changed,
}: Props) {
  const side = ourSide(m);
  const w = compareHealth(m, side, start, end);
  const p = m.players.find((p) => p.id === focus);
  const distance = p && spacing(m, p.id, time);
  const last = p?.positions.at(-1);
  const death = m.deaths.find((d) => d.victim === focus);
  const grouped = members.includes(focus);
  const g = m.squadSuggestion;
  const gap = start === 60 ? openingSpacing(m, g.host).first : undefined;
  return (
    <aside className={s.details}>
      <div className={s.stack}>
        <div className={s.row}>
          <Crosshair size={18} />
          <strong>
            {msg.squad} · {members.length}
          </strong>
          <span className={s.small}>
            {changed
              ? msg.manual
              : g.source === "clan"
                ? msg.inferred
                : msg[g.source]}
          </span>
        </div>
        <Picker
          label={msg.focus}
          value={focus}
          choose={select}
          options={[
            { value: "", label: msg.overview },
            ...m.players.map((q) => ({
              value: q.id,
              label: playerLabel(m, q.id, members),
            })),
          ]}
        />
        {p && (
          <>
            <div className={s.row}>
              {msg.distance}
              <b>
                {distance === undefined
                  ? msg.dash
                  : count(distance) + " " + msg.meters}
              </b>
            </div>
            <div className={s.row}>
              {msg.damage}
              <b>{p.damage === null ? msg.dash : count(p.damage)}</b>
            </div>
            {death && (
              <Button action={() => seek(death.t - 1)}>
                {msg.out} · {clock(death.t)}
              </Button>
            )}
            {!position(p.positions, time) && (!death || death.t > time) && (
              <span>{msg.unseen}</span>
            )}
            {last && <Button action={() => seek(last.t)}>{msg.follow}</Button>}
            {p.team === side && focus !== g.host && (
              <Button
                action={() =>
                  edit(
                    grouped
                      ? members.filter((id) => id !== focus)
                      : [...members, focus],
                  )
                }
              >
                {grouped ? msg.removed : msg.added}
              </Button>
            )}
          </>
        )}
      </div>
      <div className={s.stack}>
        {gap !== undefined && (
          <Button action={() => seek(gap)}>
            {msg.check} · {clock(gap)}
          </Button>
        )}
        <span className={s.window}>
          {clock(start)} – {clock(end)}
        </span>
        {w ? (
          <>
            <h2>{msg.lost}</h2>
            {[w.ours, w.theirs].map((item, i) => (
              <div key={i} className={s.metric}>
                <div className={s.row}>
                  <span>{i ? msg.theirs : msg.yourTeam}</span>
                  <b>{count(item.netLoss)}</b>
                </div>
                <svg
                  viewBox="0 0 240 6"
                  className={i ? s.opponent : s.friendly}
                >
                  <rect
                    width="240"
                    height="6"
                    fill="currentColor"
                    opacity=".14"
                  />
                  <rect
                    width={
                      (Math.max(0, item.netLoss) * 240) /
                      Math.max(1, w.ours.netLoss, w.theirs.netLoss)
                    }
                    height="6"
                    fill="currentColor"
                  />
                </svg>
              </div>
            ))}
            <div className={s.row}>
              {msg.count}
              <b>
                {w.ours.deaths} / {w.theirs.deaths}
              </b>
            </div>
            <span className={s.small}>{msg.heal}</span>
            <strong>
              {w.relativeLoss === 0
                ? msg.equalLoss
                : w.relativeLoss < 0
                  ? msg.held
                  : w.ours.deaths === 0 && w.theirs.deaths === 0
                    ? msg.noKills
                    : w.ours.deaths <= w.theirs.deaths
                      ? msg.trade
                      : msg.question}
            </strong>
            <Button action={() => seek(start)}>
              {msg.jump}
              <ChevronRight size={16} />
            </Button>
          </>
        ) : (
          <span>{msg.noReading}</span>
        )}
      </div>
      {m.scoreboard !== "present" && (
        <small>{m.scoreboard === "missing" ? msg.missing : msg.pending}</small>
      )}
    </aside>
  );
}
