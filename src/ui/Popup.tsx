import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button, DialogTrigger, Popover } from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  // What the choice is about, such as a map.
  label: string;
  // What is chosen now.
  value: string;
  // A picture before the name.
  mark?: ReactNode;
  children: (close: () => void) => ReactNode;
};
/** Use when a chosen name opens rows with several buttons each, over the page. */
export function Popup({ label, value, mark, children }: Props) {
  const [open, turn] = useState(false);
  return (
    <DialogTrigger isOpen={open} onOpenChange={turn}>
      <Button
        className={[styles.regular, styles.named].join(" ")}
        aria-label={value + " " + label}
      >
        {mark}
        <span>{value}</span>
        <ChevronDown size={16} />
      </Button>
      {/* Without a dialog in it, the popover is the dialog. */}
      <Popover
        placement="bottom end"
        className={styles.panel}
        aria-label={label}
      >
        <Rows>{children(() => turn(false))}</Rows>
      </Popover>
    </DialogTrigger>
  );
}
/** The keyboard starts at what is chosen now. */
function Rows({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const now = box.current?.querySelector("[aria-pressed=true]");
    if (now instanceof HTMLElement) now.focus();
  }, []);
  return <div ref={box}>{children}</div>;
}
