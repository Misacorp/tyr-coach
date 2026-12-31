import { useEffect, useRef } from "react";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import s from "./board.module.css";
type Props = {
  label: string;
  text: string;
  yes: string;
  // Whether to go on.
  answer: (yes: boolean) => void;
};
/** Use when something cannot be undone, in place of the button that asked. */
export function Sure({ label, text, yes, answer }: Props) {
  const question = useRef<HTMLDivElement>(null);
  // The button that had the focus is gone.
  useEffect(() => question.current?.focus(), []);
  return (
    <div
      ref={question}
      tabIndex={-1}
      role="group"
      aria-label={label}
      className={s.sure}
    >
      <p>{text}</p>
      <Button action={() => answer(false)}>{msg.forgetNo}</Button>
      <Button action={() => answer(true)}>{yes}</Button>
    </div>
  );
}
