import { X } from "lucide-react";
import type { ReactNode } from "react";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import s from "./board.module.css";
export type Notice = {
  text: string;
  // Something went wrong, so it is read out at once.
  alert?: boolean;
  // What helps against it.
  help?: ReactNode;
  // It stays until somebody has read it.
  close?: () => void;
};
type Props = {
  list: (Notice | "" | false | undefined)[];
  // Over a replay, which takes the whole window.
  over: boolean;
};
/** Use when the app has something to say above a page. */
export function Notices({ list, over }: Props) {
  const shown = list.filter((x) => !!x);
  if (!shown.length) return null;
  return (
    <div className={over ? s.floating : undefined}>
      {shown.map(({ text, alert, help, close }) => (
        <div key={text} className={s.alert}>
          <p role={alert ? "alert" : "status"}>{text}</p>
          {help}
          {close && (
            <Button label={msg.close} variant="small" action={close}>
              <X size={16} />
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
