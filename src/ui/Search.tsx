import { Input, Label, SearchField } from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  value: string;
  change: (value: string) => void;
  focused?: boolean;
};
/** Use when a few letters of a name should shorten a list. */
export function Search({ label, value, change, focused }: Props) {
  return (
    <SearchField
      className={styles.search}
      value={value}
      onChange={change}
      autoFocus={focused}
    >
      <Label>{label}</Label>
      <Input autoComplete="off" spellCheck={false} maxLength={64} />
    </SearchField>
  );
}
