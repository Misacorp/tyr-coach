import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "./ui/Button";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = { kept: number; clear: () => void };
/** Use when a player can remove the matches that their browser keeps. */
export function Forget({ kept, clear }: Props) {
  const [sure, ask] = useState(false);
  const question = useRef<HTMLDivElement>(null);
  // It opens at the end of a long list, where the button that opened it was.
  useEffect(() => question.current?.focus(), [sure]);
  if (!sure)
    return (
      <Button variant="quiet" tip={msg.keptHere} action={() => ask(true)}>
        <Trash2 size={18} />
        {msg.forget}
      </Button>
    );
  return (
    <div
      ref={question}
      tabIndex={-1}
      role="group"
      aria-label={msg.forget}
      className={s.sure}
    >
      <p>{msg.forgetSure(kept)}</p>
      <Button action={() => ask(false)}>{msg.forgetNo}</Button>
      <Button
        action={() => {
          ask(false);
          clear();
        }}
      >
        {msg.forgetYes}
      </Button>
    </div>
  );
}
