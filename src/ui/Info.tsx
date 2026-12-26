import { useState, type ReactNode } from "react";
import { Info as Icon } from "lucide-react";
import {
  Button as Primitive,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  // Text, or a card with its own layout.
  children: ReactNode;
  // To the left and up, where it would hide the numbers it explains.
  beside?: boolean;
  // The label itself is what explains, where a sign beside it has no room.
  word?: boolean;
  // Nothing to see, over the part of a picture that it explains.
  over?: boolean;
};
/** Use when a title or the head of a column needs an explanation that most visits can do without. */
export function Info({ label, children, beside, word, over }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <TooltipTrigger
      delay={0}
      isOpen={open}
      onOpenChange={setOpen}
      shouldCloseOnPress={false}
    >
      {/* Touch has no pointer to rest, so a press opens it as well. */}
      <Primitive
        className={over ? styles.over : word ? styles.word : styles.info}
        aria-label={label}
        onPress={() => setOpen(true)}
      >
        {word ? label : !over && <Icon size={14} />}
      </Primitive>
      <Tooltip
        className={typeof children === "string" ? styles.tip : styles.popup}
        placement={beside ? "left bottom" : "top"}
      >
        {children}
      </Tooltip>
    </TooltipTrigger>
  );
}
