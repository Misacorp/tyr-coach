import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  // What the choice is about, such as a map.
  label: string;
  // One of the names.
  value: string;
  names: string[];
  // A picture and the name, as on a tile.
  show: (name: string) => ReactNode;
  change: (name: string) => void;
  // A picture before the name. On a phone it stands there alone.
  mark?: ReactNode;
  // Pictures of things, which must not fade out toward their name.
  whole?: boolean;
};
/** Use when one of a few pictures is always chosen, and its name is enough until someone wants another. */
export function Picker(props: Props) {
  const { label, value, names, show, change, mark, whole } = props;
  return (
    <Select
      className={styles.picker}
      aria-label={label}
      value={value}
      onChange={(name) => {
        if (typeof name === "string" && name !== value) change(name);
      }}
    >
      <Button
        className={[styles.regular, styles.named, mark && styles.marked]
          .filter(Boolean)
          .join(" ")}
      >
        {mark}
        <SelectValue>{value}</SelectValue>
        <ChevronDown size={16} />
      </Button>
      <Popover placement="bottom end" className={styles.options}>
        <ListBox
          layout="grid"
          aria-label={label}
          className={whole ? styles.whole : undefined}
        >
          {names.map((name) => (
            <ListBoxItem
              key={name}
              id={name}
              textValue={name}
              className={styles.tile}
            >
              {show(name)}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}
