import { useState, type ReactNode } from "react";
import {
  Button as Primitive,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  children: ReactNode;
  // What the popup says is on screen already.
  known?: boolean;
  action: () => void;
};
/** Use when a part of a timeline has a name that shows on pointing. The timeline below it can still be dragged. The parent gives place, size and color. */
export function Stretch({ label, children, known, action }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <TooltipTrigger isOpen={open && !known} onOpenChange={setOpen}>
      <div
        className={styles.stretch}
        // Not while something is dragged across it.
        onPointerEnter={(e) => !e.buttons && setOpen(true)}
        onPointerLeave={() => setOpen(false)}
        onPointerDown={() => setOpen(false)}
      >
        {/* For the keyboard. A pointer goes through it, to the timeline. */}
        <Primitive aria-label={label} onPress={action} />
      </div>
      <Tooltip className={styles.tip}>{children}</Tooltip>
    </TooltipTrigger>
  );
}
