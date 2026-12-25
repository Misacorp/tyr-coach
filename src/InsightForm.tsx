import { useState } from "react";
import { Check, X } from "lucide-react";
import { type Insight, isEmpty, longest, type Words } from "./insight";
import type { Topic } from "./InsightDrawer";
import { clock, mapName, msg } from "./messages";
import { Button } from "./ui/Button";
import { TextBox } from "./ui/TextBox";
import s from "./insight.module.css";
type Props = {
  topic: Topic;
  // What this player wrote about the match before.
  said: Insight[];
  tell: (about: string, words: Words) => Promise<void>;
};
const nothing: Words = { text: "", fits: null, t: null };
const same = (a: Words, b: Words) =>
  a.text === b.text && a.fits === b.fits && a.t === b.t;
/** Use when a player answers a question about their tank, map, match or tip. */
export function InsightForm({ topic, said, tell }: Props) {
  const { b } = topic;
  const map = mapName(b.map);
  const [about, turn] = useState(topic.about ?? (b.tank ? "tank" : "map"));
  // Turning to another subject keeps what was begun.
  const [drafts, draft] = useState<Record<string, Words>>({});
  const [state, say] = useState<"" | "busy" | "saved" | "removed" | "failed">(
    "",
  );
  const tip = b.tips.find((f) => f.kind === about);
  const moment = topic.t ?? tip?.t ?? null;
  const before = said.find((x) => x.about === about);
  const start = before ?? { ...nothing, t: moment && Math.floor(moment) };
  const words = drafts[about] ?? start;
  const { text, fits, t } = words;
  const change = (part: Partial<Words>) => {
    say("");
    draft({ ...drafts, [about]: { text, fits, t, ...part } });
  };
  const clean = { text: text.trim(), fits, t };
  const done = before ? same(before, clean) : isEmpty(clean);
  async function save() {
    if (done || state === "busy") return;
    say("busy");
    try {
      await tell(about, clean);
      const { [about]: _, ...others } = drafts;
      draft(others);
      say(isEmpty(clean) ? "removed" : "saved");
    } catch {
      say("failed");
    }
  }
  const subjects = [
    ...(b.tank ? [["tank", b.tank]] : []),
    ["map", map],
    ["match", msg.thisMatch],
    ...b.tips.map((f) => [f.kind, msg.advice[f.kind]("", "").title]),
  ];
  const question = tip
    ? msg.ask.tip
    : about === "tank"
      ? msg.ask.tank(b.tank!)
      : about === "map"
        ? msg.ask.map(map)
        : msg.ask.match;
  const seconds = t ?? moment;
  return (
    <div className={s.form}>
      <div role="group" aria-label={msg.subject} className={s.chips}>
        {subjects.map(([key, name]) => (
          <Button
            key={key}
            variant="small"
            pressed={key === about}
            action={() => {
              turn(key);
              say("");
            }}
          >
            {said.some((x) => x.about === key) && <Check size={12} />}
            {name}
          </Button>
        ))}
      </div>
      {tip && (
        <div role="group" aria-label={question} className={s.chips}>
          <Button
            pressed={fits === true}
            action={() => change({ fits: fits === true ? null : true })}
          >
            <Check size={16} />
            {msg.fits}
          </Button>
          <Button
            pressed={fits === false}
            action={() => change({ fits: fits === false ? null : false })}
          >
            <X size={16} />
            {msg.fitsNot}
          </Button>
        </div>
      )}
      <TextBox
        label={question}
        value={text}
        change={(text) => change({ text })}
        most={longest}
      />
      <div className={s.end}>
        {seconds !== null && (
          <Button
            variant="small"
            pressed={t !== null}
            action={() =>
              change({ t: t === null ? Math.floor(seconds) : null })
            }
          >
            {msg.moment(clock(seconds))}
          </Button>
        )}
        <Button
          variant="primary"
          // Not after saving, because a disabled button loses the focus.
          disabled={done && !state}
          action={save}
        >
          {msg.save}
        </Button>
      </div>
      <p role="status">
        {state === "saved"
          ? msg.insightSaved
          : state === "removed"
            ? msg.insightRemoved
            : ""}
      </p>
      {state === "failed" && <p role="alert">{msg.notNow}</p>}
      <p>{msg.whoReads}</p>
    </div>
  );
}
