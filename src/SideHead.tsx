import { X } from "lucide-react";
import type { ReactNode } from "react";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { Info } from "./ui/Info";
import s from "./openings.module.css";
type Props = {
  title: string;
  // Where the numbers come from, when the title cannot say it.
  about?: string;
  // Only for what a press opened.
  close?: () => void;
  children?: ReactNode;
};
/** Use when a panel beside the map needs its title. All of them look the same. */
export function SideHead({ title, about, close, children }: Props) {
  return (
    <header>
      <h3>{title}</h3>
      {about && <Info label={msg.explain(title)}>{about}</Info>}
      {children}
      {close && (
        <Button variant="quiet" label={msg.close} action={close}>
          <X size={18} />
        </Button>
      )}
    </header>
  );
}
