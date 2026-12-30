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
};
/** Use when one of a few pictures is always chosen, and its name is enough until someone wants another. */
export function Picker({ label, value, names, show, change }: Props) {
  return (
    <Select
      className={styles.picker}
      aria-label={label}
      value={value}
      onChange={(name) => {
        if (typeof name === "string" && name !== value) change(name);
      }}
    >
      <Button className={styles.regular}>
        <SelectValue>{value}</SelectValue>
        <ChevronDown size={16} />
      </Button>
      <Popover placement="bottom start" className={styles.options}>
        <ListBox layout="grid" aria-label={label}>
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
