import { useState } from "react";
import { Info as Icon } from "lucide-react";
import {
  Button as Primitive,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  children: string;
  // To the left and up, where it would hide the numbers it explains.
  beside?: boolean;
};
/** Use when a title needs an explanation that most visits can do without. */
export function Info({ label, children, beside }: Props) {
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
        className={styles.info}
        aria-label={label}
        onPress={() => setOpen(true)}
      >
        <Icon size={14} />
      </Primitive>
      <Tooltip
        className={styles.tip}
        placement={beside ? "left bottom" : "top"}
      >
        {children}
      </Tooltip>
    </TooltipTrigger>
  );
}
