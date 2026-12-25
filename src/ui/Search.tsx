import { Input, Label, SearchField } from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  value: string;
  change: (value: string) => void;
};
/** Use when a few letters of a name should shorten a list. */
export function Search({ label, value, change }: Props) {
  return (
    <SearchField className={styles.search} value={value} onChange={change}>
      <Label>{label}</Label>
      <Input autoComplete="off" spellCheck={false} maxLength={64} />
    </SearchField>
  );
}
